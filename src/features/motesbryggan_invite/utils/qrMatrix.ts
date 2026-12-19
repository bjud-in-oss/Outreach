import { QrEccLevel, getQrVersionSpec, encodeQrCodewords } from './qrReedSolomon';
import { computeFormatBits, computeVersionBits, getAlignmentCenters, evaluateMaskBit, computeMatrixPenalty } from './qrFormatAndVersion';

export interface QrMatrix {
  version: number;
  size: number;
  eccLevel: QrEccLevel;
  mask: number;
  modules: boolean[][];
}

const FMT_COORDS1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];

export function getReservedMap(size: number, version: number): boolean[][] {
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const finderCenters = [[0, 0], [0, size - 7], [size - 7, 0]];
  for (const [fy, fx] of finderCenters) {
    for (let r = -4; r <= 4; r++) {
      for (let c = -4; c <= 4; c++) {
        const nr = fy + 3 + r;
        const nc = fx + 3 + c;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) reserved[nr][nc] = true;
      }
    }
  }
  for (let i = 0; i < size; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
  }
  const centers = getAlignmentCenters(version);
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cy = centers[i], cx = centers[j];
      const overlaps = (cy <= 8 && cx <= 8) || (cy <= 8 && cx >= size - 9) || (cy >= size - 9 && cx <= 8);
      if (overlaps) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const nr = cy + r, nc = cx + c;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) reserved[nr][nc] = true;
        }
      }
    }
  }
  reserved[4 * version + 9][8] = true;
  for (const [r, c] of FMT_COORDS1) reserved[r][c] = true;
  for (let i = 0; i < 7; i++) reserved[size - 1 - i][8] = true;
  for (let i = 0; i < 8; i++) reserved[8][size - 8 + i] = true;

  if (version >= 7) {
    for (let rad = 0; rad < 6; rad++) {
      for (let col = 0; col < 3; col++) {
        reserved[rad][size - 11 + col] = true;
        reserved[size - 11 + col][rad] = true;
      }
    }
  }
  return reserved;
}

function findSpec(len: number) {
  for (let v = 1; v <= 20; v++) {
    const s = getQrVersionSpec(v, 'M');
    if (s.totalCodewords === len) return s;
  }
  throw new Error('No valid version found');
}

function traverseZigzag(size: number, reserved: boolean[][], callback: (r: number, c: number) => void): void {
  let goingUp = true;
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c = 5;
    const cols = [c, c - 1];
    const rStart = goingUp ? size - 1 : 0;
    const rEnd = goingUp ? -1 : size;
    const rStep = goingUp ? -1 : 1;
    for (let r = rStart; r !== rEnd; r += rStep) {
      for (const col of cols) {
        if (!reserved[r][col]) {
          callback(r, col);
        }
      }
    }
    goingUp = !goingUp;
  }
}

function createMatrixForMask(mask: number, size: number, eccLevel: QrEccLevel, baseModules: boolean[][], reserved: boolean[][], dataBits: boolean[]): boolean[][] {
  const modules = baseModules.map(row => [...row]);
  const fmtBits = computeFormatBits(eccLevel, mask);
  for (let k = 0; k < 15; k++) {
    const bit = ((fmtBits >> (14 - k)) & 1) === 1;
    const [r1, c1] = FMT_COORDS1[k];
    modules[r1][c1] = bit;
    const r2 = k < 7 ? size - 1 - k : 8;
    const c2 = k < 7 ? 8 : size - 8 + (k - 7);
    modules[r2][c2] = bit;
  }

  let bitIdx = 0;
  traverseZigzag(size, reserved, (r, c) => {
    let val = bitIdx < dataBits.length ? dataBits[bitIdx++] : false;
    if (evaluateMaskBit(mask, r, c)) val = !val;
    modules[r][c] = val;
  });

  return modules;
}

