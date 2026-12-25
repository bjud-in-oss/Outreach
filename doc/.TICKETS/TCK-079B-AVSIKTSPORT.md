# TCK-079B-AVSIKTSPORT: Fas 0-biljettspärrar (testfiler och förutsättningar) i Avsiktsporten

**Måldomän:** src/features/path
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/engine/avsiktsport.ts`
**Förutsättning:** TCK-078 (bygger även på verifierade delar 079A och 079A2 i Brosteg B).
**Dataskyddszon:** Zon 1 (Kyrkozon standard — ren minneslogik, ingen persondata).

## Scenariotriad (ADR-033)
- **Att följa:** När `skapaAvsiktsport` får en giltig biljetttext och uppfyllda förutsättningar (eller när de nya fälten utelämnas) anropar den `prompter` som vanligt och öppnar porten vid aktivt godkännande (`ja`/`y`/`kör`/`ok`).
- **Att vända om:** Ogiltiga fabriksoptions (t.ex. icke-funktion som `prompter`) avvisas direkt via `AvsiktsportOptionsSchema`. Om en vanlig icke-MAINT-biljett listar testfiler under målfilerna eller om en deklarerad förutsättning saknar status VERIFIED, nekas porten omedelbart med `omvandelseKrav: 'KORRIGERA_BILJETT'` innan `prompter` ens anropas. Tomt Enter fortsätter nekas med `SAMRÅD`.
- **Att förlikas:** Typerna hålls som Zod SSOT i `pathSchema.ts` (re-exporterade i `model/types.ts` utan ändring där), befintliga tester i domänen förblir 100 % gröna och logiken återanvänder `parseRequiredFiles` och `checkPrerequisites` ur `./ticketParser` helt i RAM (ADR-034).

## Exakta Kontrakt & Bakåtkompatibilitet
- Ändra ENBART de två angivna målfilerna via kirurgisk `apply_patch` (rör aldrig `model/types.ts` eller `index.ts`).
- `AvsiktsportOptionsSchema` i `pathSchema.ts`:
  - Behåll befintliga fält (`prompter`, `beskrivning`, `exempel`) oförändrade och lägg till tre valfria fält: `biljettText: z.string().optional()`, `isMaint: z.boolean().optional()` och `ticketsIndexText: z.string().optional()`.
  - `AvsiktsportOptions` fortsätter härledas automatiskt via `z.infer<typeof AvsiktsportOptionsSchema>`.
- `skapaAvsiktsport(options: AvsiktsportOptions): Port` i `avsiktsport.ts`:
  - Validera `options` direkt med `AvsiktsportOptionsSchema.parse(options)` vid skapande (så ogiltig `prompter` kastar direkt).
  - Returnera en `async`-funktion `(kontext) => Promise<PortResult>`.
  - Före anrop till `await options.prompter(fraga)`:
    1. Om `options.biljettText` anges och `!options.isMaint`: anropa `parseRequiredFiles(options.biljettText)` från `./ticketParser`. Om någon fil i `files` är en testfil (innehåller `__tests__/` eller matchar `/\.(?:test|spec)\.(?:ts|tsx|js|jsx)$/i`), returnera omedelbart `{ oppnad: false, orsak: '...', omvandelseKrav: 'KORRIGERA_BILJETT' }` utan att anropa `options.prompter`.
    2. Om `options.biljettText` anges och `options.ticketsIndexText !== undefined`: anropa `checkPrerequisites(options.biljettText, options.ticketsIndexText)` från `./ticketParser`. Om `!satisfied`, returnera omedelbart `{ oppnad: false, orsak: '...', omvandelseKrav: 'KORRIGERA_BILJETT' }` (med de saknade biljett-ID:na i `orsak`) utan att anropa `options.prompter`.
  - Behåll all befintlig logik för `prompter`-svar intakt (`''` -> `SAMRÅD`, `y`/`ja`/`kör`/`ok` -> `oppnad: true`, `n`/`nej`/`stopp`/`avbryt` -> `AVBRYT`, övrig fritext -> `SAMRÅD`).
- Testmiljö: ren minneslogik utan WebSocket, window, filsystem eller testspioner (`async`-lambdas med boolesk flagga för att kontrollera om `prompter` anropats).

## Destruktiva Handlingssteg
- Inga filer eller befintliga tester raderas.

**Mekanisk Acceptans:**
1. En port skapad med `skapaAvsiktsport(...)` för en icke-MAINT-biljett där målfilerna innehåller en testfil under `__tests__/` eller med teständelse returnerar vid `await port({})` ett `Promise<PortResult>` med `oppnad` lika med `false` och `omvandelseKrav` lika med `'KORRIGERA_BILJETT'` utan att `prompter` anropas, medan samma biljett med `isMaint` satt till `true` släpps fram till `prompter` och öppnar porten på `'ja'`.
2. En port skapad med `skapaAvsiktsport(...)` där `biljettText` deklarerar en förutsättning som i `ticketsIndexText` har status READY eller SUPERSEDED returnerar vid `await port({})` `oppnad` lika med `false`, `omvandelseKrav` lika med `'KORRIGERA_BILJETT'` och en `orsak` som innehåller det saknade biljett-ID:t utan att `prompter` anropas, medan en verifierad förutsättning med bokstavssuffix (t.ex. `TCK-063A4`) släpps fram till `prompter` och öppnar porten på `'ja'`.
3. `skapaAvsiktsport(...)` kastar ett valideringsfel direkt vid skapande om `prompter` inte är en funktion (skickat som `unknown`), och en giltig port nekar fortsatt tomt svar `''` med `oppnad` lika med `false` och `omvandelseKrav` lika med `'SAMRÅD'`.
4. `AvsiktsportOptionsSchema` validerar och bevarar de valfria fälten `biljettText`, `isMaint` och `ticketsIndexText`, samtidigt som befintliga anrop utan dessa fält fortsatt är bakåtkompatibla och öppnar porten via `skapaAvsiktsport(...)` vid `'ok'`.
