# TCK-082H5B-KONSTRUKTIONSPORT: Koppla kontrollerad MODULÄR_EXPANSION och diff-scopad inspektion i Konstruktionsporten

**Måldomän:** `src/features/path/`
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/engine/konstruktionsport.ts`
**Förutsättning:** `TCK-082H5A`

## Syfte
Slutkoppla Glapp 1 i Konstruktionsporten så att kontrollerad `MODULÄR_EXPANSION` och diff-scopad brownfield-inspektion (`previousFiles`, `allowModularExpansion`, `activeDomain`) valideras via Zod-SSOT och vidarebefordras hela vägen genom AST- och RAM-typkontrollen i `skapaKonstruktionsport`.

## Defensiva Antaganden (Vad som bevaras)
- All befintlig `matris`-validering (`SKAPA_FILER`, `MODULÄR_EXPANSION`, `UPPDATERA_INDEX`) och befintlig `filterTypeCheckTargetFiles` bevaras 100 % oförändrade.
- När `allowModularExpansion`, `previousFiles` och `activeDomain` utelämnas beter sig `skapaKonstruktionsport` identiskt med tidigare (full bakåtkompatibilitet med befintliga tester).
- `KonstruktionsportOptions` härleds fortsatt med `z.infer` i `pathSchema.ts` (SSOT, inga parallella typdefinitioner).

## Destruktiva Handlingssteg
- Inga befintliga fält, funktioner eller felkoder tas bort.
- Endast anropet till `inspectConstructionFiles` och härledningen av effektiv målfilslista i `skapaKonstruktionsport` ersätts med den utökade kopplingen.

## Exakta Kontrakt

### 1. Zod-kontrakt i `pathSchema.ts` (TDZ-säkert, befintliga fält bevaras)
Utöka befintliga `KonstruktionsportOptionsSchema` med exakt dessa tre valfria fält (efter `checkUnusedLocals`):
```typescript
previousFiles: z.record(z.string(), z.string()).optional(),
allowModularExpansion: z.boolean().optional(),
activeDomain: z.string().optional(),
```
Behåll `export type KonstruktionsportOptions = z.infer<typeof KonstruktionsportOptionsSchema>;` oförändrad.

### 2. Koppling i `konstruktionsport.ts`
`export function skapaKonstruktionsport(options: KonstruktionsportOptions): Port` validerar synkront med `KonstruktionsportOptionsSchema.parse(options)` och returnerar en asynkron port `(kontext: PathContext) => Promise<PortResult>`.
- När `options.virtualFiles` finns:
  - Om `options.allowModularExpansion === true && options.previousFiles && options.targetFiles && options.targetFiles.length > 0`, bygg `effectiveTargetFiles` som unionen av `options.targetFiles` och alla filvägar i `options.virtualFiles` vars normaliserade väg (via `normalizeVirtualPath`) saknas bland normaliserade nycklar i `options.previousFiles` och inte är en testfil (`/(^|\/)__tests__\/|\.(test|spec|legacy)\.[tj]sx?$/i`). Annars är `effectiveTargetFiles = options.targetFiles`.
  - Anropa `inspectConstructionFiles(options.virtualFiles, { isMaint: options.isMaint, targetFiles: effectiveTargetFiles, allowedFiles: options.allowedFiles, previousFiles: options.previousFiles, allowModularExpansion: options.allowModularExpansion, activeDomain: options.activeDomain })`.
  - Anropa `filterTypeCheckTargetFiles(options.virtualFiles, effectiveTargetFiles)` för `runInMemoryTypeCheck`.
- Felmappning: `SCOPE_VIOLATION` -> `omvandelseKrav: 'ÅTGÄRDA_OMFÅNG'`, `LINE_LIMIT` -> `omvandelseKrav: 'MODULÄR_EXPANSION'`, övriga AST-regler (`EMPTY_CATCH`, `FORBIDDEN_IMPORT`, `FSD_BOUNDARY`, `TYPE_CHEAT`, `GLOBAL_MUTATION`) -> `omvandelseKrav: 'ÅTGÄRDA_KONSTRUKTION'`, typfel från `runInMemoryTypeCheck` -> `omvandelseKrav: 'ÅTGÄRDA_TYPFEL'` med `[TS<kod>]` i `orsak`.

### 3. Testanvisningar (100 % ren minneslogik i RAM utan WebSocket/window)
- Importera `KonstruktionsportOptionsSchema` och `skapaKonstruktionsport` direkt från respektive bladfil.
- Använd `await port({})` på returnerade portar. Vid synkront kast-test, skriv `expect(() => skapaKonstruktionsport(bad as never)).toThrow()`.
- Passera ogiltiga värden till `KonstruktionsportOptionsSchema.safeParse(bad as unknown)` (aldrig `as any` i testkoden).
- `runInMemoryTypeCheck` kör med `noLib: true`: använd enbart ren primitiv TypeScript utan globaler (aldrig `console`, `JSON`, `Error`, `Array` eller upprepade `const a = 1;`) i virtuella TS-filer som ska vara typkorrekta (t.ex. kommentarsrader via `Array.from({ length: 190 }, (_, i) => '// rad ' + i).join('\n') + '\nexport const mainVal = 1;'` och `'export const legacy = (1 as unknown) as any;\n'` för historiskt typtvång).
- I alla positiva fall (`oppnad: true`), assertera alltid `expect(res.orsak).toBeUndefined()` före `expect(res.oppnad).toBe(true)` så att eventuella portorsaker syns direkt i testloggen.
- Bygg virtuella domänvägar som rena strängar med prefixet `'src' + '/features/<domän>/engine/<fil>.ts'` (för två oberoende domäner `alpha` och `beta`) och lägg felkod (t.ex. tomt catch-block, any-cast, global tilldelning) inuti strängliteraler i `virtualFiles` och `previousFiles`.

**Mekanisk Acceptans:**
1. Zod-kontrakt och synkron validering: `KonstruktionsportOptionsSchema` godkänner och bevarar `previousFiles`, `allowModularExpansion` och `activeDomain` samt behåller bakåtkompatibilitet när de utelämnas; ogiltig typ för `allowModularExpansion` eller `previousFiles` avvisas med `success: false`, och skapaKonstruktionsport(options) kastar synkront vid ogiltig konfiguration.
2. Triangulerad positiv `MODULÄR_EXPANSION` och typkontroll av ny hjälpfil: I två oberoende domäner (`alpha` och `beta`) med radtryck över 180 rader i huvudfilen i `previousFiles`, en befintlig typfelaktig vilande granne i `previousFiles` utanför `targetFiles`, `allowModularExpansion: true`, `isMaint: false` samt `targetFiles` och `allowedFiles` satta till enbart huvudfilen, ska skapaKonstruktionsport(options) returnera `oppnad: true` när en ren och typkorrekt ny hjälpfil läggs till i samma domän, men returnera `oppnad: false` och `omvandelseKrav: 'ÅTGÄRDA_TYPFEL'` med `TS2304` i `orsak` när den nya hjälpfilen refererar en odeklarerad variabel.
3. Negativt skydd mot kringgående och oförminskade AST-grindar: skapaKonstruktionsport(options) ska returnera `oppnad: false` och `omvandelseKrav: 'ÅTGÄRDA_OMFÅNG'` med `SCOPE_VIOLATION` i `orsak` vid (a) saknat radtryck på 40 rader trots `allowModularExpansion: true`, (b) ny fil i annan domän trots radtryck och snäv `targetFiles`, samt (c) `isMaint: true` trots radtryck och `allowModularExpansion: true`; samt returnera `oppnad: false` och `omvandelseKrav: 'ÅTGÄRDA_KONSTRUKTION'` med `EMPTY_CATCH` och `TYPE_CHEAT` i `orsak` när en i övrigt tillåten ny hjälpfil vid radtryck innehåller tomt catch-block och otillåtet any-typtvång.
4. Diff-scopad brownfield-inspektion via `previousFiles`: skapaKonstruktionsport(options) ska returnera `oppnad: true` när en befintlig fil behåller historiskt any-typtvång från `previousFiles` och enbart lägger till ren kod, men returnera `oppnad: false` och `omvandelseKrav: 'ÅTGÄRDA_KONSTRUKTION'` med `TYPE_CHEAT` respektive `GLOBAL_MUTATION` i `orsak` när ett nytt any-typtvång eller en ny global tilldelning tillkommer utöver `previousFiles`.
