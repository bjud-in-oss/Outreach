import { test, expect } from 'vitest';
import { QrMatrix, createQrMatrix, extractCodewordsFromMatrix } from '../utils/qrMatrix';
import { computeFormatBits, computeVersionBits, evaluateMaskBit } from '../utils/qrFormatAndVersion';
import { encodeQrPayload } from '../utils/qrReedSolomon';

test('createQrMatrix and extractCodewordsFromMatrix generate valid ISO/IEC 18004 matrices', () => {
  // Test 1: 'Hi' with { eccLevel: 'M' } (v1, size=21)
  const hiMatrix = createQrMatrix('Hi', { eccLevel: 'M' });
  expect(hiMatrix.version).toBe(1);
  expect(hiMatrix.size).toBe(21);
  expect(hiMatrix.eccLevel).toBe('M');
  expect(typeof hiMatrix.modules[20][20]).toBe('boolean');

  // Finder / separator / dark module checks
  expect(hiMatrix.modules[0][0]).toBe(true);
  expect(hiMatrix.modules[6][6]).toBe(true);
  expect(hiMatrix.modules[0][6]).toBe(false);
  expect(hiMatrix.modules[13][8]).toBe(true); // 4*1 + 9 = 13

  const getCop1 = (mat: boolean[][], mask: number) => {
    const coords = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    let val = 0;
    for (const [r, c] of coords) {
      const bit = mat[r][c] !== evaluateMaskBit(mask, r, c) ? 1 : 0;
      val = (val << 1) | bit;
    }
    return val;
  };

  const getCop2 = (mat: boolean[][], size: number, mask: number) => {
    let val = 0;
    for (let r = size - 1; r >= size - 7; r--) {
      const bit = mat[r][8] !== evaluateMaskBit(mask, r, 8) ? 1 : 0;
      val = (val << 1) | bit;
    }
    for (let c = size - 8; c <= size - 1; c++) {
      const bit = mat[8][c] !== evaluateMaskBit(mask, 8, c) ? 1 : 0;
      val = (val << 1) | bit;
    }
    return val;
  };

  const expectedFormatM = computeFormatBits('M', hiMatrix.mask);
  expect(getCop1(hiMatrix.modules, hiMatrix.mask)).toBe(expectedFormatM);
  expect(getCop2(hiMatrix.modules, hiMatrix.size, hiMatrix.mask)).toBe(expectedFormatM);

  // Sicksack-bevis bytes för 'Hi' (v1-M)
  const b0Coords = [[20,20],[20,19],[19,20],[19,19],[18,20],[18,19],[17,20],[17,19]];
  let b0Val = 0;
  for (const [r, c] of b0Coords) {
    const bit = hiMatrix.modules[r][c] !== evaluateMaskBit(hiMatrix.mask, r, c) ? 1 : 0;
    b0Val = (b0Val << 1) | bit;
  }
  expect(b0Val).toBe(0x40);

  const b3Coords = [[9,18],[9,17],[10,18],[10,17],[11,18],[11,17],[12,18],[12,17]];
  let b3Val = 0;
  for (const [r, c] of b3Coords) {
    const bit = hiMatrix.modules[r][c] !== evaluateMaskBit(hiMatrix.mask, r, c) ? 1 : 0;
    b3Val = (b3Val << 1) | bit;
  }
  expect(b3Val).toBe(0x90);

  const decodedCodewords = extractCodewordsFromMatrix(hiMatrix);
  const expectedCodewords = encodeQrPayload('Hi', 'M').codewords;
  expect(decodedCodewords).toEqual(expectedCodewords);

  // Test 2: 'https://motesbryggan.se' ('M', v2, size=25)
  const urlMatrix = createQrMatrix('https://motesbryggan.se', { eccLevel: 'M' });
  expect(urlMatrix.version).toBe(2);
  expect(urlMatrix.size).toBe(25);
  expect(urlMatrix.modules[18][18]).toBe(true);
  expect(urlMatrix.modules[17][18]).toBe(false);
  expect(urlMatrix.modules[16][18]).toBe(true);
  expect(urlMatrix.modules[20][20]).toBe(true);

  // Test 3: 140-bytes sms text ('M', v7+)
  const longSms = 'sms:0701234567?body=' + 'A'.repeat(120);
  const smsMatrix = createQrMatrix(longSms, { eccLevel: 'M' });
  expect(smsMatrix.version).toBeGreaterThanOrEqual(7);

  const getVerBlockLSB = (mat: boolean[][], size: number) => {
    let val = 0;
    let shift = 0;
    for (let c = size - 9; c >= size - 11; c--) {
      for (let r = 0; r < 6; r++) {
        const bit = mat[r][c] ? 1 : 0;
        val |= (bit << shift);
        shift++;
      }
    }
    return val;
  };

  const verBits = computeVersionBits(smsMatrix.version);
  const extVerBits = getVerBlockLSB(smsMatrix.modules, smsMatrix.size);
  expect(extVerBits).toBe(verBits);

  const smsCodewords = extractCodewordsFromMatrix(smsMatrix);
  const expectedSmsCodewords = encodeQrPayload(longSms, 'M').codewords;
  expect(smsCodewords).toEqual(expectedSmsCodewords);

  // Error handling checks
  expect(() => createQrMatrix('', { eccLevel: 'M' })).toThrow();
});
