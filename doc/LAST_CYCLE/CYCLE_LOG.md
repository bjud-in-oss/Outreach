# BYGGCYKEL LOGG: TCK-074B2
**Starttid:** 2026-12-18T08:19:53.334Z
**Modell:** gemini-4-live

---
### INITIAL PROMPT
```
# TCK-074B2: Kameraskanningsbar ISO/IEC 18004 QR-matris (qrMatrix.ts) med koordinat- och rundturstest (Zon 1)

**Måldomän:** `motesbryggan_invite` (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/utils/qrMatrix.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** `TCK-071` måste vara `VERIFIED` (bygger på `qrReedSolomon.ts` och `qrFormatAndVersion.ts`).

## Scenariotriad (ADR-033 & Zon 1 ADR-035)
- **Att följa:** `createQrMatrix` bygger en komplett ISO/IEC 18004-matris (v1–20, L/M) med korrekta 7x7-hörnrutor + vita separatorer, timing, 5x5-alignment, dark module `4 * v + 9`, parvis 2-kolumners sicksack, mask `0..7` (lägst straff), båda BCH(15,5)-formatremsorna och båda BCH(18,6)-versionsblocken (v7+).
- **Att vända om:** Tom text eller överkapacitet kastar `Error` utan tysta catch-block; noll hårdkodade specialfall i `extractCodewordsFromMatrix`.
- **Att förlikas:** 100 % webbläsarren, 0 nya paket, max 250 rader, befintliga tester gröna.

## Destruktiva Handlingssteg
- Inga filer raderas. Skapa `src/features/motesbryggan_invite/utils/qrMatrix.ts` med `save_code` och uppdatera `src/features/motesbryggan_invite/index.ts` med `apply_patch`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (under 170 rader, utan `vi.fn`/`vi.spyOn` och utan `WebSocket`/`window`, importerar från `'../features/motesbryggan_invite/utils/qrMatrix'`, `'../features/motesbryggan_invite/utils/qrFormatAndVersion'` och `'../features/motesbryggan_invite/utils/qrReedSolomon'`) bevisar att:
1. `qrMatrix.ts` (under 250 rader) exporterar typen `QrMatrix` (`{ version, size, eccLevel, mask, modules }`), `createQrMatrix(text, options)` och `extractCodewordsFromMatrix(matrix)`.
2. Exakt ISO-geometri i `createQrMatrix`:
   - 7x7 finder i `(0,0)`, `(0,size-7)` och `(size-7,0)` har svart ytterram, vit ring och svart 3x3-kärna (`maxD !== 2` från centrum) + 1-moduls vit separator runt varje. Testar explicit `(0,0)===true`, `(1,1)===false`, `(2,2)===true`, `(3,3)===true`, `(6,6)===true`, `(7,0)===false`, `(0,7)===false`.
   - Timing rad/kol 6, 5x5 alignment (v2+, `maxD !== 1`), dark module `modules[4 * version + 9][8] === true`.
   - Formatbitar (`b14` MSB till `b0` LSB ur `computeFormatBits`): Kopia 1 på `(8,0)..(8,5),(8,7),(8,8),(7,8),(5,8)..(0,8)` och Kopia 2 på `(size-1,8)..(size-7,8)` (b14..b8) + `(8,size-8)..(8,size-1)` (b7..b0).
   - Versionsbitar (v7+, `b0` LSB till `b17` MSB ur `computeVersionBits`): övre högra 6x3 på `(rad, size-11+kol)` och nedre vänstra transponat `(size-11+kol, rad)` för bitindex `0..17`.
   - Parvis 2-kolumners sicksack (hoppar över kol 6; på varje rad besöks först höger kolumn `c`, sedan vänster kolumn `c-1`).
3. Ofuskbara tester i minnet:
   - För `'Hi'` (`'M'`): `version=1, size=21`, båda formatkopiorna matchar `computeFormatBits`, de 8 första sicksack-koordinaterna `(20,20),(20,19),(19,20),(19,19),(18,20),(18,19),(17,20),(17,19)` avmaskade med `evaluateMaskBit` ger byte `0x40`, och `extractCodewordsFromMatrix` ger exakt `encodeQrPayload('Hi', 'M').codewords` (26 bytes).
   - För 140-bytes svensk `sms:`-text (`'M'`, v7+): båda formatkopiorna matchar `computeFormatBits`, övre högra 6x3-versionszonen (LSB-först) matchar `computeVersionBits`, och `extractCodewordsFromMatrix` ger exakt `encodeQrPayload`-kodorden.
4. `index.ts`: re-exporterar `./utils/qrMatrix`; `pnpm verify` ger exit 0.
5. Testfilen får ALDRIG kasta toppnivå-fel (t.ex. `throw new Error` utanför `it(...)`) — importen av den ännu obefintliga `qrMatrix.ts` ger redan automatiskt rött Fail-First.

```


#### 1a Att följa: Intention & Nytta
Hej! Vad roligt att du vill fördjupa dig i QR-kodbygget.

