# TCK-074B: ISO/IEC 18004 QR-matris, BCH-format/version och tabellsynk i qrReedSolomon (Zon 1)

**Måldomän:** `motesbryggan_invite` (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/utils/qrReedSolomon.ts`, `src/features/motesbryggan_invite/utils/qrFormatAndVersion.ts`, `src/features/motesbryggan_invite/utils/qrMatrix.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** `TCK-071` måste vara `VERIFIED` (bygger vidare på befintlig `qrReedSolomon.ts`).

## Scenariotriad (ADR-033 & Zon 1 ADR-035)
- **Att följa:** `createQrMatrix` bygger en komplett ISO/IEC 18004-matris (v1–20, L/M) med finder-, separator-, timing-, alignment-mönster, dark module på `4 * version + 9`, sicksack, mask `0..7` (lägst ISO-straff), dubbla BCH(15,5)-formatbitar och BCH(18,6)-versionsbitar (v7+).
- **Att vända om:** Tom text, ogiltig version/ECC eller överkapacitet kastar `Error` utan tysta catch-block. `extractCodewordsFromMatrix` läser tillbaka formatbitar och avmaskar matrisen till exakta kodord.
- **Att förlikas:** 100 % webbläsarren, 0 nya paket, max 250 rader per `.ts`-fil, befintliga tester gröna.

## Destruktiva Handlingssteg
- Ersätt `TOTAL_CODEWORDS_L`/`TOTAL_CODEWORDS_M` och `MAX_BYTE_CAPACITY_*` i `qrReedSolomon.ts` med gemensam `TOTAL_CODEWORDS` via `apply_patch`.
- Skapa `qrFormatAndVersion.ts` och `qrMatrix.ts` med `save_code`, och patcha `index.ts`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (under 180 rader, ren minnesexekvering utan `vi.fn`/`vi.spyOn` och utan påhittade `WebSocket`- eller `window`-tester, importerar direkt från `'../features/motesbryggan_invite/utils/qrReedSolomon'`, `'../features/motesbryggan_invite/utils/qrFormatAndVersion'` och `'../features/motesbryggan_invite/utils/qrMatrix'`) bevisar att:
1. `qrReedSolomon.ts` (`apply_patch`, under 250 rader):
   - Gemensam ISO-tabell `TOTAL_CODEWORDS` för L och M: `[26,44,70,100,134,172,196,242,292,346,404,466,532,581,655,733,815,901,991,1085]`, beräknad `dataCodewords` och `maxByteCapacity = dataCodewords - (version <= 9 ? 2 : 3)`, samt korta datablocker före långa (`i >= numBlocks - rem ? 1 : 0`).
   - `getQrVersionSpec(2, 'M')` ger `44 / 28 / 26`; v1-L ger `26 / 19 / 17`; v12-M ger `466 / 290 / 287`; v15-M ger `655 / 415 / 412`; `encodeQrPayload('123456789012345678901234567', 'M')` ger `version === 3`.
2. `qrFormatAndVersion.ts` (`save_code`, under 250 rader):
   - Exporterar `computeFormatBits(eccLevel, mask)` (äkta BCH 15,5 med `0x537` + `XOR 0x5412`), `computeVersionBits(version)` (äkta BCH 18,6 med `0x1f25`, kastar `Error` utanför 7..20), `getAlignmentCenters(version)` (ISO Table E.1 för v1–20), `evaluateMaskBit(mask, row, col)` och `computeMatrixPenalty(modules)`.
   - Exakta vektorer: `computeFormatBits('M', 0) === 0x5412`, `computeFormatBits('M', 5) === 0x40ce`, `computeFormatBits('L', 0) === 0x77c4`, `computeVersionBits(7) === 0x7c94`, `computeVersionBits(15) === 0xf928`, `getAlignmentCenters(2)` ger `[6, 18]`.
3. `qrMatrix.ts` (`save_code`, under 250 rader):
   - Exporterar `QrMatrix` (`{ version, size, eccLevel, mask, modules }`), `createQrMatrix(text, options)` och `extractCodewordsFromMatrix(matrix)`.
   - `createQrMatrix('Hi', { eccLevel: 'M' })`: `version=1, size=21`, 3 finder+separator, timing rad/kol 6, dark module `modules[13][8] === true`.
   - **Rundturstest:** För `'Hi'` (v1-M) och en 140-bytes svensk `sms:`-text (v7+-M) matchar matrisens formatremsa `computeFormatBits` och `extractCodewordsFromMatrix` återskapar exakt `encodeQrPayload`-kodorden (utan att modifiera globaler).
4. `index.ts` (`apply_patch`): re-exporterar `./utils/qrFormatAndVersion` och `./utils/qrMatrix`; `pnpm verify` ger exit 0.
