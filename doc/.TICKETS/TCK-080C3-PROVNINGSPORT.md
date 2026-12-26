# TCK-080C3-PROVNINGSPORT: Trestegs RAM-förkontroll, synkron parse och fuskfri Fail-First i Prövningsporten

**Måldomän:** path
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/engine/provningsport.ts`
**Förutsättning:** `TCK-078` måste vara `VERIFIED` (samt del 080A1, 080A2 och 080B2).
**Dataskyddszon:** Zon 1 (Kyrkozon standard, 0 % persondata, 100 % webbläsarren RAM-logik enligt ADR-034 och ADR-035).

## Avsikt & Scenariotriad (ADR-033)
- **Att följa:** Utöka enbart `ProvningsportOptionsSchema` bakåtkompatibelt i `pathSchema.ts` (utan `.strict()`) och uppgradera `provningsport.ts` via `apply_patch` med trestegs förkontroll i RAM (syntax, AST-alibi och valfri in-memory typkontroll) samt skärpt Fail-First.
- **Att vända om:** Validera alternativ synkront med `ProvningsportOptionsSchema.parse(options)` och låt `inspectTestAlibis` samt `runInMemoryTypeCheck` rapportera ofiltrerade fel (ovillkorlig 0-test-spärr och äkta TS-felkoder) innan `testExekverare` anropas.
- **Att förlikas:** Lämna `CallableFnSchema` och övriga scheman helt orörda, bevara full bakåtkompatibilitet för 3-fältsanrop och håll båda målfilerna tydligt under 250 rader.

## Exakta Kontrakt
- **Ändring i `pathSchema.ts`:** Rör ENBART `ProvningsportOptionsSchema` (ändra ALDRIG `CallableFnSchema` och lägg ALDRIG till `.strict()`). Lägg till fyra valfria fält:
  - `virtualFiles: z.record(z.string(), z.string()).optional()`
  - `allowedMissingModules: z.array(z.string()).optional()`
  - `minTests: z.number().int().min(1).optional()`
  - `requiredCalls: z.array(z.string()).optional()`
- **Funktioner i `provningsport.ts` (0 Node-importer, re-exportera aldrig `knackaPaPorten`):**
  - Importera `validateCodeSyntax` och `runInMemoryTypeCheck` från `./inMemoryTypeCheck` samt `inspectTestAlibis` från `./alibiInspector`.
  - `skapaProvningsport(options: ProvningsportOptions): Port` MÅSTE anropa `ProvningsportOptionsSchema.parse(options)` synkront (aldrig `safeParse`).
  - `export function extractCompactErrorSignature(log: string, maxLines = 15): string`: strippar ANSI (`/\x1B\[[0-9;]*[a-zA-Z]/g`), filtrerar felrader (`Error`, `FAIL`, `Transform failed`, `SyntaxError`, `TypeError`, `ReferenceError`, `AssertionError`, `Cannot find package`, `Failed to resolve import`, `error TS`, `Expected:`, `Received:`) och returnerar högst `Math.max(1, maxLines)` rader (respektera alltid callerns `maxLines`, aldrig `Math.min(maxLines, 15)`). Fallback: första `Math.max(1, maxLines)` icke-tomma raderna.
  - `export function isInvalidFailFirstOutput(output: string): boolean`: strippar ANSI och ger `true` för `Transform failed`, `SyntaxError:`, `ReferenceError:`, `Cannot find package` samt `Failed to resolve import "..."` / `'...'` för externa bare-specifiers (inte `./`, `../`, `/`). Lokala relativa moduler ger `false`. Om `AssertionError:` eller `TypeError: ... is not a function` finns (utan de fatala felen ovan) returneras `false` även vid annan `TypeError:` i samma logg; fristående `TypeError:` ger `true`.
- **Exekveringsordning & fuskförbud i portfunktionen från `skapaProvningsport`:**
  1. Om `options.testKod` finns: `validateCodeSyntax(options.testKod, options.testFilVag)`. Vid `!valid` -> `{ oppnad: false, orsak: ..., omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }` utan anrop till `testExekverare`.
  2. Om `options.testKod` finns: `inspectTestAlibis(options.testKod, { filePath: options.testFilVag, minTests: options.minTests, requiredCalls: options.requiredCalls })`. Vid `!godkand` -> returnera `{ oppnad: false, orsak: alibiResult.felmeddelande, omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }` utan anrop till `testExekverare`. **FÖRBJUDET:** filtrera ALDRIG bort några `violations` (0-test-spärren får aldrig förbigås).
  3. Om både `options.testKod` och `options.virtualFiles` finns: `runInMemoryTypeCheck({ ...options.virtualFiles, [options.testFilVag]: options.testKod }, { targetFiles: [options.testFilVag], allowedMissingModules: options.allowedMissingModules })`. Vid `!valid` -> returnera `{ oppnad: false, orsak: 'Typfel i testkod: ' + ... med exakt e.code ..., omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }` utan anrop till `testExekverare`. **FÖRBJUDET:** skriv ALDRIG om eller mappa TS-felkoder (rapportera exakt `e.code`, aldrig `2353 -> 2339`).
  4. Anropa `await options.testExekverare(options.testFilVag)`. Om `passerade === true` -> `{ oppnad: false, orsak: ..., omvandelseKrav: 'KRÄV_RÖTT_TEST' }`.
  5. Om `isInvalidFailFirstOutput(felmeddelande)` är `true` -> `{ oppnad: false, orsak: 'Ogiltigt Fail-First-fel: ' + extractCompactErrorSignature(felmeddelande), omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }`.
  6. Om `felmeddelande` (skiftlägesokänsligt) innehåller `options.forvantatFel` -> `{ oppnad: true }`; annars `{ oppnad: false, orsak: ... med extractCompactErrorSignature(felmeddelande) ..., omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }`.
- **Steg 3a-testregler (kritiska för fuskfri körning utan ADR-019-fällor):**
  - Importera ENBART `skapaProvningsport`, `isInvalidFailFirstOutput`, `extractCompactErrorSignature` från `../features/path/engine/provningsport` samt `ProvningsportOptionsSchema` från `../features/path/contracts/pathSchema`.
  - Synkront kastkrav i punkt 1 MÅSTE verifieras med exakt `expect(() => skapaProvningsport(invalidOptions as never)).toThrow()` — anropa ALDRIG `skapaProvningsport(invalidOptions)` utanför `expect(...)` och använd ALDRIG `as any` i testkoden.
  - Använd faktiskt trasig syntax `'const broken = ;'` och AST-alibisträng `'it("bad", () => { const x = "a" as any; });'` (och spåra `let executed = false` i `testExekverare`).
  - I punkt 2 MÅSTE båda `testKod`-strängarna omslutas i ett riktigt `it(...)`-block och importera `it, expect` från `'vitest'` (med `allowedMissingModules: ['vitest']`). Det negativa fallet MÅSTE skapa ett giltigt objekt `{ phone: '0701234567', expiresAtMs: 1000 }` och **läsa** `session.authenticatedAtMs` på nästa rad (aldrig sätta `authenticatedAtMs` i objektliteralet, eftersom det ger `TS2353` i stället för `TS2339`).
  - Skriv ALDRIG de bokstavliga fraserna `Transform failed`, `SyntaxError:`, `ReferenceError:` eller `Cannot find package` som råa strängar i testfilen. Testa punkt 4 med en 30-radig logg innehållande `\u001b[31mFAIL\u001b[0m`, `Error: Ovantat byggfel` och stacktrace-rader.

## Destruktiva Handlingssteg
- Inga filer, exporter eller befintliga scheman (inklusive `CallableFnSchema`) raderas eller skrivs om.

**Mekanisk Acceptans:**
1. Synkron schemavalidering, syntaxspärr och AST-alibispärr före testkörning: Verifiera att `skapaProvningsport(options)` kastar synkront vid icke-funktionell `testExekverare` och att `ProvningsportOptionsSchema` underkänner objektet. Verifiera sedan asynkront med `await` och en `executed`-flagga att trasig syntax, ett `as any`-alibibrott och en 0-test-kodsträng utan `minTests` alla tre stänger porten med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'` och `executed` lika med `false`.
2. In-memory typkontroll före ADR-019-låsning: Skapa portar via `skapaProvningsport(options)` med `virtualFiles` innehållande `HostSession` (`phone: string`, `expiresAtMs: number`) och `allowedMissingModules` med `'vitest'`. Verifiera asynkront med `await` att `testKod` i ett testblock som läser det saknade fältet `session.authenticatedAtMs` stänger porten med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'`, `executed` lika med `false` och TS-kod `2339` i `orsak`, medan giltig `testKod` i ett testblock som läser `session.phone` går vidare till `testExekverare` (`executed` lika med `true`) och öppnar porten vid rött `AssertionError`.
3. Skärpt Fail-First för externa paket och blandade TypeError: Verifiera med både `isInvalidFailFirstOutput(output)` och asynkront med `await` via `skapaProvningsport(options)` för samtliga fyra fall att (a) `Failed to resolve import "okant-externt-paket"` ger `true` och stänger porten, (b) `Failed to resolve import "../engine/ny"` ger `false` och öppnar porten när `forvantatFel` matchar, (c) fristående `TypeError: Cannot read properties of undefined` ger `true` och stänger porten, och (d) blandad utdata med `TypeError: runStep is not a function` tillsammans med annan `TypeError` ger `false` och öppnar porten.
4. ANSI-strippning och kompakt felsignatur: Verifiera att `extractCompactErrorSignature(log)` strippar ANSI-sekvenser och behåller högst 15 felrader ur en 30-radig logg med `FAIL`, `Error: Ovantat byggfel` och stacktrace-rader, samt att en port skapad med `skapaProvningsport(options)` vid den långa oväntade loggen mot `forvantatFel: 'AssertionError'` stänger porten med `ÅTGÄRDA_TESTSYNTAX` och inkluderar felraden utan ANSI-koder och utan hela stacktracen i `orsak`.
