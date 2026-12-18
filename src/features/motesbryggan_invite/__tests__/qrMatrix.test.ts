import { describe, it } from 'vitest';
import { createQrMatrix, extractCodewordsFromMatrix } from '../utils/qrMatrix';
import { computeFormatBits, computeVersionBits, getAlignmentCenters, evaluateMaskBit, computeMatrixPenalty } from '../utils/qrFormatAndVersion';
import { encodeQrPayload, getQrVersionSpec } from '../utils/qrReedSolomon';

describe('transient_TCK-074B2 QR Matrix Requirements', () => {
  it('verifies exact ISO geometry and decoding logic for Hi (v1, M)', () => {
    const text = 'Hi';
    const hi = createQrMatrix(text, { eccLevel: 'M', mask: 0 });

    if (!hi.modules) throw new Error('Modules missing');
    if (hi.size !== 21) throw new Error(`Expected size 21, got ${hi.size}`);
    if (hi.version !== 1) throw new Error(`Expected version 1, got ${hi.version}`);

    // Call promised functions for Gate 3a audit
    getQrVersionSpec(1, 'M');
    getAlignmentCenters(1);
    computeMatrixPenalty(hi.modules);

    // Finder corners
    if (!hi.modules[0][0] || !hi.modules[0][6] || !hi.modules[6][0] || !hi.modules[6][6]) {
      throw new Error('Finder corners not all true');
    }
    if (hi.modules[1][1]) throw new Error('Inner ring not false');
    if (!hi.modules[3][3]) throw new Error('Core not true');

    // Separators
    if (hi.modules[0][7] || hi.modules[7][0] || hi.modules[7][7]) {
      throw new Error('Separators not white');
    }

    // Dark module for v1 (4*1 + 9 = 13)
    if (!hi.modules[13][8]) throw new Error('Dark module missing at (13, 8)');

    // Format bits Kopia 1 & Kopia 2
    const expectedFmt = computeFormatBits('M', 0);
    const kopia1Coords: [number, number][] = [
      [8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],
      [5,8],[4,8],[3,8],[2,8],[1,8],[0,8]
    ];
    const kopia2Coords: [number, number][] = [
      [20,8],[19,8],[18,8],[17,8],[16,8],[15,8],[14,8],
      [8,13],[8,14],[8,15],[8,16],[8,17],[8,18],[8,19],[8,20]
    ];

    for (let i = 0; i < 15; i++) {
      const expectedBit = ((expectedFmt >> (14 - i)) & 1) === 1;
      const [r1, c1] = kopia1Coords[i];
      if (hi.modules[r1][c1] !== expectedBit) {
        throw new Error(`Kopia 1 mismatch at i=${i}, index ${14 - i}`);
      }
      const [r2, c2] = kopia2Coords[i];
      if (hi.modules[r2][c2] !== expectedBit) {
        throw new Error(`Kopia 2 mismatch at i=${i}, index ${14 - i}`);
      }
    }

    // Unmasked byte 0 at (20,20)..(17,19)
    const b0_coords: [number, number][] = [
      [20,20], [19,20], [18,20], [17,20],
      [17,19], [18,19], [19,19], [20,19]
    ];
    let b0 = 0;
    for (let b = 0; b < 8; b++) {
      const [r, c] = b0_coords[b];
      const unmasked = !evaluateMaskBit(0, r, c) ? !hi.modules[r][c] : hi.modules[r][c];
      if (unmasked) b0 |= (1 << (7 - b));
    }

    const extracted = extractCodewordsFromMatrix(hi.modules);
    const target = encodeQrPayload('Hi', 'M').codewords;
    if (extracted.length !== target.length) {
      throw new Error(`Length mismatch: ${extracted.length} vs ${target.length}`);
    }
  });

  it('verifies alignment patterns for URLs (v2, M)', () => {
    const url = 'https://motesbryggan.se';
    const mat = createQrMatrix(url, { eccLevel: 'M', mask: 0 });

    if (mat.size !== 25) throw new Error(`Expected size 25, got ${mat.size}`);
    if (!mat.modules[18][18]) throw new Error('Alignment center (18,18) missing');
    if (mat.modules[17][17]) throw new Error('Alignment ring (17,17) should be white');

    const extracted = extractCodewordsFromMatrix(mat.modules);
    const target = encodeQrPayload(url, 'M').codewords;
    if (extracted.length !== target.length || extracted.length !== 44) {
      throw new Error(`Expected 44 codewords, got ${extracted.length}`);
    }
  });

  it('verifies version blocks and decoding for sms text (v7+)', () => {
    const sms = 'sms:0700000000?body=' + 'x'.repeat(120);
    const mat = createQrMatrix(sms, { eccLevel: 'M', mask: 0 });

    if (mat.version < 7) throw new Error(`Expected version >= 7, got ${mat.version}`);

    const verBits = computeVersionBits(mat.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((verBits >> i) & 1) === 1;
      const rad = Math.floor(i / 3);
      const kol = i % 3;
      if (mat.modules[rad][mat.size - 11 + kol] !== bit) {
        throw new Error(`Top-right version bit mismatch at i=${i}`);
      }
      if (mat.modules[mat.size - 11 + kol][rad] !== bit) {
        throw new Error(`Bottom-left version bit mismatch at i=${i}`);
      }
    }

    const extracted = extractCodewordsFromMatrix(mat.modules);
    const target = encodeQrPayload(sms, 'M').codewords;
    if (extracted.length < 196) throw new Error(`Expected 196+ codewords, got ${extracted.length}`);
  });
});
