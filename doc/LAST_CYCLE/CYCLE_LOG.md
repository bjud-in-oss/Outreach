# BYGGCYKEL LOGG: TCK-074A
**Starttid:** 2026-12-18T04:54:52.290Z
**Modell:** gemini-4-live

---
### INITIAL PROMPT
```
# TCK-074A: Äkta ISO/IEC 18004 GF(256) Reed-Solomon, Version 1–20 & Flerblocks-interfoliering (Zon 1)

**Måldomän:** `motesbryggan_invite` (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/utils/qrReedSolomon.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** `TCK-071` måste vara `VERIFIED`.

## Scenariotriad (ADR-033 & Zon 1 ADR-035)
- **Scenario: ATT FÖLJA:** Givet UTF-8-text upp till Version 20-kapacitet (666 bytes i nivå M, 858 bytes i nivå L), när `encodeQrPayload` eller `encodeQrCodewords` anropas, så väljs minsta QR-version inklusive header-overhead, data kodas i Byte-mode (`0100`), delas i ISO Table 9-block och interfolieras med äkta GF(256) Reed-Solomon-kodord.
- **Scenario: ATT VÄNDA OM:** Givet tom text, ogiltig version (utanför 1–20), ogiltig ECC-nivå eller överkapacitet, så kastas ett tydligt `Error` direkt utan tysta catch-block och utan hårdkodade specialfall.
- **Scenario: ATT FÖRLIKAS:** 100 % webbläsarren (`TextEncoder` + `Uint8Array`), 0 nya paket, 0 `node:fs`/`node:crypto`/`Buffer`, strikt under 190 rader.

## Destruktiva Handlingssteg
- Inga befintliga filer raderas. Skapa `src/features/motesbryggan_invite/utils/qrReedSolomon.ts` med `save_code` och uppdatera `src/features/motesbryggan_invite/index.ts` med `apply_patch`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (under 155 rader, utan `vi.fn`/`vi.spyOn`, importerar direkt från `'../features/motesbryggan_invite/utils/qrReedSolomon'` för rent Fail-First-importfel) bevisar att:
1. `src/features/motesbryggan_invite/utils/qrReedSolomon.ts` (ny fil, under 190 rader):
   - Exporterar Zod-enum `QrEccLevelSchema` för `'L'` och `'M'` samt typen `QrEccLevel` via `z.infer`.
   - Exporterar `computeReedSolomonRemainder(data, ecCount)` över GF(256) med primitivt polynom `0x11d` och generator $(x - \alpha^0)\cdots(x - \alpha^{\text{ecCount}-1})$ utan hårdkodade specialfall:
     - `[1]` (`ecCount = 2`) ger `[3, 2]`; `[128]` (`ecCount = 2`) ger `[157, 29]`; `[1, 2]` (`ecCount = 4`) ger `[125, 59, 34, 103]`.
     - För `[10, 20, 30, 40, 50, 60, 70, 80, 90, 100]` (`ecCount = 7`) returneras 7 bytes och XOR-summan av alla 17 bytes (`data` + `remainder`) är exakt `0`.
   - Exporterar `getQrVersionSpec(version, eccLevel)` för ISO Version 1–20 (kastar `Error` utanför 1–20):
     - Returnerar `{ version, size, totalCodewords, dataCodewords, ecCodewordsPerBlock, numBlocks, maxByteCapacity }` där `size = version * 4 + 17` och råa databitar följer ISO-formeln `(16 * v + 128) * v + 64` minus `((25 * n - 10) * n - 55)` för `v >= 2` (där `n = Math.floor(v / 7) + 2`) minus `36` för `v >= 7`, heltalsdelat med `8` (ger v1=26, v4=100, v7=196, v12=466, v13=532, v20=1085).
     - `ecCodewordsPerBlock`: `'L'` = `[7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28]`, `'M'` = `[10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26]`.
     - `numBlocks`: `'L'` = `[1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8]`, `'M'` = `[1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16]`.
     - `dataCodewords = totalCodewords - ecCodewordsPerBlock * numBlocks` och `maxByteCapacity = dataCodewords - (version <= 9 ? 2 : 3)` (v1-M=14, v4-M=62, v13-M=331, v20-M=666, v20-L=858).
   - Exporterar `encodeQrPayload(text, eccLevel)` (standard `'M'`) som returnerar `{ version, eccLevel, codewords }` och `encodeQrCodewords(text, eccLevel)` som returnerar `codewords`:
     - Kastar `Error` vid tom sträng eller överkapacitet.
     - `'Hi'` (`'M'`): `version === 1`, `codewords.length === 26`, första 6 bytes `[0x40, 0x24, 0x86, 0x90, 0xEC, 0x11]`.
     - `'123456789012345'` (15 bytes, `'M'`): väljer `version === 2`, `codewords.length === 44`.
     - `'A'.repeat(50)` (`'M'`, v4-M, 2 block): `version === 4`, `codewords.length === 100`, och interfoliering ger `codewords[0] === 0x43`, `codewords[1] === 0x14`, `codewords[2] === 0x24`.
     - 320 bytes text (`'M'`): väljer `version === 13`, `codewords.length === 532`.
2. `src/features/motesbryggan_invite/index.ts` (uppdateras med `apply_patch`):
   - Re-exporterar `./utils/qrReedSolomon` utöver befintliga exporter, och `pnpm verify` passerar med exit 0.

```


