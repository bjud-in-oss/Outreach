# TCK-067A: 2-sessioners 5-Varför-tratt, TESTBUGG-vakt och retry-ankare i outerReconciliation.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/outerReconciliation.ts`
**Förutsättning:** `TCK-081` måste vara `VERIFIED`.

## Syfte
Skapa en 100 % webbläsarren (ren minneslogik utan WebSocket, window eller node:fs) modul för yttre omvändelsediagnos, stagnationsvakt och komplett retry-ankare inför inkoppling i orkestreraren (del 067B).

## Exakta Kontrakt
- Importera `z` från `'zod'` och `type { SessionAdapter, CompiledPrompt }` från `'../model/types'`.
- Faktisk `SessionAdapter` har ENBART metoden `skicka: (prompt: CompiledPrompt) => Promise<{ svar: string; tokensAnvanda?: number }>` (aldrig `generateContent`).
- `CompiledPrompt` har bl.a. `{ systemInstruction?: string; userPrompt?: string; thinkingLevel?: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' }`.
- I Steg 3a importerar testet direkt från bladfilen `../features/path/engine/outerReconciliation`.
- Zod-scheman och typer (`z.infer` som SSOT):
  - `ReconciliationVerdictSchema = z.enum(['KODFEL_FORTSATT', 'TESTBUGG_ATEROPPNA_PROVNINGSPORT'])`
  - `FiveWhyResultSchema = z.object({ dom: ReconciliationVerdictSchema, hypoteser: z.array(z.string()).min(1), falsifieringsFraga: z.string(), rotOrsak: z.string(), egentligtFel: z.string(), testbuggMotivering: z.string().optional() })`
- Input- och tillståndstyper:
  - `FiveWhyInput`: `{ ticketId: string; malDoman: string; felLogg: string; kallkodsFiler: Record<string, string>; testFilVag?: string; testKod?: string; adrRubriker?: string[] }`
  - `StagnationState`: `{ lastErrorSig?: string; stagnantCount: number; history: string[] }`
- Exporterade funktioner:
  - `harBekraftadTestbugg(diagnosText: string): boolean` — returnerar `true` vid bekräftad `TESTBUGG` eller `TESTBUGG_ATEROPPNA_PROVNINGSPORT`, men `false` vid negeringar (`Ingen TESTBUGG`, `inte TESTBUGG`, `TESTBUGG utesluts`, `TESTBUGG saknas`).
  - `async korFemVarforTratt(adapter: SessionAdapter, input: FiveWhyInput): Promise<FiveWhyResult>` — gör exakt 2 anrop till `adapter.skicka(...)` med `thinkingLevel: 'HIGH'`; kastar `Error` vid ogiltig JSON i session 2.
  - `uppdateraStagnationsVakt(state: StagnationState, felLogg: string): { stagnant: boolean; normaliseradSignatur: string; state: StagnationState }` — immutabel; normaliserar `\b\d+ms\b` till `Xms`, behåller max 3 poster i `history`, sätter `stagnant: true` på 3:e identiska signaturen i rad.
  - `byggRetryAnkare(params: { testKod: string; andradeMalfiler: Record<string, string>; felLogg: string; egentligtFel?: string; pingPongHistorik?: string[]; maxTecken?: number }): string` — formaterar varje målfil med rubriken `--- <filvag> ---`, tar högst de 3 senaste posterna ur `pingPongHistorik`, och vid överskridet `maxTecken` trunkerar strängen med slutet `... [TRUNKERAD]` så att `resultat.length <= maxTecken` (testa med t.ex. `maxTecken: 120`).

## Destruktiva Handlingssteg
- Inga befintliga filer får ändras eller raderas i denna biljett.

**Mekanisk Acceptans:**
1. Anrop av `harBekraftadTestbugg()` returnerar sant på en rad med bekräftad TESTBUGG eller TESTBUGG_ATEROPPNA_PROVNINGSPORT, men returnerar falskt på negerade rader som Ingen TESTBUGG hittades och TESTBUGG utesluts.
2. Asynkront anrop med await på `korFemVarforTratt()` gör exakt två separata anrop till adapterns metod skicka med thinkingLevel HIGH där session 1 ber om tre ortogonala hypoteser för Varför 1-3 och session 2 innehåller domännamn, ADR-rubriker, faktisk käll- och testkod, förbud mot påhittade experiment samt returnerar Zod-validerat resultat med dom TESTBUGG_ATEROPPNA_PROVNINGSPORT när testbugg bekräftas, och kastar fel vid ogiltigt JSON-svar.
3. Anrop av `uppdateraStagnationsVakt()` normaliserar millisekunder som 12ms och 99ms till samma signatur, håller högst tre poster i historiken utan att mutera inkommande tillstånd, returnerar stagnant sant på tredje identiska felsignaturen i rad och nollställer räknaren vid ny felsignatur.
4. Anrop av `byggRetryAnkare()` inkluderar samtliga fyra ändrade målfiler med filnamnsrubriker, oföränderlig testkod, fellogg, valfritt egentligt fel, högst de tre senaste posterna ur ping-pong-historiken samt kapar säkert inom maxTecken med trunkeringsmarkör när maxTecken överskrids.
