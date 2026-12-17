# BYGGCYKEL LOGG: TCK-074
**Starttid:** 2026-12-17T06:35:38.612Z
**Modell:** gemini-4-live

---
### INITIAL PROMPT
```
# TCK-074: 0-beroende lokal ISO/IEC 18004 SVG-QR-motor för Mötesbryggan Skiva 1 (Zon 1)

**Måldomän:** `motesbryggan_invite` (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/utils/qrReedSolomon.ts`, `src/features/motesbryggan_invite/utils/qrMatrix.ts`, `src/features/motesbryggan_invite/utils/localQrSvg.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** `TCK-071` måste vara `VERIFIED`.

## Scenariotriad (ADR-033 & Zon 1 ADR-035)
- **Scenario: ATT FÖLJA (Närhet utan nätverksberoende):** Givet en delningslänk till Mötesbryggan eller en förifylld svensk `sms:`-svarslänk skapad med `buildSmsHref`, när arrangören eller en datorbesökare öppnar QR-visningen, så genereras omedelbart en kameraskanningsbar ISO/IEC 18004 SVG-QR-kod lokalt i minnet med minst 4 modulers tyst zon och valbart högkontrastläge.
- **Scenario: ATT VÄNDA OM (Uppriktighet vid gräns- och säkerhetsbrott):** Givet tom text, överskriden bytekapacitet, för smal tyst zon (under 4 moduler) eller osäkra URI-scheman (`javascript:` / `data:`), när QR-motorn anropas, så kastas ett tydligt `Error` direkt utan tysta catch-block och utan externa nätverksanrop.
- **Scenario: ATT FÖRLIKAS (Helhet, tillgänglighet och 0 % läckage):** Hela QR-kedjan körs webbläsarrent med `TextEncoder` och `Uint8Array` utan nya paket i `package.json`, utan `node:fs`/`node:crypto`/`Buffer`, med semantisk SVG (`role="img"`, `aria-label`, `<title>`) och med samtliga befintliga kontrakt i `motesbryggan_invite` orörda.

## Destruktiva Handlingssteg
- Inga befintliga filer raderas. Uppdatera befintliga `src/features/motesbryggan_invite/index.ts` uteslutande med `apply_patch` och skapa de tre nya filerna med `save_code`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (under 185 rader, helt i minnet utan `vi.fn` eller `vi.spyOn`, som importerar de nya QR-modulerna direkt från `'../features/motesbryggan_invite/utils/qrReedSolomon'`, `'../features/motesbryggan_invite/utils/qrMatrix'` och `'../features/motesbryggan_invite/utils/localQrSvg'` så att Fail-First ger ett rent importfel innan filerna skapas) bevisar att:
1. `src/features/motesbryggan_invite/utils/qrReedSolomon.ts` (ny fil, under 175 rader):
   - Exporterar Zod-enum-schemat `QrEccLevelSchema` för nivåerna `'L'` och `'M'` samt den via `z.infer` härledda typen `QrEccLevel`.
   - Exporterar `computeReedSolomonRemainder(data, ecCount)` över GF(256) med primitivt polynom `0x11d` (285) och generatorrötter $\alpha^0 \dots \alpha^{\text{ecCount}-1}$: för `Uint8Array` med `[1]` och `ecCount = 2` returneras exakt `[3, 2]`, och för `[128]` med `ecCount = 2` returneras exakt `[157, 29]`.
   - Exporterar `encodeQrCodewords(text, eccLevel)` för ISO/IEC 18004 Byte-mode (`0100`) över Version 1–20 (UTF-8 via `TextEncoder`, 8-bitars längdfält för v1–9 och 16-bitars för v10–20, terminator upp till 4 nollbitar, byte-padding samt alternerande utfyllnad `0xEC` och `0x11`, följt av flerblocks-uppdelning och interfoliering av data- och Reed-Solomon-kodord för nivå `'L'` och `'M'`, med standard `'M'`). För `'Hi'` med nivå `'M'` väljs `version === 1`, de fyra första datakodorden är `0x40, 0x24, 0x86, 0x90` följt av alternerande `0xEC` och `0x11`, och totala `codewords.length` är `26` (16 data + 10 ECC). Kastar `Error` vid tom sträng eller om texten överskrider Version 20-kapaciteten (666 bytes för `'M'`, 858 bytes för `'L'`).
2. `src/features/motesbryggan_invite/utils/qrMatrix.ts` (ny fil, under 225 rader):
   - Exporterar typen `QrMatrix` (`{ version: number; size: number; modules: boolean[][]; eccLevel: QrEccLevel; mask: number }`) och `createQrMatrix(text, options)` där `options` har valfritt `eccLevel`.
   - Returnerar en kvadratisk matris där `size === version * 4 + 17` (`21` för `'Hi'` i nivå `'M'`), tre kompletta 7x7 finder-mönster i hörnen `(0, 0)`, `(0, size - 7)` och `(size - 7, 0)` med 1-moduls vit separator runt varje, timing-mönster på rad `6` och kolumn `6` (alternerande `true`/`false` mellan separatorerna), alignment-mönster (5x5) från Version 2 och uppåt, samt dark module `modules[4 * version + 9][8] === true`.
   - Placerar interfolierade kodordsbitar i ISO 2-kolumners sicksack (hoppar över kolumn 6), väljer maskmönster `0..7` med lägst ISO-straffpoäng och skriver BCH(15,5) formatbitar (`XOR 0x5412`) samt BCH(18,6) versionsbitar när `version >= 7`. Två skilda `sms:`-länkar ger identiska finder-/timing-/dark-module-positioner men skilda datamoduler.
3. `src/features/motesbryggan_invite/utils/localQrSvg.ts` (ny fil, under 155 rader):
   - Exporterar strikt Zod-schema `QrSvgOptionsSchema` (definierat med `.strict` i källkoden) med fälten `eccLevel` (standard `'M'`), `quietZoneModules` (heltal minst `4`, standard `4`), `sizePx` (heltal `64..1024`, standard `220`), `highContrast` (boolean, standard `false`), `title` (sträng 1–120 tecken, standard `'QR-kod för Mötesbryggan'`), `foreground` (standard `'#1c1917'`) och `background` (standard `'#faf8f5'`), samt den via `z.infer` härledda typen `QrSvgOptions`.
   - Exporterar `renderLocalQrSvg(text, options)` som kastar `Error` vid tom/blank `text`, vid `javascript:`- eller `data:`-URI samt vid `quietZoneModules` mindre än `4`, och returnerar en fristående `<svg xmlns="http://www.w3.org/2000/svg"` med `role="img"`, `aria-label`, `<title>`, `viewBox="0 0 N N"` (där `N === matrix.size + quietZoneModules * 2`), en bakgrunds-`<rect` och en sammanslagen `<path` för alla mörka moduler (noll `<script`, noll `<image`). När `highContrast: true` anges tvingas färgerna till `#000000` och `#FFFFFF`.
   - Exporterar `buildInviteShareQrSvg(inviteUrl, options)` (kräver att `inviteUrl` börjar med `https://`, `http://` eller `#`, kastar `Error` annars) samt `buildSmsReplyQrSvg(smsHref, options)` (kräver att `smsHref` börjar med `sms:`, kastar `Error` annars och klarar fullständiga svenska `sms:`-länkar på över 300 bytes skapade med `buildSmsHref` från `inviteLinksAndIcs.ts`).