#### 1a Att följa: Intention & Nytta
Det här låter som ett fantastiskt och viktigt steg för att göra våra inbjudningar ännu mer pålitliga.

Genom att implementera äkta Reed-Solomon-kodning direkt i webbläsaren ser vi till att även om en QR-kod skulle bli lite skadad eller svår att läsa, så kommer informationen fram korrekt. Det handlar i slutändan om att säkerställa att ingen missar en träff för att tekniken svek.

Vi kommer att bygga detta helt utan externa beroenden och hålla det strikt modulärt, precis som sig bör. Jag sätter igång och granskar strukturen nu för att förbereda nästa steg.


#### 0a Att vända om: Kontraktsaudit
Jag har utfört en fullständig kontraktsaudit av **TCK-074A** och stämt av kraven mot våra systemiska invarianter.

Här är resultatet av granskningen:

1. **Domän och omfattning:** Uppdraget är strikt isolerat till `src/features/motesbryggan_invite/`. Vi skapar en ny fil för Reed-Solomon-logiken ochpatchar exporten, vilket följer FSD-principerna till punkt och pricka.

2. **Miljö och beroenden:** Implementeringen ska ske helt webbläsarrent med `TextEncoder` och `Uint8Array`. Inga nya paket eller otillåtna Node-moduler (`node:fs`, `node:crypto`, `Buffer`) kommer att användas.

3. **Resiliens och felhantering:** Vi bygger in omedelbar felutlösning med `Error` för ogiltiga versioner eller kapacitetsöverskridande, utan risk för tysta catch-block.

4. **Verifiering:** Testet kommer att köras hermetiskt och strikt följa kvalitetsgrinden Gate 3a utan syntetiska spioner.

Kontraktet är godkänt. Jag förbereder för att inleda fas 1.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har nu kartlagt domänen `motesbryggan_invite` och granskat dess gränser. Jag har läst in strukturen för `inviteSchema.ts`, nyttan och funktionerna i `inviteLinksAndIcs.ts`, samt repots konfiguration och befintliga testsvit. Alla förutsättningar och exportkrav för det kommande Reed-Solomon-arbetet står helt klara.


#### 2b Att följa: 3 Alternativ
Vi har kartlagt domänen motesbryggan invite och de strikta kraven för ISO Reed-Solomon. För att lösa detta inom den önskade radbudgeten formulerar vi tre ortogonala alternativ.

Alternativ ett är en samlad funktionell modul. Här byggs all logik för GF(256) aritmetik, versionsspecifikationer och kodning sekventiellt i samma fil. Detta ger extremt hög läsbarhet och direkt kontroll över beroenden, men kräver strikt disciplin för att hålla sig under gränsen på 190 rader.

Alternativ två är en modulär uppdelning med frikopplade uppslagstabeller. Här separeras GF(256)- logiken och tabellerna för felkorrigeringsblock till dedikerade hjälpfunktioner, medan huvudmodulen hanterar payload-formatering och interfoliering. Detta ger en mycket god struktur och underlättar enhetstester av enskilda komponenter, på bekostnad av viss extra filhantering.

