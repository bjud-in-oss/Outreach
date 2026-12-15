# TCK-MAINT-070C1: Ofiltrerad skript-tsc och extractErrorSignature i maintValidation.ts

**Måldomän:** scripts
**Målfiler:** `scripts/lib/maintValidation.ts`
**Förutsättning:** `TCK-070` måste vara `VERIFIED`.

## Mekanisk Acceptans
1. Gör ALLA ändringar i `scripts/lib/maintValidation.ts` (< 55 rader) i **ETT enda `apply_patch`-anrop** som täcker både `runCheck` och `main`:
   - Byt `fs`/`path`-importerna mot `import { extractErrorSignature } from './ticketAndAnchor.js';`.
   - Ersätt hela `errorPatterns`-loopen i `runCheck` med `const importantText = extractErrorSignature(fullLog, 25);` (returtypen är `string`, anropa aldrig `.join()`, skriv `console.error(importantText)` om `importantText.length > 0`).
   - Byt steg 5 i `main` från `grep "^scripts/"`-pipen till ren `runCheck('npx tsc -p scripts/tsconfig.json --noEmit', 'typkontroll för signaturfel');`.
   - Behåll steg 1–4 intakta.
2. `npx tsx scripts/lib/maintValidation.ts` och `pnpm verify` passerar med exit 0.

## Destruktiva Handlingssteg
- Radera `grep "^scripts/"`-pipen, lokal `errorPatterns`-loop och oanvända `fs`/`path`-importer i `scripts/lib/maintValidation.ts`.
