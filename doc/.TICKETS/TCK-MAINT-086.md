# TCK-MAINT-086: Skarp idleTimer, fas-baserad modellstyrning och sticky dubbelriktad 1011-fallback (Factory TDD)

**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-085` måste vara `VERIFIED`.
**Målfiler:** `scripts/lib/liveModelPolicy.ts`, `scripts/bidiLiveRunner.ts`, `scripts/run-planera-live.ts`, `scripts/__tests__/bidiLiveResilience.test.ts`

## Intention (Scenariotriaden)
- **Att följa:** Pratsessioner i Fas 0, 1, 1.5 och 3 använder `LIVE_MODEL_CHAT` (default `gemini-4-live`) medan Fas 2 använder `LIVE_MODEL` (default `gemini-live-1`). `idleTimer` nollställs enbart av ny text (`delta`) eller `generationComplete` (samt rensas vid verktygsanrop), ej av tomma ljudpaket (`inlineData`).
- **Att vända om:** Vid `1011` eller kvotfel (både i `onclose` och under handskakning i `connect`) loggas `reason` och `BidiLiveSession` växlar direkt en gång till reservmodellen (`gemini-live-1` <-> `gemini-4-live`) för resten av körningen utan 6 blinda retries. Är även reservmodellen uttömd avbryts vändan direkt med tydligt fel.
- **Att förlikas:** Den befintliga vakten `if (delta || msg.toolCall?.functionCalls?.length) this.reconnectAttempts = 0;` bevaras, och `scripts/bidiLiveRunner.ts` hålls under 345 rader genom att konsolidera upprepad reject-städning i `private failPending(err: any)`.

## Teknisk specifikation
1. Skapa `scripts/lib/liveModelPolicy.ts` (<= 120 rader) med ett internt `exhaustedModels = new Set<string>()` och exportera:
   - `resolvePhaseModel(phase: 'chat' | 'code', env = process.env): string` — `'chat'` -> `env.LIVE_MODEL_CHAT || 'gemini-4-live'`; `'code'` -> `env.LIVE_MODEL || 'gemini-live-1'`.
   - `getFallbackLiveModel(model: string): string | null` — `'gemini-live-1'` <-> `'gemini-4-live'`, annars `null`.
   - `isQuota1011Close(code: unknown, reasonOrMsg?: string): boolean` — `true` om `Number(code) === 1011` eller `/\b1011\b|quota|resource_exhausted/i.test(String(reasonOrMsg || ''))`.
   - `getEffectiveLiveModel(requestedModel: string): string` — returnerar `requestedModel` om den ej finns i `exhaustedModels`, annars outtömd `getFallbackLiveModel(requestedModel)` om sådan finns, annars `requestedModel`.
   - `activateStickyFallback(failedModel: string): string | null` — lägger `failedModel` i `exhaustedModels`; returnerar `fb` om `fb = getFallbackLiveModel(failedModel)` finns och ej är i `exhaustedModels`, annars `null`.
   - `resetLiveModelFallback(): void` — tömmer `exhaustedModels`.
   - `shouldResetIdleTimer(msg: any, delta: string): boolean` — returnerar `Boolean(delta || msg?.serverContent?.generationComplete)`.
2. Uppdatera `scripts/bidiLiveRunner.ts` (håll filen <= 335 rader genom att ersätta de 5 upprepade `if (this.currentRejecter) { ... }` med en intern `private failPending(err: any)`):
   - Sätt `const activeModel = getEffectiveLiveModel(this.config.model);` i början av försöks-loopen i `connect()` och skicka `model: activeModel` till `live.connect`.
   - Byt `idleTimer`-villkoret i `onmessage` till `shouldResetIdleTimer(msg, delta)`. Bevara `if (delta || msg.toolCall?.functionCalls?.length) this.reconnectAttempts = 0;`.
   - Inkludera `orsak: ${reason}` när `onclose` avvisar under `this.isConnecting`.
   - Vid `isQuota1011Close` i både `onclose` och `connect()`-`catch`: logga `reason`/`err.message` och anropa `activateStickyFallback(activeModel)`. Om en reservmodell `fb` returneras: sätt `this.config.model = fb`, nollställ `reconnectAttempts` och återanslut direkt (kort ~300ms timer i `onclose` med omsändning av `pendingText`; direkt `continue` i `connect()`-`catch`). Om `null` returneras: avbryt direkt via `failPending` / `throw` med tydligt kvotfel utan fler retries. Behåll 6-stegs backoff för `1006` och `503`.
3. Uppdatera `scripts/run-planera-live.ts`: använd `CHAT_MODEL = resolvePhaseModel('chat')` för `exekveraFas1Sweep` och Fas 3 `runMicroChannel`, samt `CODE_MODEL = resolvePhaseModel('code')` för `korFas2Loop`. Logga båda modellerna vid start.
4. Skapa `scripts/__tests__/bidiLiveResilience.test.ts` (utan `vi.fn` och utan riktiga nätverksanrop) som testar: (a) `resolvePhaseModel`, (b) att `shouldResetIdleTimer` ger `false` för enbart `inlineData` och `true` för `delta`/`generationComplete`, (c) dubbelriktad sticky `1011`-fallback i både `onclose` och handskakning samt omedelbart stopp när båda modellerna får `1011`, och (d) att tomma `setupComplete`-paket inte nollställer `reconnectAttempts` vid upprepade `1006`-avbrott.

## Destruktiva Handlingssteg
- Inga befintliga filer raderas.
