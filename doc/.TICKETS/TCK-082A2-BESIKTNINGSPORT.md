# TCK-082A2-BESIKTNINGSPORT: Härda ANSI-strippning, brusfiltrering & enradig Målfiler i Besiktningsporten

**Måldomän:** `src/features/path/`
**Målfiler:** `src/features/path/engine/besiktningsport.ts`
**Förutsättning:** `TCK-081` (samt del 082A-BESIKTNINGSPORT) måste vara VERIFIED.

## Scenariotriad (ADR-033)
- **Att följa:** Långa felloggar filtreras rent till ANSI-fria felrubriker + kort DOM-rad, och både enradig och flerradig `Målfiler`-sektion härleder samtliga tillåtna diff-/commit-filer.
- **Att vända om:** Brusrader kastas när felrubriker finns, och farliga sökvägar (`../hemlig.ts`, `/etc/passwd`, `.env`, `.git`, `node_modules`) stoppas även inuti själva `Målfiler`-sektionen utan delmatchningsläckage.
- **Att förlikas:** 100 % webbläsarren minneslogik under 250 rader och 100 % bakåtkompatibel med befintliga tester.

## Exakta Kontrakt
- Behåll `besiktningsport.ts` strikt under 250 rader och bevara alla befintliga exporter och beteenden (inkl. `tolkaBesiktningsVal` och `skapaBesiktningsport`).
- I `extraheraBesiktningsFelrubriker(rawLog: string, maxTecken = 1600): string`:
  1. Strippa alltid ANSI-escape-sekvenser (`/\x1b\[[0-9;]*[a-zA-Z]/g`) från själva utdatan (aldrig rå ostrippad rad i svaret).
  2. Om minst en rad matchar felmarkör (`FAIL`, `AssertionError`, `TestingLibraryElementError`, `Unable to find`, `Expected:`, `Received:`, `TypeError:`, `SyntaxError:`, `ReferenceError:`, `error TS`, `❯`): släng godkända rader (`✓`, `✔`, `PASS `) OCH släng alla övriga brusrader; behåll enbart rader med felmarkör samt första korta HTML/DOM-raden (`<...>`, max 160 tecken) direkt efter `TestingLibraryElementError`/`Unable to find`.
  3. Om ingen felmarkör finns i loggen: bevara all ANSI-strippad text ofiltrerad.
  4. Kapa med suffix `'... [TRUNKERAD]'` så att `resultat.length <= maxTecken` alltid gäller.
- I `harledDiffOchCommitFiler(biljettText: string, extraFiler?: string[]): string[]`:
  1. Läs både enradig (`**Målfiler:** \`a\`, \`b\`` eller `Målfiler: a, b`) och flerradig (`## Målfiler` följt av rader) Målfiler-sektion; vid enradig sektion med minst en token på samma rad, sluta efter den raden; vid flerradig, avbryt vid tomrad/`##`/`**`.
  2. Tokenisera varje kandidat helhetsvis på blanksteg/komma/semikolon (rensa enbart omgivande backticks/citattecken/listtecken `-`/`*`), normalisera `\` till `/` och ta bort inledande `./` — spärra hela tokenet om det innehåller `..`, börjar med `/` eller innehåller `.git`, `.env` eller `node_modules` (så `../hemlig.ts` aldrig kan delmatcha `hemlig.ts`), och kräv giltig filändelse (t.ex. js/ts/html/css/json/webmanifest/svg/md). Dedup och lägg alltid till `'doc/TICKETS.md'`.
- I `skapaBesiktningsport`: stöd både `bevisResultat.slutligKritik?.kritikText` och toppnivå `bevisResultat.kritikText` vid `harBrist === true`, samt `bevisResultat.radnummer !== undefined`.

## Destruktiva Handlingssteg
- Ändra endast `besiktningsport.ts`; inga Node-importer, inga `as any` i tester.

**Mekanisk Acceptans:**
1. ANSI-strippning och brusfiltrering i lång 45-raderslogg: `extraheraBesiktningsFelrubriker(...)` matad med en 45-raders logg innehållande 20 inledande brusrader (t.ex. `brusrad-01`..`brusrad-20`), `✓ godkand rad`, därefter ANSI-färgad `FAIL`, `TestingLibraryElementError: Unable to find`, DOM-raden `<button>Spara</button>`, `Expected: "ja"`, `Received: "nej"` samt 15 avslutande brusrader och `maxTecken: 320` returnerar text som helt saknar ANSI-escape (`\u001b`), helt saknar `brusrad-01` och `✓`, bevarar `FAIL`, `TestingLibraryElementError`, `<button>Spara</button>`, `Expected:` och `Received:` samt håller längden högst 320 tecken; kontrastfall med ren oklassificerad ANSI-färgad text utan felmarkörer strippar ANSI och bevarar texten.
2. Enradig och flerradig Målfiler-parsning med helhets-sökvägsspärr: `harledDiffOchCommitFiler(...)` på enradig `**Målfiler:** \`public/sw.js\`, \`motesbryggan.html\`, \`../hemlig.ts\`, \`.env\`` följt av brödtext med `src/ignorerad.ts` returnerar `public/sw.js`, `motesbryggan.html` och `doc/TICKETS.md`, men innehåller varken `../hemlig.ts`, `hemlig.ts`, `.env` eller `src/ignorerad.ts`; kontrastfall med flerradig `## Målfiler` innehållande `./package.json`, `public\\manifest.webmanifest`, `/etc/passwd` och `node_modules/x.js` returnerar normaliserade `package.json`, `public/manifest.webmanifest` och `doc/TICKETS.md` utan de spärrade vägarna.
3. Integration i Besiktningsporten: `skapaBesiktningsport(...)` med underkänd `inspekterare` som ger en 45-raders ANSI-logg med 20 brusrader före `FAIL` och `Expected:` returnerar `omvandelseKrav: 'ÅTGÄRDA_BESIKTNING'` där `orsak` saknar `\u001b` och brusrader men innehåller `FAIL` och `Expected:`; med godkänd `inspekterare`, enradig `biljettText` innehållande `public/sw.js` och `../hemlig.ts` samt `prompter` som svarar `ja` öppnas porten och frågetexten till `prompter` visar `public/sw.js` och `doc/TICKETS.md` men aldrig `hemlig.ts` eller `Spara spec`.
