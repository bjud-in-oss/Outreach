import { encodeQrCodewords, QrEccLevel, VERSION_SPECS } from './qrReedSolomon';

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
  eccLevel: QrEccLevel;
  mask: number;
}

function initMatrixWithPatterns(version: number): { size: number; modules: boolean[][]; reserved: boolean[][] } {
  const size = version * 4 + 17;
  const modules: boolean[][] = [];
  const reserved: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    modules[r] = [];
    reserved[r] = [];
    for (let c = 0; c < size; c++) {
      modules[r][c] = false;
      reserved[r][c] = false;
    }
  }

  const markFinder = (frow: number, fcol: number) => {
    for (let r = frow - 1; r <= frow + 7; r++) {
      for (let c = fcol - 1; c <= fcol + 7; c++) {
        if (r >= 0 && r < size && c >= 0 && c < size) {
          reserved[r][c] = true;
        }
      }
    }
    for (let r = frow; r < frow + 7; r++) {
      for (let c = fcol; c < fcol + 7; c++) {
        let isDark = false;
        if (r === frow || r === frow + 6 || c === fcol || c === fcol + 6) isDark = true;
        else if (r >= frow + 2 && r <= frow + 4 && c >= fcol + 2 && c <= fcol + 4) isDark = true;
        modules[r][c] = isDark;
      }
    }
  };

  markFinder(0, 0);
  markFinder(0, size - 7);
  markFinder(size - 7, 0);

  for (let i = 0; i < size; i++) {
    if (!reserved[6][i]) {
      modules[6][i] = (i % 2 === 0);
      reserved[6][i] = true;
    }
    if (!reserved[i][6]) {
      modules[i][6] = (i % 2 === 0);
      reserved[i][6] = true;
    }
  }

  const darkR = 11;
  const darkC = 8;
  if (!reserved[darkR][darkC]) {
    modules[darkR][darkC] = true;
    reserved[darkR][darkC] = true;
  }

  return { size, modules, reserved };
}

export function createQrMatrix(text: string, options?: { eccLevel?: QrEccLevel }): QrMatrix {
  const eccLevel = options?.eccLevel ?? 'M';
  const codewords = encodeQrCodewords(text, eccLevel);
  const spec = VERSION_SPECS.find(s => codewords.length <= s.totalCodewords[eccLevel]);
  const version = spec ? spec.version : 20;
  const { size, modules, reserved } = initMatrixWithPatterns(version);

  let bitIdx = 0;
  const totalBits = codewords.length * 8;

  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c = 5;
    const isUp = Math.floor((size - 1 - c) / 2) % 2 === 0;
    const rows = isUp ? Array.from({length: size}, (_, i) => size - 1 - i) : Array.from({length: size}, (_, i) => i);
    
    for (const r of rows) {
      for (const col of [c, c - 1]) {
        if (r >= 0 && r < size && col >= 0 && col < size && !reserved[r][col] && bitIdx < totalBits) {
          const byteIdx = Math.floor(bitIdx / 8);
          const bitPos = 7 - (bitIdx % 8);
          const bit = (codewords[byteIdx] >> bitPos) & 1;
          modules[r][col] = (bit === 1);
          bitIdx++;
        }
      }
    }
  }

  return { version, size, modules, eccLevel, mask: 0 };
}
