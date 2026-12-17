# TCK-MAINT-084: Dubbel syntaxspärr för TS/JS före skrivning (fas2Tooling.ts) och i Gate 3a (ts.js) med Factory TDD-test (ADR-035)

**Måldomän:** scripts
**Målfiler:** `scripts/lib/gate3aSyntaxGuard.js`, `scripts/drivers/ts.js`, `scripts/lib/fas2Tooling.ts`, `scripts/__tests__/gate3aSyntaxGuard.test.ts`
**Mekanisk Acceptans:**
1. Ny modul `scripts/lib/gate3aSyntaxGuard.js` (ren ESM-JavaScript utan TypeScript-typannoteringar, under 65 rader, skapas med `save_code`):
   - Importerar `ts` från `'typescript'`.
   - Exporterar `validateTestFileSyntax(code, filePath = 'transient.test.ts')` som anropar `ts.transpileModule` med toppnivåfälten `fileName: filePath`, `reportDiagnostics: true` och `compilerOptions` som **endast** innehåller `target: ts.ScriptTarget.ES2022`, `module: ts.ModuleKind.ESNext`, `allowJs: true` samt `jsx: isJsx ? ts.JsxEmit.ReactJSX : ts.JsxEmit.None` (sätt **aldrig** `noEmit`, `noResolve` eller `allowImportingTsExtensions` i `compilerOptions`, eftersom `ts.transpileModule` avvisar dem med TS5053).
   - Filtrerar `result.diagnostics || []` på **`Boolean(d.file) && d.category === ts.DiagnosticCategory.Error`** så att enbart verkliga syntaxfel i både `.ts`/`.tsx` och `.js`/`.jsx` fångas.
   - Formaterar varje fel med 1-baserat radnummer via `d.file.getLineAndCharacterOfPosition(d.start || 0)` och `ts.flattenDiagnosticMessageText(d.messageText, ' ')`, samt returnerar `{ valid: errors.length === 0, errors }`.
2. Befintlig drivrutin `scripts/drivers/ts.js` (strikt under 250 rader, ändras via `apply_patch`):
   - Importerar `validateTestFileSyntax` från `'../lib/gate3aSyntaxGuard.js'`.
   - I `--check-alibi`-flödet, direkt efter att testfilen lästs in och före AST-analysen: kör `const syntaxResult = validateTestFileSyntax(content, targetFile);`. Vid `!syntaxResult.valid` körs exakt ett `console.error`-anrop (`console.error('❌ GATE 3a BROTT (SYNTAXFEL): ' + syntaxResult.errors.join(' | '));` — avsluta satser med semikolon `;`) följt av `process.exit(1);`.
3. Befintlig verktygsmodul `scripts/lib/fas2Tooling.ts` (strikt under 250 rader, ändras via `apply_patch`):
   - Importerar `validateTestFileSyntax` från `'./gate3aSyntaxGuard.js'`.
   - Ersätter de två befintliga `ts.transpileModule`-kontrollerna i både `save_code` och `apply_patch` med `const syntaxCheck = validateTestFileSyntax(codeToCheck, rel);` före `fs.writeFileSync` när `rel` slutar på `.ts`, `.tsx`, `.js` eller `.jsx`, och kastar `new Error(syntaxCheck.errors.join('; '))` om `!syntaxCheck.valid`.
4. Ny fokuserad testfil `scripts/__tests__/gate3aSyntaxGuard.test.ts` (under 115 rader, skapas med `save_code` enligt Factory TDD / ADR-035):
   - Negativt enhetstest i minnet för `.test.ts` och `.js`: verifierar att `validateTestFileSyntax` ger `valid === false` både för obalanserad `});` i `'broken.test.ts'` och för kolon-syntaxfel `console.error('x'):` i `'broken.js'`.
   - Positivt kontrolltest i minnet för `.test.ts` och `.js`: verifierar med `expect(result.errors).toEqual([])` och `expect(result.valid).toBe(true)` att både giltig TypeScript-testkod (med `as const` och import från `../features/framtida_doman`) och giltig ESM-JavaScript (`'valid.js'`) godkänns.
   - Negativt CLI-test: skriver en syntaktiskt trasig `.test.ts`-fil i `os.tmpdir()` (städas i `finally`), kör `scripts/drivers/ts.js --check-alibi --file ...` via `execFileSync` och verifierar icke-noll slutstatus samt att felutskriften innehåller `GATE 3a BROTT (SYNTAXFEL)`.
5. Skriptens TypeScript-kontroll och `pnpm verify` passerar med exit 0, och trepunktsbesiktningen i Fas 3 godkänns manuellt (`j`).

## Destruktiva Handlingssteg
- Tar bort de två blinda `ts.transpileModule`-blocken med felplacerad `reportDiagnostics` ur `scripts/lib/fas2Tooling.ts` och ersätter dem med `validateTestFileSyntax`. Inga filer på disk raderas.

## Scenariotriad (ADR-033)
- **Scenario: ATT FÖLJA (Giltig TS- och JS-kod passerar obehindrat)**
  Givet syntaktiskt giltig TypeScript-kod med framtida domänimport samt giltig ESM-JavaScript,
  När `save_code`, `apply_patch` och Gate 3a validerar koden,
  Så ger `validateTestFileSyntax` `errors: []` och `valid: true` utan falska kompilatorflaggsfel.
- **Scenario: ATT VÄNDA OM (Trasig TS- och JS-syntax stoppas före diskskrivning och före ADR-019-lås)**
  Givet att en `save_code` eller `apply_patch` på en `.ts`- eller `.js`-fil innehåller obalanserade `});` eller ett felplacerat kolon efter funktionsanrop,
  När verktyget eller Gate 3a anropas,
  Så avvisas koden omedelbart med radnummer innan någon trasig fil skrivs till disk eller når Fail-First.
- **Scenario: ATT FÖRLIKAS (Modulär radhygien och orört produktterritorium)**
  Givet 2 befintliga och 2 nya filer under `scripts/`,
  När `pnpm verify` körs och besiktningen når Fas 3,
  Så hålls alla filer under 250 rader och noll filer under `src/` har ändrats.

## Misstagsäkring & Systemiska Invarianter
- **Exakta `compilerOptions` i `transpileModule`:** Använd enbart `target`, `module`, `allowJs: true` och `jsx` — sätt aldrig `noEmit`, `noResolve` eller `allowImportingTsExtensions`, och kräv alltid `Boolean(d.file)` vid filtrering av `result.diagnostics`.
- **Ren JavaScript i `.js`-filer:** Inga TypeScript-typannoteringar i `gate3aSyntaxGuard.js` eller `ts.js`, och avsluta satser med semikolon `;` (aldrig kolon `:`).
- **Tvåfilsspärr:** Exakt 2 befintliga filer (`apply_patch`) och 2 nya filer (`save_code`).
