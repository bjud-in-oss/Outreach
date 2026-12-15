# TCK-069A: Enhetlig Zod SSOT och anropsbara funktionskontrakt i pathSchema.ts och types.ts
**Måldomän:** path (`src/features/path/`)
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/model/types.ts`

## Scenariotriad
- **Scenario: ATT FÖLJA (Närhet i normalfallet):** Givet giltiga port- och adapterkonfigurationer med riktiga funktioner När Zod-scheman i `pathSchema.ts` validerar indata Så godkänns de och `model/types.ts` levererar härledda `z.infer`-typer inklusive `testKod` och anropsbar `executeTool`.
- **Scenario: ATT VÄNDA OM (Uppriktighet vid brott):** Givet att en icke-funktion skickas som `testExekverare`, `prompter`, `inspekterare` eller `executeTool` När `safeParse` körs Så avvisas värdet direkt med `success: false`.
- **Scenario: ATT FÖRLIKAS (Helhet och frid):** Givet domänens befintliga 31 exporterade typnamn När `types.ts` re-exporterar Zod-typerna som SSOT Så förblir alla befintliga recept- och porttester gröna.

## Destruktiva Handlingssteg
- Radera manuellt duplicerade `interface`-deklarationer i `src/features/path/model/types.ts` (`PathContext`, `PortResult`, `AvsiktsportOptions`, `ProvningsportOptions`, `FilKrav`, `KonstruktionsportOptions`, `BesiktningsportOptions`, `PathRecipe`) och re-exportera dem i stället som `export type` från `../contracts/pathSchema`.
- Ersätt alla otypade `z.custom<Function>()` i `src/features/path/contracts/pathSchema.ts` med typade anropssignaturer och körtidspredikatet `(val) => typeof val === 'function'`.

## Misstagsäkring & Systemiska Invarianter
1. Håll `pathSchema.ts` under 215 rader och `types.ts` under 90 rader.
2. Behåll samtliga befintliga typnamn i domänen (`Prompter`, `TestKorselResultat`, `TestExekverare`, `FilInspektion`, `FilInspekterare`, `BesiktningResultat`, `BesiktningsInspekterare`, `Port`, `BaseNode`, `StepResult`, `StepNode`, `PortNode`, `PathNode`, `SessionAdapter`).
3. Använd aldrig `vi.fn()` eller `vi.spyOn()` i transient-testet, och anropa inte portfabriker (`skapaProvningsport` m.fl.) i testet.

## Ytterkontrakt (Zod SSOT)
```typescript
export function isCallableFn(val: unknown): val is (...args: any[]) => any {
  return typeof val === 'function';
}
```

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (utan `vi.fn` eller `vi.spyOn`) verifierar via `safeParse(` på `ProvningsportOptionsSchema`, `AvsiktsportOptionsSchema` och `BidiLiveAdapterConfigSchema` att icke-funktioner (sträng/tal) i funktionsfält avvisas med `success: false`, att giltiga asynkrona lambdafunktioner samt `testKod` godkänns med `success: true`, och att hela domänens regressionssvit passerar med exit 0.
