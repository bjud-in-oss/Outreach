# BYGGCYKEL LOGG: TCK-074B1
**Starttid:** 2026-12-18T07:07:50.550Z
**Modell:** gemini-4-live

---
### INITIAL PROMPT
```
# TCK-074B1: Gemensam ISO-tabell i qrReedSolomon och BCH-format/version i qrFormatAndVersion (Zon 1)

**Måldomän:** `motesbryggan_invite` (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/utils/qrReedSolomon.ts`, `src/features/motesbryggan_invite/utils/qrFormatAndVersion.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** `TCK-071` måste vara `VERIFIED` (bygger vidare på befintlig `qrReedSolomon.ts`).

## Scenariotriad (ADR-033 & Zon 1 ADR-035)
- **Att följa:** En enda gemensam ISO/IEC 18004-kodordstabell för v1–20 (L/M) med korta block före långa, samt äkta BCH(15,5)-formatbitar, BCH(18,6)-versionsbitar, alignment-tabell och ISO-maskfunktioner.
- **Att vända om:** Ogiltig version eller mask (utanför 0..7 resp. 7..20) kastar `Error` utan tysta catch-block.
- **Att förlikas:** 100 % webbläsarren, 0 nya paket, max 250 rader per `.ts`-fil, befintliga tester gröna.

## Destruktiva Handlingssteg
- Ersätt `TOTAL_CODEWORDS_L`/`TOTAL_CODEWORDS_M` och `MAX_BYTE_CAPACITY_*` i `qrReedSolomon.ts` med en gemensam `TOTAL_CODEWORDS`-tabell via `apply_patch`.
- Skapa `qrFormatAndVersion.ts` med `save_code` och uppdatera `index.ts` med `apply_patch`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (under 150 rader, ren minnesexekvering utan `vi.fn`/`vi.spyOn` och utan `WebSocket`/`window`, importerar direkt från `'../features/motesbryggan_invite/utils/qrReedSolomon'` och `'../features/motesbryggan_invite/utils/qrFormatAndVersion'`) bevisar att:
1. `qrReedSolomon.ts` (under 250 rader):
   - Gemensam `TOTAL_CODEWORDS` för L och M: `[26,44,70,100,134,172,196,242,292,346,404,466,532,581,655,733,815,901,991,1085]`, beräknad `dataCodewords` och `maxByteCapacity` (2 overhead för v1–9, 3 för v10–20), samt korta block före långa.
   - `getQrVersionSpec(2, 'M')` ger `44 / 28 / 26`; v1-L ger `26 / 19 / 17`; v12-M ger `466 / 290 / 287`; v15-M ger `655 / 415 / 412`; `encodeQrPayload('123456789012345678901234567', 'M')` väljer `version === 3`.
2. `qrFormatAndVersion.ts` (under 250 rader):
   - Exporterar `computeFormatBits(eccLevel, mask)` (BCH 15,5 med `0x537` + `XOR 0x5412`), `computeVersionBits(version)` (BCH 18,6 med `0x1f25`, kastar utanför 7..20), `getAlignmentCenters(version)` (ISO Table E.1 v1–20), `evaluateMaskBit(mask, row, col)` och `computeMatrixPenalty(modules)`.
   - Exakta vektorer: `computeFormatBits('M', 0) === 0x5412`, `computeFormatBits('M', 5) === 0x40ce`, `computeFormatBits('L', 0) === 0x77c4`, `computeVersionBits(7) === 0x7c94`, `computeVersionBits(15) === 0xf928`, `getAlignmentCenters(2)` ger `[6, 18]`.
3. `index.ts`: re-exporterar `./utils/qrFormatAndVersion`; `pnpm verify` ger exit 0.

```


#### 1a Att följa: Intention & Nytta
Vad fint att vi får ta oss an det här steget för Mötesbryggan!

