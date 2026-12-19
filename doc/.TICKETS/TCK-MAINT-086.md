# TCK-MAINT-086: Skarp idleTimer, fas-baserad modellstyrning och sticky dubbelriktad 1011-fallback (Factory TDD)

**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-085` måste vara `VERIFIED`.
**Målfiler:** `scripts/lib/liveModelPolicy.ts`, `scripts/bidiLiveRunner.ts`, `scripts/run-planera-live.ts`, `scripts/__tests__/bidiLiveResilience.test.ts`

## Intention (Scenariotriaden)
- **Att följa:** Fas 0, 1, 1.5 och 3 använder `LIVE_MODEL_CHAT` (default `gemini-4-live`) medan Fas 2 använder `LIVE_MODEL` (default `gemini-live-1`). `idleTimer` nollställs enbart av faktisk text eller `generationComplete`, aldrig av `inlineData`-ljudpaket eller `setupComplete`.
- **Att vända om:** Vid `1011`/kvotfel (i både `onclose` och `connect`-handskakning) loggas orsak och `BidiLiveSession` byter direkt en gång till reservmodellen (`gemini-live-1` <-> `gemini-4-live`) för resten av körningen utan 6 blinda retries. Är båda modellerna uttömda avbryts anropet omedelbart.
- **Att förlikas:** `scripts/bidiLiveRunner.ts` hålls <= 335 rader genom att komprimera `send()` och samla reject-städning i `private failPending(err: any)`.

## Teknisk specifikation
1. Skapa `scripts/lib/liveModelPolicy.ts` (<= 120 rader) med internt `exhaustedModels = new Set<string>()` och exportera:
   - `resolvePhaseModel(phase: 'chat' | 'code', env: Record<string, string | undefined> = process.env): string` — `'chat'` -> `env.LIVE_MODEL_CHAT || 'gemini-4-live'`; `'code'` -> `env.LIVE_MODEL || 'gemini-live-1'`.
   - `getFallbackLiveModel(model: string): string | null` — `'gemini-live-1'` <-> `'gemini-4-live'`, annars `null`.
   - `isQuota1011Close(code: unknown, reasonOrMsg = ''): boolean` — `Number(code) === 1011 || /\b1011\b|quota|resource[_ ]exhausted/i.test(String(reasonOrMsg))`.
   - `getEffectiveLiveModel(requestedModel: string): string` och `activateStickyFallback(failedModel: string): string | null` samt `resetLiveModelFallback(): void`.
   - `shouldResetIdleTimer(msg: any, delta = ''): boolean` — `true` enbart om `Boolean(delta)` eller `Boolean(msg?.serverContent?.outputTranscription?.text)` eller `Boolean(msg?.serverContent?.modelTurn?.parts?.some((p: any) => Boolean(p?.text)))` eller `msg?.serverContent?.generationComplete === true` (alltid `false` för enbart `inlineData` eller `setupComplete`).
   - `shouldResetReconnectAttempts(msg: any, delta = ''): boolean` — `true` vid text enligt ovan eller `Boolean(msg?.toolCall?.functionCalls?.length)` (alltid `false` för `setupComplete` eller enbart `inlineData`).
2. Uppdatera `scripts/bidiLiveRunner.ts` (håll <= 335 rader genom att införa `private failPending(err: any)` för alla 5 `currentRejecter`-ställen och göra `turns` i `send()` enradig):
   - Sätt `const activeModel = getEffectiveLiveModel(this.config.model);` i `connect()`-loopen och skicka `model: activeModel`.
   - Använd `shouldResetIdleTimer(msg, delta)` för `idleTimer` och `if (shouldResetReconnectAttempts(msg, delta)) this.reconnectAttempts = 0;`.
   - Inkludera `orsak: ${reason}` när `onclose` avvisar under `this.isConnecting`. Vid `isQuota1011Close` i både `onclose` och `connect()`-`catch`: anropa `activateStickyFallback(activeModel)`; om en reservmodell `fb` fås, sätt `this.config.model = fb`, nollställ `reconnectAttempts` och återanslut direkt (`300ms` i `onclose` med `pendingText`-omsändning; `continue` i `connect()`-`catch`). Om `null` fås, avbryt omedelbart utan retries. Behåll 6-stegs backoff för `1006` och `503`.
3. Uppdatera `scripts/run-planera-live.ts`: använd `CHAT_MODEL = resolvePhaseModel('chat')` i Fas 0/1/1.5 och Fas 3 `runMicroChannel`, samt `CODE_MODEL = resolvePhaseModel('code')` i `korFas2Loop`.
4. Skapa `scripts/__tests__/bidiLiveResilience.test.ts` med standard Vitest (`import { describe, it, expect, beforeEach } from 'vitest'` — anropa ALDRIG `process.exit` och använd rena funktioner utan `vi.fn`):
   - Anropa `resetLiveModelFallback()` i `beforeEach`.
   - Verifiera `resolvePhaseModel`, `isQuota1011Close` (inkl. `'Resource exhausted'` och `1011`), `shouldResetIdleTimer` och `shouldResetReconnectAttempts` (`false` på `{ setupComplete: {} }` och enbart `inlineData`; `true` på `delta`, `outputTranscription.text` och `generationComplete`).
   - Verifiera `BidiLiveSession.connect()` med ett enkelt `{ live: { connect: async ({ model }) => ... } }` utan timers: (1) `1011` på `gemini-live-1` växlar direkt till `gemini-4-live` och lyckas på anrop 2; (2) när båda kastar `1011` avvisar `connect()` direkt efter 2 anrop (ej 7).

## Destruktiva Handlingssteg
- Inga befintliga filer raderas.
