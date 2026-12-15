# BYGGCYKEL LOGG: TCK-MAINT-070B
**Starttid:** 2026-12-15T09:28:47.312Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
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

```


#### 1a Att följa: Intention & Nytta
Hej. Jag förstår att uppdraget handlar om att säkra stabiliteten och den typade spårningen i våra stödfunktionsskript. Genom att korrigera variabelhanteringen i `samrad.ts` och konfigurationskontraktet i `run-path.ts` eliminerar vi teknisk skuld som blockerar typkontrollen. Vi sätter igång så att skripten fungerar felfritt.


#### 0a Att vända om: Kontraktsaudit
Jag bekräftar att kontraktet för TCK-MAINT-070B är fullständigt och audit-godkänt. Omfånget är strikt begränsat till två filer i `scripts`-domänen, och vi följer regeln om noll hårdkodning och korrekt typning enligt systeminvarianterna. Vi är därmed redo att gå vidare med exekveringen.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ
För att lösa typfelen i `samrad.ts` och `run-path.ts` formulerar jag tre ortogonala alternativ:

Alternativ 1 är direkt korrigering med lokala anpassningar i målfilerna.

Alternativ 2 bygger på att extrahera typ-härledningen till en hjälpfunktion i skriptet för modularitet.

Alternativ 3 använder strikt schema-baserad konfigurationsgenerering för att framtvinga korrekta värden.


#### 2c Att vända om: Resiliensgranskning
Alternativ 1 är direkt och effektivt, men minsta lilla ändring i konfigurationens struktur senare kan orsaka nya typfel. Alternativ 2 sprider ut logiken något mer, vilket gynnar framtida underhåll och resiliens mot ändringar i `OrchestratorConfig`. Alternativ 3 är mycket strikt genom att förlita sig helt på schemat, vilket ger högst typresiliens men kräver att schemat är fullständigt definierat.


#### 2d Att förlikas: Mättnad
Efter en noggrann avvägning av de arkitektoniska spänningsfälten och resilienskraven slår jag fast att Alternativ 2 är det vinnande alternativet.

Det ger oss den bästa balansen mellan modulär resiliens och framtida underhåll utan att kräva en fullständig schemafixering från start.

Härmed deklarerar jag MÄTTNAD: JA.
