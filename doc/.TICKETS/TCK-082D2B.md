# TCK-082D2B: Terminalt AVBRYT/OGILTIG_PORT-snabbstopp i korPathCykel

**Måldomän:** `src/features/path`
**Målfiler:** `src/features/path/engine/pathOrchestrator.ts`
**Förutsättning:** `TCK-081` måste vara `VERIFIED` (bygger även på del 067B).

## Syfte & Avgränsning
Inför omedelbart terminalt snabbstopp i `korPathCykel` när `PortNekadError` kastas med `omvandelseKrav === 'AVBRYT'` eller `'OGILTIG_PORT'`, så att mänskliga avbrott och ogiltiga portar aldrig utlöser nya omförsök, 5-Varför-diagnos eller VFS-rollback. 100 % webbläsarren RAM-logik utan WebSocket, window eller filsystem; målfilen hålls strikt under 250 rader.

## Exakta Kontrakt
- Importera `PortNekadError` från `./pathRunner` i `pathOrchestrator.ts`.
- I `catch (error: unknown)` i `korPathCykel`, före `yttreForsok++`: om `error instanceof PortNekadError && (error.omvandelseKrav === 'AVBRYT' || error.omvandelseKrav === 'OGILTIG_PORT')`, kasta direkt om exakt samma `error`-instans utan `korFemVarforTratt` och utan `vfsRollback.aterstallSnapshot`.
- Testkontrakt: Använd rena async-lambdas för portfunktioner i `PathRecipe.nodes` (anropa aldrig portfabriker). `PortNekadError.message` innehåller inte `omvandelseKrav` — verifiera kastat fel med `caught instanceof PortNekadError` och `caught.omvandelseKrav`. Vid `korPathCykel` med `vfsRollback` måste `cycleId` anges i `options`. För icke-terminalt kontrastfall, låt `yttreOmvandelse.adapter.skicka` returnera giltig JSON för Session 2 (observera att `korFemVarforTratt` gör 2 anrop till `adapter.skicka`: Session 1 + Session 2) (`{ dom: 'KODFEL_FORTSATT', hypoteser: ['h1'], falsifieringsFraga: 'f', rotOrsak: 'r', egentligtFel: 'e' }`).

**Mekanisk Acceptans:**
1. Terminalt snabbstopp vid `AVBRYT` i `korPathCykel()`: med `cycleId: 'cyc-avbryt'`, `maxYttreOmvandelseForsok: 3`, `yttreOmvandelse` och `vfsRollback` konfigurerade ska en port som kastar `PortNekadError` med `omvandelseKrav: 'AVBRYT'` omedelbart kasta om samma `PortNekadError`-instans efter exakt 1 receptanrop, med `omvandelseKrav` lika med `'AVBRYT'` och noll anrop till `yttreOmvandelse.adapter`, `onAteroppnaProvningsport` och `vfsRollback.aterstallSnapshot`.
2. Terminalt snabbstopp vid `OGILTIG_PORT` i `korPathCykel()`: triangulera med `cycleId: 'cyc-ogiltig'`, `maxYttreOmvandelseForsok: 3`, `yttreOmvandelse` och `vfsRollback` där porten kastar `PortNekadError` med `omvandelseKrav: 'OGILTIG_PORT'` — ska omedelbart kasta om samma `PortNekadError`-instans efter exakt 1 receptanrop, med `omvandelseKrav` lika med `'OGILTIG_PORT'` och noll anrop till `yttreOmvandelse.adapter`, `onAteroppnaProvningsport` och `vfsRollback.aterstallSnapshot`.
3. Icke-terminalt `PortNekadError` bevarar yttre omvändelse och rollback i `korPathCykel()`: kontrastfall med `cycleId: 'cyc-retry'`, `maxYttreOmvandelseForsok: 3`, `yttreOmvandelse` och `vfsRollback` där porten kastar `PortNekadError` med `omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX'` på försök 1 och öppnar på försök 2 — ska köra yttre omvändelse (minst 1 anrop till `yttreOmvandelse.adapter`), anropa `vfsRollback.aterstallSnapshot` exakt 1 gång med `'cyc-retry'` och returnera `success: true` och `slutfold: true`.

## Destruktiva Handlingssteg
- Inga filer eller exporter raderas. Befintliga tester och `pathRunner.ts` lämnas helt orörda.
