# TCK-082D1B: Generisk målfilsmaskering, filinnehåll i ankare och full delfallstäckning i preFailFirstReview.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/preFailFirstReview.ts`
**Förutsättning:** `TCK-081` (samt verifierad del 082D1)

## Syfte & Scenariotriad (ADR-033)
- **Att följa:** Maskera valfri inbäddad målfilsreferens generiskt och inkludera befintliga målfilers faktiska innehåll (med basnamn) i förgranskningsankaret.
- **Att vända om:** Avlägsna all hårdkodning av specifika filvägar och verifiera gränsfall (trunkering, Object.assign/defineProperty, trasig JSON och okänd kategori).
- **Att förlikas:** 100 % webbläsarren RAM-logik och full bakåtkompatibilitet med befintliga domäntester.

## Exakta Kontrakt
- I `byggForgranskningsAnkare`:
  - Ta bort all hårdkodad regex mot specifika filnamn.
  - Maskera generiskt `Målfiler:`-rader och `målfil <sökväg>`-referenser i `biljettKontrakt` till `SKRIVSKYDDAD REFERENS`.
  - För varje post `[vag, innehall]` i `befintligaMalfiler`: visa filens basnamn (sista segmentet efter `/` eller `\`) och dess `innehall` under rubriken `BEFINTLIGA MÅLFILER (SKRIVSKYDDAD REFERENS)` utan full `src/features/...`-sökväg och utan patchuppmaning.
  - Bevara 1-baserad radnumrering (`1. ...`) och trunkering vid `maxKontraktTecken` (standard 6500).
- Behåll samtliga befintliga exporter och signaturer oförändrade (strikt under 250 rader).

**Mekanisk Acceptans:**
1. Generisk maskering, filinnehåll och trunkering: `byggForgranskningsAnkare()` maskerar två olika godtyckliga målfilsvägar ur kontraktet utan hårdkodning, visar basnamn samt filinnehåll under SKRIVSKYDDAD REFERENS för befintligaMalfiler (utan full sökväg), kapar kontrakt över 6500 tecken (samt anpassad maxKontraktTecken) och bevarar 1-baserad radnumrering på testKod.
2. Utökade AST-gränsfall: `findGlobalMutationLines()` returnerar exakta 1-baserade radnummer för Object.assign, Object.defineProperty och typ-castad rot på window och globalThis men tom array för lokal Object.assign; `findUnawaitedAsyncAssertionLines()` returnerar tom array för yttre test-block kring avvaktade assertions.
3. Skärpt semantisk granskning: `korSemantiskTestGranskning()` anropar adaptern med await och thinkingLevel MINIMAL, tvingar godkand false när svaret ger godkand true men icke-tom fynd, samt kastar fel vid trasig JSON och vid okänd kategori i fynd.

## Destruktiva Handlingssteg
- Radera den hårdkodade sökvägsregexen i byggForgranskningsAnkare; inga andra filer än målfilen ändras.
