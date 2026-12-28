# TCK-082F: Diff-scopad typfusk-spärr (TYPE_CHEAT) i constructionInspector.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/constructionInspector.ts`
**Förutsättning:** TCK-081 måste vara VERIFIED (samt del 063B1).

## Intention (Scenariotriad)
- **Att följa:** Utöka webbläsarrena AST-inspektören med en ny regel `TYPE_CHEAT` som fångar `as any`, `<any>` och dubbelsidiga typ-casts på `===`/`!==`/`==`/`!=` i produktionsfiler med 1-baserat radnummer.
- **Att vända om:** Strängliteraler (t.ex. `'as any'`), testfiler och oförändrade historiska rader som redan finns i `previousFiles` ger aldrig falsklarm; befintliga regler (`EMPTY_CATCH`, `FORBIDDEN_IMPORT`, `FSD_BOUNDARY`, `LINE_LIMIT`, `SCOPE_VIOLATION`) förblir oförändrade.
- **Att förlikas:** Ren minneslogik via TypeScript AST utan WebSocket, window eller node:fs (strikt under 250 rader).

## Exakta Kontrakt
- Befintliga exporter i målfilen (`ConstructionViolationRule`, `ConstructionViolation`, `ConstructionInspectOptions`, `ConstructionInspectResult`, `inspectConstructionFiles`) behålls 100 % bakåtkompatibla.
- Utöka `ConstructionViolationRule` med `'TYPE_CHEAT'`.
- Utöka `ConstructionInspectOptions` med valfri `previousFiles?: Record<string, string>`.
- Exportera hjälpfunktionen `findTypeCheatIssues(code: string, filePath?: string): Array<{ line: number; message: string }>`:
  - Parsar koden med `ts.createSourceFile` (TSX för `.tsx`/`.jsx`, annars TS) och packar upp omslutande parenteser `(...)` kring uttryck.
  - Flaggar `as any` (`ts.isAsExpression`) och `<any>` (`ts.isTypeAssertionExpression`, EJ borttagna `ts.isTypeAssertion`) där `type.kind === ts.SyntaxKind.AnyKeyword`, samt binära jämförelser (`===`, `!==`, `==`, `!=`) där både vänster och höger sida är en typ-cast, med exakt 1-baserat radnummer och icke-tom `message`-sträng.
- I `inspectConstructionFiles(files, options)`:
  - Kör `findTypeCheatIssues(content, normFile)` för varje produktionsfil (`/\.[jt]sx?$/i` som inte är testfil).
  - Om `options?.previousFiles` innehåller en matchande normaliserad sökväg för filen: beräkna baslinjen `prevCount = findTypeCheatIssues(prevContent, normFile).length`. Om `issues.length <= prevCount`, rapportera 0 `TYPE_CHEAT`-brott (diff-scopad brownfield-tolerans); om `issues.length > prevCount`, lägg till brott med `rule: 'TYPE_CHEAT'`, `file: normFile`, `line` och `message` för de nytillkomna träffarna.
  - Om `previousFiles` saknar filen: rapportera alla `issues` som `rule: 'TYPE_CHEAT'`.
- Inga `vi.fn()`, `vi.spyOn()` eller `as any` i testet. Bygg flerradiga teststrängar med array + `.join('\n')` (använd ALDRIG `.trim()` som skiftar radnummer) och gör separata `inspectConstructionFiles`-anrop för negativa resp. positiva fall (assertera `expect(res.violations).toEqual([])` enbart i positiva fall, och assertera `line` + icke-tom `message` utan att gissa ordagrann engelsk mening). Använd aldrig enbart toBeGreaterThan(0): assertera exakta radnummer (t.ex. rad 1 för as any och rad 2 för icke-any dubbelcast `(a as string) === (b as number)`), tom array `[]` på strängliteralen `"as any"`, samt att en testfil under `__tests__/` som faktiskt innehåller `as any` godkänns.

**Mekanisk Acceptans:**
1. Direkt AST-kontroll med `findTypeCheatIssues()` fångar både `as any` och parentesomsluten dubbelsidig typ-cast vid likhetsjämförelse med exakta 1-baserade radnummer, men returnerar tom lista för vanlig kod och strängliteraler innehållande orden as any.
2. Produktionskontroll med `inspectConstructionFiles()` utan `previousFiles` stoppar en ny fil med `as any` eller dubbelsidig typ-cast och rapporterar regeln `TYPE_CHEAT` med radnummer, men godkänner en testfil under `__tests__/` samt ren produktionskod med tom violations-lista.
3. Diff-scopad kontroll med `inspectConstructionFiles()` och `previousFiles` godkänner en brownfield-fil som behåller en befintlig historisk `as any`-rad vid en ren ändring på annan rad, men stoppar filen med `TYPE_CHEAT` så snart en ny `as any` eller dubbelsidig typ-cast läggs till.
4. Befintliga grindar i `inspectConstructionFiles()` fungerar oförändrat: ett tomt catch-block i en ren fil rapporterar fortfarande `EMPTY_CATCH` utan falska `TYPE_CHEAT`-träffar.

## Destruktiva Handlingssteg
- Inga filer raderas i denna biljett.
