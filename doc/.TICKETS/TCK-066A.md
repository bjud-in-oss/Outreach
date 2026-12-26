# TCK-066A: Tömd papperskorg och 2-stegs bevisbaserad granskning i metaReflection.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/metaReflection.ts`
**Förutsättning:** TCK-081 och TCK-062 måste vara VERIFIED.

## Scenariotriad (ADR-033)
- **Att följa:** `omprioriteraBatchQueue` tömmer gammal papperskorg före flytt av `inaktuellaIds`, och `korBevisbaseradGranskning` kör 1–2 strukturerade JSON-steg (`thinkingLevel: 'HIGH'`) på 1-baserad radnumrerad kod.
- **Att vända om:** Falsklarm mot godkända Gate 3a-körningar som motbevisas i Steg 2 returnerar `harBrist: false` och `slutligKritik.bedomning === 'AVVISAD_FELAKTIG'`.
- **Att förlikas:** Befintliga `genereraKonstruktivKritik`, `rensaGenomfordaBatchPoster` och `MetaKritikResultatSchema` förblir 100 % bakåtkompatibla.

## Destruktiva Handlingssteg
- Ersätt `let nyPapperskorg = [...papperskorg]` i `omprioriteraBatchQueue` med `const nyPapperskorg: any[] = []`.
- Rör inga andra filer och inga testfiler under Fas 2 (ADR-019).

## Exakta Kontrakt
- **Ren minneslogik:** Noll `node:fs`, noll WebSocket/window, noll `vi.fn()`/`vi.spyOn()`, noll `as any` / `: any` i testet.
- **Befintligt `MetaKritikResultatSchema` i `pathSchema.ts` (obligatoriska fält i både mockar och svar):** `{ bedomning: 'STOR_SKILLNAD' | 'LITEM_BATCH' | 'AVVISAD_FELAKTIG' | 'MAKULERAD_INAKTUELL', kritikText: string, motivering: string, forbattringAtgard?: string, prioritet?: 'HOG' | 'MEDEL' | 'LAG' }`.
- **Testets Steg 2-mockar MÅSTE alltid innehålla `kritikText` och `motivering` (strikta `MetaKritikResultat`-fält — ingen mjukgörande fallback i produktionskoden).**
- **Exporterade typer i `metaReflection.ts`:**
  - `BevisbaseradGranskningInput`: `{ ticketId: string; biljettKontrakt: string; källkodsFiler: Record<string, string>; testKod?: string; adrRubriker?: string[] }`.
  - `BevisbaseradGranskningResultat`: `{ harBrist: boolean; steg2Kord: boolean; slutligKritik: MetaKritikResultat | null; filnamn?: string; radnummer?: number }` (exakt fältnamn `slutligKritik`, aldrig något annat namn).
- **`async korBevisbaseradGranskning(adapter: SessionAdapter, input: BevisbaseradGranskningInput): Promise<BevisbaseradGranskningResultat>`:**
  - Numrerar varje fil i `källkodsFiler` (och valfri `testKod`) 1-baserat (`1: ...`, `2: ...`).
  - **Steg 1 (`thinkingLevel: 'HIGH'`):** Strippar ev. markdown-kodstaket ur `res.svar` före `JSON.parse` och Zod-validerar `{ harBrist: boolean, filnamn?: string, radnummer?: number, bristBeskrivning?: string, kontraktsCitat?: string }`. Vid `harBrist === false` returneras `{ harBrist: false, steg2Kord: false, slutligKritik: null }` direkt utan Steg 2.
  - **Steg 2 (`thinkingLevel: 'HIGH'`, enbart när Steg 1 ger `harBrist === true`):** Skickar Steg 1-fyndet, biljettkontrakt, radnumrerad kod och `adrRubriker` med omvänd bevisbörda. Strippar kodstaket, parsar JSON med `bekraftad: boolean` + strikt `MetaKritikResultatSchema.parse(...)`. Om `!bekraftad` eller `bedomning === 'AVVISAD_FELAKTIG'` blir `harBrist: false` och `slutligKritik.bedomning = 'AVVISAD_FELAKTIG'`; annars `harBrist: true` med `filnamn` och `radnummer`.

**Mekanisk Acceptans:**
1. Tömd papperskorg och sortering: `omprioriteraBatchQueue(queue, papperskorg, inaktuellaIds)` tar emot `papperskorg: [{ id: 'gammal-1' }]`, `queue` med fyra poster (`lag-1` LAG, `hog-1` HOG, `medel-1` MEDEL, `inakt-1` HOG) och `inaktuellaIds: ['inakt-1']`, och returnerar exakt 1 post i `papperskorg` (`'inakt-1'`, aldrig `'gammal-1'`) samt `aktiva` i ordning `['hog-1', 'medel-1', 'lag-1']`.
2. Ren godkänd kod och falsklarm i 2 steg: Asynkron `korBevisbaseradGranskning(adapter, input)` skickar 1-baserad radnumrerad kod (`1: ...`) med `thinkingLevel: 'HIGH'`. När Steg 1 svarar `harBrist: false` görs exakt 1 adapteranrop och resultatet är `{ harBrist: false, steg2Kord: false, slutligKritik: null }`. När Steg 1 flaggar en falsk brist mot en godkänd Gate 3a-körning och Steg 2 svarar med kodstakets-JSON `{ bekraftad: false, bedomning: 'AVVISAD_FELAKTIG', kritikText: 'Falsklarm', motivering: 'Godkänd av Gate 3a' }` görs exakt 2 anrop med `thinkingLevel: 'HIGH'` och resultatet har `harBrist: false`, `steg2Kord: true` och `slutligKritik.bedomning === 'AVVISAD_FELAKTIG'`.
3. Bekräftad brist med strikt kontrakt: Asynkron `korBevisbaseradGranskning(adapter, input)` där Steg 1 flaggar rad 2 i `'virtual/demo.ts'` och Steg 2 svarar `{ bekraftad: true, bedomning: 'LITEM_BATCH', kritikText: 'Saknad guard', motivering: 'Rad 2 saknar null-skydd', prioritet: 'HOG', filnamn: 'virtual/demo.ts', radnummer: 2 }` returnerar `harBrist: true`, `steg2Kord: true`, `slutligKritik.bedomning === 'LITEM_BATCH'`, `slutligKritik.prioritet === 'HOG'`, `filnamn === 'virtual/demo.ts'` och `radnummer === 2`.
