import { expect, test } from 'vitest';
import { getQrVersionSpec, encodeQrPayload } from '../utils/qrReedSolomon';
import { 
  computeFormatBits, 
  computeVersionBits, 
  getAlignmentCenters, 
  evaluateMaskBit, 
  computeMatrixPenalty 
} from '../utils/qrFormatAndVersion';
import { 
  createQrMatrix, 
  extractCodewordsFromMatrix 
} from '../utils/qrMatrix';

test('TCK-074B: ISO/IEC 18004 QR Matrix, BCH format/version and table sync', () => {
  // 1. qrReedSolomon checks
  const spec2M = getQrVersionSpec(2, 'M');
  expect(spec2M.totalCodewords).toBe(44);
  expect(spec2M.dataCodewords).toBe(28);
  expect(spec2M.maxByteCapacity).toBe(26);

  const spec1L = getQrVersionSpec(1, 'L');
  expect(spec1L.totalCodewords).toBe(26);
  expect(spec1L.dataCodewords).toBe(19);
  expect(spec1L.maxByteCapacity).toBe(17);

  const spec12M = getQrVersionSpec(12, 'M');
  expect(spec12M.totalCodewords).toBe(466);
  expect(spec12M.dataCodewords).toBe(290);
  expect(spec12M.maxByteCapacity).toBe(287);

  const spec15M = getQrVersionSpec(15, 'M');
  expect(spec15M.totalCodewords).toBe(655);
  expect(spec15M.dataCodewords).toBe(415);
  expect(spec15M.maxByteCapacity).toBe(412);

  const payload = encodeQrPayload('123456789012345678901234567', 'M');
  expect(payload.version).toBe(3);

  // 2. qrFormatAndVersion checks
  expect(computeFormatBits('M', 0)).toBe(0x5412);
  expect(computeFormatBits('M', 5)).toBe(0x40ce);
  expect(computeFormatBits('L', 0)).toBe(0x77c4);
  expect(computeVersionBits(7)).toBe(0x7c94);
  expect(computeVersionBits(15)).toBe(0xf928);
  expect(() => computeVersionBits(6)).toThrow();
  expect(() => computeVersionBits(21)).toThrow();
  expect(getAlignmentCenters(2)).toEqual([6, 18]);

  const modules = Array.from({ length: 21 }, () => new Array(21).fill(false));
  expect(typeof evaluateMaskBit(0, 0, 0)).toBe('boolean');
  expect(typeof computeMatrixPenalty(modules)).toBe('number');

  // 3. qrMatrix checks
  const matrixHi = createQrMatrix('Hi', { eccLevel: 'M' });
  expect(matrixHi.version).toBe(1);
  expect(matrixHi.size).toBe(21);
  expect(matrixHi.eccLevel).toBe('M');
  expect(matrixHi.modules[13][8]).toBe(true);

  const extractedHi = extractCodewordsFromMatrix(matrixHi);
  expect(extractedHi).toEqual(payload.codewords);

  const smsText = 'sms:+46701234567?body=' + 'A'.repeat(100);
  const matrixSms = createQrMatrix(smsText, { eccLevel: 'M' });
  expect(matrixSms.version).toBeGreaterThanOrEqual(7);
  const extractedSms = extractCodewordsFromMatrix(matrixSms);
  const targetSmsPayload = encodeQrPayload(smsText, 'M');
  expect(extractedSms).toEqual(targetSmsPayload.codewords);
});
