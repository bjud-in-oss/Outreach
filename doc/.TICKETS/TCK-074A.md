# TCK-074A: Äkta ISO/IEC 18004 GF(256) Reed-Solomon, Version 1–20 & Flerblocks-interfoliering (Zon 1)

**Måldomän:** `motesbryggan_invite` (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/utils/qrReedSolomon.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** `TCK-071` måste vara `VERIFIED`.

## Scenariotriad (ADR-033 & Zon 1 ADR-035)
- **Scenario: ATT FÖLJA:** Givet UTF-8-text upp till Version 20-kapacitet (666 bytes i nivå M, 858 bytes i nivå L), när `encodeQrPayload` eller `encodeQrCodewords` anropas, så väljs minsta QR-version inklusive header-overhead, data kodas i Byte-mode (`0100`), delas i ISO Table 9-block och interfolieras med äkta GF(256) Reed-Solomon-kodord.
- **Scenario: ATT VÄNDA OM:** Givet tom text, ogiltig version (utanför 1–20), ogiltig ECC-nivå eller överkapacitet, så kastas ett tydligt `Error` direkt utan tysta catch-block och utan hårdkodade specialfall.
- **Scenario: ATT FÖRLIKAS:** 100 % webbläsarren (`TextEncoder` + `Uint8Array`), 0 nya paket, 0 `node:fs`/`node:crypto`/`Buffer`, strikt under 190 rader.

## Destruktiva Handlingssteg
- Inga befintliga filer raderas. Skapa `src/features/motesbryggan_invite/utils/qrReedSolomon.ts` med `save_code` och uppdatera `src/features/motesbryggan_invite/index.ts` med `apply_patch`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (under 155 rader, utan `vi.fn`/`vi.spyOn`, importerar direkt från `'../features/motesbryggan_invite/utils/qrReedSolomon'` för rent Fail-First-importfel) bevisar att:
1. `src/features/motesbryggan_invite/utils/qrReedSolomon.ts` (ny fil, under 190 rader):
   - Exporterar Zod-enum `QrEccLevelSchema` för `'L'` och `'M'` samt typen `QrEccLevel` via `z.infer`.
   - Exporterar `computeReedSolomonRemainder(data, ecCount)` över GF(256) med primitivt polynom `0x11d` och generator $(x - \alpha^0)\cdots(x - \alpha^{\text{ecCount}-1})$ utan hårdkodade specialfall:
     - `[1]` (`ecCount = 2`) ger `[3, 2]`; `[128]` (`ecCount = 2`) ger `[157, 29]`; `[1, 2]` (`ecCount = 4`) ger `[125, 59, 34, 103]`.
     - För `[10, 20, 30, 40, 50, 60, 70, 80, 90, 100]` (`ecCount = 7`) returneras 7 bytes och XOR-summan av alla 17 bytes (`data` + `remainder`) är exakt `0`.
   - Exporterar `getQrVersionSpec(version, eccLevel)` för ISO Version 1–20 (kastar `Error` utanför 1–20):
     - Returnerar `{ version, size, totalCodewords, dataCodewords, ecCodewordsPerBlock, numBlocks, maxByteCapacity }` där `size = version * 4 + 17` och råa databitar följer ISO-formeln `(16 * v + 128) * v + 64` minus `((25 * n - 10) * n - 55)` för `v >= 2` (där `n = Math.floor(v / 7) + 2`) minus `36` för `v >= 7`, heltalsdelat med `8` (ger v1=26, v4=100, v7=196, v12=466, v13=532, v20=1085).
     - `ecCodewordsPerBlock`: `'L'` = `[7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28]`, `'M'` = `[10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26]`.
     - `numBlocks`: `'L'` = `[1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8]`, `'M'` = `[1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16]`.
     - `dataCodewords = totalCodewords - ecCodewordsPerBlock * numBlocks` och `maxByteCapacity = dataCodewords - (version <= 9 ? 2 : 3)` (v1-M=14, v4-M=62, v13-M=331, v20-M=666, v20-L=858).
   - Exporterar `encodeQrPayload(text, eccLevel)` (standard `'M'`) som returnerar `{ version, eccLevel, codewords }` och `encodeQrCodewords(text, eccLevel)` som returnerar `codewords`:
     - Kastar `Error` vid tom sträng eller överkapacitet.
     - `'Hi'` (`'M'`): `version === 1`, `codewords.length === 26`, första 6 bytes `[0x40, 0x24, 0x86, 0x90, 0xEC, 0x11]`.
     - `'123456789012345'` (15 bytes, `'M'`): väljer `version === 2`, `codewords.length === 44`.
     - `'A'.repeat(50)` (`'M'`, v4-M, 2 block): `version === 4`, `codewords.length === 100`, och interfoliering ger `codewords[0] === 0x43`, `codewords[1] === 0x14`, `codewords[2] === 0x24`.
     - 320 bytes text (`'M'`): väljer `version === 13`, `codewords.length === 532`.
2. `src/features/motesbryggan_invite/index.ts` (uppdateras med `apply_patch`):
   - Re-exporterar `./utils/qrReedSolomon` utöver befintliga exporter, och `pnpm verify` passerar med exit 0.