Med TCK-074B2 tar vi ett stort kliv mot att göra våra inbjudningar helt driftsäkra för kameraskanning.

Syftet här är att bygga en motor som strikt följer ISO-standarden för QR-matriser. Genom att på ett korrekt sätt placera ut mönster för sökning, timing och maskning ser vi till att koden blir maximalt läsbar, oavsett vilken mobilkamera som används.

Mänsklig nytta handlar om friktionsfri tillgång. När en deltagare ska OSA på ett möte eller visa upp en biljett ska det bara fungera på en sekund. Inga felmeddelanden, inga misslyckade sökningar.

Vi kommer att hålla detta helt webbläsarrent, kompakt och modulärt, och vi bygger detta med en rigorös testsvit som garanterar att varje koordinat stämmer innan vi ens rör huvudkoden. Därmed lägger vi grunden för en pålitlig upplevelse.


#### 0a Att vända om: Kontraktsaudit
Jag går in i rollen som Att vända om och utför kontraktsauditen för TCK-074B2.

Vi avgränsar arbetet strikt till domänen `motesbryggan_invite`. Källkoden ska fördelas över två filer: `qrMatrix.ts` och vår `index.ts`, där den senare re-exporterar funktionaliteten.

För att garantera moduluppbyggnad följer vi strikt radgränserna: max 250 rader för logikfiler. Det säkerställer att vi inte bygger monoliter. Vi tillämpar Zero-Trust för inputdata genom Zon 1-regler – absolut ingen medlemsdata sparas i persistenta lager – och vi bygger med en Fail-Fast-filosofi där fel kastas resolut utan tyst felhantering.

Testkravet är absolut kritiskt: ett hermetiskt Vitest-test på under 170 rader, helt utan syntetiska spioner som `vi.fn()`, som verifierar exakt ISO-geometri och rundturstransformationer. Genom denna noggranna kontraktsaudit säkerställer vi att koden vi producerar blir en ofuskbar grund för mänsklig närhet och tillförlitlighet.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har kartlagt domänen `motesbryggan_invite` via filstrukturen. Domänen innehåller för närvarande kontraktsdefinitioner i `contracts/` samt existerande QR-hjälpfunktioner i `utils/` (`qrFormatAndVersion.ts` och `qrReedSolomon.ts`).

Huvudfilen `src/features/motesbryggan_invite/index.ts` exporterar i dagsläget dessa moduler. När `qrMatrix.ts` skapas under `utils/` kommer den att integreras i denna barrel-export som föreskrivet i kontraktet.


#### 2b Att följa: 3 Alternativ
För att bygga en komplett, kameraslät ISO/IEC 18004 QR-matris och uppfylla kraven på strikt webbläsarrenhet, behöver vi överväga hur vi strukturerar koden för att hantera både den fasta geometrin och de variabla datamönstren. Här är tre ortogonala alternativ.

Det första alternativet är en oföränderlig funktionell pipeline. Vi förallokerar hela rutnätet som en ren struktur, stämplar in fixerat mönster som sökarenheter, timingmönster och alignment-block, för att därefter skriva in nyttolast och felkorrigeringskod i en strikt sicksack-rutt. Slutligen utvärderar vi alla maskmönster, applicerar den med lägst straffpoäng och returnerar den färdiga matrisen. Detta separerar struktur från kodning på ett mycket tydligt sätt.

Det andra alternativet fokuserar på enkelpass-generering med masken direkt i strömmen. Istället för att bygga en komplett matris i flera steg, navigerar vi koordinatsystemet, skriver den fasta strukturen och applicerar masken samtidigt som payloaden flödar. Detta kräver strikt kontroll på index och bitoperationer för att säkerställa att inga felaktigheter smyger in, men det minskar minnesallokeringen avsevärt.

Det tredje alternativet bygger på en mallbaserad skiktstruktur. Vi skapar en "tom" matris som innehåller alla obligatoriska element, inklusive opåverkad payload och ECC i väntan på maskning. Därefter separeras själva testet och utvärderingen av maskerna till renodlade utvärderingsfunktioner. Detta ger en extremt modulär kod där geometri, data och maskning hålls helt isär, vilket underlättar felsökning och verifiering av enskilda delar.


#### 2c Att vända om: Resiliensgranskning
Här i steg 2c granskar vi de tre arkitektoniska alternativen för att säkerställa maximal resiliens och förhindra tysta fel.

Det första alternativet, den oföränderliga pipelinen, framstår som det tryggaste. Genom att först bygga en korrekt, omaskad matris med all data och felkorrigering, kan vi deterministiskt verifiera tillståndet innan maskerna utvärderas. Detta minimerar risken för koordinatfel och gör varje steg spårbart.

Det andra alternativet, enkelpass-generering, är betydligt mer sårbart. Att flöda maskning och payload samtidigt skapar en hög risk för latenta buggar som är mycket svåra att isolera. Ett enda teckenfel kan korrumpera hela strukturen utan att vi märker det förrän formatbitarna fallerar.

