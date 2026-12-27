# TCK-066B: Webbläsarren PROCESS_IMPROVEMENTS-läsare och 3-vägs triagerare

**Måldomän:** path
**Målfiler:** `src/features/path/engine/processMemoryParser.ts`
**Förutsättning:** TCK-081 och TCK-062 måste vara VERIFIED (samt del 066A slutförd).

## Scenariotriad (ADR-033)
- **Att följa:** `processMemoryParser.ts` parsar, triagerar och formaterar processminnets Markdown helt i RAM utan `node:fs` så både terminal och webbläsare kan läsa och uppdatera processminnet.
- **Att vända om:** Ogiltiga kritikobjekt som saknar obligatoriska `MetaKritikResultat`-fält avvisas strikt med Zod-kast, `AVVISAD_FELAKTIG` förorenar aldrig köade batchposter och Sektion 1/Historik dupliceras eller tappas aldrig.
- **Att förlikas:** Både `* `- och `- `-listpunkter stöds, saknade rubriker auto-initieras rent och äldre avvisade förslag kapas till `maxAvvisade` senaste poster.

## Destruktiva Handlingssteg
- Skapa den nya, helt fristående modulen i RAM (rör inga befintliga filer och inga testfiler under Fas 2 enligt ADR-019).

## Exakta Kontrakt
- **Ren minneslogik:** 100 % webbläsarrent (noll `node:fs`, noll WebSocket/window, noll `vi.fn()`/`vi.spyOn()`, noll `as any` / `: any` i både test och ny källkod). I Steg 3a importeras modulen direkt från bladfilen `../features/path/engine/processMemoryParser`.
- **Befintligt `MetaKritikResultatSchema` i `pathSchema.ts`:** `{ bedomning: 'STOR_SKILLNAD' | 'LITEM_BATCH' | 'AVVISAD_FELAKTIG' | 'MAKULERAD_INAKTUELL', kritikText: string, motivering: string, forbattringAtgard?: string, prioritet?: 'HOG' | 'MEDEL' | 'LAG' }`. Giltiga testindata MÅSTE alltid innehålla `bedomning`, `kritikText` och `motivering`.
- **Kast-assertion för ogiltigt kritikobjekt:** `expect(() => appliceraKritikPaProcessMinne(md, ogiltig as never)).toThrow()`.
- **Rubriker i Markdown:** `## 2. Köade Batch-förbättringar`, `## 3. Avvisade & Vederlagda Förslag`, `## 4. Papperskorg (Makulerade & Inaktuella Beslut)`. Allt före `## 2. Köade Batch-förbättringar` (huvudrubrik, `## 1. Aktiva Processregler...`, eventuell `## 2. Historik...`) bevaras exakt 1 gång utan rubrikduplicering.
- **Exporterade typer och funktioner:**
  - `KoadeBatchPost`: `{ prioritet: 'HOG' | 'MEDEL' | 'LAG'; text: string }` (`text` rensad från ledande `* `/`[HOG]`-tagg så upprepade anrop aldrig ger dubbla `[HOG] [HOG]`).
  - `ProcessMemorySections`: `{ aktivaRegler: string[]; koadeBatch: KoadeBatchPost[]; avvisadeForslag: string[]; papperskorg: string[] }`.
  - `parseProcessImprovements(markdown: string): ProcessMemorySections`: skiljer `## 2. Historik` från `## 2. Köade Batch-förbättringar`; detekterar `[HOG]`/`[HÖG]` -> `'HOG'`, `[MEDEL]` -> `'MEDEL'`, annars `'LAG'`.
  - `appliceraKritikPaProcessMinne(markdown: string, kritik: MetaKritikResultat, maxAvvisade = 10): string`: kör strikt `MetaKritikResultatSchema.parse(kritik)` utan fallback; auto-skapar saknade rubriker; skriver `STOR_SKILLNAD`/`LITEM_BATCH` som `* [${prioritet}] ${kritikText}` sorterat `HOG > MEDEL > LAG`; skriver `AVVISAD_FELAKTIG` som `* [AVVISAD_FELAKTIG] ${kritikText}` i `## 3.` (högst `maxAvvisade` senaste); skriver `MAKULERAD_INAKTUELL` i `## 4.`.
  - `formateraProcessMinneKontext(markdown: string, maxAvvisade = 5): string`: returnerar kompakt text med aktiva regler, köade batchposter och högst `maxAvvisade` senaste avvisade förslag (utelämnar papperskorgen).

**Mekanisk Acceptans:**
1. Sektionssäker Markdown-parsning: `parseProcessImprovements(markdown)` extraherar `aktivaRegler`, `koadeBatch` med exakt `prioritet` (`HOG`, `MEDEL`, `LAG`) och ren `text`, `avvisadeForslag` samt `papperskorg` ur ett Markdown-dokument med `## 1. Aktiva Processregler & Erfarenhetsbank`, `## 2. Historik & Lärdomar` och `## 2. Köade Batch-förbättringar` utan att läcka historikposter in i `koadeBatch`.
2. Prioritetssortering och noll rubrikduplicering: `appliceraKritikPaProcessMinne(markdown, kritik, maxAvvisade)` med `bedomning: 'LITEM_BATCH'`, `prioritet: 'HOG'`, `kritikText: 'Kräv ny struktur'` och `motivering: 'Minskade fel'` placerar `* [HOG] Kräv ny struktur` före en befintlig `LAG`-post under `## 2. Köade Batch-förbättringar`, och huvudrubriken `# Processminne` samt Sektion 1/Historik förekommer exakt 1 gång utan dubbla `[HOG] [HOG]`-taggar även efter två anrop i rad.
3. 3-vägs routning, `maxAvvisade`-tak och strikt Zod-spärr: `appliceraKritikPaProcessMinne(markdown, kritik, maxAvvisade)` med `bedomning: 'AVVISAD_FELAKTIG'` och `maxAvvisade: 2` lägger posten enbart under `## 3. Avvisade & Vederlagda Förslag` (aldrig i `## 2. Köade Batch-förbättringar`) och behåller exakt de 2 senaste avvisade posterna; `bedomning: 'MAKULERAD_INAKTUELL'` hamnar under `## 4. Papperskorg (Makulerade & Inaktuella Beslut)`; ett ogiltigt kritikobjekt som saknar `kritikText` kastar synkront.
4. Kompakt kontextformatering för nästa cykel: `formateraProcessMinneKontext(markdown, maxAvvisade)` med `maxAvvisade: 2` returnerar en sträng som inkluderar aktiva processregler, köade batchposter och exakt de 2 senaste avvisade förslagen, samtidigt som äldre överflödiga avvisade poster och papperskorgsposter utelämnas.
