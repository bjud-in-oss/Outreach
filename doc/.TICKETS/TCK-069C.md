# TCK-069C: Harmonisera skapaStegExekverare och korPathCykel i runtimeAdapter.ts och pathOrchestrator.ts

- **id:** `TCK-069C`
- **doman:** `path`
- **målfiler (max 2 befintliga):**
  1. `src/features/path/engine/runtimeAdapter.ts`
  2. `src/features/path/engine/pathOrchestrator.ts`

## Syfte
Stänger de 2 sista TS-felen i `src/features/path/`:
- `TS2345` i `pathOrchestrator.ts`: `skapaStegExekverare` tar bara `string`, men anropas med `{ ticketId, malDoman, basUppdrag }`.
- `TS2339` i `pathOrchestrator.ts`: `result.logg` saknas på returtypen från `exekveraRecept`.

## Scenariotriaden (ADR-033)
- **ATT FÖLJA:** `skapaStegExekverare` accepterar både `string` och `StegExekverareConfig` och skickar kontext i `systemInstruction`; `korPathCykel` returnerar `{ success, slutfold, logg }` med `Recept slutfört: <id>`.
- **ATT VÄNDA OM:** Fel från adapter eller nekad port propagera utan tysta catch-block och loggas via `onOmvandelse`.
- **ATT FÖRLIKAS:** Befintliga anrop med `doman: string` och `StegId: ...`-format i `userPrompt` förblir oförändrade.

## Kontrakt & Ändringar
1. I `src/features/path/engine/runtimeAdapter.ts`:
```ts
export interface StegExekverareConfig {
  ticketId: string;
  malDoman: string;
  basUppdrag?: string;
}
```
Uppdatera `skapaStegExekverare(adapter: SessionAdapter, domanEllerKonfig: string | StegExekverareConfig)`:
- Behåll `userPrompt: \`StegId: ${stegId}\nInput:${JSON.stringify(input)}\``.
- Om `typeof domanEllerKonfig === 'string'`: `systemInstruction = 'Exekverar steg.'`.
- Annars: `systemInstruction` inkluderar `domanEllerKonfig.malDoman`, `domanEllerKonfig.ticketId` och `domanEllerKonfig.basUppdrag` (om angiven).

2. I `src/features/path/engine/pathOrchestrator.ts`:
Ersätt `result.logg || []` i `korPathCykel` med lokal `const logg: string[] = []`:
- Skicka `onOmvandelse` till `exekveraRecept` som pushar avvikelse till `logg`.
- Pusha `` `Recept slutfört: ${recipe.id}` `` när `result.success` är sann.

## Destruktiva Handlingssteg & Invarianter
- **Ersätt:** Snäv `doman: string`-signatur i `runtimeAdapter.ts` och ogiltig `result.logg` i `pathOrchestrator.ts`.
- **Grindar:** Endast `apply_patch`, max 250 rader/fil. Noll `vi.fn()`, noll `fs.readFileSync`, och använd **rena async-lambdor** (`async () => ({ oppnad: true })`) för `portar` i testet (aldrig `skapa*port`).

## Obligatoriska Fail-First-assertions (MÅSTE fallera rött före kodändring)
Testfilen får INTE simulera resultat med lokala variabler — den MÅSTE anropa de verkliga exporterade funktionerna:
1. `skapaStegExekverare(adapter, { ticketId: 'TCK-069C', malDoman: 'path', basUppdrag: 'Sync' })`:
   - Spara `prompt.systemInstruction` i `let capturedSystem = ''` inuti `adapter.skicka(prompt)`.
   - Asserta `expect(capturedSystem).toContain('TCK-069C')` och `expect(capturedSystem).toContain('path')`.
   - *(Fallerar rött före patch eftersom nuvarande kod skickar `'Exekverar steg.'`.)*
2. `const res = await korPathCykel(recipe, {})` med ett riktigt `PathRecipe` (`id: 'test-recept'`, en `STEP`-nod med `async () => ({ success: true })`):
   - Asserta `expect(res.logg).toContain('Recept slutfört: test-recept')`.
   - *(Fallerar rött före patch eftersom nuvarande kod returnerar `logg: []`.)*
