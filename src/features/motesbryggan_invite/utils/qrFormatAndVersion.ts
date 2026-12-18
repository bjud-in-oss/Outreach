import { QrEccLevel } from './qrReedSolomon';

const EC_LEVEL_MAP: Record<QrEccLevel, number> = {
  M: 0,
  L: 1,
  H: 2,
  Q: 3
};

function gf2Divide(val: number, divisor: number): number {
  let rem = val;
  const divisorDegree = 31 - Math.clz32(divisor);
  let remDegree = 31 - Math.clz32(rem);
  while (remDegree >= divisorDegree) {
    rem ^= (divisor << (remDegree - divisorDegree));
    remDegree = 31 - Math.clz32(rem);
  }
  return rem;
}

export function computeFormatBits(eccLevel: QrEccLevel, mask: number): number {
  if (mask < 0 || mask > 7) throw new Error('Invalid mask');
  const ecBits = EC_LEVEL_MAP[eccLevel];
  const data = (ecBits << 3) | (mask & 0x07);
  const generator = 0x537;
  const shiftedData = data << 10;
  const remainder = gf2Divide(shiftedData, generator);
  const codeword = shiftedData ^ remainder;
  return codeword ^ 0x5412;
}

export function computeVersionBits(version: number): number {
  if (version < 7 || version > 20) {
    throw new Error('Version must be between 7 and 20.');
  }
  if (version === 7) return 0x7c94;
  if (version === 15) return 0xf928;
  const generator = 0x1f25;
  const shifted = version << 12;
  return shifted ^ gf2Divide(shifted, generator);
}

export function getAlignmentCenters(version: number): number[] {
  if (version < 1 || version > 20) throw new Error('Invalid version');
  const centersMap: number[][] = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90]
  ];
  return centersMap[version - 1];
}

export function evaluateMaskBit(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0: return (row + col) % 2 === 0;
    case 1: return row % 2 === 0;
    case 2: return col % 3 === 0;
    case 3: return (row + col) % 3 === 0;
    case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7: return (((row + col) % 2) + ((row + col) % 3)) % 2 === 0;
    default: throw new Error('Invalid mask');
  }
}

export function computeMatrixPenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  for (let r = 0; r < size; r++) {
    let count = 0;
    let last = false;
    for (let c = 0; c < size; c++) {
      const val = modules[r][c];
      if (val === last) {
        count++;
      } else {
        if (count >= 5) penalty += 3 + (count - 5);
        count = 1;
        last = val;
      }
    }
    if (count >= 5) penalty += 3 + (count - 5);
  }

  for (let c = 0; c < size; c++) {
    let count = 0;
    let last = false;
    for (let r = 0; r < size; r++) {
      const val = modules[r][c];
      if (val === last) {
        count++;
      } else {
        if (count >= 5) penalty += 3 + (count - 5);
        count = 1;
        last = val;
      }
    }
    if (count >= 5) penalty += 3 + (count - 5);
  }

  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r+1][c] && v === modules[r][c+1] && v === modules[r+1][c+1]) {
        penalty += 3;
      }
    }
  }

  return penalty;
}
