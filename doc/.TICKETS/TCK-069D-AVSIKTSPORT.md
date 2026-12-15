# TCK-069D-AVSIKTSPORT: Avvisa tomt Enter i avsiktsport.ts (Vägval 2) och rätta exekveraRecept-anropet i pathOrchestrator.ts

- **id:** `TCK-069D-AVSIKTSPORT`
- **doman:** `path`
- **målfiler (max 2 befintliga):**
  1. `src/features/path/engine/avsiktsport.ts`
  2. `src/features/path/engine/pathOrchestrator.ts`

## Syfte
1. Implementerar **Vägval 2**: tomt Enter (`""` eller enbart blanksteg) godkänner aldrig Avsiktsporten.
2. Stänger det sista TS-felet (`TS2353`) genom att flytta `onOmvandelse` till 3:e argumentet (`options`) i `exekveraRecept` i `pathOrchestrator.ts`.

## Scenariotriaden (ADR-033)
- **ATT FÖLJA:** Endast uttryckligt godkännande (`y`, `ja`, `kör`, `ok`) öppnar `skapaAvsiktsport` (`oppnad: true`).
- **ATT VÄNDA OM:** Tomt Enter (`""` / `"   "`) nekar porten (`oppnad: false`, `omvandelseKrav: 'SAMRÅD'`), och `knackaPaPorten` kastar `PortNekadError`.
- **ATT FÖRLIKAS:** Stoppord (`nej`/`avbryt` → `'AVBRYT'`) och fritextfrågor (`'SAMRÅD'`) bevaras; `korPathCykel` typkontrollerar utan `TS2353`.

## Kontrakt & Ändringar
1. I `src/features/path/engine/avsiktsport.ts`:
- Ta bort `rentSvar === ''` ur godkännandet så att enbart `['y', 'ja', 'kör', 'ok'].includes(rentSvar)` ger `{ oppnad: true }`.
- Om `rentSvar === ''`: returnera `{ oppnad: false, orsak: 'Tomt svar (Enter) godkänner aldrig avsiktsporten — ange aktivt godkännande (ja/kör/ok) eller avbryt.', omvandelseKrav: 'SAMRÅD' }`.

2. I `src/features/path/engine/pathOrchestrator.ts`:
Flytta `onOmvandelse` från `kontext` (arg 2) till `options` (arg 3):
```ts
  const result = await exekveraRecept(
    recipe,
    { minne: kontextMinne },
    {
      onOmvandelse: (fel: unknown, _kontext, forsok: number) => {
        const msg = fel instanceof Error ? fel.message : String(fel);
        logg.push(`Omvändelse försök ${forsok}: ${msg}`);
      }
    }
  );
```

## Destruktiva Handlingssteg & Invarianter
- **Radera:** `rentSvar === '' ||` i `avsiktsport.ts` och `onOmvandelse` inuti `kontext`-objektet i `pathOrchestrator.ts`.
- **Grindar:** Endast `apply_patch`, max 250 rader/fil, noll `vi.fn()`/`fs.readFileSync`. Fail-First anropar `skapaAvsiktsport({ prompter: async () => '', beskrivning: 'Bekräfta' })` med `knackaPaPorten` och kräver `PortNekadError` med `omvandelseKrav === 'SAMRÅD'`.
