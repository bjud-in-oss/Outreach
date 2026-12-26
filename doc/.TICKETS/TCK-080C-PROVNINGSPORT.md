# TCK-080C-PROVNINGSPORT: Trestegs RAM-förkontroll och skärpt Fail-First i Prövningsporten

**Måldomän:** path
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/engine/provningsport.ts`
**Förutsättning:** `TCK-078` måste vara `VERIFIED` (samt del 080A1, 080A2 och 080B2).
**Dataskyddszon:** Zon 1 (Kyrkozon standard, 0 % persondata, 100 % webbläsarren RAM-logik enligt ADR-034 och ADR-035).

## Avsikt & Scenariotriad (ADR-033)
- **Att följa:** Utöka `ProvningsportOptionsSchema` bakåtkompatibelt och uppgradera `skapaProvningsport` via `apply_patch` så Prövningsporten kör trestegs förkontroll i RAM (syntax, AST-alibi och valfri in-memory typkontroll) före `testExekverare` samt härdar Fail-First-utvärderingen.
- **Att vända om:** Stoppa syntaxfel, testalibin, påhittade kontraktsfält, externa saknade bare-specifier-paket och ogiltiga krascher direkt i Prövningsporten innan ADR-019 låser testfilen — samtidigt som saknade lokala målmoduler och blandade TypeError-utfall med giltigt `AssertionError` eller `is not a function` godkänns som rött Fail-First.
- **Att förlikas:** Bevara full bakåtkompatibilitet för befintliga 3-fältsanrop och `skapaNodePathPortar`, använd enbart `z.infer` från `pathSchema.ts` som SSOT och håll båda målfilerna tydligt under 250 rader.

## Exakta Kontrakt
- **Uppdatering i `pathSchema.ts`:** Utöka `ProvningsportOptionsSchema` bakåtkompatibelt med fyra valfria fält:
  - `virtualFiles: z.record(z.string(), z.string()).optional()`
  - `allowedMissingModules: z.array(z.string()).optional()`
  - `minTests: z.number().int().min(1).optional()`
  - `requiredCalls: z.array(z.string()).optional()`
- **Validering och hjälpfunktioner i `provningsport.ts` (0 Node-importer, re-exportera aldrig `knackaPaPorten`):**
  - Importera `validateCodeSyntax` och `runInMemoryTypeCheck` från `./inMemoryTypeCheck` samt `inspectTestAlibis` från `./alibiInspector`.
  - `skapaProvningsport(options: ProvningsportOptions): Port` anropar `ProvningsportOptionsSchema.parse(options)` synkront vid skapande.
  - `export function extractCompactErrorSignature(log: string, maxLines?: number): string` (default `maxLines = 15`): tar bort ANSI-sekvenser, filtrerar ut felrader (`Error`, `FAIL`, `Transform failed`, `SyntaxError`, `TypeError`, `ReferenceError`, `AssertionError`, `Cannot find package`, `Failed to resolve import`, `error TS`, `Expected:`, `Received:`) och returnerar högst `maxLines` rader (fallback till de första `maxLines` icke-tomma raderna om ingen signaturrad matchar).
  - `export function isInvalidFailFirstOutput(output: string): boolean`: tar bort ANSI-sekvenser och returnerar `true` för `Transform failed`, `SyntaxError:`, `ReferenceError:`, `Cannot find package`, samt `Failed to resolve import "..."` eller `'...'` när modulsökvägen är en extern bare-specifier (inte börjar med `./`, `../` eller `/`). Saknade lokala relativa moduler (t.ex. `../features/path/engine/ny`) är giltiga (`false`). Om `AssertionError:` eller `TypeError: ... is not a function` förekommer (utan de fatala felen ovan) returneras `false` även om en annan `TypeError:` förekommer i samma logg; fristående `TypeError:` utan dessa returnerar `true`.
- **Exekveringsordning i den asynkrona portfunktion som `skapaProvningsport` returnerar:**
  1. Om `options.testKod` finns: kör `validateCodeSyntax(options.testKod, options.testFilVag)`. Vid fel -> returnera `{ oppnad: false, orsak: ..., omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }` utan att anropa `testExekverare`.
  2. Om `options.testKod` finns: kör `inspectTestAlibis(options.testKod, { filePath: options.testFilVag, minTests: options.minTests, requiredCalls: options.requiredCalls })`. Vid `!godkand` -> returnera `{ oppnad: false, orsak: alibiResult.felmeddelande, omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }` utan att anropa `testExekverare`.
  3. Om både `options.testKod` och `options.virtualFiles` finns: kör `runInMemoryTypeCheck({ ...options.virtualFiles, [options.testFilVag]: options.testKod }, { targetFiles: [options.testFilVag], allowedMissingModules: options.allowedMissingModules })`. Vid `!valid` -> returnera `{ oppnad: false, orsak: 'Typfel i testkod: ...' (med TS-kod och meddelande), omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }` utan att anropa `testExekverare`.
  4. Anropa `await options.testExekverare(options.testFilVag)`. Om `passerade === true` -> `{ oppnad: false, orsak: ..., omvandelseKrav: 'KRÄV_RÖTT_TEST' }`.
  5. Om `isInvalidFailFirstOutput(felmeddelande)` är `true` -> `{ oppnad: false, orsak: 'Ogiltigt Fail-First-fel: ' + extractCompactErrorSignature(felmeddelande), omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }`.
  6. Om `felmeddelande` (skiftlägesokänsligt) innehåller `options.forvantatFel` -> `{ oppnad: true }`; annars `{ oppnad: false, orsak: ... med extractCompactErrorSignature(felmeddelande) ..., omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }`.
- **Steg 3a-testregler (kritiska för grön Fail-First):**
  - Importera ENBART `skapaProvningsport`, `isInvalidFailFirstOutput` och `extractCompactErrorSignature` från `../features/path/engine/provningsport` samt `ProvningsportOptionsSchema` från `../features/path/contracts/pathSchema`. Importera ALDRIG `validateCodeSyntax`, `inspectTestAlibis` eller `runInMemoryTypeCheck` direkt i testfilen.
  - För bruten syntax i punkt 1, använd faktiskt ogiltig syntax som `'const broken = ;'` (aldrig en syntaktiskt giltig tilldelning som `'const x: number = "a"'`).
  - Spåra alltid `let executed = false` i `testExekverare` för att bevisa att `testExekverare` inte anropas när förkontrollen stoppar.
  - Skriv ALDRIG de bokstavliga fraserna `Transform failed`, `SyntaxError:`, `ReferenceError:` eller `Cannot find package` som raw-strängar i testfilen (Vitests code-frame runt rött Fail-First triggar annars falsklarm); testa punkt 4 med en 30-radig ANSI-logg innehållande `FAIL` / `Error: Ovantat byggfel` och stacktrace-rader.
  - Använd rena asynkrona lambdafunktioner (aldrig `vi.fn` eller `as any`). I `virtualFiles`-teststrängar: inkludera `import { it, expect } from 'vitest';`, omslut koden i ett `it`-block och ange `'vitest'` i `allowedMissingModules`.

## Destruktiva Handlingssteg
- Ingen befintlig export eller fil raderas. Befintlig bakåtkompatibilitet i `ProvningsportOptionsSchema` och `skapaProvningsport` bevaras helt.

**Mekanisk Acceptans:**
1. Schemavalidering och syntax-/alibi-spärr före testkörning: Verifiera att `skapaProvningsport(options)` kastar valideringsfel när `testExekverare` inte är en funktion (passerat via `unknown` typat mot funktionens parameter utan `as any`) och att `ProvningsportOptionsSchema` avvisar samma ogiltiga objekt. Verifiera sedan asynkront med `await` och en `executed`-flagga i `testExekverare` att bruten TypeScript-syntax (`'const broken = ;'`) i `testKod` och ett AST-alibibrott (t.ex. otillåtet `as any` eller 0 testfall mot `minTests`) båda stänger porten med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'` och `executed` lika med `false`.
2. In-memory typkontroll före ADR-019-låsning: Skapa en port via `skapaProvningsport(options)` med `virtualFiles` innehållande ett kontrakt `HostSession` (`phone: string`, `expiresAtMs: number`) och `allowedMissingModules` med `'vitest'`. Verifiera asynkront med `await` att `testKod` som läser ett påhittat fält `authenticatedAtMs` på `HostSession` stänger porten med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'`, `executed` lika med `false` och TS-kod `2339` i `orsak`, medan giltig `testKod` med `HostSession` går vidare till `testExekverare` och öppnar porten vid rött `AssertionError`.
3. Skärpt Fail-First för externa paket och blandade TypeError: Verifiera med `isInvalidFailFirstOutput(output)` och asynkront via `skapaProvningsport(options)` att (a) `Failed to resolve import "okant-externt-paket"` ger `true` och stänger porten, (b) `Failed to resolve import "../features/path/engine/ny"` ger `false` och öppnar porten när `forvantatFel` matchar samma lokala importmeddelande, (c) fristående `TypeError: Cannot read properties of undefined` ger `true` och stänger porten, och (d) blandad utdata med `TypeError: runStep is not a function` tillsammans med annan `TypeError` ger `false` och öppnar porten.
4. Kompakt felsignatur vid oväntat Fail-First-avslag: Verifiera att `extractCompactErrorSignature(log)` strippar ANSI-sekvenser och behåller högst 15 felrader ur en 30-radig brustung logg med `FAIL` och `Error: Ovantat byggfel` följt av stacktrace-rader, samt att en port skapad med `skapaProvningsport(options)` när `testExekverare` returnerar den långa oväntade loggen (mot `forvantatFel: 'AssertionError'`) stänger porten med `ÅTGÄRDA_TESTSYNTAX` och inkluderar felraden i `orsak` utan hela stacktracen.
