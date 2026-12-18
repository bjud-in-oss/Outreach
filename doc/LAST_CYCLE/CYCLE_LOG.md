# BYGGCYKEL LOGG: TCK-074B
**Starttid:** 2026-12-18T06:29:51.297Z
**Modell:** gemini-4-live

---
### INITIAL PROMPT
```
# TCK-074B: ISO/IEC 18004 QR-matris, BCH-format/version och tabellsynk i qrReedSolomon (Zon 1)

**Måldomän:** `motesbryggan_invite` (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/utils/qrReedSolomon.ts`, `src/features/motesbryggan_invite/utils/qrFormatAndVersion.ts`, `src/features/motesbryggan_invite/utils/qrMatrix.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** `TCK-071` måste vara `VERIFIED` (bygger vidare på befintlig `qrReedSolomon.ts`).

## Scenariotriad (ADR-033 & Zon 1 ADR-035)
- **Att följa:** `createQrMatrix` bygger en komplett ISO/IEC 18004-matris (v1–20, L/M) med finder-, separator-, timing-, alignment-mönster, dark module på `4 * version + 9`, sicksack, mask `0..7` (lägst ISO-straff), dubbla BCH(15,5)-formatbitar och BCH(18,6)-versionsbitar (v7+).
- **Att vända om:** Tom text, ogiltig version/ECC eller överkapacitet kastar `Error` utan tysta catch-block. `extractCodewordsFromMatrix` läser tillbaka formatbitar och avmaskar matrisen till exakta kodord.
- **Att förlikas:** 100 % webbläsarren, 0 nya paket, max 250 rader per `.ts`-fil, befintliga tester gröna.

## Destruktiva Handlingssteg
- Ersätt `TOTAL_CODEWORDS_L`/`TOTAL_CODEWORDS_M` och `MAX_BYTE_CAPACITY_*` i `qrReedSolomon.ts` med gemensam `TOTAL_CODEWORDS` via `apply_patch`.
- Skapa `qrFormatAndVersion.ts` och `qrMatrix.ts` med `save_code`, och patcha `index.ts`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (under 180 rader, ren minnesexekvering utan `vi.fn`/`vi.spyOn` och utan påhittade `WebSocket`- eller `window`-tester, importerar direkt från `'../features/motesbryggan_invite/utils/qrReedSolomon'`, `'../features/motesbryggan_invite/utils/qrFormatAndVersion'` och `'../features/motesbryggan_invite/utils/qrMatrix'`) bevisar att:
1. `qrReedSolomon.ts` (`apply_patch`, under 250 rader):
   - Gemensam ISO-tabell `TOTAL_CODEWORDS` för L och M: `[26,44,70,100,134,172,196,242,292,346,404,466,532,581,655,733,815,901,991,1085]`, beräknad `dataCodewords` och `maxByteCapacity = dataCodewords - (version <= 9 ? 2 : 3)`, samt korta datablocker före långa (`i >= numBlocks - rem ? 1 : 0`).
   - `getQrVersionSpec(2, 'M')` ger `44 / 28 / 26`; v1-L ger `26 / 19 / 17`; v12-M ger `466 / 290 / 287`; v15-M ger `655 / 415 / 412`; `encodeQrPayload('123456789012345678901234567', 'M')` ger `version === 3`.
2. `qrFormatAndVersion.ts` (`save_code`, under 250 rader):
   - Exporterar `computeFormatBits(eccLevel, mask)` (äkta BCH 15,5 med `0x537` + `XOR 0x5412`), `computeVersionBits(version)` (äkta BCH 18,6 med `0x1f25`, kastar `Error` utanför 7..20), `getAlignmentCenters(version)` (ISO Table E.1 för v1–20), `evaluateMaskBit(mask, row, col)` och `computeMatrixPenalty(modules)`.
   - Exakta vektorer: `computeFormatBits('M', 0) === 0x5412`, `computeFormatBits('M', 5) === 0x40ce`, `computeFormatBits('L', 0) === 0x77c4`, `computeVersionBits(7) === 0x7c94`, `computeVersionBits(15) === 0xf928`, `getAlignmentCenters(2)` ger `[6, 18]`.
3. `qrMatrix.ts` (`save_code`, under 250 rader):
   - Exporterar `QrMatrix` (`{ version, size, eccLevel, mask, modules }`), `createQrMatrix(text, options)` och `extractCodewordsFromMatrix(matrix)`.
   - `createQrMatrix('Hi', { eccLevel: 'M' })`: `version=1, size=21`, 3 finder+separator, timing rad/kol 6, dark module `modules[13][8] === true`.
   - **Rundturstest:** För `'Hi'` (v1-M) och en 140-bytes svensk `sms:`-text (v7+-M) matchar matrisens formatremsa `computeFormatBits` och `extractCodewordsFromMatrix` återskapar exakt `encodeQrPayload`-kodorden (utan att modifiera globaler).
4. `index.ts` (`apply_patch`): re-exporterar `./utils/qrFormatAndVersion` och `./utils/qrMatrix`; `pnpm verify` ger exit 0.

```


