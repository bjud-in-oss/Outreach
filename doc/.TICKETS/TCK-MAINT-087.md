# TCK-MAINT-087: Bevara .tsx-ändelser i getRequiredFiles (stoppa falska .ts-skuggfiler i ACTION LOOP)

**Måldomän:** scripts
**Målfiler:** `scripts/lib/ticketAndAnchor.ts`, `scripts/__tests__/ticketAndAnchorTsx.test.ts`
**Förutsättning:** TCK-MAINT-086 måste vara VERIFIED.

## Scenariotriad (ADR-033)
- **Scenario: ATT FÖLJA (Korrekt .tsx-detektion i både enradiga och flerradiga biljetter)** — Givet en domänbiljett med `.tsx`-filer under en flerradig punktlista (utan backticks) eller enradig `**Målfiler:**`-rad (med backticks), när `getRequiredFiles` anropas, så returneras de exakta `.tsx`-sökvägarna.
- **Scenario: ATT VÄNDA OM (Stoppa trunkerade .ts-skuggfiler och läckta backticks)** — Givet en biljett med `.tsx`-målfiler och en efterföljande sektion med många backtickade kodsymboler (som `render`, `screen`, `InviteCard`), när `getRequiredFiles` körs, så returneras aldrig trunkerade `.ts`-kopior och aldrig kodsymboler från brödtexten.
- **Scenario: ATT FÖRLIKAS (Full bakåtkompatibilitet)** — Givet befintliga biljetter och tester, när `pnpm verify` körs, så passerar samtliga skript- och domäntester oförändrat.

## Mekanisk Acceptans:
1. `scripts/lib/ticketAndAnchor.ts` (strikt högst 250 rader) gör exakt två kirurgiska fixar i `getRequiredFiles`:
   - Byt `\s*` till horisontellt blanksteg `[ \t]*` i `const targetMatch = ticketPrompt.match(/\*\*Målfiler:\*\*[ \t]*(.+)/);` så att enradig `**Målfiler:**` med backticks bara läser sin egen rad (aldrig efterföljande brödtext eller hela resten av filen) och så att en flerradig punktlista efter `**Målfiler:**\n` faller vidare rent till filregexarna nedanför.
   - Byt `(?:ts|tsx)` och `(ts|tsx)` till `(?:tsx|ts)\b` i filregexarna för både domänfiler och delade filer så att `.tsx`-filer aldrig klipps till `.ts`.
2. Ny fokuserad testfil `scripts/__tests__/ticketAndAnchorTsx.test.ts` (Factory TDD, inga syntetiska testspioner) importerar `getRequiredFiles` från `../lib/ticketAndAnchor.js` och bevisar alla tre fallen:
   - Flerradig domänbiljett (utan backticks i punktlistan) med `InviteBoardCard.tsx`, `OpenInviteBoard.tsx` och `helper.ts` OCH en efterföljande `## Mekanisk Acceptans:` med `` `render` `` och `` `screen` `` returnerar exakt de tre filvägarna (med `.tsx`), INTE `InviteBoardCard.ts`, INTE `OpenInviteBoard.ts`, och INTE `render` eller `screen`.
   - Enradig `**Målfiler:**` med backtickade filer OCH en efterföljande `## Mekanisk Acceptans:` med `` `foo` `` returnerar enbart de listade filerna, INTE `foo`.
   - `isMaint = true` med `src/shared/ui/Card.tsx` returnerar `src/shared/ui/Card.tsx` och INTE `src/shared/ui/Card.ts`.
3. `npx tsc -p scripts/tsconfig.json --noEmit` och `pnpm verify` passerar med exit 0.

## Misstagsäkring & Systemiska Invarianter
- **Minimalistisk 2-filsbiljett:** Använd aldrig `substring` över hela resten av biljetten. Rör enbart de två listade målfilerna.

## Destruktiva Handlingssteg
- Inga befintliga filer tas bort.
