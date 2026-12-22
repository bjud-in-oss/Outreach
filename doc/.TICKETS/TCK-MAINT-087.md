# TCK-MAINT-087: Bevara .tsx-ändelser i getRequiredFiles (stoppa falska .ts-skuggfiler i ACTION LOOP)

**Måldomän:** scripts
**Målfiler:** `scripts/lib/ticketAndAnchor.ts`, `scripts/__tests__/ticketAndAnchorTsx.test.ts`
**Förutsättning:** TCK-MAINT-086 måste vara VERIFIED.

## Scenariotriad (ADR-033)
- **Scenario: ATT FÖLJA (Korrekt .tsx-detektion i flerradiga biljetter)** — Givet en domänbiljett som listar `.tsx`-filer under en flerradig punktlista, när `getRequiredFiles` anropas, så returneras de exakta `.tsx`-sökvägarna så att `ACTION LOOP` verifierar de verkliga React-filerna.
- **Scenario: ATT VÄNDA OM (Stoppa trunkerade .ts-skuggfiler)** — Givet en biljett med `InviteBoardCard.tsx` eller `src/shared/Foo.tsx`, när `getRequiredFiles` körs, så får aldrig trunkerade `.ts`-kopior som `InviteBoardCard.ts` eller `Foo.ts` returneras.
- **Scenario: ATT FÖRLIKAS (Full bakåtkompatibilitet för .ts och .js)** — Givet befintliga biljetter med `.ts`- och `.js`-filer eller enradig backtick-syntax, när `getRequiredFiles` och `pnpm verify` körs, så passerar samtliga befintliga skript- och domäntester oförändrat.

## Mekanisk Acceptans:
1. `scripts/lib/ticketAndAnchor.ts` (strikt högst 250 rader) uppdaterar filändelseregexarna i `getRequiredFiles` från `ts` före `tsx` till `tsx` före `ts` med slutgräns (`(?:tsx|ts)\b`) för både domänfiler och delade filer så att `.tsx`-filer aldrig klipps till `.ts`.
2. Ny fokuserad testfil `scripts/__tests__/ticketAndAnchorTsx.test.ts` (Factory TDD, inga syntetiska testspioner) importerar `getRequiredFiles` från `../lib/ticketAndAnchor.js` och bevisar:
   - Flerradig punktlista med `src/features/motesbryggan_invite/ui/InviteBoardCard.tsx`, `src/features/motesbryggan_invite/ui/OpenInviteBoard.tsx` och `src/features/motesbryggan_invite/utils/helper.ts` returnerar exakt de tre sökvägarna och innehåller INTE `InviteBoardCard.ts` eller `OpenInviteBoard.ts`.
   - En `isMaint`-biljett med `src/shared/ui/Card.tsx` returnerar `src/shared/ui/Card.tsx` och INTE `src/shared/ui/Card.ts`.
3. `npx tsc -p scripts/tsconfig.json --noEmit` och `pnpm verify` passerar med exit 0.

## Misstagsäkring & Systemiska Invarianter
- **Minimalistisk 2-filsbiljett:** Rör enbart de två listade målfilerna; inga ändringar under `src/features/`.

## Destruktiva Handlingssteg
- Inga befintliga filer tas bort.