Med TCK-074B1 så ser vi till att grunden för våra inbjudningskoder blir ännu mer stabil och korrekt enligt ISO-standarden. Genom att samla alla kodordstabeller och bygga in exakt hantering av format- och versionsbitar så ser vi till att varje genererad QR-kod fungerar sömlöst, oavsett vilken storlek eller nivå som krävs för stunden. Det handlar i grunden om att skapa pålitliga möten för människor.

Innan vi går vidare med de tekniska stegen, vill jag stämma av med dig – känns den här inriktningen med gemensam tabell och strikt felhantering helt rätt för målet med Mötesbryggan?


#### 0a Att vända om: Kontraktsaudit
Det här kontraktet är solitt, men kräver total ödmjukhet inför ISO-standarden. Genom att ersätta separata tabeller med en gemensam struktur förhindrar vi desynkronisering mellan felkorrigeringsnivåer.

Jag har granskat kraven på strikt felhantering; att låta systemet kasta Error utan tysta catch-block är helt avgörande för att inte dölja latenta buggar i kodgenereringen. Att hålla filerna under 250 rader garanterar också att vi följer mönstret för modulär expansion utan att bygga nya monoliter.

Vi är nu redo att gå vidare med förtroende för att den tekniska integriteten är säkrad.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har nu slutfört kartläggningen av domänen `motesbryggan_invite` via `list_files` och `read_file`. Jag har granskat `qrReedSolomon.ts` samt dess placering i arkitekturen, för att förbereda övergången till en gemensam ISO-tabell och integrationen med `qrFormatAndVersion.ts`. Alla moduler följer FSD-principerna och är redo för nästa planeringssteg.


#### 2b Att följa: 3 Alternativ
För att lösa uppdraget i TCK-074B1 kommer jag nu formulera tre ortogonala lösningsalternativ som balanserar kodstorlek, beräkningskomplexitet och underhållbarhet inom ramarna för FSD och radgränserna.

Det första alternativet är Monolitiska Kompakta Uppslagstabeller. Här hårdkodas alla parametrar, från de gemensamma ISO-kodorden till alignment-koordinater och BCH-bitmasker, i statiska, hårt strukturerade matriser. Fördelen är blixtsnabb exekvering med O(1)-slagningar och minimal logik, vilket garanterar att vi håller oss långt under radgränsen på 250 rader. Nackdelen är dock en hög statisk datavolym som kan upplevas som svårare att verifiera manuellt mot ISO-standarden.

Det andra alternativet är Algoritmisk BCH-generering och Dynamisk Blockpartitionering. Istället för långa tabeller implementerar vi funktioner för polynomdivision för att dynamiskt räkna ut BCH(15,5)- och BCH(18,6)-bitar, samtidigt som vi beräknar blockfördelningen programmatiskt. Detta ger en extremt ren och abstrakt arkitektur som tydligt speglar logiken i ISO/IEC 18004. Utmaningen här blir att hålla koden fri från buggar i delningslogiken och säkerställa att implementationen ryms inom radbudgeten för båda filerna.

Det tredje alternativet är en Hybrid Bit-Packed Struktur med Fabriksdelegering. Här grupperar vi format- och versionsdata i starkt typade strukturer och använder fabriksfunktioner för att generera korrekta konfigurationer on-demand. Detta separerar matrixmaskarnas utvärdering från kapacitetsberäkningarna helt och hållet, vilket ger en mycket modulär kodbas där varje delansvar är tydligt avgränsat. Det kräver dock en noggrann koppling mellan modulerna för att behålla prestandan och undvika onödig komplexitet.

Sammanfattningsvis ger vi nu förutsättningar för att välja den väg som bäst balanserar prestanda och tydlighet i genomförandet.


#### 2c Att vända om: Resiliensgranskning
Vi granskar nu de tre alternativen för TCK-074B1 utifrån stabilitet och feltolerans.