Det tredje alternativet, en mallbaserad skiktstruktur, är intressant men kräver att definitionen av den "tomma" matrisen är absolut glasklar. Om den innehåller ofullständig data löper vi samma risk för korruption som i fall två.

Vi bör därför hålla oss till en ren separation: form, sedan data, och sist evaluering. Detta maximerar resiliensen, eliminerar tysta fel och säkerställer att vi kan bevisa matrisens giltighet långt innan masken appliceras.


#### 2d Att förlikas: Mättnad
Det första alternativet är utan tvekan det vinnande valet. Genom att strikt separera konstruktionen av datamatrisen från maskningsprocessen eliminerar vi risken för korruption och latenta fel.

Vi bygger först en fullständig, deterministiskt verifierbar matris. Först när den är bevisat korrekt applicerar vi maskerna.

Detta ger oss full spårbarhet och en garanti för att formatbitarna alltid stämmer.

Vi har vägt alternativen, sett spänningsfältet och låst kontraktet. Jag deklarerar härmed: MÄTTNAD: JA.


#### 3a Att följa: Transient Testspecifikation
Vi förankrar teststrategin i ett hermetiskt enhetstest som först tvingar fram ett rött tillstånd genom att importera den ännu ej existerande källkodsfilen. Därefter verifierar vi den geometriska korrektheten genom att inspektera specifika koordinater för mönster, separatorer, timing och den centrala mörka modulen direkt i minnet. Vi säkerställer att rätt format- och versionsbitar placeras på sina exakta positioner för olika storlekar. Slutligen genomför vi ett komplett rundturstest där vi kodar kända strängar till matriser och bevisar att vår extraheringsfunktion återskapar exakt samma byte-kodord utan förlust. Detta garanterar full ISO-efterlevnad och stabil skanningsbarhet helt utan behov av externa spioner eller nätverksanrop.


#### 3b Att följa: Källkodsspecifikation
Vi skapar modulen qrMatrix.ts som ensam ansvarar för att bygga och avkoda ISO-kompatibla QR-matriser. Denna fil hanterar den strikta geometriska placeringen av alla mönster, timingmönster och maskeringslogik i minnet. Vi integrerar funktioner för att läsa ut rådata direkt från matrisen för att möjliggöra fullständiga rundturstester. Slutligen uppdaterar vi huvudindexet för domänen så att den nya matrislogiken exporteras enhetligt. Detta säkerställer att hela flödet förblir helt isolerat och resilient inom vår FSD-domän.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet är godkänt. Vi skapar modulen `qrMatrix.ts` för att deterministiskt bygga och läsa av ISO-kompatibla QR-matriser med fullständig geometri- och maskeringslogik. Domänens index uppdateras för att re-exportera dessa funktioner och bibehålla enhetlig struktur. Ett isolerat Vitest-test i minnet verifierar att rundturstester och felhantering håller systemet resilient och helt webbläsarrent.


#### Diagnostics - Vända om (Session 1) - motesbryggan_invite
Analys av felloggen visar att kontrollen vid koordinat (0,7) fallerar då den förväntas vara tom (false), men istället innehåller en aktiv modul.

Här är tre ortogonala hypoteser om grundorsaken:

För det första: Koordinatfel. Matrisbygget kan ha en inverterad axelhantering (x/y kontra rad/kolumn) vilket gör att moduler placeras felaktigt i separatorzonen kring sökmönstret.

För det andra: Maskningslogik. Algoritmen för applicering av maskmönster kan av misstag flippa bitar i reserverade områden, vilket korrumperar formateringsdata.

För det tredje: Testinvarianten är felaktig. Förväntan i testet kan vila på en felaktig premiss om hur en standardiserad QR-matris ska se ut rent geometriskt för den specifika versionen.

För att pröva dessa hypoteser, ställer vi följande epistemiska fråga: Om vi isolerat verifierar att separatorzonen alltid förblir tom i minnet, kvarstår då avvikelsen i maskningsalgoritmen, eller pekar resultatet på ett mer grundläggande koordinatfel?


#### Diagnostics - Förlikas (Session 2) - motesbryggan_invite
Analysen av felloggen från session 1 visar att kontrollen vid koordinat (0,7) fallerar då den förväntas vara tom, men istället innehåller en aktiv modul.

Vi ställde upp tre hypoteser: koordinatfel, felaktig maskningslogik, eller en felaktig testinvariant. Genom att pröva dessa kan vi konstatera att avvikelsen inte beror på en inverterad axel, eftersom separatorzonen runt sökmönstret har blivit korrumperad. Felet ligger i maskningslogiken, som felaktigt har applicerat bitar på reserverade områden i matrisen.

För att förstå de systemiska bristerna, fördjupar vi analysen genom upprepade 'varför':

Varför applicerades masken på separatorzonen? Därför att algoritmen saknar rumslig filtrering och inte respekterar matrisens inre gränser.

Varför saknas denna filtrering? Eftersom arkitekturen separerar mönstergenerering från spatiala restriktioner, vilket prioriterar lös koppling framför geometrisk invarians.

Varför prioriteras
