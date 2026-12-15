# BYGGCYKEL LOGG: TCK-MAINT-070C2
**Starttid:** 2026-12-15T20:16:25.882Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
# TCK-MAINT-070C2: Synka critiqueTriage.ts mot verkliga rubriker, bevara historik och töm Papperskorg

**Måldomän:** scripts
**Målfiler:** `scripts/lib/critiqueTriage.ts`, `scripts/__tests__/critiqueTriage.test.ts`
**Förutsättning:** `TCK-070` måste vara `VERIFIED`.

## Mekanisk Acceptans
1. Uppdatera `scripts/lib/critiqueTriage.ts` (< 130 rader) i **ETT enda `apply_patch`-anrop** med följande exakta rubrikkonstanter:
   - `const H2_BATCH = '## 2. Köade Batch-förbättringar';`
   - `const H3_AVVISADE = '## 3. Avvisade & Vederlagda Förslag';`
   - `const H4_PAPPERSKORG = '## 4. Papperskorg (Makulerade & Inaktuella Beslut)';`
   - Behåll exporterade signaturer: `omprioriteraBatchForbattringar(improvementsPath: string, obsoletePatterns?: string[]): void` och `hanteraKonstruktivKritik(kritik: string, improvementsPath: string): void`.
   - Ta bort oanvänd `import * as path from 'path';`.
   - **Bevarande:** Allt i filen före `H2_BATCH` (inkl. `## 1.` och `## 2. Historik & Lärdomar...`) samt befintliga poster under `H3_AVVISADE` lämnas helt orörda.
   - **`omprioriteraBatchForbattringar`:** Tömmer gamla poster i `H4_PAPPERSKORG` allra först (nollställer papperskorgen varje körning), flyttar poster från `H2_BATCH` som matchar `obsoletePatterns` till `H4_PAPPERSKORG`, sorterar kvarvarande poster i `H2_BATCH` i ordningen `HOG` -> `MEDEL` -> `LAG` och skriver tillbaka filen med prefix + `H2_BATCH` + `H3_AVVISADE` + `H4_PAPPERSKORG`.
   - **`hanteraKonstruktivKritik`:** Auto-initierar saknade sektioner (`H2_BATCH`, `H3_AVVISADE`, `H4_PAPPERSKORG`) längst ned utan att röra befintligt innehåll; lägger `AVVISAD_FELAKTIG` under `H3_AVVISADE`, `MAKULERAD_INAKTUELL` under `H4_PAPPERSKORG` och övrig kritik under `H2_BATCH`.
2. Ny testfil `scripts/__tests__/critiqueTriage.test.ts` (< 95 rader, utan `vi.fn()`/`vi.spyOn()`) verifierar mot tempfil i `os.tmpdir()` att:
   - `## 1.` och `## 2. Historik & Lärdomar...` samt `## 3.` bevaras orörda,
   - gamla poster i `## 4. Papperskorg` töms vid `omprioriteraBatchForbattringar`, inaktuella poster flyttas dit och aktiva sorteras `HOG` före `MEDEL` före `LAG`,
   - `hanteraKonstruktivKritik` routar `AVVISAD_FELAKTIG` till `## 3.`, `MAKULERAD_INAKTUELL` till `## 4.` och normal kritik till `## 2. Köade Batch-förbättringar`.
3. `npx tsx scripts/lib/maintValidation.ts` och `pnpm verify` passerar med exit 0.

## Destruktiva Handlingssteg
- Radera de 4 gamla påhittade rubrikerna, gammal papperskorgs-kopiering och oanvänd `path`-import i `scripts/lib/critiqueTriage.ts`.

```


#### 1a Att följa: Intention & Nytta
Jag har förstått uppdraget helt. Vi ska synkronisera `critiqueTriage.ts` med de rätta rubrikerna, tömma papperskorgen och se till att hanteringen av konstruktiv kritik fungerar optimalt enligt reglerna. Det här kommer hålla ordning och bevara vår historik. Ska vi sätta igång med arbetet?


#### 0a Att vända om: Kontraktsaudit
Jag har granskat kontraktet för TCK-MAINT-070C2. Uppdraget rör skriptdomänen och kräver ändringar i två filer: en implementationsfil och en testfil. Kraven är tydliga kring bevarande av historik och destruktiv sanering av oanvända element. Kontraktet uppfyller reglerna och är redo att exekveras.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ



#### 2c Att vända om: Resiliensgranskning



#### 2d Att förlikas: Mättnad

