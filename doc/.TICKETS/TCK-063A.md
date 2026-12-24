# TCK-063A: Bidi Live-resiliens (60s-retry, sticky 1011-fallback, onopen, idleTimer & yttre close)

**Måldomän:** path
**Målfiler:** `src/features/path/engine/bidiLiveModelPolicy.ts`, `src/features/path/engine/bidiLiveTurnRunner.ts`, `src/features/path/engine/bidiLiveAdapter.ts`
**Förutsättning:** `TCK-072` måste vara `VERIFIED` (inkl. del 072B1, 072B2 och 072B3).

## 1. Intention & Mänsklig Nytta
Ge Vägmotorns webbläsarrena Live-adapter full motståndskraft i paritet med byggnadsställningen: säker 6:e återanslutning (60 s + jitter), omedelbar dubbelriktad reservmodell vid 1011/kvotfel utan blinda retries, `onopen`-handskakning, exakt strömtystnads-timer (`idleTimer`) samt korrekt stängning i yttre `finally`.

## 2. Defensiva Antaganden (Vad bevaras)
- All kod förblir 100 % webbläsarren utan Node-importer, max 250 rader per fil, 0 tysta catch-block.
- Alla befintliga `clientFactory`-, `receiveStream`- och `callbacks`-tester utan `handshakeTimeoutMs` förblir gröna.
- Engångs-nedväxlingen vid 0 verktygsanrop och `hasControlTokenInToolCall` bevaras intakta.

## 3. Destruktiva Handlingssteg
- Ta bort de för tidiga `session.close()`-anropen inuti `connect().then(...).finally(...)`, `onerror` och `onclose` i `bidiLiveTurnRunner.ts`; stäng sessionen exakt en gång i ett yttre `try / finally` efter att hela turen avslutats.

## Exakta Kontrakt
- `bidiLiveModelPolicy.ts` (ny modul — importeras direkt från `../features/path/engine/bidiLiveModelPolicy` i Steg 3a):
  - `isQuota1011Error(err: unknown): boolean` — `true` om `(err as any)?.code === 1011` eller `/\b1011\b|quota|resource[_ ]exhausted/i` matchar feltexten.
  - `activateStickyFallback(failedModel: string, primaryModel?: string, fallbackModel?: string): string | null` — markerar `failedModel` som uttömd, växlar dubbelriktat mellan `primaryModel` (default `'gemini-live-1'`) och `fallbackModel` (default `'gemini-4-live'`), och returnerar `null` när båda är uttömda.
  - `getEffectiveLiveModel(requestedModel: string, primaryModel?: string, fallbackModel?: string): string` samt `resetLiveModelFallback(): void`.
  - `shouldResetIdleTimer(msg: any, delta?: string): boolean` — `false` för `setupComplete` och ren `inlineData`; `true` för icke-tom `delta`, `outputTranscription.text`, `modelTurn.parts[].text` eller `generationComplete === true`.
- `bidiLiveAdapter.ts`:
  - `computeBackoffDelayMs(attempt: number, baseBackoffMs = 1000, maxJitterMs = 1000, maxReconnectAttempts = 6): number` — på sista retry-försöket (`attempt >= maxReconnectAttempts - 1` när `maxReconnectAttempts >= 6`) används `60000` ms basfördröjning plus jitter `[0, maxJitterMs - 1]`.
  - `isTransientLiveError(err: unknown): boolean` — inkluderar `\btimeout\b` (skiftlägesokänsligt).
  - Vid `isQuota1011Error(err)`: anropa `activateStickyFallback` (ingen backoff-sleep) och försök direkt på reservmodellen; om `null` (båda uttömda), emittera på `eventBus` och kasta felet omedelbart.
- `bidiLiveTurnRunner.ts`:
  - Registrerar `callbacks.onopen`. När valfri `config.handshakeTimeoutMs` (`> 0`) anges väntar den på `onopen` före `sendClientContent` och kastar `Error('Handskaknings-timeout ...')` vid timeout eller avbryter direkt vid `onerror`/`onclose` under handskakning.
  - `idleTimer` (valfri `config.idleTimeoutMs`, default `12000`; `config.generationCompleteIdleMs`, default `3000`): avstängd vid `Boolean(liveConfig.thinkingConfig)`, pausas (`clearTimeout`) vid `toolCall`, och startas/nollställs enbart när `shouldResetIdleTimer(msg, textSegment)` är `true` och ackumulerad text ej är tom. Rensa alltid timers i yttre `finally`.
  - Känna igen både `msg.interactionStatus === 'IDLE'` och `msg.serverContent?.interactionStatus === 'IDLE'`.
- Testkrav i Steg 3a: använd `class`-mockar för `sdkConstructor` (aldrig `vi.fn()`/`vi.spyOn()`), anropa `resetLiveModelFallback` i `beforeEach`, sätt `maxReconnectAttempts: 0` i feltester, leverera `onmessage`/`onopen` asynkront via `setTimeout(..., 10)` inifrån `sendClientContent`/`connect`, och låt sessionsmocken sätta `closed = true` i `close` samt assertera `closed === false` inuti asynkron `onmessage` och `closed === true` först efter avslutat `skicka`.

**Mekanisk Acceptans:**
1. **6:e retry & timeout-detektion:** `computeBackoffDelayMs()` returnerar exakt `60000` för sjätte försöket med jitter noll och `2000` för första försöket; `isTransientLiveError()` returnerar `true` för ett `timeout`-fel och `false` för ett icke-transient autentiseringsfel.
2. **Dubbelriktad sticky 1011-fallback:** Efter `resetLiveModelFallback()` växlar `skapaBidiLiveAdapter()` vid `1011`/kvotfel direkt från primärmodell till reservmodell utan backoff-fördröjning, behåller reservmodellen på nästa anrop, stödjer omvänd växling från reservmodell till primärmodell och avbryter med fel efter exakt två anslutningar när båda modeller är uttömda.
3. **Yttre `finally`-stängning & `onopen`-handskakning:** Under asynkron leverans av `onmessage` förblir sessionen öppen tills `IDLE` på toppnivå eller `serverContent` inkommit och stängs exakt en gång efter slutförd tur; när `handshakeTimeoutMs` är satt väntar sessionen på `onopen` före sändning och kastar timeout-fel om `onopen` uteblir.
4. **Exakt `idleTimer` på ny text/verktygsanrop:** `shouldResetIdleTimer()` returnerar `false` för `setupComplete` och ren `inlineData` samt `true` för ny text eller `generationComplete`; i icke-thinking-läge med kort `idleTimeoutMs` avslutas turen rent på strömtystnad efter text men pausas under pågående verktygsanrop så verktygsvaret hinner slutföras.
