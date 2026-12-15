# TCK-MAINT-070B: Rätta de 2 TypeScript-felen i scripts/samrad.ts och scripts/run-path.ts

**ID:** TCK-MAINT-070B
**Måldomän:** scripts (Infrastrukturunderhåll – Etapp 0)
**Målfiler:** `scripts/samrad.ts`, `scripts/run-path.ts`
**Mekanisk Acceptans:**
1. `scripts/samrad.ts` (uppdateras med `apply_patch`, under 230 rader) ersätter den odeklarerade tilldelningen `currentSessionTicket = ticketId;` i `executeSamradTool` med modulvariabeln `sessionCreatedTicket = ticketId;`, och uppdaterar `exit`-grenen i `chatLoop` så att `let currentSessionTicket = '';` tas bort och `latestTicket = sessionCreatedTicket || latestTicket;` används.
2. `scripts/run-path.ts` (uppdateras med `apply_patch`, under 130 rader) kompletterar `config: OrchestratorConfig` med `uppdragsTyp: ticketId.startsWith('TCK-MAINT') ? 'MAINT' : 'TCK'` och `maxYttreOmvandelseForsok: 4` (alternativt via `OrchestratorConfigSchema.parse(...)`) så att `TS2739` elimineras utan att hårdkoda `'MAINT'` för vanliga funktionsbiljetter.
3. `npx tsc -p scripts/tsconfig.json --noEmit` ger 0 fel under `scripts/`, och både `maintValidation.ts` och `pnpm verify` passerar med exit 0.

---

## Scenariotriad (Försoningsvektorer enligt ADR-033)

### Scenario: ATT FÖLJA (Närhet och korrekt biljettspårning i normalfallet)
Givet att en användare skapar en biljett i Mötesbryggan (`samrad.ts`) eller startar `run-path.ts` för antingen en `TCK-` eller `TCK-MAINT-`biljett
När sessionen avslutas eller `OrchestratorConfig` byggs upp
Så pekar `samrad.ts` ut rätt nyskapad biljett via `sessionCreatedTicket` och `run-path.ts` sätter rätt `uppdragsTyp` dynamiskt utifrån `ticketId`.

### Scenario: ATT VÄNDA OM (Uppriktighet i skriptlagrets typkontroll)
Givet att `maintValidation.ts` kör `tsc -p scripts/tsconfig.json --noEmit` mot `scripts/`
När odeklarerade variabler eller ofullständiga konfigurationskontrakt tidigare blockerade underhållsbyggen
Så elimineras samtliga typfel i `scripts/samrad.ts` och `scripts/run-path.ts` utan att tysta ner kompilatorn.

### Scenario: ATT FÖRLIKAS (Helhet och orört omfång)
Givet att biljetten är strikt avgränsad till 2 befintliga målfiler i `scripts/`
När `pnpm verify` och `scripts/__tests__/run-path.test.ts` körs
Så förblir alla befintliga skript- och domäntester 100 % gröna utan att några andra filer muteras.

---

## Destruktiva Handlingssteg (Obligatorisk städning)

- **Radera skuggvariabeln `let currentSessionTicket = '';` i `scripts/samrad.ts`:** Ta bort den lokala variabeln i `chatLoop` som skuggade och nollställde sessionens sparade biljett-ID.

---

## Misstagsäkring & Systemiska Invarianter (Stoppklossar)

1. **Strikt tvåfilsgräns:** Rör **endast** `scripts/samrad.ts` och `scripts/run-path.ts` via `apply_patch`.
2. **Ingen hårdkodad `uppdragsTyp`:** I `scripts/run-path.ts` måste `uppdragsTyp` härledas från `ticketId.startsWith('TCK-MAINT') ? 'MAINT' : 'TCK'` så att `run-path.test.ts` och vanliga TCK-körningar behåller `'TCK'` som standard.
