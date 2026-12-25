# TCK-079A: SSOT-biljettparser, acceptansräknare och grannfilssignaturer i ticketParser.ts

**Måldomän:** src/features/path
**Målfiler:** `src/features/path/engine/ticketParser.ts`
**Förutsättning:** TCK-078
**Dataskyddszon:** Zon 1 (Kyrkozon standard — ren minneslogik, ingen persondata).

## Scenariotriad (ADR-033)
- **Att följa:** När `ticketParser.ts` läser en biljetttext, en `TICKETS.md`-lista och en källkodssträng i RAM extraherar den målfiler strikt från målfilssektionen, räknar numrerade acceptanspunkter, verifierar förutsättningar med bokstavssuffix och extraherar publika exportsignaturer utan filsystemsanrop.
- **Att vända om:** Saknad eller tom acceptanssektion ger en tydlig varning i stället för tyst 0-träff; brödtext och Destruktiva Handlingssteg läcker aldrig in i målfilslistan eller testfilsändelsen; en rad märkt SUPERSEDED tolkas aldrig som VERIFIED; ogiltiga eller ouppfyllda förutsättningar rapporteras i `missing`.
- **Att förlikas:** Modulen är 100 % webbläsarren (ADR-034, inga Node-importer), håller sig under 250 rader och följer enhetlig funktionell stil utan klasser.

## Exakta Kontrakt & Exporter (ny fil via save_code)
Skapa den nya modulen `src/features/path/engine/ticketParser.ts` (i Steg 3a importeras den direkt från bladfilen `'../features/path/engine/ticketParser'` före Fail-First) med följande fristående funktioner:
- `normalizeTicketId(rawId: string): string`: trimmar, tar bort eventuell `.md`-ändelse skiftlägesokänsligt och returnerar versalt ID (t.ex. `'tck-079a.md'` -> `'TCK-079A'`).
- `parseRequiredFiles(ticketText: string): { files: string[]; testExtension: 'ts' | 'tsx' }`:
  - Läser ENBART sektionen efter radankrad målfilsrubrik med horisontellt `[ \t]*`: både enradiga sökvägar (i backticks eller enkla citattecken) och direkt efterföljande punktlista med `- ` eller `* ` fram till tomrad eller ny rubrik/fetstilsrad.
  - Bevarar filändelsen `tsx` intakt med `(?:tsx|ts)\b` (trunkerar aldrig till `ts`) och ignorerar alla filvägar i övrig brödtext eller under Destruktiva Handlingssteg.
  - Sätter `testExtension` till `'tsx'` endast om minst en fil i `files` slutar på punkt följt av `tsx`, annars `'ts'`.
- `parseAcceptanceSection(ticketText: string): { acceptanceCount: number; requiredCalls: string[]; warning?: string }`:
  - Matchar acceptansrubriken enbart i början av egen rad — både fetstilsraden (två stjärnor, orden Mekanisk Acceptans, kolon, två stjärnor) och Markdown-rubrikrader med 2–4 brädgårdar följt av orden Mekanisk Acceptans (med valfritt kolon) — så omnämnanden mitt i en mening aldrig kapar parsningen. Stoppar vid nästa rubrikrad.
  - `acceptanceCount` räknar numrerade punkter (`^\s*\d+\.\s+`). Saknad sektion eller 0 punkter sätter en icke-tom `warning`.
  - `requiredCalls` extraherar unika funktionsnamn skrivna som anrop med parentes i backticks men filtrerar bort JS-nyckelord och testhjälpare (`expect`, `vi`, `fs`, `path`, `z`, `async`, `await`, `describe`, `it`, `test`, `if`, `for`, `while`, `switch`, `catch`, `return`, `typeof`, `new`, `require`).
- `parseTicketStatuses(ticketsMd: string): Record<string, 'VERIFIED' | 'READY' | 'SUPERSEDED'>`:
  - Listtecken-tolerant (`- ` och `* `, `[x]`/`[X]`/`[ ]`) mot biljettrader både med och utan fetstilsstjärnor kring biljett-ID; bevarar SUPERSEDED som `'SUPERSEDED'` även vid `[x]`, markerar `[x]` utan SUPERSEDED som `'VERIFIED'` och `[ ]` som `'READY'`.
- `checkPrerequisites(ticketText: string, ticketsMd: string): { satisfied: boolean; missing: string[] }`:
  - Läser förutsättningsraden, matchar biljett-ID inklusive bokstavssuffix (`TCK-(?:MAINT-)?\d+[A-Z0-9-]*`, normaliserat till versaler) och kräver status `'VERIFIED'` i `parseTicketStatuses(ticketsMd)`.
- `extractPublicExportSignatures(sourceCode: string): string[]`:
  - Ren in-memory extraktion av publika exportsignaturer (exporterade funktioner med parameterlista/returtyp samt exporterade `const`/`type`/`interface`-deklarationer, en kompakt sträng per export; inga privata/oexporterade deklarationer).
- Testmiljö: ren minneslogik utan WebSocket, window, filsystem eller testspioner.

## Destruktiva Handlingssteg
- Inga befintliga filer ändras eller raderas i denna biljett.

**Mekanisk Acceptans:**
1. Anrop till `parseRequiredFiles(...)` på både enradig och flerradig målfilssektion returnerar exakta sökvägar med bevarad `tsx`-ändelse, sätter `testExtension` till `'tsx'` endast när en målfil har den ändelsen och ignorerar helt andra sökvägar i brödtext eller under Destruktiva Handlingssteg, samtidigt som `normalizeTicketId(...)` normaliserar `'tck-079a.md'` till `'TCK-079A'`.
2. Anrop till `parseAcceptanceSection(...)` ger exakt `acceptanceCount` lika med 3 och rensade `requiredCalls` (utan JS-nyckelord eller testhjälpare) för både fetstilsrubriken och Markdown-rubriken på egen rad (samt ignorerar omnämnanden mitt i en mening), och returnerar `acceptanceCount` lika med 0 tillsammans med en icke-tom `warning` när sektionen saknas.
3. Anrop till `parseTicketStatuses(...)` hanterar både `- [x]` och `* [x]` och bevarar SUPERSEDED som `'SUPERSEDED'` utan att skriva över den till `'VERIFIED'`, medan `checkPrerequisites(...)` godkänner en verifierad förutsättning med bokstavssuffix (t.ex. `TCK-063A4`) och rapporterar både READY- och SUPERSEDED-förutsättningar i `missing` med `satisfied` lika med `false`.
4. Anrop till `extractPublicExportSignatures(...)` på en TypeScript-källkodssträng med både exporterade och privata deklarationer returnerar signaturerna för de exporterade funktionerna och typerna (inklusive parametrar) men inkluderar inga oexporterade interna hjälpfunktioner.
