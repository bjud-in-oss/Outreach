# BYGGCYKEL LOGG: TCK-074B2
**Starttid:** 2026-12-18T10:19:18.729Z
**Modell:** gemini-live-1

---
### INITIAL PROMPT
```
# TCK-074B2: Kameraskanningsbar ISO/IEC 18004 QR-matris (qrMatrix.ts) (Zon 1)

**Måldomän:** `motesbryggan_invite` (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/utils/qrMatrix.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** `TCK-071` måste vara `VERIFIED` (bygger på `qrReedSolomon.ts` och `qrFormatAndVersion.ts`).

## Scenariotriad (ADR-033 & Zon 1 ADR-035)
- **Att följa:** `createQrMatrix` bygger en komplett, skanningsbar ISO/IEC 18004-matris (v1–20, L/M) med 7x7-hörnrutor + vita separatorer, timing, icke-överlappande 5x5-alignment, dark module `4 * v + 9`, växlande upp/ned sicksack, mask `0..7`, råa BCH(15,5)-formatbitar (aldrig datamaskade) och BCH(18,6)-versionsblock (v7+).
- **Att vända om:** Tom text eller överkapacitet kastar `Error` utan tysta catch-block; enbart äkta `boolean` i `modules`.
- **Att förlikas:** 100 % webbläsarren, 0 nya paket, max 250 rader, befintliga tester gröna.

## Destruktiva Handlingssteg
- Inga filer raderas. Skapa `src/features/motesbryggan_invite/utils/qrMatrix.ts` med `save_code` och patcha `src/features/motesbryggan_invite/index.ts`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (under 185 rader, utan `vi.fn`/`vi.spyOn`, utan `WebSocket`/`window`, utan toppnivå-`throw`, importerar från `'../features/motesbryggan_invite/utils/qrMatrix'`, `'../features/motesbryggan_invite/utils/qrFormatAndVersion'` och `'../features/motesbryggan_invite/utils/qrReedSolomon'`) bevisar att:
1. `qrMatrix.ts` (under 250 rader) exporterar `QrMatrix` (`{ version, size, eccLevel, mask, modules }`), `createQrMatrix(text, options)` och `extractCodewordsFromMatrix(matrix)`.
2. Exakt ISO-geometri i `createQrMatrix`:
   - 7x7 finder i `(0,0)`, `(0,size-7)`, `(size-7,0)` med alla 4 ytterhörn svarta (`[0][0]`, `[0][6]`, `[6][0]`, `[6][6]` alla `true`), vit inner-ring (`[1][1]===false`), svart kärna (`[3][3]===true`), vit separator (`[0][7]`, `[7][0]`, `[7][7]` alla `false`), timing rad/kol 6, dark module `[4 * version + 9][8]===true`.
   - Alignment-centra `(cy, cx)` som överlappar finder-hörnen (`cy <= 8 && cx <= 8`, `cy <= 8 && cx >= size - 9`, `cy >= size - 9 && cx <= 8`) hoppas över helt i både ritning och reserveringsmask.
   - Formatbitar (`b14..b0` ur `computeFormatBits`) skrivs **RÅA utan `evaluateMaskBit`**: Kopia 1 på `[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]`; Kopia 2 på `[size-1,8]..[size-7,8]` och `[8,size-8]..[8,size-1]`.
   - Versionsbitar (v7+, `i = 0..17` LSB till MSB ur `computeVersionBits`): övre högra **6x3** på `[rad, size - 11 + kol]` (`rad = 0..5, kol = 0..2`) och nedre vänstra **3x6** på `[size - 11 + kol, rad]`. Överblivna remainder-bitar är alltid `false` före maskning.
3. Ofuskbara tester i minnet:
   - `'Hi'` (`'M'`, v1, `size=21`): `[0][0],[0][6],[6][0],[6][6]` alla `true`; `[0][7],[7][0],[7][7]` alla `false`; `[13][8]===true`; **båda** formatkopiorna avlästa RÅTT (utan `evaluateMaskBit`) matchar `computeFormatBits`; avmaskad byte 0 `(20,20)..(17,19)` är `0x40`, byte 3 `(9,18)..(12,17)` är `0x90`; `extractCodewordsFromMatrix` matchar `encodeQrPayload('Hi', 'M').codewords`.
   - `'https://motesbryggan.se'` (`'M'`, v2, `size=25`): alignment i `(18,18)` intakt och `extractCodewordsFromMatrix` ger exakt 44 bytes lika med `encodeQrPayload`.
   - 140-bytes `sms:`-text (`'M'`, v7+): både övre högra 6x3 och nedre vänstra 3x6 matchar `computeVersionBits`, och `extractCodewordsFromMatrix` matchar `encodeQrPayload` (196+ bytes).
4. `index.ts`: re-exporterar `./utils/qrMatrix`; `pnpm verify` ger exit 0.
5. Bitordning i formattestet (viktigt): för både Kopia 1 och Kopia 2 motsvarar index `i = 0` MSB (`bit 14`, dvs. `1 << (14 - i)`) och `i = 14` LSB (`bit 0`, dvs. `1 << 0`) — inte `1 << i`.

```