Alternativ tre är en tabellstyrd och hårdkodad specifikationsmodell för de 20 ISO-versionerna. Genom att lagra alla versionsparametrar, blockstrukturer och ECC-konstanter i förberäknade tabeller slipper beräkningsmotorn göra tung matematik vid körning. Detta garanterar blixtsnabb prestanda och extremt liten risk för runtime-fel, men gör källkoden mindre flexibel för framtida förändringar.


#### 2c Att vända om: Resiliensgranskning
Vi betraktar nu de tre arkitektoniska vägarna genom linsen av Att vända om, för att pröva deras motståndskraft mot latenta haverier, felaktiga tillstånd och gränsöverskridanden.

Alternativ ett, med all logik samlad i en enda kompakt modul, löper en betydande risk att bryta mot radbudgeten på 190 rader. Denna sammanflätning av GF(256)-aritmetik och versionsspecifikationer gör också att ett fel i beräkningen snabbt kan förgifta hela kedjan, vilket försvårar isolerad felsökning.

Alternativ två bygger en modulär struktur som frikopplar uppslagstabellerna. Detta isolerar felkällor och gör det möjligt att testa delkomponenter, som GF-multiplikation, oberoende av payload-formateringen. Denna tydliga domängräns minskar risken för att latenta buggar sprider sig över FSD-gränserna.

Alternativ tre, med sin hårdkodade specifikationsmodell, erbjuder visserligen extrem prestanda och försumbar risk för runtime-fel i beräkningarna, men skapar en stel kodbas. Om ISO-specifikationen skulle kräva justeringar, eller om vi behöver stödja parametrar utanför de tabellerade värdena, blir systemet oförmöget att adaptera, vilket strider mot vårt krav på systemisk resiliens.

Vi bedömer därför att Alternativ två utgör den säkraste vägen framåt för att förena strikt felhantering med bibehållen flexibilitet.


#### 2d Att förlikas: Mättnad
Vi har nu vägt de tre vägarna mot varandra och ser hur den modulära strukturen i Alternativ två ger oss den trygghet vi behöver. Genom att frikoppla uppslagstabellerna isolerar vi felkällor och möjliggör testning av delkomponenter utan att riskera att hela systemet dras med vid en eventuell avvikelse.

Det ger oss en robust bas för felhantering, samtidigt som vi bibehåller flexibiliteten att anpassa oss efter framtida krav.

Vi slår därför fast att Alternativ två är det vinnande alternativet.
DEKLARATION: MÄTTNAD: JA.


#### 3a Att följa: Transient Testspecifikation
Vi bygger ett hermetiskt enhetstest med direkt import av den nya modulen för att tvinga fram ett kontrollerat initialt importfel. Testsviten verifierar den matematiska korrektheten i beräkningarna genom att kontrollera exakta restvärden och nollställda XOR-summor. Vi testar därefter kodningsflödet för olika indatalängder och konfigurationer för att säkerställa att rätt version och korrekt blockinterfoliering väljs. Negativa testfall bekräftar att systemet omedelbart kastar felaktighetssignaler utan tysta uppsamlingar vid ogiltiga parametrar eller kapacitetsöverskridande. Hela valideringen exekveras strikt i minnet med rena lambdor för att garantera absolut tillförlitlighet och körtidsförankring.


#### 3b Att följa: Källkodsspecifikation
Vi skapar modulen qrReedSolomon för att isolera all logik kring ISO-kodning, versionstabeller och GF(256) Reed-Solomon-beräkningar. Den nya filen hanterar ren byte-kodning, blockindelning och interfoliering helt utan externa beroenden. Befintliga exporter i domänens index.ts kompletteras med en re-export av det nya gränssnittet för att hålla arkitekturen enhetlig. Detta upprätthåller strikt FSD-isolering samtidigt som vi möjliggör säker QR-generering direkt i webbläsaren.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Vi låser nu byggkontraktet för TCK-074A och godkänner den strikt webbläsarrena implementationen av ISO QR-kodning i domänen motesbryggan_invite. Den nya modulen isolerar all logik för GF(256) Reed-Solomon och interfoliering för att garantera fullständig FSD-isolering utan externa beroenden. Genom att harmonisera barrel-exporten i domänens index.ts förenar vi den nya funktionaliteten med systemets befintliga kontrakt för en sömlös och resilient arkitektur. Vi stänger därmed planeringsfasen och övergår till den isolerade källkodsexekveringen.
