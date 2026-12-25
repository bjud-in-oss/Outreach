# TCK-080B: Webbläsarren AST-uppgradering av alibiInspector.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/alibiInspector.ts`
**Förutsättning:** `TCK-078` måste vara `VERIFIED` (samt del 080A1 och 080A2).
**Dataskyddszon:** Zon 1 (Kyrkozon standard, 0 % persondata, 100 % webbläsarren RAM-logik enligt ADR-034 och ADR-035).

## Avsikt & Scenariotriad (ADR-033)
- **Att följa:** Ersätt regex- och `.includes()`-matchningen i `alibiInspector.ts` med TypeScript Compiler API AST (`ts.createSourceFile`) via `apply_patch` utan Node-importer så Vägmotorns Prövningsport kan granska testkod deterministiskt i RAM.
- **Att vända om:** Stoppa verkliga alibin (tautologier, spioner utan körtidsankare, filsystemsläsning, `process.exit`, oinstallerade jest-dom-matchers, `as any`/`<any>`, 0-test-filer/underbemannade testfall och lokalt skuggade dummy-funktioner för `requiredCalls`) utan falsklarm på text inuti strängliteraler.
- **Att förlikas:** Bevara full bakåtkompatibilitet för 1-argumentsanropet `inspectTestAlibis(testKod)`, håll filen tydligt under 250 rader och håll testerna helt hermetiska utan WebSocket, window eller spioner.

## Exakta Kontrakt
- Exportera i `alibiInspector.ts`:
  - `export interface AlibiInspectOptions { minTests?: number; requiredCalls?: string[]; filePath?: string; }`
  - `export interface AlibiInspectResult { godkand: boolean; felmeddelande?: string; violations: string[]; testCaseCount: number; }`
  - `export function inspectTestAlibis(testKod: string, options?: AlibiInspectOptions): AlibiInspectResult`
- **AST-analys i RAM:** Parsa med `ts.createSourceFile(options?.filePath || 'virtual.test.ts', testKod, ts.ScriptTarget.Latest, true)`. Inga Node-importer. Samla alla brott i `violations: string[]` och sätt `godkand: violations.length === 0` samt `felmeddelande: violations.length > 0 ? violations.join('; ') : undefined`.
- **Kontrollordning & regler i AST:**
  1. **Tautologier:** Fånga `expect(true).toBe(true)`, `expect(false).toBe(false)`, identiska sträng-/nummerliteraler i `toBe`/`toEqual`/`toStrictEqual` samt `expect(true).to.be.true` / `expect(false).to.be.false` (med meddelande som innehåller `'Tautologisk assertion'`).
  2. **Verkliga anrop (aldrig strängliteraler/kommentarer):** Fånga `CallExpression` för `fs.readFileSync`/`readFileSync`/`fs.readFile`, `process.exit`, `toBeInTheDocument`/`toHaveAttribute` samt spioner (`vi.fn`/`vi.spyOn`/`jest.fn`) om AST saknar erkänt körtidsankare (`emit`, `addEventListener`, `dispatchEvent`, `fetch`, `WebSocket`, `AudioContext`, `EventBus`, `swarmEventBus`, `crypto` som verklig `Identifier`).
  3. **Typtvång:** Fånga `AsExpression` och `TypeAssertionExpression` med `SyntaxKind.AnyKeyword` (`as any` / `<any>`) med meddelande som innehåller `'as any'`.
  4. **Antal testfall:** Räkna verkliga `CallExpression` för `it`/`test` (inkl. `.only`/`.concurrent`/`.sequential`) i `testCaseCount`. Kräv minst `Math.max(1, options?.minTests ?? 1)` testfall.
  5. **`requiredCalls` med anti-skuggning:** Samla importerade namn (`ImportDeclaration`), lokalt deklarerade funktioner/funktionsvariabler (`FunctionDeclaration` samt `VariableDeclaration` med `ArrowFunction`/`FunctionExpression`) och verkliga anropade funktions-/metodnamn. Ett krav `req` i `requiredCalls` underkänns om det inte anropas ELLER om `req` är lokalt deklarerad som funktion/variabel utan att vara importerad.
- **Steg 3a-testregler:** Importera `inspectTestAlibis` direkt från `../features/path/engine/alibiInspector`. Skicka all kod som granskas som rena textsträngar (skriv inga skarpa `vi.fn`, `as any`, `fs.readFileSync` eller `process.exit`-anrop i själva testfilen, och undvik nyckelorden `export function`/`export const`/`export interface`/`import ` i `toContain`/`toMatch`). I positiva testfall: assertera `violations` mot tom lista via `toEqual` på raden före `godkand` mot `true`.

## Destruktiva Handlingssteg
- De gamla regex- och `.includes()`-kontrollerna i `alibiInspector.ts` ersätts helt med AST-inspektion. Inga filer eller publika exporter raderas.

**Mekanisk Acceptans:**
1. Strängliteral-säkerhet mot falsklarm: Anropa `inspectTestAlibis(testKod)` på giltig testkod med ett `it`-test som bygger textsträngar innehållande texterna `fs.readFileSync` och `vi.fn` utan att faktiskt anropa dem. Verifiera i detta positiva fall att `violations` är tom lista via toEqual på raden före att `godkand` är `true` och att `testCaseCount` är 1.
2. Verkliga alibi-, process-, matcher- och typfel i AST: Verifiera med separata anrop till `inspectTestAlibis(testKod)` att verkliga anrop till `fs.readFileSync`, `vi.fn` utan körtidsankare, `process.exit`, `toBeInTheDocument`, `toHaveAttribute` samt typtvång med `as any` var för sig ger `godkand` satt till `false` med beskrivande post i `violations` och `felmeddelande`.
3. 0-test-spärr och `minTests`: Anropa `inspectTestAlibis(testKod)` på fil utan något testfall och verifiera att `godkand` blir `false` och `testCaseCount` är 0; anropa sedan på kod med 1 testfall och `minTests` satt till 2 och verifiera att `godkand` blir `false`, samt med 2 testfall och `minTests` satt till 2 där `violations` är tom lista via toEqual på raden före `godkand` lika med `true`.
4. `requiredCalls` med anti-skuggning: Anropa `inspectTestAlibis(testKod, options)` med `requiredCalls` innehållande `runCheck` på tre fall: (a) saknat anrop -> `godkand` är `false`, (b) lokalt skuggad dummy-funktion `runCheck` utan import -> `godkand` är `false`, och (c) importerad och anropad `runCheck` -> `violations` är tom lista via toEqual på raden före `godkand` lika med `true`.
