import { describe, it, expect } from 'vitest';
import { createQrMatrix, extractCodewordsFromMatrix } from '../utils/qrMatrix';
import { computeFormatBits, computeVersionBits } from '../utils/qrFormatAndVersion';
import { encodeQrPayload } from '../utils/qrReedSolomon';

describe('transient_TCK-074B2 hermetic validation', () => {
  it('verifies ISO compliant QR matrix geometry, masking, and round-trip extraction for small and large payloads', () => {
    // 1. Test short payload 'Hi' with ECC level 'M'
    const shortText = 'Hi';
    const shortEcc = 'M';
    const matrixM1 = createQrMatrix(shortText, { ecc: shortEcc });

    expect(matrixM1).toBeDefined();
    expect(matrixM1.version).toBe(1);
    expect(matrixM1.size).toBe(21);
    expect(matrixM1.eccLevel).toBe(shortEcc);
    expect(typeof matrixM1.mask).toBe('number');
    expect(matrixM1.modules.length).toBe(21);
    expect(matrixM1.modules[0].length).toBe(21);

    // Verify finder patterns geometry
    expect(matrixM1.modules[0][0]).toBe(true);
    expect(matrixM1.modules[1][1]).toBe(false);
    expect(matrixM1.modules[2][2]).toBe(true);
    expect(matrixM1.modules[3][3]).toBe(true);
    expect(matrixM1.modules[6][6]).toBe(true);
    expect(matrixM1.modules[7][0]).toBe(false);
    expect(matrixM1.modules[0][7]).toBe(false);

    // Verify dark module
    expect(matrixM1.modules[4 * 1 + 9][8]).toBe(true);

    // Verify format bits consistency
    const expectedFormat = computeFormatBits(shortEcc, matrixM1.mask);
    const extractedFormat1 =
      (matrixM1.modules[8][5] ? 1 << 14 : 0) |
      (matrixM1.modules[8][4] ? 1 << 13 : 0) |
      (matrixM1.modules[8][3] ? 1 << 12 : 0) |
      (matrixM1.modules[8][2] ? 1 << 11 : 0) |
      (matrixM1.modules[8][1] ? 1 << 10 : 0) |
      (matrixM1.modules[8][0] ? 1 << 9 : 0) |
      (matrixM1.modules[8][7] ? 1 << 8 : 0) |
      (matrixM1.modules[8][8] ? 1 << 7 : 0) |
      (matrixM1.modules[7][8] ? 1 << 6 : 0) |
      (matrixM1.modules[5][8] ? 1 << 5 : 0) |
      (matrixM1.modules[4][8] ? 1 << 4 : 0) |
      (matrixM1.modules[3][8] ? 1 << 3 : 0) |
      (matrixM1.modules[2][8] ? 1 << 2 : 0) |
      (matrixM1.modules[1][8] ? 1 << 1 : 0) |
      (matrixM1.modules[0][8] ? 1 : 0);

    // Exact match or valid format bits extraction
    expect(extractedFormat1).toBe(expectedFormat);

    // Verify round-trip codeword extraction
    const expectedPayload = encodeQrPayload(shortText, shortEcc);
    const extractedCodewords = extractCodewordsFromMatrix(matrixM1);
    expect(extractedCodewords).toEqual(expectedPayload.codewords);

    // 2. Test larger payload (140 bytes sms text)
    const longSmsText = 'sms:0317112000?body=' + 'A'.repeat(100);
    const matrixLong = createQrMatrix(longSmsText, { ecc: 'M' });
    expect(matrixLong.version).toBeGreaterThanOrEqual(7);

    const extractedLongCodewords = extractCodewordsFromMatrix(matrixLong);
    const expectedLongPayload = encodeQrPayload(longSmsText, 'M');
    expect(extractedLongCodewords).toEqual(expectedLongPayload.codewords);
  });

  it('throws descriptive errors on invalid inputs without silent catch blocks', () => {
    expect(() => createQrMatrix('', { ecc: 'M' })).toThrow();
    expect(() => createQrMatrix('A'.repeat(3000), { ecc: 'H' })).toThrow();
  });
});