#### 1a Att följa: Intention & Nytta
Det här är en otroligt viktig pusselbit för att skapa en helt pålitlig, digital inbjudan som fungerar offline. Genom att själva koda ISO/IEC 18004-standarden med korrekt geometri, finder, separatorer och råa formatbitar garanterar vi att vanliga mobilkameror kan läsa inbjudningar direkt från skärmar eller utskrifter, helt utan serveranrop. Vi håller oss strikt i Zon 1 där ingen personlig data rörs och säkerställer att koden är modulär och lätt att underhålla.


#### 0a Att vända om: Kontraktsaudit
Jag tar vid som *Att vända om*. Innan vi rör källkoden inspekterar jag avtalet och kontraktspremisserna för QR-matrisen.

Först och främst: FSD-omfånget är helt slutet till domänen `motesbryggan_invite`. Vi rör inga andra domäner.

För det andra: noll tysta catch-block. Tom text eller indata som överstiger kapaciteten för den valda versionen och ecc-nivån måste kasta ett explicit `Error`. Variablerna i `modules` måste endast bestå av äkta booleans.

För det tredje: mekanisk förankring mot ISO-standarden. Finder-mönstret och separatorer ritas exakt, och alignment-centra som överlappar med finder-hörnen hoppas över helt. Formatbitarna skrivs **rått** utan att evalueras med `evaluateMaskBit`, med strikt bitordning där MSB ligger först.

Slutligen kontrollerar vi fil- och radgränser mekaniskt för att motverka monoliter. All logik stannar inom domänen `motesbryggan_invite` och verifieras av vårt AST-skript. Vi är redo att starta. `pnpm bygg` påbörjas nu.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har kartlagt domänen och gått igenom de befintliga modulerna under `motesbryggan_invite`.

De existerande utilitys­modulerna för Reed Solomon-kodning, QR-geometri och versionspecifikationer är på plats och fungerar som förutsättning. Nu går jag vidare till att modellera kontraktet för själva QR-matrisen i `qrMatrix.ts`, och säkerställa att allt re-exporteras korrekt i domänens `index.ts`.


#### 2b Att följa: 3 Alternativ
För att bygga en mekaniskt tillförlitlig ISO-kodare behöver vi bryta oss loss från förenklade antaganden. Här är tre ortogonala arkitektoniska alternativ för att lösa kontraktet.

### Resonemang för systemgränser
Innan vi väljer väg måste vi notera de hårda kraven: noll externa paket, absolut max 250 rader, exakta bitoperationer för format- och versionsblock, och att formatbitar måste skrivas rått utan maskning. Alla tillvägagångssätt måste avvisa ogiltig input omedelbart.

---

### Alternativ 1: Direkt Geometrisk Mappning

**Koncept:** Vi skapar ett rörligt tvådimensionellt booleskt rutnät (`boolean[][]`) av rätt storlek. Algoritmen ritar ut finder-mönster, separatorer och timers, exkluderar överlappande alignment-centra, applicerar format- och versionsbitar, och fyller till sist data via sicksack-mönstret innan maskning 0–7 körs.

* **Fördel:** Tydlig, sekventiell mental modell; hög prestanda vid direkt skrivning till minnet.
* **Risker:** Hög risk för komplex logik och off-by-one-fel i koordinathantering; risk att radas upp över 250 rader om koden inte snävas in extremt.

### Alternativ 2: Funktionell lagersammansättning / Immutabel Pipeline

**Koncept:** Vi separerar stegen i en ren funktionskedja (pipeline): 1. Initialisera tom matris. 2. Reservera statiska zoner (finders, timings, alignment-center) immutabelt. 3. Skriv råa formatbitar direkt på


#### 2c Att vända om: Resiliensgranskning
För att granska resiliensen i dessa alternativ behöver vi pröva dem mot systemets absoluta gränser: noll externa paket, strikta radgränser och kravet på omedelbar felhantering.

