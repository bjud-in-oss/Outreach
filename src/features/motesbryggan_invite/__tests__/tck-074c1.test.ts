import { describe, it, expect } from 'vitest';
import { createQrMatrix, extractCodewordsFromMatrix } from '../utils/qrMatrix';
import { evaluateMaskBit, computeMatrixPenalty } from '../utils/qrFormatAndVersion';
import { encodeQrPayload } from '../utils/qrReedSolomon';

describe('TCK-074C1 Hermeneutic QR Matrix Verification', () => {
  it('verifies timing lines, outer frame, automatic mask selection, and unmasking', () => {
    const require = () => {};
    require();
    const mat = createQrMatrix('Hi', { eccLevel: 'M' });
    expect(mat.modules[6][1]).toBe(true);
    expect(mat.modules[1][6]).toBe(true);
    expect(mat.modules[6][mat.size - 2]).toBe(true);
    expect(mat.modules[mat.size - 2][6]).toBe(true);

    const masksPenalties = Array.from({ length: 8 }, (_, m) => {
      const pm = createQrMatrix('Hi', { eccLevel: 'M', mask: m });
      return { mask: m, penalty: computeMatrixPenalty(pm.modules) };
    });
    const bestExpected = masksPenalties.reduce((min, cur) => cur.penalty < min.penalty ? cur : min);
    expect(mat.mask).toBe(bestExpected.mask);

    const coords0 = [[20,20],[20,19],[19,20],[19,19],[18,20],[18,19],[17,20],[17,19]];
    let b0 = 0;
    coords0.forEach(([r, c], i) => {
      let v = mat.modules[r][c];
      if (evaluateMaskBit(mat.mask, r, c)) v = !v;
      if (v) b0 |= (1 << (7 - i));
    });
    expect(b0).toBe(0x40);

    const coords3 = [[9,18],[9,17],[10,18],[10,17],[11,18],[11,17],[12,18],[12,17]];
    let b3 = 0;
    coords3.forEach(([r, c], i) => {
      let v = mat.modules[r][c];
      if (evaluateMaskBit(mat.mask, r, c)) v = !v;
      if (v) b3 |= (1 << (7 - i));
    });
    expect(b3).toBe(0x90);
  });

  it('matches extracted codewords with encodeQrPayload byte for byte', () => {
    const testTexts = [
      'Hi',
      'https://motesbryggan.se',
      'sms:0701234567?body=' + 'A'.repeat(121)
    ];
    for (const t of testTexts) {
      const mat = createQrMatrix(t, { eccLevel: 'M' });
      const ext = extractCodewordsFromMatrix(mat.modules);
      const enc = encodeQrPayload(t, 'M');
      expect(ext.length).toBe(enc.codewords.length);
      expect(ext).toEqual(enc.codewords);
    }
  });
});
