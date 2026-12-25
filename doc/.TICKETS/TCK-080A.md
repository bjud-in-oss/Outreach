# TCK-080A: Webbläsarren in-memory syntax- och typkontroll (inMemoryTypeCheck.ts)

**Måldomän:** path
**Målfiler:** `src/features/path/engine/inMemoryTypeCheck.ts`
**Förutsättning:** TCK-078 (samt verifierade del 079A, 079A2 och 079B-AVSIKTSPORT).

## Avsikt & Scenariotriad (ADR-033)
- **Att följa:** Etablera en 100 % webbläsarren, hermetisk syntax- och typkontrollmotor i RAM baserad på TypeScripts Compiler API (`ts.transpileModule`, `ts.createProgram`, `ts.getPreEmitDiagnostics`) utan `node:fs` eller `node:path`.
- **Att vända om:** Avslöja påhittade kontraktsfält (TS2339) och okända externa paket (TS2307) redan i minnet, medan vilande filer utanför `targetFiles` ignoreras (Strangler Fig) och saknade nya lokala målmoduler i `allowedMissingModules` samt `allowedExternalModules` släpps igenom utan TS2305-kollisioner.
- **Att förlikas:** Modulen är ren RAM-logik utan WebSocket, window, `fs` eller `path` och lämnar övriga filer i domänen helt orörda.

## Exakta Kontrakt
- Exporterade typer:
  - `TypeCheckDiagnostic`: `{ file: string; line: number; code: number; message: string }`
  - `InMemoryTypeCheckOptions`: `{ files: Record<string, string>; targetFiles: string[]; allowedMissingModules?: string[]; allowedExternalModules?: string[] }`
  - `InMemoryTypeCheckResult`: `{ ok: boolean; errors: TypeCheckDiagnostic[] }`
- Exporterade funktioner:
  - `normalizeVirtualPath(rawPath: string): string` (ersätter backslash med `/`, tar bort inledande `./` och löser upp `.` och `..` i ren JS utan `node:path`).
  - `validateCodeSyntax(code: string, filePath?: string): { valid: boolean; errors: string[] }`:
    - Anropar `ts.transpileModule(code, { fileName: filePath || 'virtual.ts', reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, allowJs: true, jsx: isJsx ? ts.JsxEmit.Preserve : ts.JsxEmit.None } })` där `isJsx` är sant om `filePath` slutar på `x`.
    - Filtrerar strikt på `Boolean(d.file) && d.category === ts.DiagnosticCategory.Error` så globala options-diagnostiker aldrig ger falska syntaxfel.
  - `runInMemoryTypeCheck(options: InMemoryTypeCheckOptions): InMemoryTypeCheckResult`:
    - Bygger en in-memory `ts.CompilerHost` över normaliserade `options.files` samt en minimal virtuell lib (`/__virtual_lib.d.ts` med `Array`, `ReadonlyArray`, `Promise`, `PromiseLike`, `Record`, `Partial`, `Required`, `Readonly`, `Pick`, `Omit`, `Exclude`, `Error`, `Set`, `Map`, `String`, `Number`, `Boolean`, `Object`, `Function`, `RegExp`, `IArguments`, `TemplateStringsArray` samt `interface Console { log(...args: unknown[]): void; warn(...args: unknown[]): void; error(...args: unknown[]): void; }` och `declare var console: Console;`).
    - Använder `target: ts.ScriptTarget.ES2022`, `module: ts.ModuleKind.ESNext`, `noEmit: true`, `skipLibCheck: true`, `strict: true` (ingen `moduleResolution: NodeJs`).
    - Stöder relativ modulupplösning (`.ts`, `.js`-till-`.ts`-fallback och `/index.ts`) i RAM.
    - **Viktigt mot TS2305:** Skapa INTE tomma `.d.ts`-stubbar (`export {};`) för `allowedExternalModules` (default `['vitest']`) eller `allowedMissingModules`. Returnera `undefined` i `resolveModuleNames` för dem så namngivna importer får typen `any`, och undertryck i stället diagnostik med `diag.code === 2307` när den saknade modulspekifieraren (t.ex. utläst ur `Cannot find module '...'`) matchar `allowedExternalModules` eller (upplöst relativt filens katalog) `allowedMissingModules` (med eller utan `.ts`-ändelse).
    - Rapporterar enbart Error-diagnostik med `Boolean(diag.file)` som tillhör normaliserade filer i `options.targetFiles`.
- Steg 3a-hygien: Importera direkt från bladfilen `../features/path/engine/inMemoryTypeCheck`. Assertera alltid `expect(result.errors).toEqual([])` FÖRE `expect(result.valid).toBe(true)` eller `expect(result.ok).toBe(true)` så eventuella diagnostikfel syns direkt i testloggen. Undvik sträng-assertions mot rå kodtext med export/import i `toContain`.

## Destruktiva Handlingssteg
- Ingen befintlig källkodsfil tas bort eller ändras; endast den nya målfilen skapas.

**Mekanisk Acceptans:**
1. `normalizeVirtualPath(` normaliserar Windows-backslash, inledande `./` samt relativa `.` och `..`-segment utan filsystemsmoduler, och `validateCodeSyntax(` returnerar tom fel-array och valid true för giltig TypeScript-kod samt valid false med radnumrerat fel för trasig syntax med saknad klammerparentes.
2. `runInMemoryTypeCheck(` returnerar tom fel-array och ok true när en virtuell testfil importerar namngivna symboler från vitest, från ett befintligt virtuellt kontrakt med korrekta fält samt från en ny ännu oskapad lokal modul i allowedMissingModules — även när en vilande fil utanför targetFiles har ett typfel.
3. `runInMemoryTypeCheck(` returnerar ok false med diagnostikkod 2339 när målfilen läser ett påhittat fält (authenticatedAtMs) på ett importerat interface-kontrakt (HostUnlockSession med enbart token och expiresAtMs).
4. `runInMemoryTypeCheck(` returnerar ok false med diagnostikkod 2307 när målfilen importerar ett okänt externt paket (nonexistent-pkg-xyz) som saknas i allowedExternalModules och allowedMissingModules.
