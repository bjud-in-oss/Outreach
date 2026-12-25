# TCK-080A: Webbläsarren in-memory syntax- och typkontroll (inMemoryTypeCheck.ts)

**Måldomän:** path
**Målfiler:** `src/features/path/engine/inMemoryTypeCheck.ts`
**Förutsättning:** TCK-078 (samt verifierade del 079A, 079A2 och 079B-AVSIKTSPORT).

## Avsikt & Scenariotriad (ADR-033)
- **Att följa:** Etablera en 100 % webbläsarren, hermetisk syntax- och typkontrollmotor i RAM baserad på TypeScripts Compiler API (`ts.transpileModule`, `ts.createProgram`, `ts.getPreEmitDiagnostics`) utan `node:fs` eller `node:path`.
- **Att vända om:** Avslöja påhittade kontraktsfält (TS2339) och okända externa paket (TS2307) redan i minnet, medan vilande filer utanför `targetFiles` med äkta typfel ignoreras (Strangler Fig) och godtyckliga namngivna importer från `allowedExternalModules` eller `allowedMissingModules` tillåts utan `.d.ts`-stubbar eller `declare module "*"`.
- **Att förlikas:** Modulen är ren RAM-logik utan WebSocket, window, `fs` eller `path` och lämnar övriga filer i domänen helt orörda.

## Exakta Kontrakt
- Exporterade typer:
  - `TypeCheckDiagnostic`: `{ file: string; line: number; code: number; message: string }`
  - `InMemoryTypeCheckOptions`: `{ files: Record<string, string>; targetFiles: string[]; allowedMissingModules?: string[]; allowedExternalModules?: string[] }`
  - `InMemoryTypeCheckResult`: `{ ok: boolean; errors: TypeCheckDiagnostic[] }`
- Exporterade funktioner:
  - `normalizeVirtualPath(rawPath: string): string` (ersätter backslash med `/`, bevarar inledande `/` för absoluta sökvägar, tar bort inledande `./` och löser upp `.` och `..` generiskt utan `node:path`). Verifierade facit: `'src\\features\\path\\a.ts'` -> `'src/features/path/a.ts'`, `'./a/b/c/../d/./e.ts'` -> `'a/b/d/e.ts'`, `'./a/b/c/../../d/e.ts'` -> `'a/d/e.ts'`, `'/abs/x/../y.ts'` -> `'/abs/y.ts'`.
  - `validateCodeSyntax(code: string, filePath?: string): { valid: boolean; errors: string[] }`:
    - Anropar `ts.transpileModule(code, { fileName: filePath || 'virtual.ts', reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, allowJs: true, jsx: isJsx ? ts.JsxEmit.Preserve : ts.JsxEmit.None } })` där `isJsx` är sant när `filePath` slutar på bokstaven `x`.
    - Filtrerar på `Boolean(d.file) && d.category === ts.DiagnosticCategory.Error` och formaterar varje fel som `` `Line ${line}: ${message}` `` (1-baserat radnummer).
    - Exakt trasigt testexempel för Steg 3a: `"const ok = 1;\nconst broken = ;"` -> `valid: false` och `errors[0]` innehåller `'Line 2:'`.
  - `runInMemoryTypeCheck(options: InMemoryTypeCheckOptions): InMemoryTypeCheckResult`:
    - Virtuell lib (`/__virtual_lib.d.ts`): minimal `declare global` med `Array`, `ReadonlyArray`, `Promise`, `PromiseLike`, `Record`, `Partial`, `Required`, `Readonly`, `Pick`, `Omit`, `Exclude`, `Error`, `Set`, `Map`, `String`, `Number`, `Boolean`, `Object`, `Function`, `RegExp`, `IArguments`, `TemplateStringsArray`, `Console` + `var console: Console`, `interface DateConstructor { now(): number; } var Date: DateConstructor;`. **Aldrig** `declare module "*"`.
    - `compilerOptions`: `{ target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, noEmit: true, skipLibCheck: true, strict: true }` (ingen `moduleResolution: NodeJs`).
    - Relativ modulupplösning i RAM: exakt sökväg, `.js`-till-`.ts`-fallback (`./session.js` -> `.../session.ts`), `+ '.ts'` och `+ '/index.ts'`.
    - **Inga `.d.ts`-stubbar:** Returnera `undefined` i `resolveModuleNames` för `allowedExternalModules` (default `['vitest']`) och `allowedMissingModules`, och filtrera bort `d.code === 2307` när den saknade modulen matchar `allowedExternalModules` eller (direkt eller relativt upplöst, efter borttagning av `.js`/`.ts`-ändelse på båda sidor) `allowedMissingModules`.
    - Rapporterar enbart Error-diagnostik med `Boolean(d.file)` vars normaliserade filnamn finns i `options.targetFiles`.
- Steg 3a-hygien: Importera direkt från `../features/path/engine/inMemoryTypeCheck`. Skriv `expect(res.errors).toEqual([])` **ENDAST** i positiva testfall (när `valid`/`ok` förväntas bli `true`) — **ALDRIG** i negativa feltester (TS2339/TS2307) där `res.errors` tvärtom ska innehålla felet (`expect(res.ok).toBe(false)` och kontroll på `res.errors.some(...)`). Lägg kontraktet `HostUnlockSession` i en egen virtuell fil `virtual/contracts/session.ts` och importera det med `.js`-ändelse (`../contracts/session.js`).

## Destruktiva Handlingssteg
- Ingen befintlig källkodsfil tas bort eller ändras; endast den nya målfilen skapas.

**Mekanisk Acceptans:**
1. `normalizeVirtualPath(` löser upp Windows-backslash, absolut `/`, inledande `./` och dubbla `..`-segment enligt facit i Exakta Kontrakt, och `validateCodeSyntax(` returnerar tom fel-array och valid true för giltig kod samt valid false med `Line 2:` för trasig kod på rad 2.
2. `runInMemoryTypeCheck(` returnerar tom fel-array och ok true när en virtuell målfil importerar från vitest, från ett befintligt virtuellt kontrakt via `.js`-ändelse samt två godtyckliga namngivna symboler (`alphaHelper` och `betaWidget`) från saknade lokala moduler i allowedMissingModules — samtidigt som en vilande fil utanför targetFiles innehåller ett äkta typfel utan any-cast.
3. `runInMemoryTypeCheck(` returnerar ok false och en felpost med kod 2339 i errors när målfilen läser ett påhittat fält (authenticatedAtMs) på ett importerat interface-kontrakt (HostUnlockSession med enbart token och expiresAtMs).
4. `runInMemoryTypeCheck(` returnerar ok false och en felpost med kod 2307 i errors när målfilen importerar ett okänt externt paket (nonexistent-pkg-xyz) som saknas i allowedExternalModules och allowedMissingModules.
