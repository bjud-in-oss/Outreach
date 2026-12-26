# TCK-080C4-PROVNINGSPORT: Härda syntaxkontroll, fuskfria TS-koder och strikt importvägskoll i provningsport.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/provningsport.ts`
**Förutsättning:** `TCK-078` måste vara `VERIFIED` (samt del 080A1, 080A2, 080B2 och 080C3).
**Dataskyddszon:** Zon 1 (Kyrkozon standard, 0 % persondata, 100 % webbläsarren RAM-logik enligt ADR-034 och ADR-035).

## Avsikt & Scenariotriad (ADR-033)
- **Att följa:** Laga tre konkreta granskade brister i `provningsport.ts` via kirurgisk `apply_patch`: kontrollera `syntaxResult.valid`, ta bort den hårdkodade `'2339'`-texten vid typfel och inspektera enbart själva den importerade modulsökvägen i `isInvalidFailFirstOutput`.
- **Att vända om:** Säkerställ att bruten syntax inuti ett giltigt `it`-block stoppas redan av syntaxsteget, att ett rent `TS2322`-typfel aldrig påstår sig vara `2339` och att en extern bare-specifier-import inte smiter igenom bara för att felraden avslutas med `from "./src/a.ts"`.
- **Att förlikas:** Bevara `ProvningsportOptionsSchema.parse(options)`, ofiltrerad `inspectTestAlibis`, alla publika exporter och samtliga befintliga tester intakta under 250 rader.

## Exakta Kontrakt
- **1. Äkta syntaxkontroll i `skapaProvningsport`:**
  - Ersätt trasiga `if (!validateCodeSyntax(...))` med:
    `const syntaxResult = validateCodeSyntax(options.testKod, options.testFilVag);`
    `if (!syntaxResult.valid) { return { oppnad: false, orsak: 'Syntaxfel i testkod: ' + syntaxResult.errors.join('; '), omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX' }; }`
- **2. Fuskfri typfelrapportering i `skapaProvningsport`:**
  - Ta bort all hårdkodad text som `'2339'` ur felmeddelandet för `runInMemoryTypeCheck`.
  - Formatera samtliga fel i `checkResult.errors` med deras faktiska koder och meddelanden, t.ex. `'Typfel i testkod: ' + checkResult.errors.map((e) => '[TS' + e.code + '] ' + e.message).join('; ')`, så varje faktisk felkod (t.ex. `2322` eller `2339`) syns sanningsenligt utan påhittade koder.
- **3. Strikt extraktion av importerad modulsökväg i `isInvalidFailFirstOutput`:**
  - Matcha själva modulsökvägen direkt efter `Failed to resolve import` med `/failed to resolve import\s+['"]([^'"]+)['"]/i`.
  - Om träff finns: klassificera `specifier = importMatch[1]` som extern bare-specifier (returnera `true`) när `!specifier.startsWith('./') && !specifier.startsWith('../') && !specifier.startsWith('/')`. Kontrollera ALDRIG `clean.includes('./')` på hela loggraden, eftersom `from "./src/a.ts"` annars döljer externa paketfel.
- **Steg 3a-testregler:**
  - Importera ENBART `skapaProvningsport` och `isInvalidFailFirstOutput` från `../features/path/engine/provningsport`.
  - Använd korrekt stavad returform `{ passerade: false, exitKod: 1, felmeddelande: '...' }` i `testExekverare` (aldrig `passersade`, `vi.fn` eller `as any`).
  - I punkt 1: skicka trasig syntax inuti ett riktigt `it`-block (`"it('trasig', () => { const broken = ; });"`) så `inspectTestAlibis` inte maskerar syntaxkontrollen, och verifiera att `orsak` innehåller `'Syntaxfel'` samt att `executed` är `false`.
  - I punkt 2: skicka `"import { it } from 'vitest'; it('typ', () => { const n: number = 'abc'; });"` (utan `console.log`) med `virtualFiles: {}` och `allowedMissingModules: ['vitest']`, och verifiera att `orsak` innehåller `'2322'` och INTE innehåller `'2339'`.
  - I punkt 3 kommer `Failed to resolve import ...` från `testExekverare`:s returvärde (utan `virtualFiles`), så `testExekverare` MÅSTE anropas (assertera aldrig `executedBare === false` i punkt 3 — där blir den `true`). Skicka `{}` direkt till `port({})` utan `as any`.
- Skriv inga råa fatala Fail-First-fraser som `Transform failed` eller `SyntaxError:` i testfilen.

## Destruktiva Handlingssteg
- Den hårdkodade strängen `'2339'` och den trasiga truthy-kontrollen `!validateCodeSyntax(...)` i `provningsport.ts` tas bort. Inga filer eller publika exporter raderas.

**Mekanisk Acceptans:**
1. Äkta syntaxspärr inuti giltigt testblock: Anropa `skapaProvningsport(options)` med `testKod` som har trasig syntax inuti ett `it`-block, `forvantatFel` satt till `'AssertionError'` och en asynkron `testExekverare` med `executed`-flagga som returnerar rött `AssertionError`. Verifiera asynkront med `await` att porten stängs med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'`, `executed` lika med `false` samt `'Syntaxfel'` i `orsak`.
2. Fuskfri TS-felkod utan hårdkodad 2339: Anropa `skapaProvningsport(options)` med `virtualFiles`, `allowedMissingModules` med `'vitest'` och en giltig `testKod` i ett `it`-block som tilldelar en sträng till en `number`-variabel (utan påhittade fält eller `console`). Verifiera asynkront med `await` att porten stängs med `oppnad` lika med `false`, `omvandelseKrav` lika med `'ÅTGÄRDA_TESTSYNTAX'`, `executed` lika med `false`, samt att `orsak` innehåller `'2322'` och inte innehåller `'2339'`.
3. Strikt importvägskoll med relativ `from`-sökväg: Verifiera med `isInvalidFailFirstOutput(output)` och asynkront med `await` via `skapaProvningsport(options)` att `Failed to resolve import "okant-paket" from "./src/a.ts"` ger `true` och stänger porten med `ÅTGÄRDA_TESTSYNTAX` även när `forvantatFel` matchar `'okant-paket'`, medan `Failed to resolve import "../engine/ny" from "./src/a.ts"` ger `false` och öppnar porten när `forvantatFel` matchar `'engine/ny'`.