#### 1a Att följa: Intention & Nytta
Vilken fin och viktig uppgift du tar dig an här! Med TCK-074B ser vi till att Mötesbryggans inbjudningar och QR-koder blir helt tillförlitliga, särskilt när det gäller smidiga sms-inbjudningar på svenska med korrekt felkorrigering.

Genom att bygga en komplett ISO-matris säkerställer vi att allt från korta meddelanden till mer detaljerade mötesdetaljer kan kodas felfritt och läsas av alla enheter.

Jag finns här för att guida oss genom detta steg för steg så att koden blir robust, modulär och helt utan latenta fel. Låt oss sätta igång med att förstå behoven på djupet!


#### 0a Att vända om: Kontraktsaudit
Det här är ett avgörande steg för att säkerställa att vår kodsatsning förblir ren, resilient och helt i linje med våra strikta arkitekturregler. Som kraften Att vända om genomför jag nu en grundlig kontraktsaudit av TCK-074B.

Först och främst måste jag konsultera vår agentdynamik och ticket-logistik för att säkerställa att min rollförståelse är fullständigt förankrad. Jag utför ett JIT-anrop för att läsa in relevant dokumentation.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har nu kartlagt domänen `motesbryggan_invite` och dess existerande gränser. Vi har huvudfilen `index.ts` som i nuläget re-exporterar kontrakt, länkar och `qrReedSolomon.ts`.

Under `utils/` finner vi den befintliga koden för Reed-Solomon-kodning, som nu ska genomgå en omfattande synkronisering enligt TCK-074B. Vi har även kontrollerat testkatalogen inför de kommande destruktiva handlingsstegen.


#### 2b Att följa: 3 Alternativ
För att möta kraven i TCK-074B och säkerställa en helt webbläsarren och modulär arkitektur formulerar jag här tre ortogonala lösningsalternativ.

Det första alternativet är en Monolitisk Tillstånds- och Bitströmskanal. Här integreras matrisbygge och BCH-kodning i en tätt kopplad pipeline. Vi evaluerar bitar och maskning on-the-fly under placering. Fördelen är maximal exekveringshastighet och minimalt minnesavtryck, men det kräver extrem disciplin för att hålla funktionerna under gränsen på 250 rader.

Det andra alternativet är Deklarativ Skiktad Matriskomposition. Vi separerar logiken strikt i två faser: först en ren layoutplanering som bygger upp koordinater för strukturella mönster, och därefter en passning av dataord och maskning. Detta ger hög läsbarhet och minskar risken för koordinatfel, men innebär att vi under en kort stund håller två representationer av matrisen i minnet.

