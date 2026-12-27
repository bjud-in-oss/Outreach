# TCK-067B: Yttre omvändelseloop, cykelbunden rollback, ADR-019-vakt och MAINT-besiktning i pathOrchestrator.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/pathOrchestrator.ts`
**Förutsättning:** `TCK-081` måste vara `VERIFIED` (samt del 067A).

## Syfte
Utöka `pathOrchestrator.ts` (100 % webbläsarren minneslogik utan WebSocket, window, node:fs eller `as any`) med `maxYttreOmvandelseForsok`, cykelbunden rollback vid `TESTBUGG_ATEROPPNA_PROVNINGSPORT` (max 1 återöppning/cykel), utökad `ADR-019`-dödlägesvakt (#11) och MAINT-besiktning utan för tidig `VERIFIED`-skrivning (#3). Håll filen under 240 rader.

## Exakta Kontrakt
- Återanvänd `korFemVarforTratt` från `./outerReconciliation` samt `exekveraRecept`, `PortNekadError` från `./pathRunner`.
- I Steg 3a importerar testet direkt från `../features/path/engine/pathOrchestrator` och använder rena asynkrona lambdas som portar (`async () => ({ oppnad: true })`), aldrig portfabriker.
- `valideraCykelRollback(aktivtCycleId: string, begartCycleId: string): void` — kastar `Error` innehållande `'OGILTIG_CYKEL_ROLLBACK'` om något ID är tomt eller om `aktivtCycleId !== begartCycleId`.
- `skapaAdr019DodlagesVakt()` returnerar `{ registreraForsok: (input: { adr019Avslag: boolean; kodMuterad: boolean; felSignatur: string }) => { dodlage: boolean; orsak?: string }; nollstall: () => void }`.
- Regler för `skapaAdr019DodlagesVakt()`: normaliserar `\b\d+ms\b` till `Xms`. Ger `dodlage: true` direkt om `adr019Avslag && !kodMuterad`, ELLER om `adr019Avslag && kodMuterad` sker 2 försök i rad med samma normaliserade felsignatur (kosmetisk patch). Nollställer räkningen vid `adr019Avslag: false` eller ändrad signatur.
- `CykelRollbackPort`: `{ skapaSnapshot: (cycleId: string) => void | Promise<void>; aterstallSnapshot: (cycleId: string) => void | Promise<void> }`.
- `YttreOmvandelseOptions`: `{ adapter: SessionAdapter; ticketId: string; malDoman: string; hamtaKontext: () => { kallkodsFiler: Record<string, string>; testFilVag?: string; testKod?: string; adrRubriker?: string[] }; onAteroppnaProvningsport?: (cycleId: string, motivering: string) => void | Promise<void> }`.
- `korPathCykel(recipe, kontextMinne, options?)` behåller full bakåtkompatibilitet med 2 argument (loggar `'Recept slutfört: ' + recipe.id`). Valfria `options`: `{ cycleId?: string; maxYttreOmvandelseForsok?: number; uppdragsTyp?: 'TCK' | 'MAINT'; ticketId?: string; adapter?: SessionAdapter; vfsRollback?: CykelRollbackPort; yttreOmvandelse?: YttreOmvandelseOptions; onMaintBesiktning?: (info: { ticketId: string; cycleId: string; adapter?: SessionAdapter }) => Promise<'godkann' | 'angra'>; onMarkeraVerified?: (ticketId: string) => void | Promise<void> }`.
- Vid `TESTBUGG_ATEROPPNA_PROVNINGSPORT` från `korFemVarforTratt` (där `SessionAdapter.skicka` i session 2 returnerar JSON `{ dom, hypoteser: ['h1'], falsifieringsFraga: 'f', rotOrsak: 'r', egentligtFel: 'e', testbuggMotivering: 'm' }`): kör `aterstallSnapshot(cycleId)` + `onAteroppnaProvningsport(cycleId, ...)` max 1 gång per cykel; 2:a gången kastar `Error` innehållande `'MAX_PROVNINGSPORT_ATEROPPNINGAR'`.
- `skapaPathOrkestrerare(options)` vidarebefordrar `config.maxYttreOmvandelseForsok` (default 4), `config.uppdragsTyp`, `config.ticketId`, `adapter` samt valfria `vfsRollback`, `yttreOmvandelse`, `onMaintBesiktning`, `onMarkeraVerified`.
- Vid `uppdragsTyp === 'MAINT'` med `onMaintBesiktning`: `'angra'` kör `aterstallSnapshot(cycleId)`, anropar ALDRIG `onMarkeraVerified` och returnerar `{ success: false, slutfold: false, verifierad: false, kasserad: true, cycleId, logg }`; `'godkann'` anropar `onMarkeraVerified(ticketId)` först efteråt. Utan `onMaintBesiktning` slutförs cykeln bakåtkompatibelt med `success: true, slutfold: true`.

## Destruktiva Handlingssteg
- Ändra endast `pathOrchestrator.ts`. Radera eller ändra inga andra filer.

**Mekanisk Acceptans:**
1. Anrop av `skapaAdr019DodlagesVakt()` ger dodlage sant direkt vid ADR-019-avslag utan kodmutering, ger falskt på första försöket med kodmutering men sant på andra konsekutiva försöket med samma ms-normaliserade felsignatur, och nollställer vid ändrad felsignatur eller avslag falskt.
2. Asynkront anrop med await på `korPathCykel()` respekterar maxYttreOmvandelseForsok för återhämtning, återställer cykelbunden snapshot och anropar återöppning exakt en gång vid TESTBUGG_ATEROPPNA_PROVNINGSPORT så att runda två lyckas, samt kastar MAX_PROVNINGSPORT_ATEROPPNINGAR om en andra återöppning begärs i samma cykel.
3. Asynkront anrop med await på `skapaPathOrkestrerare()` i MAINT-läge låter angra rulla tillbaka aktiv cykel utan att anropa verifieringsmarkering och returnera kasserad sant och success falskt, medan godkann kör besiktningen före verifieringsmarkering och returnerar verifierad sant och success sant, och saknad besiktningsfunktion förblir bakåtkompatibel.
4. Anrop av `valideraCykelRollback()` godkänner matchande icke-tomt cycleId men kastar OGILTIG_CYKEL_ROLLBACK när begärt cycleId tillhör en annan cykel eller är tomt.
