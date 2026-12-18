import { QrEccLevel, encodeQrPayload, getQrVersionSpec } from './qrReedSolomon';
import { computeFormatBits, computeVersionBits, getAlignmentCenters, evaluateMaskBit, computeMatrixPenalty } from './qrFormatAndVersion';

export interface QrMatrix {
  version: number;
  size: number;
  eccLevel: QrEccLevel;
  mask: number;
  modules: boolean[][];
}

function isFinderOrSeparatorZone(r: number, c: number, size: number): boolean {
  const finders = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0]
  ];
  for (const [tr, tc] of finders) {
    if (r >= tr - 1 && r <= tr + 7 && c >= tc - 1 && c <= tc + 7) return true;
  }
  return false;
}

function populateFindersAndSeparators(modules: boolean[][], size: number): void {
  const finders = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0]
  ];
  for (const [tr, tc] of finders) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const nr = tr + r;
        const nc = tc + c;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          modules[nr][nc] = false;
        }
      }
    }
  }
  for (const [tr, tc] of finders) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
        const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        modules[tr + r][tc + c] = isOuter || isCore;
      }
    }
  }
}

function populateTimingAndDark(modules: boolean[][], size: number, version: number): void {
  for (let i = 0; i < size; i++) {
    if (!modules[6][i]) modules[6][i] = i % 2 === 0;
    if (!modules[i][6]) modules[i][6] = i % 2 === 0;
  }
  const darkR = 4 * version + 9;
  if (darkR < size) modules[darkR][8] = true;
}

function populateAlignments(modules: boolean[][], version: number): void {
  if (version < 2) return;
  for (const cr of getAlignmentCenters(version)) {
    for (const cc of getAlignmentCenters(version)) {
      if ((cr < 7 && cc < 7) || (cr < 7 && cc > modules.length - 8) || (cr > modules.length - 8 && cc < 7)) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          modules[cr + r][cc + c] = r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0);
        }
      }
    }
  }
}

const FORMAT_COORDS = [
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8],
  [2, 8], [1, 8], [0, 8]
];

function applyFormatPattern(modules: boolean[][], size: number, eccLevel: QrEccLevel, mask: number): void {
  const formatBits = computeFormatBits(eccLevel, mask);
  for (let i = 0; i < FORMAT_COORDS.length; i++) {
    const [r, c] = FORMAT_COORDS[i];
    modules[r][c] = ((formatBits >> (14 - i)) & 1) === 1;
  }
}

function applyVersionPattern(modules: boolean[][], size: number, version: number): void {
  if (version < 7) return;
  const vb = computeVersionBits(version);
  for (let i = 0; i < 18; i++) {
    const bit = ((vb >> i) & 1) === 1;
    modules[Math.floor(i / 3)][size - 11 + (i % 3)] = bit;
    modules[size - 11 + (i % 3)][Math.floor(i / 3)] = bit;
  }
}

function isReserved(r: number, c: number, size: number, version: number): boolean {
  if (isFinderOrSeparatorZone(r, c, size) || r === 6 || c === 6 || (r === 4 * version + 9 && c === 8)) return true;
  if ((r === 7 && c <= 7) || (c === 7 && r <= 7)) return true;
  if ((r === 7 && c >= size - 8) || (c === size - 8 && r <= 7)) return true;
  if ((r === size - 8 && c <= 7) || (c === 7 && r >= size - 8)) return true;
  for (const [fr, fc] of FORMAT_COORDS) if (r === fr && c === fc) return true;
  if (version >= 7 && ((r < 6 && c >= size - 11) || (c < 6 && r >= size - 11))) return true;
  return false;
}

function traverseModules(
  size: number,
  reserved: boolean[][],
  callback: (r: number, c: number) => void
): void {
  let dirUp = true;
  let r = size - 1;
  let c = size - 1;
  while (c >= 0) {
    if (c === 6) {
      c--;
      continue;
    }
    const targetR = dirUp ? r : size - 1 - r;
    for (const colOffset of [0, 1]) {
      const mc = c - colOffset;
      if (mc >= 0 && mc < size && targetR >= 0 && targetR < size) {
        if (!reserved[targetR][mc]) {
          callback(targetR, mc);
        }
      }
    }
    r += dirUp ? -1 : 1;
    if (r < 0 || r >= size) {
      dirUp = !dirUp;
      r = dirUp ? size - 1 : 0;
      c -= 2;
    }
  }
}

export function createQrMatrix(
  text: string,
  options: { eccLevel?: QrEccLevel; ecc?: QrEccLevel; mask?: number }
): QrMatrix {
  if (!text || !text.trim()) throw new Error('Text cannot be empty.');
  const eccLevel = options.eccLevel || options.ecc || 'M';
  const explicitMask = options.mask;
  const payload = encodeQrPayload(text, eccLevel);
  const size = payload.version * 4 + 17;

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestModules: boolean[][] = [];
  const candidateMasks = explicitMask !== undefined ? [explicitMask] : [0, 1, 2, 3, 4, 5, 6, 7];

  for (const m of candidateMasks) {
    const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
    populateFindersAndSeparators(modules, size);
    populateTimingAndDark(modules, size, payload.version);
    populateAlignments(modules, payload.version);

    const reserved = Array.from({ length: size }, () => Array(size).fill(false));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        reserved[r][c] = isReserved(r, c, size, payload.version);
      }
    }

    applyFormatPattern(modules, size, eccLevel, m);
    if (payload.version >= 7) applyVersionPattern(modules, size, payload.version);

    // Place modules
    const totalBits = payload.codewords.length * 8;
    let bitIdx = 0;
    traverseModules(size, reserved, (r, c) => {
      let bitVal = false;
      if (bitIdx < totalBits) {
        bitVal = ((payload.codewords[Math.floor(bitIdx / 8)] >> (7 - (bitIdx % 8))) & 1) === 1;
        bitIdx++;
      }
      const maskVal = evaluateMaskBit(m, r, c);
      modules[r][c] = bitVal ^ maskVal;
    });

    const penalty = computeMatrixPenalty(modules);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = m;
      bestModules = modules.map(row => [...row]);
    }
  }

  return { version: payload.version, size, eccLevel, mask: bestMask, modules: bestModules };
}

export function extractCodewordsFromMatrix(
  matrix: QrMatrix,
  expectedByteLength?: number
): Uint8Array {
  const { version, size, mask, modules } = matrix;
  if (!modules || modules.length !== size) throw new Error('Invalid matrix dimension');

  const reserved = Array.from({ length: size }, () => Array(size).fill(false));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      reserved[r][c] = isReserved(r, c, size, version);
    }
  }

  const bitBuffer: number[] = [];
  traverseModules(size, reserved, (r, c) => {
    const maskVal = evaluateMaskBit(mask, r, c);
    bitBuffer.push((modules[r][c] ^ maskVal) ? 1 : 0);
  });

  const spec = getQrVersionSpec(version, matrix.eccLevel);
  const targetLen = expectedByteLength ?? spec.totalCodewords;
  const byteLength = Math.min(targetLen, Math.floor(bitBuffer.length / 8));
  const codewords = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bitBuffer[i * 8 + b];
    }
    codewords[i] = byte;
  }

  return codewords;
}