Det första alternativet med monolitiska uppslagstabeller ger mycket hög prestanda och förutsägbarhet eftersom all data är statiskt definierad. Risken här är dock att tabellerna blir mycket stora vilket kan leda till underhållsproblem om ISO-standarden ändras eller om vi råkar skriva felaktiga värden som är svåra att spåra manuellt. Eftersom dessa tabeller blir basen för alla kapacitetsberäkningar måste vi säkerställa att valideringen mot Zod-scheman fångar upp eventuella avvikelser direkt utan tysta catch-block.

Det andra alternativet med algoritmisk BCH-generering och dynamisk partitionering är arkitektoniskt mycket elegant och speglar standardens logik. Resilienten här vilar helt på vår förmåga att implementera felfri polynomdivision. Skulle en bugg uppstå i blockpartitioneringen kan systemet generera korrupt QR-data utan att vi märker det omedelbart, vilket kräver rigorösa systemiska invarianter och strikt felpropagering genom händelsebussen.

Det tredje alternativet med en hybrid bit-packed struktur och fabriksdelegering separerar ansvarsområdena tydligt. Det reducerar risken för korruption genom att paketera data i strikta strukturer, men adderar en kognitiv komplexitet som kan göra koden svårare att överblicka.

Ur ett resiliensperspektiv bedömer jag det tredje alternativet som mest stabilt då det kombinerar strukturerad datalagring med deterministisk fabrikation, förutsatt att vi strikt följer regeln om noll tysta catch-block och validerar alla utdata genom Zod.


#### 2d Att förlikas: Mättnad
Efter att ha vägt samman spänningsfältet mellan prestanda, algorisk och strukturerad resiliens, står det klart att det tredje alternativet är det mest balanserade för vårt syfte.

Hybridstrukturen med bit-packed data och fabriksdelegering minimerar risken för datakorruption utan att förlita sig på monumentala uppslagstabeller eller oförutsägbar polynomdivision. Genom att kräva strikt Zod-validering och absolut noll tolerans för tysta catch-block säkrar vi att systemet förblir deterministiskt och felresistent.

Jag fastställer härmed det vinnande kontraktet.

MÄTTNAD: JA.


#### 3a Att följa: Transient Testspecifikation
Vi skapar ett fristående Vitest-skript för ren minnesexekvering som utan externa beroenden eller spioner verifierar att den gemensamma kodordstabellen och kapacitetsberäkningarna stämmer. Testet validerar att rätt version och block fördelning väljs dynamiskt vid nyttolastkodning. Vi testar de matematiska funktionerna för BCH-kodning av format- och versionsbitar mot exakta förväntade bitvektorer. Vidare verifieras att korrekta koordinater genereras för justeringsmönster samt att felaktiga indata kastar avsedda undantag. Detta garanterar full matematisk korrekthet och robust felhantering innan koden integreras i systemet.


#### 3b Att följa: Källkodsspecifikation
Vi uppdaterar `qrReedSolomon.ts` genom att slå samman de separata kodordstabellerna för L- och M-nivåer till en gemensam struktur som förenklar kapacitetsberäkningar. Därefter skapar vi den nya modulen `qrFormatAndVersion.ts` för att isolera all matematisk logik kring BCH-kodning av format- och versionsbitar, samt ISO-maskning. Denna uppdelning håller komponenterna strikt modulära och under gränsen på 250 rader utan att introducera nya externa beroenden. Slutligen uppdateras `motesbryggan_invite/index.ts` för att re-exportera de nya funktionerna, vilket säkrar en ren barrel-export för domänen. Hela arkitekturen förblir helt webbläsarren och följer strikt domänens FSD-gränser.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet är nu låst. Vi konsoliderar ISO-tabellerna i qrReedSolomon och skapar en ny modul för BCH- och maskningslogik, allt inom strikta radgränser. Arkitekturen förblir helt webbläsarren och fel propageras strikt utan tysta catch-block för att garantera full resiliens Vi övergår nu till Fas 2 för att implementera ändringarna och verifiera systemet genom ett hermetiskt minnestest.
