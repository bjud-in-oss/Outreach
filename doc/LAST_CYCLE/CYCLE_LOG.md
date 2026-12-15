# BYGGCYKEL LOGG: TCK-070
**Starttid:** 2026-12-15T16:45:25.149Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
# TCK-070: Webbläsarren transientRingBuffer, Zod SSOT och parent_seq/portRelation i wal_logger

- **id:** `TCK-070`
- **doman:** `wal_logger`
- **målfiler (max 2 befintliga):**
  1. `src/features/wal_logger/contracts/walSchema.ts`
  2. `src/features/wal_logger/engine/transientRingBuffer.ts`

## Syfte
Fullbordar Vägval 4 & ADR-034 för `wal_logger`:
1. Tar bort `node:fs` och `node:path` ur `transientRingBuffer.ts` så domänen blir 100 % webbläsarren.
2. Inför Zod SSOT för `TransientDiagnosticEntry` (tar bort manuell `interface`-duplicering).
3. Lägger till valfria `parent_seq` och `portRelation` i `WalEntrySchema`.

## Scenariotriaden (ADR-033)
- **ATT FÖLJA:** `WalEntrySchema` bevarar valfria `parent_seq` (positivt heltal) och `portRelation` (sträng); `TransientRingBuffer.serializeCrashDump()` och `writeCrashDump()` returnerar serialiserad JSON-snapshot i RAM utan filsystem.
- **ATT VÄNDA OM:** Ogiltig `parent_seq` (`<= 0` eller flyttal) avvisas av `WalEntrySchema.safeParse()`.
- **ATT FÖRLIKAS:** `walUiTelemetry.ts` och `wal_logger/index.ts` fortsätter typkontrollera och köra grönt utan ändringar.

## Kontrakt & Ändringar
1. I `src/features/wal_logger/contracts/walSchema.ts`:
- Utöka `WalEntrySchema` med två valfria fält:
```ts
  parent_seq: z.number().int().positive().optional(),
  portRelation: z.string().min(1).optional(),
```
- Exportera `export type TransientDiagnosticEntry = z.infer<typeof TransientDiagnosticEntrySchema>;` (behåll `TransientDiagnosticEntryType` som alias för bakåtkompatibilitet).

2. I `src/features/wal_logger/engine/transientRingBuffer.ts`:
- Radera `import fs from 'node:fs'`, `import path from 'node:path'` och manuella `export interface TransientDiagnosticEntry`.
- Importera och re-exportera `TransientDiagnosticEntry` från `'../contracts/walSchema.ts'`.
- Lägg till `public serializeCrashDump(): string` som returnerar `JSON.stringify(this.snapshot(), null, 2)`.
- Uppdatera `public writeCrashDump(_customDir?: string): string` till att returnera `this.serializeCrashDump()` utan disk-I/O.

## Destruktiva Handlingssteg & Invarianter
- **Radera:** `node:fs`, `node:path`, `fs.writeFileSync`/`fs.mkdirSync` och `export interface TransientDiagnosticEntry` i `transientRingBuffer.ts`.
- **Grindar:** Endast `apply_patch`, max 250 rader/fil, noll `vi.fn()`/`fs.readFileSync`. Fail-First anropar `buffer.serializeCrashDump()`, `JSON.parse(buffer.writeCrashDump())` samt `WalEntrySchema.safeParse` med både giltig och negativ `parent_seq`.

```


#### 1a Att följa: Intention & Nytta
Det här låter som ett väldigt viktigt steg för att göra `wal_logger` helt oberoende av nod-miljön och säkerställa en robust datastruktur med Zod. Jag förstår att målet är att flytta all hantering av crash dumps till rent minne för att öka flexibiliteten i webbläsaren. Är det något särskilt i den här förändringen som du ser som den största risken eller som vi behöver vara extra uppmärksamma på?


#### 0a Att vända om: Kontraktsaudit
Jag utför nu kontraktsaudit för TCK-070 och granskar de befintliga modulerna för att säkerställa en sömlös övergång till en webbläsarren och minnesbaserad datastruktur.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ
Här är tre ortogonala alternativ för att lösa TCK-070:

Alternativ 1: Integrerad Schema-First tillvägagångssätt. Vi uppdaterar kontraktet i `walSchema.ts` först för att skapa Zod SSOT. Sedan rensar vi `transientRingBuffer.ts` från filsystem och implementerar `serializeCrashDump` baserat på typen därifrån.

Alternativ 2: Motor-först refaktorisering. Vi bryter ut serialiseringslogiken ur `transientRingBuffer.ts` till en skyddad metod. Vi tar bort filsystemet och injicerar kontraktet från `walSchema.ts` för att säkerställa typstabilitet.

Alternativ 3: Kontraktanrikning med Fail-Fast validering. Vi uppdaterar scheman i `walSchema.ts` och lägger direkt till strikta valideringsgränser i transientringbufferten för att motverka ogiltiga tillstånd i minnet.


#### 2c Att vända om: Resiliensgranskning
De tre alternativen är alla tekniskt genomförbara, men ur ett resiliensperspektiv är Alternativ 3, Kontraktanrikning med Fail-Fast, det starkaste. Det säkerställer att scheman och valideringsgränser i ringbufferten uppdateras simultant. Det motverkar ogiltiga tillstånd i minnet effektivt, även vid oväntade interaktiva eller yttre händelser i systemet.


#### 2d Att förlikas: Mättnad
Jag har vägt spänningsfältet och analyserat resiliensen. Alternativ 3, Kontraktanrikning med Fail-Fast, vinner. Jag deklarerar härmed MÄTTNAD: JA och låser detta byggkontrakt.


#### 3a Att följa: Transient Testspecifikation
Testspecifikationen för TCK-070 fokuserar strikt på att verifiera att `TransientRingBuffer` blivit webbläsarren och att Zod-schemat validerar de nya fälten korrekt.

Vi skapar en transient testfil som körs in-memory där vi instansierar `TransientRingBuffer`, lägger till poster med giltiga och ogiltiga `parent_seq`, och sedan assertar att `serializeCrashDump` returnerar en korrekt JSON-sträng utan filsystemsanrop. Eftersom testet validerar I/O-borttagning är detta vår mekaniska grind för att säkerställa källkodsresiliens.


#### 3b Att följa: Källkodsspecifikation
För att uppfylla villkoren i TCK-070 uppdaterar jag först `WalEntrySchema` i contracts/walSchema.ts med de nya valfria fälten för `parent_seq` och `portRelation`. Jag definierar även `TransientDiagnosticEntry` som en Zod-inferens för SSOT. Därefter rensar jag `transientRingBuffer.ts` från filsystemsimporter och implementerar `serializeCrashDump` som en renodlad JSON-strängsgenerator utan disk-I/O.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
STATUS: GODKÄND. Vi har spikat kontraktet för TCK-070 och går nu vidare till Fas 2 för att implementera ändringarna och köra våra tester.
