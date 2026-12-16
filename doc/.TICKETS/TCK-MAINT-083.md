# TCK-MAINT-083: Kortare muntlig Fas 1.5 i fas1Sweep.ts och 300s-marginal i bidiLiveRunner.ts

**Måldomän:** scripts
**Målfiler:** scripts/bidiLiveRunner.ts, scripts/lib/fas1Sweep.ts
**Mekanisk Acceptans:**
1. `scripts/bidiLiveRunner.ts` (max 345 rader, ändras via `apply_patch`):
   - Höjer standardtimeouten i `async send(text: string, timeoutMs = 180000): Promise<string>` till `300000` ms som säkerhetsmarginal för längre tal- och kodvändor.
2. `scripts/lib/fas1Sweep.ts` (under 100 rader, ändras via `apply_patch`):
   - Kortar ner instruktionerna i Fas 1.5 så att modellen sammanfattar kort muntligt i stället för att läsa upp hela biljetttexten ordagrant (Fas 2 får redan hela `startAnchor`):
     * Steg 3a: `'Steg 3a: Kort teststrategi (max 5 meningar; upprepa inte enskilda fältnamn ur biljetten).'`
     * Steg 3b: `'Steg 3b: Kort arkitektur- och filuppdelning (max 5 meningar; läs inte upp enskilda fält eller konstanter som redan står i biljetten).'`
     * Steg 3c: `'Steg 3c: Kort godkänt byggkontrakt inför Fas 2 (max 4 meningar).'`
3. `npx tsc -p scripts/tsconfig.json --noEmit` och `pnpm verify` passerar med exit 0, och trepunktsbesiktningen i Fas 3 godkänns manuellt (`j`).

## Destruktiva Handlingssteg
- Ersätter de obegränsade stegpromptarna i Fas 1.5 i `scripts/lib/fas1Sweep.ts` och den gamla `180000`-ms-gränsen i `scripts/bidiLiveRunner.ts`. Inga filer raderas.

## Scenariotriad (ADR-033)
- **Scenario: ATT FÖLJA (Kort och stabil Fas 1.5 för produktbiljetter)**
  Givet en innehållsrik produktbiljett (som `TCK-071` med många fält och konstanter),
  När Fas 1.5 körs på `gemini-4-live` med ljudström,
  Så håller Steg 3a–3c sig korta inom några meningar utan att transkriptionen hinner klippa av eller förvränga fältnamn.
- **Scenario: ATT VÄNDA OM (Skydd mot skenande vändor och radgränsbrott)**
  Givet att ändringarna enbart berör två befintliga skriptfiler,
  När `maintValidation.ts` och `sizeGate.js` körs,
  Så hålls `scripts/bidiLiveRunner.ts` inom 345 rader, `scripts/lib/fas1Sweep.ts` inom 250 rader och `tsc` ger 0 typfel.
- **Scenario: ATT FÖRLIKAS (Orört produktterritorium och mänsklig besiktning)**
  Givet att detta är en ren `TCK-MAINT`-biljett under `scripts/`,
  När bygget når Fas 3,
  Så har noll filer under `src/features/` ändrats och ändringen committas först efter mänskligt `j` i trepunktsbesiktningen.

## Misstagsäkring & Systemiska Invarianter
- **Tvåfilsspärr:** Exakt 2 befintliga målfiler (`scripts/bidiLiveRunner.ts` och `scripts/lib/fas1Sweep.ts`), båda ändras med `apply_patch`.
- **FSD-gräns:** Rör inga filer under `src/`.
