# BYGGCYKEL LOGG: TCK-069B-BESIKTNINGSPORT
**Starttid:** 2026-12-15T13:28:20.064Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
# TCK-069B-BESIKTNINGSPORT: Ta bort dubblettexporter i besiktningsport.ts och provningsport.ts

- **id:** `TCK-069B-BESIKTNINGSPORT`
- **doman:** `path`
- **målfiler (max 2 befintliga):**
  1. `src/features/path/engine/besiktningsport.ts`
  2. `src/features/path/engine/provningsport.ts`

## Syfte
Stänger rotorsaken till de 2 kvarvarande `TS2308`-felen i `src/features/path/index.ts`:
- `BesiktningsportOptions` (manuell dubblett mot Zod SSOT i `pathSchema.ts`).
- `knackaPaPorten` (dubblett mot kanonisk `engine/pathRunner.ts`).

## Scenariotriaden (ADR-033)
- **ATT FÖLJA:** `skapaBesiktningsport` validerar options med `BesiktningsportOptionsSchema` och öppnar porten vid godkänd inspektion.
- **ATT VÄNDA OM:** Ogiltig `inspekterare` avvisas direkt (ZodError), och `engine/provningsport` exporterar inte `knackaPaPorten`.
- **ATT FÖRLIKAS:** `src/features/path/index.ts` kompilerar utan `TS2308`.

## Kontrakt & Ändringar
1. I `src/features/path/engine/besiktningsport.ts`:
- Radera `export interface BesiktningsportOptions { ... }`.
- Importera `BesiktningsportOptions` från `../model/types` och `BesiktningsportOptionsSchema` från `../contracts/pathSchema`.
- Anropa `BesiktningsportOptionsSchema.parse(options)` överst i `skapaBesiktningsport(options: BesiktningsportOptions): Port`.

2. I `src/features/path/engine/provningsport.ts`:
- Radera `export async function knackaPaPorten(...)` längst ned i filen.
- Radera oanvänd `import { PortNekadError } from './pathRunner';`.

## Destruktiva Handlingssteg & Invarianter
- **Radera:** `export interface BesiktningsportOptions` i `besiktningsport.ts` samt `export async function knackaPaPorten` och `PortNekadError`-import i `provningsport.ts`.
- **Grindar:** Endast `apply_patch`, max 250 rader/fil, noll `vi.fn()`/`fs.readFileSync`. Fail-First verifierar `'knackaPaPorten' in provningsportMod === false` och att `skapaBesiktningsport({ inspekterare: 'ej-fn' as any })` kastar fel.

```


#### 1a Att följa: Intention & Nytta
Det ser ut som en viktig uppstädning för att lösa de sista TS2308-felen i `path`-domänen. Genom att ta bort dubblettexporter och förlita oss på Zod-kontraktet i `pathSchema.ts` skapar vi en mycket stabilare och mer lättskött kodbas. Är du redo för mig att sätta igång och sanera detta?


#### 0a Att vända om: Kontraktsaudit
Kontraktsaudit för TCK-069B är godkänd. Uppdraget rör en enskild FSD-domän och följer kraven på destruktiv sanering för att lösa de kvarvarande TS2308-felen. Jag är redo att låta byggmotorn ta över.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ
För att lösa dubblettexfälten och rensa upp i arkitekturen för besiktningsport.ts och provningsport.ts formulerar jag härmed tre ortogonala alternativ.

Alternativ ett innebär en direkt tillämpning av kontraktet: synkronisering av Zod SSOT samt validering per funktion, följt av borttagning av dubblettexporter.

Alternativ två flyttar valideringslogiken till en övergripande orkestrering, vilket eliminerar behovet av att hantera options direkt i porten.

Alternativ tre innebär en fullständig borttagning av de enskilda portfilerna och migration av dess funktionalitet till en centraliserad Path Runner.


#### 2c Att vända om: Resiliensgranskning
Granskning av alternativen mot resiliensmålen visar att alternativ ett är mest robust. Genom att behålla port-specifik validering nära källan upprätthåller vi FSD-isoleringen och följer principen om Fail Fast utan risk för latenta fel i centrala orkestreringslager.


#### 2d Att förlikas: Mättnad
Alternativ ett slås fast som det vinnande alternativet. Därmed deklareras MÄTTNAD: JA.


#### 3a Att följa: Transient Testspecifikation
För att verifiera ändringarna i kontraktet kommer vi skapa en transient testfil. Denna testsvit kommer säkerställa två kritiska punkter innan källkodsspecifikationen spikas.

För det första verifierar vi genom funktionell exekvering att `knackaPaPorten` inte längre exporteras från `provningsport.ts`. Testet kontrollerar modulen statiskt och exekverat för att bekräfta att exporten saknas.

För det andra validerar vi att `skapaBesiktningsport` kastar ett förväntat valideringsfel vid felaktiga options. Vi anropar funktionen med en ogiltig inspekterare, exempelvis en sträng, för att säkerställa att Zod-schemat kastar ett valideringundantag exakt enligt våra invarianter.


#### 3b Att följa: Källkodsspecifikation
Jag har fastställt den exakta källkodsspecifikationen för att stänga rotorsaken till TS2308-felen.

Först uppdaterar jag `besiktningsport.ts` genom att ta bort den manuella interfacedefinitionen för `BesiktningsportOptions`, i stället importerar jag den typade och schemavaliderade varianten från våra kanoniska kontrakt. Vid anropet till `skapaBesiktningsport` lägger jag till en validering med Zod-schemat överst.

Sedan rensar jag `provningsport.ts` genom att ta bort den överflödiga exporten av `knackaPaPorten` och dess oanvända beroenden.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet är nu kristalliserat och redo för exekvering. Vi stänger rotorsaken till de sista TS2308-felen genom att rensa dubbletter i besiktningsport.ts och provningsport.ts, och säkerställer full Zod-anpassning för framtida stabilitet. STATUS: GODKÄND.