4. `src/features/motesbryggan_invite/index.ts` (uppdateras med `apply_patch`):
   - Re-exporterar `./utils/qrReedSolomon`, `./utils/qrMatrix` och `./utils/localQrSvg` utöver befintliga exporter, och `pnpm verify` passerar med exit 0.

```


#### 1a Att följa: Intention & Nytta
Det här låter verkligen som ett fint och viktigt steg för Mötesbryggan. Att kunna skapa QR-koder helt lokalt i webbläsaren, utan att behöva oroa sig för nätverksfel eller externa tjänster som spårar, det ger en fantastisk trygghet, särskilt för arrangörer och deltagare som kanske är ute och rör på sig.

Med det här uppdraget vill vi alltså säkerställa att vem som helst kan dela sin inbjudan eller sitt SMS-svar och låta andra skanna den direkt, oavsett uppkoppling.

Finns det något särskilt scenario eller någon typ av evenemang du tänker extra mycket på där den här offline-tillförlitligheten blir extra avgörande för dig?


#### 0a Att vända om: Kontraktsaudit
Jag utför nu Steg 0a: Kontraktsaudit för TCK-074. Jag säkerställer att alla mekaniska och arkitektoniska parametrar är i perfekt linje innan vi rör källkoden.

Vi håller oss strikt inom domänen `motesbryggan_invite` för att garantera FSD-isolering. Alla nya moduler för Reed-Solomon, matrisbygge och lokal SVG-rendering kommer att byggas strikt utan externa paketberoenden, helt webbläsarrent med standard-API:er.

Jag har noterat de mekaniska radgränserna och säkerställer att Zod-schemana valideras strikt i körning. Vi går nu vidare med att registrera denna kontext och förbereda Intent Gate.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har nu kartlagt domänggränserna för `motesbryggan_invite`. Strukturen består av `index.ts` i roten som re-exporterar från `contracts/inviteSchema.ts` samt verktygssamlingen i `utils/inviteLinksAndIcs.ts`. Miljön är ren och redo för integration av de nya QR-modulerna utan tidigare beroenden.


#### 2b Att följa: 3 Alternativ
För att lösa TCK-074 och bygga den lokala QR-motorn utan externa beroenden, formulerar jag nu tre ortogonala arkitektoniska alternativ.

Det första alternativet är en strikt monolitiskt integrerad modul. Vi bygger all logik – från Reed-Solomon-beräkningar till matrisgenerering och SVG-rendering – direkt i de tre angivna filerna. Fördelen är extremt snabb implementering med full lokal kontroll, men det riskerar att skapa tätt kopplade komponenter som blir svårare att underhålla och testa isolerat framöver.

Det andra alternativet är en abstraktionsdriven lagerarkitektur. Vi separerar de matematiska algoritmerna, som Reed-Solomon och BCH-kodning, i helt rena hjälpklasser och använder Zod-scheman för strikt kontraktsvalidering mellan lagren. Detta ger maximal testbarhet och tydlig separation av ansvarsområden, vilket stämmer väl överens med våra principer för resiliens och felhantering.

Det tredje alternativet är en ren händelsestyrd pipeline. Här låter vi data flöda genom diskreta transformationssteg där varje steg emittenterar eller konsumerar specifika typer, och där fel hanteras asynkront utan att blockera huvudtråden. Även om det ger en mycket flexibel arkitektur för framtida utökningar, kan det innebära en högre kognitiv belastning och komplexitet för en såpass avgränsad motor.


#### 2c Att vända om: Resiliensgranskning
Vid en genomgång av arkitekturalternativen utifrån principen om total uppriktighet och omedelbar feldetektering ser vi tydliga skillnader i resiliens.

Det första alternativet, den monolitiska integrerade modulen, ger oss en mycket kort och överskådlig kodbas vilket minskar risken för dolda exekveringsvägar. Risken här är dock att felhanteringen lätt blir sammanflätad vilket kan leda till att ett oväntat tillstånd i matrisgenereringen kan fortplanta sig och korrumpera SVG-utdata utan att vi kastar ett rent fel i tid.

Det andra alternativet,en abstraktionsdriven lagerarkitektur, är det som bäst harmonierar med våra krav på resiliens. Genom att separera de matematiska algoritmerna, som Reed-Solomon och BCH-kodning, och låta Zod-scheman fungera som strikta grindvakter mellan lagren, uppnår vi en deterministisk isolering. Varje lager validerar sitt indata och kastar ett omedelbart Error vid minsta diskrepans, vilket helt eliminerar förekomsten av tysta catch-block eller partiellt korrupta tillstånd.

Det tredjeVi synar nu de tre arkitektoniska alternativen utifrån våra krav på resiliens, feltolerans och strikt kontraktsföljsamhet.

Det första alternativet, med en monolitiskt integrerad struktur, erbjuder hög prestanda och snabb implementering. Risken är dock att felhanteringen blir sammanflätad med affärslogiken. Ett avbrott mitt i matrisgenereringen kan lämna systemet i ett odefinierat tillstånd om vi inte strikt kastar fel direkt och låter anroparen hantera det.

Det andra alternativet, en abstraktionsdriven lagerarkitektur, separerar det matematiska fundamentet – som Reed-Solomon och BCH-kodning – från själva renderingen. Genom att låta Zod-scheman kontrollera gränssnitten mellan dessa lager, skapar vi en naturlig barriär som garanterar att ogiltig data stoppas direkt. Det minimerar risken för krascher och håller källkoden modulär och lättläst, vilket är kritiskt för att möta våra radbegränsningar per fil.

Det tredje alternativet, en händelsestyrd pipeline, ger extrem flexibilitet men tillför en onödig kognitiv belastning för en såpass avgränsad motor. Asynkron felhantering riskerar dessutom att dölja latenta problem.

Vi drar slutsatsen att den abstraktionsdrivna lagerarkitekturen är den mest resilienta vägen framåt. Den tvingar oss att modellera varje delsteg explicit med strikt kontraktsvalidering, samtidigt som den håller gränserna tydliga och resurssnåla.


#### 2d Att förlikas: Mättnad
Efter att ha vägt samman de arkitektoriska alternativen står det bortom alla tvivel att den abstraktionsdrivna lagerarkitekturen är den enda vägen som till fullo möter våra krav på resiliens och kontraktsföljsamhet.

Genom att låta Zod-scheman agera grindvakter mellan de matematiska algoritmerna och renderingslagren skapar vi en deterministisk isolering. Detta eliminerar risken för att latenta fel fortplantar sig och korrumperar utdatan, samtidigt som vi strikt håller oss inom våra radbegränsningar per fil.

Vi förkastar därmed både den monolitiska strukturen och den händelsestyrda pipelinen för att eliminera kognitiv belastning och dolda felvägar.

Jag deklarerar härmed: MÄTTNAD: JA.


#### 3a Att följa: Transient Testspecifikation
Vi sätter upp ett hermetiskt enhetstest i minnet som importerar de nya modulerna direkt för att garantera att byggprocessen avbryts omedelbart innan källkoden skapas. Testsviten validerar den matematiska felrättningsalgoritmen mot specifika numeriska vektorer för att säkerställa korrekt generering av redundansdata. Därefter verifierar vi att matrisstrukturen och dess mönster uppfyller kraven för ISO-kodning utan externa beroenden. Slutligen testar vi att SVG-rendreringen producerar korrekt semantisk markup och kastar förväntade fel vid ogiltiga indata. Detta ståltrådsankare garanterar fullständig efterlevnad av kontraktet och noll läckage av körtidsberoenden.


#### 3b Att följa: Källkodsspecifikation
Vi bygger en helt lokal, beroendefri QR-motor för Mötesbryggan uppdelad i tre specialiserade moduler. Först hanterar qrReedSolomon.ts all ISO-bytekodning, formatering och Reed-Solomon-felkorrigering helt i minnet. Därefter skapar qrMatrix.ts den strukturella QR-matrisen med korrekta finder-, timing- och maskmönster. Slutligen ansvarar localQrSvg.ts för att översätta denna matris till en semantiskt korrekt och tillgänglig SVG. Hela kedjan knyts samman genom att den befintliga barrel-filen index.ts utökas med de nya verktygen.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet för TCK-074 är härmed godkänt, vilket säkrar en helt lokal och beroendefri QR-motor för Mötesbryggan i linje med Zon 1-kraven. Vi förenar behoven av omedelbar tillgänglighet och hög datasäkerhet genom att låta tre specialiserade moduler hantera allt från Reed-Solomon-kodning till semantisk SVG-rendering helt i minnet. Genom att strikt validera indata och låta fel propagera utan tysta catch-block garanterar vi en robust och förutsägbardrift utan externa nätverksanrop. Samtliga befintliga kontrakt bevaras intakta när vi nu går in i Fas 2 för att implementera och verifiera denna livsviktiga länk för mänsklig mötesnärhet.
