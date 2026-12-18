import { QrEccLevel } from './qrReedSolomon';

function gf2PolyDegree(poly: number): number {
  let deg = 0;
  for (let i = 31; i >= 0; i--) {
    if ((poly & (1 << i)) !== 0) {
      deg = i + 1;
      break;
    }
  }
  return deg;
}

function gf2PolyMod(poly: number, divisor: number): number {
  let remainder = poly;
  const divDegree = gf2PolyDegree(divisor);
  if (divDegree === 0) return 0;

  for (let i = gf2PolyDegree(remainder) - divDegree; i >= 0; i--) {
    if ((remainder & (1 << (i + divDegree - 1))) !== 0) {
      remainder ^= (divisor << i);
    }
  }
  return remainder;
}

export function computeFormatBits(eccLevel: QrEccLevel, mask: number): number {
  if (mask < 0 || mask > 7) throw new Error('Invalid mask');
  const levelBits = eccLevel === 'M' ? 0 : eccLevel === 'L' ? 1 : eccLevel === 'Q' ? 3 : 2;
  const data = (levelBits << 3) | mask;
  let rem = data << 10;
  const generator = 0x537;
  for (let i = 4; i >= 0; i--) {
    if ((rem & (1 << (i + 10))) !== 0) {
      rem ^= (generator << i);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

export function computeVersionBits(version: number): number {
  if (version < 7 || version > 20) {
    throw new Error('Version must be between 7 and 20');
  }
  let rem = version << 12;
  const generator = 0x1f25;
  for (let i = 5; i >= 0; i--) {
    if ((rem & (1 << (i + 12))) !== 0) {
      rem ^= (generator << i);
    }
  }
  return (version << 12) | rem;
}

export function getAlignmentCenters(version: number): number[] {
  const table: number[][] = [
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
  return table[version - 1] || [];
}

export function evaluateMaskBit(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0: return (row + col) % 2 === 0;
    case 1: return row % 2 === 0;
    case 2: return col % 3 === 0;
    case 3: return (row + col) % 3 === 0;
    case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5: return ((row * col) % 2 + (row * col) % 3) === 0;
    case 6: return (((row * col) % 2 + (row * col) % 3) % 2) === 0;
    case 7: return (((row + col) % 2 + (row * col) % 3) % 2) === 0;
    default: return false;
  }
}

export function computeMatrixPenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const dark = modules[r][c];
      if (dark === modules[r + 1][c] && dark === modules[r][c + 1] && dark === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  const darkCount = modules.flat().filter(Boolean).length;
  const ratio = (darkCount / (size * size)) * 100;
  const balance = Math.abs(Math.floor(ratio / 5) - 10) * 10;
  penalty += balance;

  return penalty;
}
