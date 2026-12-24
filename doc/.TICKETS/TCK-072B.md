# TCK-072B: Uppgradera BidiLiveAdapter till v1beta callbacks, aktiv verktygsloop och HIGH-nedväxling (Del 2/2)

**Måldomän:** path (src/features/path/)
**Målfiler:** src/features/path/engine/bidiLiveSessionHelper.ts, src/features/path/engine/bidiLiveAdapter.ts
**Förutsättning:** TCK-073 (samt del 072A) måste vara VERIFIED.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test i minnet (utan spionfunktioner från vitest och utan nätverksanrop, med lokal MockSdk-klass och lokalt eventBus-objekt) bevisar att:
1. `buildLiveConnectOptions` i `bidiLiveSessionHelper.ts` prioriterar `override.overrideThinkingLevel`, därefter `prompt.thinkingLevel`, därefter `config.thinkingLevel` och sist `MINIMAL`; `hasControlTokenInToolCall` returnerar `true` när namn eller argument innehåller kontrolltoken som `<ctrl46>` och `false` för rena anrop; `extractTextFromServerContent` extraherar text ur både `modelTurn.parts` och `outputTranscription.text`.
2. `skapaBidiLiveAdapter` skapar SDK-klienten med `{ apiKey, httpOptions: { apiVersion: 'v1beta' } }` (aldrig toppnivå `v1alpha` och aldrig `gemini-3.8-live`) och skickar `buildLiveConnectOptions`-resultatet samt `callbacks` med `onopen`, `onmessage`, `onerror` och `onclose` till `ai.live.connect`.
3. I `MINIMAL`-läge slutförs anropet till `adapter.skicka` vid `serverContent.turnComplete: true`; i `HIGH`-läge inväntas `serverContent.interactionStatus === 'IDLE'` även om ett mellansvar skickar `turnComplete: true` och `interactionStatus: 'IN_PROGRESS'`.
4. I `callbacks.onmessage` körs `config.executeTool` på giltiga `toolCall.functionCalls` och svaret skickas via `session.sendToolResponse`; ett anrop med `<ctrl46>` i namn eller argument anropar aldrig `executeTool` utan besvaras med felobjekt i `sendToolResponse`.
5. När `tools` och `executeTool` finns och effektiv `thinkingLevel` är `HIGH`, men första sessionen avslutas med `IDLE` och 0 utförda verktygsanrop, stängs session 1 i `finally` och nollställs ackumulerat `svar` och exakt en engångs-omkörning sker i en ny ren session med `thinkingConfig` utelämnat (`MINIMAL`) och `behavior: 'BLOCKING'` på verktygen.
6. Med `maxReconnectAttempts: 0` (ingen retry-väntan): om både `onerror` och `onclose` med kod 1006 utlöses på samma session (även synkront under `connect`) delar de en gemensam `settled`-vakt så felet propageras exakt en gång utan ohanterad Promise-rejection, `session.close` körs i `finally`, och befintliga tester för `clientFactory` och `receiveStream` passerar 100 % grönt.

## Misstagsäkring & Systemiska Invarianter
1. **Filbudget:** Håll `bidiLiveSessionHelper.ts` under 140 rader och `bidiLiveAdapter.ts` under 240 rader (strikt max 250 rader). Inga nya beroenden, inga Node-importer, inga tomma catch-block.
2. **Bakåtkompatibilitet:** Bevara grenen `if (clientFactory)` 100 % oförändrad samt låt `typeof session.receiveStream === 'function'`-grenen i SDK-vägen köra direkt utan att blockera på `callbacks.onopen` (och ha fallback om `connect` löser ut utan `onopen`) så befintliga tester (`tck-045` till `tck-061`) förblir gröna. Behåll feltexten `API-nyckel saknas för Gemini Live SDK` när `apiKey` saknas.
3. **Asynkrona signaturer:** `adapter.skicka(prompt: CompiledPrompt): Promise<{ svar: string; tokensAnvanda?: number }>`. Invänta pågående verktygsanrop innan vändan löses ut vid `turnComplete` eller `IDLE`.

## Destruktiva Handlingssteg
* Ta bort hårdkodad toppnivå `apiVersion: 'v1alpha'` och utfasad modellsträng `'gemini-3.8-live'` ur `bidiLiveAdapter.ts`.
* Ta bort det gamla minimala `connectOptions`-bygget i `bidiLiveAdapter.ts` och delegera helt till `buildLiveConnectOptions`.

## Scenariotriad
* **Att följa:** Vägmotorns Live-adapter talar rent `v1beta` med `gemini-live-1`, hanterar `callbacks.onmessage`, verktygsanrop och `HIGH`-nedväxling deterministiskt.
* **Att vända om:** Trasiga kontrolltokens (`<ctrl46>`) och dubbla `onerror`/`onclose`-händelser avvisas och stängs rent utan läckage eller krasch.
* **Att förlikas:** Hela befintliga testsviten i `path` och `pnpm verify` passerar grönt (exit 0) med oförändrad bakåtkompatibilitet.
