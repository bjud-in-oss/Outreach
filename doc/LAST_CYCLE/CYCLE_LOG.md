# BYGGCYKEL LOGG: TCK-069A2
**Starttid:** 2026-12-15T11:11:25.946Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
# TCK-069A2: Slutför Zod SSOT-typer, import/re-export i types.ts och nodvalidering i PathRecipeSchema
**Måldomän:** path (`src/features/path/`)
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/model/types.ts`

## Scenariotriad
- **Scenario: ATT FÖLJA (Närhet i normalfallet):** Givet `contracts/pathSchema.ts` med `z.infer`-typer och `PathRecipeSchema` med nodvalidering När `model/types.ts` importerar och re-exporterar typerna Så finns `PathContext`, `PortResult`, `FilKrav` och `ProvningsportOptions` (med `testKod`) tillgängliga i både `types.ts` och domänens konsumenter utan `TS2304`/`TS2339`.
- **Scenario: ATT VÄNDA OM (Uppriktighet vid brott):** Givet ett recept där `nodes` innehåller en ogiltig post (t.ex. sträng eller objekt utan `id`/`name`/`type`) När `PathRecipeSchema.safeParse` körs Så avvisas det med `success: false`.
- **Scenario: ATT FÖRLIKAS (Helhet och frid):** Givet befintliga recept (`classicRecipe`, `leanRecipe`) När `PathRecipe` i `types.ts` behåller stark `PathNode[]`-typning Så passerar samtliga domäntester med exit 0.

## Destruktiva Handlingssteg
- Radera manuella `interface`-dubbletter i `src/features/path/model/types.ts`: `AvsiktsportOptions`, `ProvningsportOptions`, `FilKrav`, `KonstruktionsportOptions` och `BesiktningsportOptions`.
- Ersätt `z.array(z.custom<any>())` i `PathRecipeSchema` med ett strukturerat nodschema (`id: z.string().min(1)`, `name: z.string().min(1)`, `type: z.enum(['STEP', 'PORT'])` med `.passthrough()`).

## Misstagsäkring & Systemiska Invarianter
1. I `src/features/path/contracts/pathSchema.ts` (< 215 rader): exportera `z.infer`-typer för `PathContext`, `PortResult`, `FilKrav`, `AvsiktsportOptions`, `ProvningsportOptions`, `KonstruktionsportOptions` och `BesiktningsportOptions`.
2. I `src/features/path/model/types.ts` (< 80 rader): använd `import type { ... } from '../contracts/pathSchema'` OCH `export type { ... }` för samtliga schemahärledda typer inklusive `PathContext`, `PortResult`, `CompiledPrompt`, `PathPhase`, `PromptCompileInput`, `BidiLiveAdapterConfig`, `OrchestratorConfig`, `FilKrav`, `AvsiktsportOptions`, `ProvningsportOptions`, `KonstruktionsportOptions`, `BesiktningsportOptions`.
3. Behåll `PathRecipe` (med `nodes: PathNode[]`), `Port`, `BaseNode`, `StepResult`, `StepNode`, `PortNode`, `PathNode`, `Prompter`, `TestKorselResultat`, `TestExekverare`, `FilInspektion`, `FilInspekterare`, `BesiktningResultat`, `BesiktningsInspekterare` och `SessionAdapter` i `types.ts`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (utan `vi.fn` eller `vi.spyOn`) verifierar via `safeParse(` på `PathRecipeSchema` att ett recept med en icke-nod (t.ex. `nodes: ['trasig-nod']`) avvisas med `success: false`, att ett giltigt recept med en `STEP`-nod godkänns med `success: true`, och att hela domänens regressionssvit passerar med exit 0.

```


#### 1a Att följa: Intention & Nytta
Det här uppdraget handlar om att skapa en stabil och sanningsenlig grund för våra typdefinitioner i path-domänen. Genom att låta Zod styra typerna minskar vi risken för buggar och ser till att all data som flödar genom systemet följer samma strikta regelverk. Är det korrekt uppfattat att vi ska rensa bort dubbletter och göra valideringen mycket mer robust för att skapa en mer förutsägbar arkitektur?


#### 0a Att vända om: Kontraktsaudit
Ja, precis så är det uppfattat. Genom att låta Zod styra våra typer centralt, och rensa bort manuella dubbletter, skapar vi en mycket mer robust och förutsägbar arkitektur för hela path-domänen.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ



#### 2c Att vända om: Resiliensgranskning



#### 2d Att förlikas: Mättnad



#### 3a Att följa: Transient Testspecifikation
För TCK-069A2 formulerar jag följande transienta testspecifikation för `path`-domänen. Testet verifierar den nya nodvalideringen i `PathRecipeSchema` och säkerställer att typer re-exporteras korrekt utan dubbletter. Vi skapar `src/features/path/__tests__/pathSchema.test.ts` och kör det med Vitest.


#### 3b Att följa: Källkodsspecifikation
Jag har identifierat kraven och kommer nu att fastställa källkoden för att uppfylla TCK-069A2.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet för TCK-069A2 är fastställt. Vi raderar dubbletter i `types.ts` och inför strukturerad nodvalidering i `PathRecipeSchema`. Vi bibehåller stark typning genom Zod-inferenser för att säkra närhet och felfri exekvering. Fas 2 påbörjas nu.
