# TCK-MAINT-086: Skarp idleTimer, fas-baserad modellstyrning, sticky 1011-fallback och reconnect-fix (Factory TDD)

**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-085` måste vara `VERIFIED`.
**Målfiler:** `scripts/lib/liveModelPolicy.ts`, `scripts/bidiLiveRunner.ts`, `scripts/run-planera-live.ts`, `scripts/__tests__/bidiLiveResilience.test.ts`

## Intention (Scenariotriaden)
- **Att följa:** Pratsessionerna i Fas 0, 1, 1.5 och 3 använder `LIVE_MODEL_CHAT` (default `gemini-4-live`) medan kodning och testskrivning i Fas 2 använder `LIVE_MODEL` (default `gemini-live-1`). Strömtystnadstimer (`idleTimer`) nollställs enbart av ny text (`delta`) eller `generationComplete` (samt rensas vid verktygsanrop), aldrig av tomma ljudpaket (`inlineData`).
- **Att vända om:** Vid `1011` (eller kvotorsak med `quota`) växlar `BidiLiveSession` sömlöst en gång till reservmodellen (`gemini-live-1` <-> `gemini-4-live`) och låser bytet för resten av körningen utan 6 blinda retries. Om även reservmodellen får `1011` avbryts vändan omedelbart med tydligt fel. `reconnectAttempts` nollställs bara vid verklig `delta` eller `toolCall` (aldrig på tomt `setupComplete`).
- **Att förlikas:** `scripts/bidiLiveRunner.ts` hålls strikt under 345 rader (mål <= 335 rader via små interna hjälpmetoder `failPending` och `scheduleReconnect`), och all ren policy ligger i `scripts/lib/liveModelPolicy.ts` (<= 250 rader).

## Teknisk specifikation
1. Skapa `scripts/lib/liveModelPolicy.ts` med följande exporter:
   - `resolvePhaseModel(phase: 'chat' | 'code', env?: Record<string, string | undefined>): string` — `'chat'` returnerar `env.LIVE_MODEL_CHAT || 'gemini-4-live'`, `'code'` returnerar `env.LIVE_MODEL || 'gemini-live-1'`.
   - `getFallbackLiveModel(model: string): string | null` — växlar dubbelriktat `'gemini-live-1' <-> 'gemini-4-live'`, annars `null`.
   - `isQuota1011Close(code: any, reason?: string): boolean` — `true` vid `code === 1011` eller om `reason` (skiftlägesokänsligt) innehåller `'quota'`.
   - Sticky körningsminne: `getEffectiveLiveModel(requestedModel: string): string`, `activateStickyFallback(failedModel: string): string | null` (markerar `failedModel` som uttömd, returnerar outtömd reservmodell och låser den för kommande sessioner, eller `null` om båda är uttömda), samt `resetLiveModelFallback(): void`.
   - `shouldResetIdleTimer(msg: any, delta: string): boolean` — returnerar `Boolean(delta || msg?.serverContent?.generationComplete)` (aldrig `true` för enbart `inlineData`).
2. Uppdatera `scripts/bidiLiveRunner.ts` (bevara radtaket <= 345 rader genom att samla upprepad reject-städning i `private failPending(err: any)` och återanslutningsschemaläggning i `private scheduleReconnect(delayMs: number)`):
   - Använd `getEffectiveLiveModel(this.config.model)` vid `connect()`.
   - Byt `idleTimer`-villkoret i `onmessage` till `shouldResetIdleTimer(msg, delta)` så `inlineData` aldrig nollställer timern.
   - Nollställ `this.reconnectAttempts = 0` i `onmessage` enbart när `delta` är icke-tom eller `msg.toolCall?.functionCalls?.length > 0`.
   - I `onclose`: om `isQuota1011Close(code, reason)`, anropa `activateStickyFallback(this.config.model)`. Om en reservmodell returneras, byt `this.config.model`, nollställ `reconnectAttempts` och kör `scheduleReconnect(500)`. Om `null` returneras, anropa `failPending` omedelbart med tydligt kvotfel. Kör 6-stegs exponentiell backoff enbart för `code === 1006 || code === 503`.
3. Uppdatera `scripts/run-planera-live.ts`:
   - Importera `resolvePhaseModel` från `./lib/liveModelPolicy.js`.
   - Sätt `CHAT_MODEL = resolvePhaseModel('chat')` för `exekveraFas1Sweep` (Fas 0/1/1.5) och Fas 3-kritiken (`runMicroChannel`), samt `CODE_MODEL = resolvePhaseModel('code')` för `korFas2Loop` (Fas 2).
   - Logga båda aktiva modellerna vid uppstart.
4. Skapa `scripts/__tests__/bidiLiveResilience.test.ts` (Factory TDD, inga riktiga nätverksanrop, rena funktioner i stället för `vi.fn`) som verifierar:
   - `resolvePhaseModel` för både defaultvärden och `LIVE_MODEL_CHAT`/`LIVE_MODEL`-överstyrning.
   - `shouldResetIdleTimer` returnerar `false` för enbart `inlineData` (`~`) och `true` för `delta` samt `generationComplete`.
   - Dubbelriktad sticky `1011`-fallback (`gemini-live-1 -> gemini-4-live` och `gemini-4-live -> gemini-live-1`) samt att en andra `1011` på reservmodellen avbryter omedelbart med `null`/fel i `BidiLiveSession`.
   - Att `BidiLiveSession` inte nollställer `reconnectAttempts` på tomma `setupComplete`-paket utan respekterar `maxReconnectAttempts` vid upprepade `1006`-avbrott.

## Destruktiva Handlingssteg
- Inga befintliga filer raderas.
