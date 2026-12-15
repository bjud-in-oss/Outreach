# BYGGCYKEL LOGG: TCK-069A
**Starttid:** 2026-12-15T10:58:15.457Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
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

```


#### 1a Att följa: Intention & Nytta
Det här uppdraget handlar om att skapa en starkare och tryggare grund för hela styrsystemet för våra vägar. Genom att gå över till en enhetlig Zod-modell och säkerställa att alla funktioner som skickas in faktiskt kan anropas, minimerar vi risken för oväntade fel och krascher i körtid. Det handlar verkligen om att skapa ordning och ge oss en stabil bas att bygga vidare på.


#### 0a Att vända om: Kontraktsaudit
Jag påbörjar nu granskningen av era kontrakt i domänen `path`.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ



#### 2c Att vända om: Resiliensgranskning



#### 2d Att förlikas: Mättnad
Spänningsfältet är vägt, det semantiska deltat är mätt och det vinnande kontraktet är låst. MÄTTNAD: JA.


#### 3a Att följa: Transient Testspecifikation
För TCK-069A skapar jag testet `provningsport-contract.test.ts` under `src/features/path/contracts/`. Testet kommer att använda `safeParse` på schemana för att säkerställa att korrekta funktioner godkänns och att ogiltiga värden som strängar eller tal avvisas direkt utan att mockade hjälpfunktioner behövs.


#### 3b Att följa: Källkodsspecifikation
Jag kommer nu att uppdatera `pathSchema.ts` och `types.ts` för att realisera Zod SSOT och strikta funktionskontrakt, samt rensa dupliceringar i enlighet med TCK-069A.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Det slutgiltiga byggkontraktet för TCK-069A är nu kristalliserat i WAL. Vi etablerar Zod SSOT i pathSchema.ts och rensar bort alla duplicerade gränssnitt i types.ts. Samtliga funktionsfält valideras nu strikt mot körtidspredikatet isCallableFn. Nu övergår vi till exekveringsfasen där vi kör det mekaniska transient-testet före kodändringarna.
