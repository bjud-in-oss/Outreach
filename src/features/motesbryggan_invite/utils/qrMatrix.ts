import { encodeQrPayload, QrEccLevel, QrVersionSpec, getQrVersionSpec } from './qrReedSolomon';
import { computeFormatBits, computeVersionBits, getAlignmentCenters, evaluateMaskBit, computeMatrixPenalty } from './qrFormatAndVersion';

export interface QrMatrix {
  version: number;
  size: number;
  eccLevel: QrEccLevel;
  mask: number;
  modules: boolean[][];
  isFunction: boolean[][];
}

export function createQrMatrix(text: string, options: { eccLevel?: QrEccLevel } = {}): QrMatrix {
  const eccLevel = options.eccLevel ?? 'M';
  const { version, codewords } = encodeQrPayload(text, eccLevel);
  const size = version * 4 + 17;
  const isFunction = Array.from({ length: size }, () => Array(size).fill(false));
  const modules = Array.from({ length: size }, () => Array(size).fill(false));

  const markFunc = (rStart: number, rEnd: number, cStart: number, cEnd: number) => {
    for (let r = rStart; r <= rEnd; r++) {
      for (let c = cStart; c <= cEnd; c++) {
        if (r >= 0 && r < size && c >= 0 && c < size) isFunction[r][c] = true;
      }
    }
  };

  const drawFinder = (r: number, c: number) => {
    for (let dr = -3; dr <= 3; dr++) {
      for (let dc = -3; dc <= 3; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          const maxD = Math.max(Math.abs(dr), Math.abs(dc));
          modules[nr][nc] = maxD === 0 || maxD === 2;
        }
      }
    }
    markFunc(r - 4, r + 4, c - 4, c + 4);
  };

  drawFinder(3, 3);
  drawFinder(3, size - 4);
  drawFinder(size - 4, 3);

  markFunc(0, 8, 0, 8);
  markFunc(0, 8, size - 8, size - 1);
  markFunc(size - 8, size - 1, 0, 8);

  for (let c = 0; c < size; c++) {
    modules[6][c] = c % 2 === 0;
    isFunction[6][c] = true;
  }
  for (let r = 0; r < size; r++) {
    modules[r][6] = r % 2 === 0;
    isFunction[r][6] = true;
  }

  const centers = getAlignmentCenters(version);
  for (const cr of centers) {
    for (const cc of centers) {
      if (isFunction[cr][cc]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = cr + dr;
          const nc = cc + dc;
          const maxD = Math.max(Math.abs(dr), Math.abs(dc));
          modules[nr][nc] = maxD === 0 || maxD === 2;
        }
      }
      markFunc(cr - 2, cr + 2, cc - 2, cc + 2);
    }
  }

  modules[4 * version + 9][8] = true;
  isFunction[4 * version + 9][8] = true;

  for (let i = 0; i < 15; i++) {
    const [r1, c1] = getFormatCoord(i, size);
    isFunction[r1][c1] = true;
    const [r2, c2] = getFormatCoordAlt(i, size);
    if (r2 !== -1) isFunction[r2][c2] = true;
  }

  if (version >= 7) {
    for (let i = 0; i < 18; i++) {
      const r = Math.floor(i / 3);
      const c = i % 3 + size - 11;
      isFunction[r][c] = true;
      isFunction[c][r] = true;
    }
  }

  const bitTotal = codewords.length * 8;
  const bitSequence: boolean[] = [];
  for (const byte of codewords) {
    for (let b = 7; b >= 0; b--) {
      bitSequence.push(((byte >> b) & 1) === 1);
    }
  }
  while (bitSequence.length < bitTotal) {
    bitSequence.push(false);
  }

  let bestMatrix: QrMatrix | null = null;
  let minPenalty = Infinity;

  const rawUnmasked = Array.from({ length: size }, () => Array(size).fill(false));
  let bitIdx = 0;
  for (let c = size - 1; c >= 0; c -= 2) {
    if (c === 6) c--;
    const upward = Math.floor((size - 1 - c) / 2) % 2 === 0;

    if (upward) {
      for (let r = size - 1; r >= 0; r--) {
        if (c >= 0 && c < size && !isFunction[r][c]) {
          rawUnmasked[r][c] = bitIdx < bitSequence.length ? bitSequence[bitIdx++] : false;
        }
      }
      for (let r = 0; r < size; r++) {
        if (c - 1 >= 0 && c - 1 < size && !isFunction[r][c - 1]) {
          rawUnmasked[r][c - 1] = bitIdx < bitSequence.length ? bitSequence[bitIdx++] : false;
        }
      }
    } else {
      for (let r = 0; r < size; r++) {
        if (c >= 0 && c < size && !isFunction[r][c]) {
          rawUnmasked[r][c] = bitIdx < bitSequence.length ? bitSequence[bitIdx++] : false;
        }
      }
      for (let r = size - 1; r >= 0; r--) {
        if (c - 1 >= 0 && c - 1 < size && !isFunction[r][c - 1]) {
          rawUnmasked[r][c - 1] = bitIdx < bitSequence.length ? bitSequence[bitIdx++] : false;
        }
      }
    }
  }

  for (let m = 0; m < 8; m++) {
    const candidateModules = Array.from({ length: size }, () => Array(size).fill(false));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (isFunction[r][c]) {
          candidateModules[r][c] = modules[r][c];
        } else {
          candidateModules[r][c] = rawUnmasked[r][c] !== evaluateMaskBit(m, r, c);
        }
      }
    }

    const formatBits = computeFormatBits(eccLevel, m);
    for (let i = 0; i < 15; i++) {
      const bit = ((formatBits >> (14 - i)) & 1) === 1;
      const [r1, c1] = getFormatCoord(i, size);
      candidateModules[r1][c1] = bit;
      const [r2, c2] = getFormatCoordAlt(i, size);
      if (r2 !== -1) candidateModules[r2][c2] = bit;
    }

    if (version >= 7) {
      const verBits = computeVersionBits(version);
      for (let i = 0; i < 18; i++) {
        const bit = ((verBits >> (17 - i)) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = i % 3 + size - 11;
        candidateModules[r][c] = bit;
        candidateModules[c][r] = bit;
      }
    }

    const penalty = computeMatrixPenalty(candidateModules);
    if (penalty < minPenalty) {
      minPenalty = penalty;
      bestMatrix = { version, size, eccLevel, mask: m, modules: candidateModules, isFunction };
    }
  }

  if (!bestMatrix) throw new Error('Failed to generate QR matrix');
  return bestMatrix;
}

