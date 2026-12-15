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