export function createQrMatrix(text: string, options?: { eccLevel?: QrEccLevel; mask?: number }): QrMatrix {
  if (!text) throw new Error('Text cannot be empty');
  const eccLevel = options?.eccLevel || 'M';
  const codewords = encodeQrCodewords(text, eccLevel);
  const spec = findSpec(codewords.length);
  const size = spec.size;
  const reserved = getReservedMap(size, spec.version);

  const baseModules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const finderCenters = [[0, 0], [0, size - 7], [size - 7, 0]];
  for (const [fy, fx] of finderCenters) {
    for (let r = -3; r <= 3; r++) {
      for (let c = -3; c <= 3; c++) {
        const nr = fy + 3 + r, nc = fx + 3 + c;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          const dist = Math.max(Math.abs(r), Math.abs(c));
          baseModules[nr][nc] = dist !== 2;
        }
      }
    }
  }

  for (let i = 8; i <= size - 9; i++) {
    baseModules[6][i] = (i % 2 === 0);
    baseModules[i][6] = (i % 2 === 0);
  }

  const centers = getAlignmentCenters(spec.version);
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cy = centers[i], cx = centers[j];
      const overlaps = (cy <= 8 && cx <= 8) || (cy <= 8 && cx >= size - 9) || (cy >= size - 9 && cx <= 8);
      if (overlaps) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const nr = cy + r, nc = cx + c;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            const absR = Math.abs(r), absC = Math.abs(c);
            baseModules[nr][nc] = (absR === 2 || absC === 2 || (absR === 0 && absC === 0));
          }
        }
      }
    }
  }

  baseModules[4 * spec.version + 9][8] = true;

  if (spec.version >= 7) {
    const verBits = computeVersionBits(spec.version);
    for (let rad = 0; rad < 6; rad++) {
      for (let col = 0; col < 3; col++) {
        const i = rad * 3 + col;
        const bit = ((verBits >> i) & 1) === 1;
        baseModules[rad][size - 11 + col] = bit;
        baseModules[size - 11 + col][rad] = bit;
      }
    }
  }

  const dataBits: boolean[] = [];
  for (let i = 0; i < codewords.length; i++) {
    const byte = codewords[i];
    for (let b = 7; b >= 0; b--) dataBits.push(((byte >> b) & 1) === 1);
  }

  let chosenMask = options?.mask;
  let finalModules: boolean[][] = [];

  if (chosenMask !== undefined) {
    finalModules = createMatrixForMask(chosenMask, size, eccLevel, baseModules, reserved, dataBits);
  } else {
    let minPenalty = Infinity;
    for (let m = 0; m < 8; m++) {
      const cand = createMatrixForMask(m, size, eccLevel, baseModules, reserved, dataBits);
      const penalty = computeMatrixPenalty(cand);
      if (penalty < minPenalty) {
        minPenalty = penalty;
        chosenMask = m;
        finalModules = cand;
      }
    }
  }

  return { version: spec.version, size, eccLevel, mask: chosenMask!, modules: finalModules };
}

export function extractCodewordsFromMatrix(matrix: boolean[][]): Uint8Array {
  const size = matrix.length;
  const version = (size - 17) / 4;
  let rawFmt = 0;
  for (let k = 0; k < 15; k++) {
    const [r, c] = FMT_COORDS1[k];
    if (matrix[r][c]) rawFmt |= (1 << (14 - k));
  }

  let mask = 0;
  for (let m = 0; m < 8; m++) {
    let found = false;
    for (const lvl of ['L', 'M', 'H', 'Q'] as QrEccLevel[]) {
      if (computeFormatBits(lvl, m) === rawFmt) {
        mask = m;
        found = true;
        break;
      }
    }
    if (found) break;
  }

  const reserved = getReservedMap(size, version);
  const bits: boolean[] = [];

  traverseZigzag(size, reserved, (r, c) => {
    let val = matrix[r][c];
    if (evaluateMaskBit(mask, r, c)) val = !val;
    bits.push(val);
  });

  const byteLen = Math.floor(bits.length / 8);
  const buf = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      if (bits[i * 8 + b]) byte |= (1 << (7 - b));
    }
    buf[i] = byte;
  }
  return buf;
}