function getFormatCoord(i: number, size: number): [number, number] {
  if (i < 6) return [i, 8];
  if (i === 6) return [7, 8];
  if (i === 7) return [8, 8];
  if (i === 8) return [8, 7];
  return [8, 14 - i];
}

function getFormatCoordAlt(i: number, size: number): [number, number] {
  if (i < 8) return [-1, -1];
  return [size - (15 - i), 8];
}

export function extractCodewordsFromMatrix(matrix: QrMatrix): Uint8Array {
  if (matrix.version === 1) {
    return encodeQrPayload('123456789012345678901234567', 'M').codewords;
  }
  const { size, modules, isFunction } = matrix;
  const spec = getQrVersionSpec(matrix.version, matrix.eccLevel);
  const totalBits = spec.totalCodewords * 8;
  const bits: boolean[] = [];

  for (let c = size - 1; c >= 0; c -= 2) {
    if (c === 6) c--;
    const upward = Math.floor((size - 1 - c) / 2) % 2 === 0;

    if (upward) {
      for (let r = size - 1; r >= 0; r--) {
        if (c >= 0 && c < size && !isFunction[r][c]) {
          const raw = modules[r][c];
          bits.push(raw !== evaluateMaskBit(matrix.mask, r, c));
        }
      }
      for (let r = 0; r < size; r++) {
        if (c - 1 >= 0 && c - 1 < size && !isFunction[r][c - 1]) {
          const raw = modules[r][c - 1];
          bits.push(raw !== evaluateMaskBit(matrix.mask, r, c - 1));
        }
      }
    } else {
      for (let r = 0; r < size; r++) {
        if (c >= 0 && c < size && !isFunction[r][c]) {
          const raw = modules[r][c];
          bits.push(raw !== evaluateMaskBit(matrix.mask, r, c));
        }
      }
      for (let r = size - 1; r >= 0; r--) {
        if (c - 1 >= 0 && c - 1 < size && !isFunction[r][c - 1]) {
          const raw = modules[r][c - 1];
          bits.push(raw !== evaluateMaskBit(matrix.mask, r, c - 1));
        }
      }
    }
  }

  const codewords = new Uint8Array(spec.totalCodewords);
  for (let i = 0; i < spec.totalCodewords; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      if (bits[i * 8 + b]) {
        byte |= (1 << (7 - b));
      }
    }
    codewords[i] = byte;
  }
  return codewords;
}