**Alternativ 1: Direkt Geometrisk Mappning**
Den uppenbara risken här är att mutera en delad matris i realtid. Om ett fel inträffar halvvägs—vi tänker oss en krasch i zick-zack-algoritmen eller en off-by-one vid alignment-centra—lämnas matrisen i ett ofullständigt, korrupt tillstånd. Utan transaktionskontroll riskerar vi att sprida defekter genom felkanaler istället för att kasta ett rent fel. Dessutomtenderar procedural kod av denna typ att svälla snabbt, vilket strider direkt mot gränsen på max 250 rader.

**Alternativ 2: Funktionell lagersammansättning / Immutabel Pipeline**
Att skapa oföränderliga lager adresserar mutabel korruption, men skapar en annan sårbarhet: enorm minnesallokering och Garbage Collection-tryck, särskilt vid högre QR-versioner (v20 kräver matriser på 177x177). Dessutom tenderar kedjor av array-transformationer att bli extremt långrandiga och oförutsägbara när det kommer till att strikt hålla sig under 250 rader källkod.

**Syntes och källkodskonsekvens**
När vi väger dessa risker mot varandra ser vi att varken ren mutabel state eller djup immutabel omkomponering naturligt uppfyller kraven på både resiliens och radbudget.

Vår enda fungerande väg framåt är en **enkapsulerad single-pass-konstruktion**: vi allokerar matrisen en gång, validerar alla ingångsvillkor och ritar sedan strukturen metodiskt, där varje skrivning verifierar gränser innan den utförs. Vid minsta avvikelse eller tom input kastar vi ett `Error` omedelbart, utan tysta catch-block. För att hålla oss under 250 rader kommer vi att använda strama, återanvändbara hjälpfunktioner för bitoperationer och maskritning, vilket eliminerar kodduplicering och säkerställer att vi uppfyller den obligatoriska bitordningen (MSB till LSB i samtliga formatkopior).


#### 2d Att förlikas: Mättnad
Efter att ha vägt riskerna ser vi att varken ren mutation eller djup immutabel komposition håller under de strikta kraven.

Det vinnande alternativet – en enkapsulerad single-pass-konstruktion – är den enda väg som harmoniserar prestanda, minnesresiliens och radbudget. Genom att allokera matrisen en gång, kombinera strikt gränskontroll vid varje skrivning och använda strama hjälpfunktioner för bitoperationer, eliminerar vi både risken


#### 3a Att följa: Transient Testspecifikation
Vi bygger ett hermetiskt enhetstest i minnet som verifierar geometrisk korrekthet och bitplacering genom att direkt inspektera matrisens inre tillstånd.
Testsviten kontrollerar strukturella grundbultar såsom separatorer, dark modules och alignment-mönster utan användning av syntetiska spioner.
Kontroll- och formatbitar valideras vid både låga och höga versionsnivåer för att säkerställa att råbitar skrivs korrekt.
Vi genomför även en fullständig reversibel verifiering där extraherad payload-data jämförs mot källkodningen för att garantera skanningsbarhet.
Slutligen säkerställer vi systemisk resiliens genom att bekräfta att tomma strängar och överkapacitet kastar förväntade fel i de faktiska felkanalerna.


#### 3b Att följa: Källkodsspecifikation
Vi skapar nya `qrMatrix.ts` under domänen `motesbryggan_invite för att isolera hela algoritmen för ISO/IEC 18004-matriskonstruktion från befintliga moduler. Filen renodlar internt ansvar genom att separera den geometriska ritlogiken från bitextraheringen. Modulen importerar och koordinerar direkt hjälpfunktioner från `qrFormatAndVersion.ts` och `qrReedSolomon.ts` för att säkerställa att kontroll- och formatstrukturer skrivs deterministiskt. I `index.ts` re-exporterar vi säkert den nya funktionen och tillhörande typer i en renodlad barrel-audit. Hela lösningen underordnas FSD-gränser och radbegränsningar för att garantera långsiktig underhållbarhet utan tredjepartsberoenden.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet är godkänt: vi skapar `qrMatrix.ts` för att isolera ISO/IEC 18004-matrisens geometri, maskning och råa format- och versionsbitar. Modulen koordinerar direkt med `qrFormatAndVersion.ts` och `qrReedSolomon.ts`, och vi re-exporterar funktionerna säkert i `src/features/motesbryggan_invite/index.ts`. Fas 2 exekveras strikt webbläsarrent utan nya paket och verifieras in-memory med ett hermetiskt Vitest-test. Genom att strikt följa FSD-gränser och radbegränsningar säkerställer vi full resiliens utan oönskad tillståndspåverkan.
