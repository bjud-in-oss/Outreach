# TCK-080C5-PROVNINGSPORT: Härda syntaxkontroll, ofiltrerad 0-test-spärr, fuskfria TS-koder och strikt importvägskoll i provningsport.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/provningsport.ts`
**Förutsättning:** `TCK-078` måste vara `VERIFIED` (samt del 080A1, 080A2, 080B2 och 080C3).
**Dataskyddszon:** Zon 1 (Kyrkozon standard, 0 % persondata, 100 % webbläsarren RAM-logik enligt ADR-034 och ADR-035).

## Avsikt & Scenariotriad (ADR-033)
- **Att följa:** Laga tre granskade brister i `provningsport.ts` via kirurgisk `apply_patch`: kontrollera `syntaxResult.valid`, ta bort den hårdkodade `'2339'`-texten vid typfel och extrahera enbart själva den importerade modulsökvägen i `isInvalidFailFirstOutput`.
- **Att vända om:** Behåll `inspectTestAlibis` 100 % ofiltrerad (ovillkorlig 0-test-spärr), stoppa bruten syntax inuti giltiga `it`-block, rapportera enbart faktiska TS-felkoder och stoppa externa bare-specifier-importer även när felraden slutar med `from "./src/a.ts"`.
- **Att förlikas:** Bevara `ProvningsportOptionsSchema.parse(options)`, alla publika exporter och samtliga befintliga tester intakta under 250 rader.

## Exakta Kontrakt
- **1. Äkta syntaxkontroll i `skapaProvningsport`:**
  - Ersätt trasiga `if (!validateCodeSyntax(...))` med:
    `const syntaxResult = validateCodeSyntax(options.testKod, options.testFilVag);`
    `if (!syntaxResult.valid) { return { oppnad: false, orsak: 'Syntaxfel i testkod: ' + syntaxResult.errors.join('; '), omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }; }`
- **2. Ofiltrerad AST-alibikontroll inkl. 0-test-spärr:**
  - Behåll `if (!alibiResult.godkand) { return { oppnad: false, orsak: alibiResult.felmeddelande, omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }; }` exakt utan ändring. **FÖRBJUDET:** filtrera aldrig bort `'Minsta antal testfall'` eller någon annan post i `alibiResult.violations`.
- **3. Fuskfri typfelrapportering i `skapaProvningsport`:**
  - Ta bort all hårdkodad text som `'2339'` ur felmeddelandet för `runInMemoryTypeCheck`.
  - Returnera `'Typfel i testkod: ' + checkResult.errors.map((e) => '[TS' + e.code + '] ' + e.message).join('; ')` så varje faktisk felkod (t.ex. `2322` eller `2339`) syns sanningsenligt.
- **4. Strikt extraktion av importerad modulsökväg i `isInvalidFailFirstOutput`:**
  - Matcha modulsökvägen direkt efter `Failed to resolve import` med `const importMatch = clean.match(/failed to resolve import\s+['"]([^'"]+)['"]/i);`.
  - Om `importMatch` träffar och `const specifier = importMatch[1]` inte börjar med `./`, `../` eller `/` -> returnera `true`. Kontrollera aldrig `clean.includes('./')` på hela loggraden.
- **Steg 3a-testregler (kritiska för fuskfri körning):**
  - Importera ENBART `skapaProvningsport` och `isInvalidFailFirstOutput` från `../features/path/engine/provningsport`.
  - Använd returform `{ passerade: false, exitKod: 1, felmeddelande: '...' }`, skicka `{}` direkt till `port({})`, och använd aldrig `vi.fn` eller `as any`.
  - I punkt 1: testa både (a) trasig syntax inuti ett `it`-block (`"it('trasig', () => { const broken = ; });"`) -> `orsak` innehåller `'Syntaxfel'` och `executed === false`, och (b) giltig kod utan något `it`-block (`"const a = 1;"`, utan `minTests`) -> `oppnad === false` och `executed === false` (bevisar ofiltrerad 0-test-spärr).
  - I punkt 2: skicka `"import { it } from 'vitest'; it('typ', () => { const n: number = 'abc'; });"` med `virtualFiles: {}` och `allowedMissingModules: ['vitest']` -> `orsak` innehåller `'2322'` och inte `'2339'`, `executed === false`.
  - I punkt 3: **utelämna `testKod` helt** på `portBare` och `portRel` så att endast `testExekverare`:s felutdata utvärderas (då anropas `testExekverare` i båda fallen -> `executedBare === true` med `oppnad === false`, och `executedRel === true` med `oppnad === true`).
  - Skriv ALDRIG `Transform failed` eller `SyntaxError:` någonstans i testfilen — inte heller som mockat `felmeddelande` i `testExekverare` i punkt 1a (använd där exakt `felmeddelande: 'AssertionError: rött test'`).

## Destruktiva Handlingssteg
- Den hårdkodade strängen `'2339'` och den trasiga truthy-kontrollen `!validateCodeSyntax(...)` i `provningsport.ts` tas bort. Inga filer eller publika exporter raderas.

**Mekanisk Acceptans:**
1. Äkta syntaxspärr inuti giltigt testblock och bevarad 0-test-spärr: Anropa `skapaProvningsport(options)` i två asynkrona deltester med `executed`-flagga: (a) trasig syntax inuti ett `it`-block måste stänga porten med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'`, `executed` lika med `false` och `'Syntaxfel'` i `orsak`; (b) giltig kod utan något `it`-block och utan `minTests` måste också stänga porten med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'` och `executed` lika med `false`.
2. Fuskfri TS-felkod utan hårdkodad 2339: Anropa `skapaProvningsport(options)` med `virtualFiles`, `allowedMissingModules` med `'vitest'` och giltig `testKod` i ett `it`-block som tilldelar en sträng till en `number`-variabel. Verifiera asynkront med `await` att porten stängs med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'`, `executed` lika med `false`, samt att `orsak` innehåller `'2322'` och inte innehåller `'2339'`.
3. Strikt importvägskoll med relativ `from`-sökväg: Verifiera med `isInvalidFailFirstOutput(output)` och asynkront med `await` via `skapaProvningsport(options)` utan `testKod` att `Failed to resolve import "okant-paket" from "./src/a.ts"` ger `true` och stänger porten med `ÅTGÄRDA_TESTSYNTAX` efter att `testExekverare` anropats (även när `forvantatFel` matchar `'okant-paket'`), medan `Failed to resolve import "../engine/ny" from "./src/a.ts"` ger `false` och öppnar porten när `forvantatFel` matchar `'engine/ny'`.