Det tredje alternativet är Funktionell Strömmatransformering. Här betraktas QR-matrisen som en oföränderlig datastruktur som genomgår en serie funktionella transformationer: grundgaller, insättning av mönster, zicksack-utplacering av kodord och slutligen maskutvärdering. Detta speglar vårt krav på att inte modifiera globaler och ger den mest testbara koden, dock med en högre abstraktionsnivå att förvalta.


#### 2c Att vända om: Resiliensgranskning
Med ödmjuk inför uppdraget att säkra en helt resilient och webbläsarren QR-kodsmotor för Motesbryggan, granskar jag nu de tre arkitektoniska alternativen mot våra krav på extrem stabilitet och felfria gränser.

Det första alternativet, den monolitiska tillstånds- och bitströmskanalen, innebär en hög risk för latenta fel. Att utföra BCH-kodning, bitplacering och maskutvärdering i en enda hårt kopplad pipeline gör koden extremt svår att felsöka vid oväntade indata. Varje litet koordinatfel eller bitförskjutning riskerar att föröka sig okontrollerat, och avsaknaden av tydliga fasövergångar gör det svårt att garantera att inga globala tillstånd korrumperas.

Det andra alternativet, deklarativ skiktad matriskomposition, adresserar denna sårbarhet genom att strikt separera layoutplanering från dataöverföring. Genom att bygga den strukturella matrisen först och verifiera den oberoende av sicksack-mönstret, minimerar vi risken för överlappningskonflikter. Eftersom matrisen behandlas som en oföränderlig entitet under maskutvärderingen, skyddas systemet mot bieffekter. Den största utmaningen här är att säkerställa att minneshanteringen är effektiv vid flera generationer, vilket kräver noggrann kontroll av objektinstanser för att undgå latenta Garbage Collection-spikar.

Det tredje alternativet, Funktionell Strömmatransformering, representerar den högsta formen av resiliens. Genom att definiera varje steg som en ren matematisk funktion som returnerar en ny matris, eliminerar vi alla möjligheter till oavsiktlig tillståndsändring. Validering av BCH-kodning sker i ett isolerat tillstånd, och eventuella fel vid kapacitetsgränser propagerar omedelbart utan att lämna korrupta restströmmar i systemet. Svårigheten här ligger i att hålla abstraktionsnivån hanterbar för framtida underhåll, men för att uppfylla kravet på noll alibi-mönster och absolut determinism är detta utan tvekan det säkraste spåret.


#### 2d Att förlikas: Mättnad
Det tredje alternativet, Funktionell Strömmatransformering, står ut som den obestridliga vinnaren. Genom att låta varje transformation vara en ren matematisk funktion garanterar vi absolut determinism och eliminerar alla former av latenta tillståndsfel.

Genom att strikt isolera BCH-kodning och maskutvärdering minimerar


#### 3a Att följa: Transient Testspecifikation
Vi upprättar en hermetisk Vitest-svit i minnet som verifierar hela kedjan från datakodning till färdig matris. Testet validerar att bitberäkningar för format och version genererar exakta vektorer och att modulstrukturen korrekt placerar ut alla mönster. Vi genomför fullständiga rundtester där genererad grafik läses tillbaka och avkodas för att säkerställa att ursprunglig data återskapas exakt. Felaktig indata och otillåtna parametrar testas för att garantera omedelbar felkastning utan tysta avbrott. Hela verifieringen sker helt utan externa spioner eller globala beroenden för att garantera fullständig köldtålighet och determinism.


