# BYGGCYKEL LOGG: TCK-069A3
**Starttid:** 2026-12-15T12:33:14.695Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
# TCK-069A3: Typat CallableFnSchema i pathSchema.ts och lokal import type i types.ts

- **id:** `TCK-069A3`
- **doman:** `path`
- **målfiler (max 2 befintliga):**
  1. `src/features/path/contracts/pathSchema.ts`
  2. `src/features/path/model/types.ts`

## Syfte
Stänger 11 kvarvarande TS-fel i `src/features/path/`:
- 4× `TS2349` (`avsiktsport.ts`, `bidiLiveAdapter.ts`, `konstruktionsport.ts`, `provningsport.ts`) från otypad `z.custom(isCallableFn)`.
- 7× `TS2304` i `model/types.ts` p.g.a. saknad lokal `import type`.

## Scenariotriaden (ADR-033)
- **ATT FÖLJA:** `CallableFnSchema` validerar funktioner runtime, infererar `(...args: any[]) => any` och anrop i portar/adapter typkontrollerar grönt.
- **ATT VÄNDA OM:** Icke-funktioner avvisas med `"Förväntade en anropsbar funktion"`.
- **ATT FÖRLIKAS:** Befintliga exporter och Zod SSOT bevaras intakta (<= 250 rader/fil).

## Kontrakt & Ändringar
1. I `src/features/path/contracts/pathSchema.ts`:
```ts
export type CallableFn = (...args: any[]) => any;
export function isCallableFn(val: unknown): val is CallableFn {
  return typeof val === 'function';
}
export const CallableFnSchema = z.custom<CallableFn>(
  isCallableFn,
  'Förväntade en anropsbar funktion'
);
```
Ersätt alla 15 `z.custom(isCallableFn)` med `CallableFnSchema` (behåll `.optional()` där det finns; rör ej `eventBus: z.custom<any>().optional()`).

2. I `src/features/path/model/types.ts`:
Lägg till överst:
```ts
import type { PathContext, PortResult, FilKrav, CompiledPrompt } from '../contracts/pathSchema';
```
Behåll befintlig `export type { ... } from '../contracts/pathSchema'` och inkludera `CallableFn`.

## Destruktiva Handlingssteg & Invarianter
- **Ersätt:** Alla otypade `z.custom(isCallableFn)` i `pathSchema.ts`.
- **Grindar:** Endast `apply_patch`, noll `vi.fn()`/`fs.readFileSync`. Fail-First prövar `CallableFnSchema`.

```


#### 1a Att följa: Intention & Nytta
Det här uppdraget, TCK-069A3, handlar om att bygga in en mycket starkare typning för anropsbara funktioner i vårt system. Genom att införa CallableFnSchema ser vi till att funktioner valideras korrekt i körtid, vilket tar bort kvarvarande TypeScript-fel och gör koden mycket mer pålitlig. Det bygger en stabil grund för oss. Vill du att vi sätter igång med arbetet?


#### 0a Att vända om: Kontraktsaudit
Jag har granskat kontraktet och ändringarna för TCK-069A3. Både införandet av `CallableFnSchema` i `pathSchema.ts` och de saknade importtyperna i `types.ts` är korrekt utformade och adresserar de identifierade typproblemen direkt. Kontraktet är godkänt för exekvering.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ
För att lösa TCK-069A3 formulerar jag tre ortogonala alternativ:

Det första är Direkt Ersättning och Lokal Import, där vi ersätter alla otypade z.custom direkt med CallableFnSchema och lägger till nödvändiga import type.

Det andra är Infererad Typ från ZodSchema, där vi låter Zod vara källan till sanning och extraherar typen dynamiskt, samt uppdaterar importen därefter.

Det tredje är Centraliserat Callable-objekt, där vi samlar alla funktionella kontrakt på ett ställe i pathSchema.ts och refaktorerar beroenden för att säkerställa en strikt isolering.


#### 2c Att vända om: Resiliensgranskning



#### 2d Att förlikas: Mättnad



#### 3a Att följa: Transient Testspecifikation
För att verifiera `CallableFnSchema` och säkerställa att importen i `types.ts` löser typfelen kommer vi att skapa ett transient test in-memory. Testet kommer inte att använda mockar eller `vi.fn()`, utan köras helt funktionellt för att validera att `CallableFnSchema` korrekt accepterar funktioner och avvisar icke-funktioner, samt att typerna importeras och exporteras enligt kontraktet.


#### 3b Att följa: Källkodsspecifikation
För att stänga TS-felen i path-domänen specificerar jag nu de exakta källkodsändringarna. I `pathSchema.ts` införs `CallableFnSchema` som ersätter alla otypade `z.custom(isCallableFn)` och i `types.ts` läggs nödvändiga lokala `import type`-satser till.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet för TCK-069A3 är nu låst. Vi ersätter otypad z.custom(isCallableFn) med CallableFnSchema i pathSchema.ts och lägger till nödvändiga importsatser i types.ts. Alla planeringskanaler stängs nu och vi går direkt vidare till Fas 2.
