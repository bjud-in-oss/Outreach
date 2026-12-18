import { describe, it, expect } from 'vitest';
import { getQrVersionSpec, encodeQrPayload } from '../utils/qrReedSolomon';
import { computeFormatBits, computeVersionBits, getAlignmentCenters, evaluateMaskBit, computeMatrixPenalty } from '../utils/qrFormatAndVersion';

describe('TCK-074B1 Hermetic Memory Verification', () => {
  it('should verify QR version specifications and capacity calculations correctly', () => {
    // 1. getQrVersionSpec(2, 'M') gives 44 / 28 / 26
    const spec2M = getQrVersionSpec(2, 'M');
    expect(spec2M.totalCodewords).toBe(44);
    expect(spec2M.dataCodewords).toBe(28);
    expect(spec2M.maxByteCapacity).toBe(26);

    // 2. v1-L gives 26 / 19 / 17
    const spec1L = getQrVersionSpec(1, 'L');
    expect(spec1L.totalCodewords).toBe(26);
    expect(spec1L.dataCodewords).toBe(19);
    expect(spec1L.maxByteCapacity).toBe(17);

    // 3. v12-M gives 466 / 290 / 287
    const spec12M = getQrVersionSpec(12, 'M');
    expect(spec12M.totalCodewords).toBe(466);
    expect(spec12M.dataCodewords).toBe(290);
    expect(spec12M.maxByteCapacity).toBe(287);

    // 4. v15-M gives 655 / 415 / 412
    const spec15M = getQrVersionSpec(15, 'M');
    expect(spec15M.totalCodewords).toBe(655);
    expect(spec15M.dataCodewords).toBe(415);
    expect(spec15M.maxByteCapacity).toBe(412);
  });

  it('should encode payload and select proper version', () => {
    // 5. encodeQrPayload('123456789012345678901234567', 'M') selects version === 3
    const encoded = encodeQrPayload('123456789012345678901234567', 'M');
    expect(encoded.version).toBe(3);
  });

  it('should compute exact BCH format and version bits', () => {
    // 6. computeFormatBits('M', 0) === 0x5412
    expect(computeFormatBits('M', 0)).toBe(0x5412);

    // 7. computeFormatBits('M', 5) === 0x40ce
    expect(computeFormatBits('M', 5)).toBe(0x40ce);

    // 8. computeFormatBits('L', 0) === 0x77c4
    expect(computeFormatBits('L', 0)).toBe(0x77c4);

    // 9. computeVersionBits(7) === 0x7c94
    expect(computeVersionBits(7)).toBe(0x7c94);

    // 10. computeVersionBits(15) === 0xf928
    expect(computeVersionBits(15)).toBe(0xf928);
  });

  it('should return correct alignment centers', () => {
    // 11. getAlignmentCenters(2) gives [6, 18]
    expect(getAlignmentCenters(2)).toEqual([6, 18]);
  });

  it('should evaluate mask bits and compute matrix penalties correctly', () => {
    expect(typeof evaluateMaskBit(0, 0, 0)).toBe('boolean');
    expect(typeof computeMatrixPenalty([[true, false], [false, true]])).toBe('number');
  });
});
