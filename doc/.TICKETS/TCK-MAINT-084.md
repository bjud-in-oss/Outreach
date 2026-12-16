# TCK-MAINT-084: Syntaxspärr i Gate 3a (--check-alibi) med negativt Factory TDD-test (ADR-035)

**Måldomän:** scripts
**Målfiler:** `scripts/lib/gate3aSyntaxGuard.js`, `scripts/drivers/ts.js`, `scripts/__tests__/gate3aSyntaxGuard.test.ts`
**Mekanisk Acceptans:**
1. Ny modul `scripts/lib/gate3aSyntaxGuard.js` (ren ESM-JavaScript som körs direkt av Node utan TypeScript-typannoteringar, under 65 rader, skapas med `save_code`):
   - Importerar `ts` från `'typescript'`.
   - Exporterar `validateTestFileSyntax(code, filePath = 'transient.test.ts')` som anropar `ts.transpileModule` med `fileName: filePath`, `reportDiagnostics: true` och `compilerOptions` satta till `target: ts.ScriptTarget.ES2022`, `module: ts.ModuleKind.ESNext` samt `jsx: ts.JsxEmit.ReactJSX` när `filePath` slutar på `.tsx` eller `.jsx`.
   - Filtrerar `result.diagnostics` på `d.category === ts.DiagnosticCategory.Error`, formaterar varje syntaxfel med 1-baserat radnummer (via `d.file.getLineAndCharacterOfPosition(d.start)` när tillgängligt) och `ts.flattenDiagnosticMessageText(d.messageText, ' ')`, samt returnerar `{ valid: errors.length === 0, errors }`.
2. Befintlig drivrutin `scripts/drivers/ts.js` (strikt under 250 rader, ändras via `apply_patch`):
   - Importerar `validateTestFileSyntax` från `'../lib/gate3aSyntaxGuard.js'`.
   - I `--check-alibi`-flödet, direkt efter att testfilen har lästs in från disk och före AST-analysen: kör `const syntaxResult = validateTestFileSyntax(content, filePath)`. Om `!syntaxResult.valid` loggas `❌ GATE 3a BROTT (SYNTAXFEL)` tillsammans med samtliga poster i `syntaxResult.errors` till `console.error` och processen avslutas omedelbart med `process.exit(1)`.
3. Ny fokuserad testfil `scripts/__tests__/gate3aSyntaxGuard.test.ts` (under 100 rader, skapas med `save_code` enligt Factory TDD / ADR-035):
   - Negativt enhetstest i minnet: bevisar att `validateTestFileSyntax` returnerar `valid === false` och minst ett felmeddelande när en teststräng har obalanserad `});` och lösa `expect`-rader utanför `it`-blocket.
   - Negativt CLI-test: skapar en syntaktiskt trasig `.test.ts`-fil i en temporär katalog under `os.tmpdir()` (som städas bort i `finally`), kör `--check-alibi` via `execFileSync` med `'node'` och bevisar att anropet kastar med icke-noll slutstatus och feltexten `GATE 3a BROTT`.
   - Positivt kontrolltest: bevisar att `validateTestFileSyntax` returnerar `{ valid: true, errors: [] }` för giltig TypeScript-testkod med typannoteringar, `as const` och importer från en ännu icke-skapad domän.
4. Skriptens TypeScript-kontroll och `pnpm verify` passerar med exit 0, och trepunktsbesiktningen i Fas 3 godkänns manuellt (`j`).

## Destruktiva Handlingssteg
- Stänger luckan där `ts.createSourceFile` i Gate 3a tyst tolererade trasig syntax och släppte fram obalanserade testfiler till Fail-First och `ADR-019`-låset. Inga befintliga filer raderas.

## Scenariotriad (ADR-033)
- **Scenario: ATT FÖLJA (Giltiga Fail-First-tester släpps igenom utan falsklarm)**
  Givet ett syntaktiskt giltigt transient TypeScript-test som importerar symboler och typer från en ännu icke-skapad måldomän,
  När Gate 3a kör `--check-alibi`,
  Så passerar `validateTestFileSyntax` med `valid: true` så att ordinarie alibikontroll och Fail-First kan köras normalt.
- **Scenario: ATT VÄNDA OM (Trasig testsyntax stoppas direkt i Gate 3a före ADR-019-låsning)**
  Givet att en testpatch lämnat obalanserade klamrar eller `});` utanför ett `it`-block,
  När Gate 3a granskar testfilen,
  Så avvisas filen omedelbart med `exit 1` och radspecifikt syntaxfel medan testverktygen fortfarande är upplåsta.
- **Scenario: ATT FÖRLIKAS (Modulär radhygien och orört produktterritorium)**
  Givet att syntaxkontrollen bryts ut till en egen liten hjälparmodul med egen negativ testfil,
  När `pnpm verify` körs och besiktningen når Fas 3,
  Så hålls alla skriptfiler under 250 rader och noll filer under `src/` har berörts.

## Misstagsäkring & Systemiska Invarianter
- **Ren JavaScript i `.js`-filer:** Skriv inga TypeScript-typer (`: string`, `: boolean`, `interface`) i `.js`-moduler eftersom Node exekverar dem direkt.
- **Säkra teststrängar:** Använd vanliga enkla citattecken med `\n` (inte nästlade template literals) för kodsträngar i testfilen och skriv inga tomma `catch`-block.
- **Tvåfilsspärr:** Endast 1 befintlig målfil (ändras med `apply_patch`) och 2 nya filer (skapas med `save_code`).
