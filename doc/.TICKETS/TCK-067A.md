# TCK-067A: 2-sessioners 5-Varför-tratt, TESTBUGG-vakt och retry-ankare i outerReconciliation.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/outerReconciliation.ts`
**Förutsättning:** `TCK-081` måste vara `VERIFIED`.

## Syfte
Skapa en 100 % webbläsarren (ren minneslogik utan WebSocket, window eller node:fs) modul för yttre omvändelsediagnos, stagnationsvakt och komplett retry-ankare inför inkoppling i orkestreraren (del 067B).

## Exakta Kontrakt
- Importera `z` från `'zod'` och `type { SessionAdapter, CompiledPrompt }` från `'../model/types'`.
- Faktisk `SessionAdapter` har ENBART `skicka: (prompt: CompiledPrompt) => Promise<{ svar: string; tokensAnvanda?: number }>`.
- I Steg 3a importerar testet direkt från bladfilen `../features/path/engine/outerReconciliation`.
- Zod-scheman och typer (`z.infer` som SSOT):
  - `ReconciliationVerdictSchema = z.enum(['KODFEL_FORTSATT', 'TESTBUGG_ATEROPPNA_PROVNINGSPORT'])`
  - `FiveWhyResultSchema = z.object({ dom: ReconciliationVerdictSchema, hypoteser: z.array(z.string()).min(1), falsifieringsFraga: z.string(), rotOrsak: z.string(), egentligtFel: z.string(), testbuggMotivering: z.string().optional() })`
  - `FiveWhyInput`: `{ ticketId: string; malDoman: string; felLogg: string; kallkodsFiler: Record<string, string>; testFilVag?: string; testKod?: string; adrRubriker?: string[] }`
  - `StagnationState`: `{ lastErrorSig?: string; stagnantCount: number; history: string[] }`
- `harBekraftadTestbugg(diagnosText: string): boolean` — kontrollerar **rad för rad** (`split('\n')`): en rad ger `true` om den innehåller `TESTBUGG` eller `TESTBUGG_ATEROPPNA_PROVNINGSPORT` och INTE negeras på samma rad (`Ingen TESTBUGG`, `inte TESTBUGG`, `TESTBUGG utesluts`, `TESTBUGG saknas`). Fleradig text `'Ingen TESTBUGG i rad 1\nBekräftad TESTBUGG i rad 2'` MÅSTE ge `true`.
- `async korFemVarforTratt(adapter: SessionAdapter, input: FiveWhyInput): Promise<FiveWhyResult>`:
  - Exakt 2 anrop till `adapter.skicka(...)` med `thinkingLevel: 'HIGH'`.
  - Session 1 skickar `felLogg` och ber om 3 ortogonala hypoteser (Varför 1-3); dess `res1.svar` MÅSTE inkluderas i Session 2:s `userPrompt` tillsammans med `malDoman`, `adrRubriker`, `kallkodsFiler`, `testKod` och förbud mot påhittade experiment.
  - Kastar `Error` vid ogiltig JSON eller schemafel i Session 2.
- `uppdateraStagnationsVakt(state: StagnationState, felLogg: string): { stagnant: boolean; normaliseradSignatur: string; state: StagnationState }`:
  - Immutabel; normaliserar `\b\d+ms\b` till `Xms` (`normaliseradSignatur`).
  - Jämför exakt `normaliseradSignatur === state.lastErrorSig`: lika -> `state.stagnantCount + 1`, annars `1`.
  - Facit 1 (samma fel med olika ms): `'Timeout 10ms'` -> `'Timeout 99ms'` -> `'Timeout 500ms'` ger `stagnantCount` 1 -> 2 -> 3 (`stagnant: true`).
  - Facit 2 (olika fel med ms): `'Timeout 10ms'` följt av `'Krasch 99ms'` MÅSTE nollställa till `stagnantCount: 1`, `stagnant: false`.
  - Facit 3 (identiskt fel utan ms): `'TypeError: saknas'` tre gånger i rad MÅSTE ge `stagnant: true`.
  - Behåller högst 3 poster i `history`.
- `byggRetryAnkare(params: { testKod: string; andradeMalfiler: Record<string, string>; felLogg: string; egentligtFel?: string; pingPongHistorik?: string[]; maxTecken?: number }): string`:
  - Formaterar varje målfil med rubriken `--- <filvag> ---`, inkluderar `testKod`, `felLogg`, valfritt `egentligtFel` samt högst de 3 senaste posterna ur `pingPongHistorik`.
  - Vid överskridet `maxTecken`: trunkerar så att `resultat.length <= maxTecken` och avslutar med `'... [TRUNKERAD]'`.
  - Testa i separata fall: (a) utan `maxTecken` med 4 målfiler och 4 `pingPongHistorik`-poster (`Ping 1` utelämnad, `Ping 2..4` med), samt (b) med `maxTecken: 120`.

## Destruktiva Handlingssteg
- Inga befintliga filer får ändras eller raderas i denna biljett.

**Mekanisk Acceptans:**
1. Anrop av `harBekraftadTestbugg()` utvärderar rad för rad och returnerar sant på bekräftad TESTBUGG, TESTBUGG_ATEROPPNA_PROVNINGSPORT och flerradig text där rad 1 negeras men rad 2 bekräftar TESTBUGG, men returnerar falskt när alla rader negeras.
2. Asynkront anrop med await på `korFemVarforTratt()` gör exakt två separata anrop till adapterns metod skicka med thinkingLevel HIGH där session 1 ber om tre ortogonala hypoteser och session 2 bevisligen innehåller session 1-svaret, domännamn, ADR-rubriker, källkod, testkod och förbud mot påhittade experiment, returnerar Zod-validerat resultat med dom TESTBUGG_ATEROPPNA_PROVNINGSPORT och kastar fel vid ogiltig JSON.
3. Anrop av `uppdateraStagnationsVakt()` normaliserar millisekunder, kräver exakt lika normaliserad signatur så att olika fel med ms nollställer räknaren till 1 medan tre identiska fel utan ms eller tre identiska fel med olika ms ger stagnant sant, håller högst tre poster i historiken och muterar aldrig indata.
4. Anrop av `byggRetryAnkare()` inkluderar utan trunkering samtliga fyra ändrade målfiler med filnamnsrubriker, testkod, fellogg, egentligt fel och enbart de tre senaste posterna ur ping-pong-historiken, samt kapar säkert inom maxTecken med trunkeringsmarkör när maxTecken överskrids.