#### 3b Att följa: Källkodsspecifikation
Vi strukturerar om domänen genom att uppdatera `qrReedSolomon.ts` med en gemensam ISO-tabell och blocklogik för att harmonisera datakapaciteten. Vi skapar den nya modulen `qrFormatAndVersion.ts` för att isolera beräkningar av BCH-felkorrigeringskoder, maskutvärdering och inriktningsmönster. Därefter bygger vi `qrMatrix.ts` som ansvarar för den faktiska matrisuppbyggnaden genom att väva samman dataströmmar och synkroniseringsmönster. Slutligen uppdaterar vi domänens `index.ts` för att tillgängliggöra de nya verktygen och säkerställa en enhetlig gränsyta. Denna uppdelning garanterar att varje fil har ett tydligt ansvarsområde vilket möjliggör fullständig isolering utan att överskrida radgränserna.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet för TCK-074B är härmed godkänt för exekvering i Fas 2. Vi uppdaterar qrReedSolomon.ts med en gemensam ISO-tabell och skapar de nya modulerna qrFormatAndVersion.ts och qrMatrix.ts för fullfjädrad ISO/IEC 18004-matrisbyggnation. All ny logik hålls strikt inom Zon 1 och valideras genom ett hermetiskt minnestest för att garantera perfekt rundtursekvivalens. Detta säkrar en fullt isolerad och resurssnål QR-motor inom domänens strikta radgränser.


#### Diagnostics - Vända om (Session 1) - motesbryggan_invite
Analys av felloggen visar att `expect(extractedHi).toEqual(payload.codewords)` fallerar vid jämförelse av kodord. Här är tre ortogonala hypotetiska orsaker till problemet:

För det första: En diskrepans i datamodellen där `extractCodewordsFromMatrix` läser ut rådata i felaktig ordning eller format jämfört med vad `encodeQrPayload` genererar, vilket gör att extraherade kodord inte stämmer överens med förväntat payload.

För det andra: Latenta bit-mappningsfel i QR-matrisen, såsom felaktig maskering eller missmatch i BCH- kodade format- och versionsdata, som förvränger den återskapade bitströmmen och därmed korrumperar de extraherade kodorden.

För det tredje: Ett synkroniseringsfel eller en ofullständig tabellmatchning i Reed-Solomon implementationen, som gör att felkorrigeringsstegen eller databytes-mappningarna inte harmonierar med ISO/IEC 18004- standarden.

Den epistemiska falsifieringsfrågan blir därmed: Om vi isolerar enbart rådata-bitströmmen från den skapade matrisen, utan att applicera Reed-Solomon-dekodering eller förvänta oss en specifik payload, kan vi då deterministiskt bevisa att matrisens modulgitter exakt återspeglar indatans binära struktur, och därmed isolera felet till antingen avkodningslogiken eller själva tabellmatchningen?


#### Diagnostics - Förlikas (Session 2) - motesbryggan_invite
Analysen av session ett och den fallerande testet för TCK-noll sjuttiofyra B visar oss en kritisk diskrepans i vår QR-hantering.

Vi har tre huvudhypoteser för detta. För det första misstänker vi en diskrepans i datamodellen, där extraheringslogikens ordning inte matchar hur kodorden genereras. För det andra kan det finnas latenta bit-mappningsfel i matrisen, såsom felaktig maskning eller missmatch i BCH-kodade data. Slutligen misstänker vi ett synkroniseringsfel eller en ofullständig tabellmatchning i vår Reed-Solomon implementation.

Den epistemiska falsifieringsfrågan blir därför: om vi isolerar enbart rådata-bitströmmen utan felkorrigering, kan vi då bevisa att modulgittret exakt återspeglar indatans binära struktur?

Om vi fördjupar analysen med "Varför 4-5+", ser vi att roten till problemet inte bara är en bugg i en funktion. Det bottnar i att vi saknar en enhetlig sanning för hur bitströmmen genereras, där olika moduler tolkar ISO-standarden något olika. Vi har byggt komplex algebraisk logik utan att först säkra de strukturella invarianterna i baslagret.

I vår sammanfattning för CYCLE_LOG konstaterar vi därför att TCK-nollsyttiofyra B kräver en arkitektonisk omstart av datamodellen. Vi måste isolera rådata-bitströmmen som en separat, verifierbar nod innan vi återinför Reed-Solomon, för att säkerställa att vårt fundament är helt intakt.
