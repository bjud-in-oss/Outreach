import { QrEccLevel, encodeQrPayload, getQrVersionSpec } from './qrReedSolomon';
import {
  computeFormatBits, computeVersionBits, getAlignmentCenters, evaluateMaskBit, computeMatrixPenalty
} from './qrFormatAndVersion';

export interface QrMatrix { version: number; size: number; eccLevel: QrEccLevel; mask: number; modules: boolean[][]; }
export interface QrCreateOptions { eccLevel?: QrEccLevel; }

function getFormatCoords1(): [number, number][] {
  return [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
}

function getFormatCoords2(size: number): [number, number][] {
  const coords: [number, number][] = [];
  for (let r = size - 1; r >= size - 7; r--) coords.push([r, 8]);
  for (let c = size - 8; c <= size - 1; c++) coords.push([8, c]);
  return coords;
}

function isFunctionOrVersionPattern(r: number, c: number, size: number, version: number): boolean {
  if (getFormatCoords1().some(([fr, fc]) => fr === r && fc === c)) return true;
  if (getFormatCoords2(size).some(([fr, fc]) => fr === r && fc === c)) return true;
  if ((r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7)) return true;
  if ((r === 7 && c <= 7) || (c === 7 && r <= 7) || (r === 7 && c >= size - 8) || (c === size - 8 && r <= 7) || (r === size - 8 && c <= 7) || (c === 7 && r >= size - 8)) return true;
  if (r === 6 || c === 6) return true;
  const centers = getAlignmentCenters(version);
  for (const cy of centers) {
    for (const cx of centers) {
      if (Math.abs(r - cy) <= 2 && Math.abs(c - cx) <= 2) return true;
    }
  }
  if (r === 4 * version + 9 && c === 8) return true;
  if (version >= 7) {
    if ((r < 6 && c >= size - 11 && c <= size - 9) || (c < 3 && r >= size - 11 && r <= size - 6)) return true;
  }
  return false;
}

function populateBaseGrid(size: number, version: number): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTL = r < 7 && c < 7;
      if (r === 0 && c === 6) { grid[r][c] = false; continue; }
      const inTR = r < 7 && c >= size - 7;
      const inBL = r >= size - 7 && c < 7;
      if (inTL || inTR || inBL) {
        let ring = 0;
        if (inTL) ring = Math.min(r, 6-r, c, 6-c);
        else if (inTR) ring = Math.min(r, 6-r, c - (size - 7), 6 - (c - (size - 7)));
        else ring = Math.min(r - (size - 7), 6 - (r - (size - 7)), c, 6-c);
        grid[r][c] = (ring % 2 === 0);
        continue;
      }
      const inTLSep = (r === 7 && c <= 7) || (c === 7 && r <= 7);
      const inTRSep = (r === 7 && c >= size - 8) || (c === size - 8 && r <= 7);
      const inBLSep = (r === size - 8 && c <= 7) || (c === 7 && r >= size - 8);
      if (inTLSep || inTRSep || inBLSep) { grid[r][c] = false; continue; }
      if (r === 6 || c === 6) { grid[r][c] = (r === 6 ? c : r) % 2 === 0; continue; }
      const centers = getAlignmentCenters(version);
      let isAlign = false, alignRing = 0;
      for (const cy of centers) {
        for (const cx of centers) {
          if (Math.abs(r - cy) <= 2 && Math.abs(c - cx) <= 2) {
            isAlign = true;
            alignRing = Math.max(Math.abs(r - cy), Math.abs(c - cx));
            break;
          }
        }
        if (isAlign) break;
      }
      if (isAlign) { grid[r][c] = (alignRing !== 1); continue; }
      if (r === 4 * version + 9 && c === 8) { grid[r][c] = true; continue; }
    }
  }
  if (version >= 7) {
    const verBits = computeVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bitVal = Boolean((verBits >> i) & 1);
      grid[i % 6][size - 9 - Math.floor(i / 6)] = bitVal;
      grid[size - 11 + Math.floor(i / 3)][i % 3] = bitVal;
    }
  }
  return grid;
}

function getZigzagCoordinates(size: number, version: number): [number, number][] {
  const coords: [number, number][] = [];
  const cols: number[] = [];
  for (let c = size - 1; c >= 0; c--) {
    if (c === 6) continue;
    cols.push(c);
  }

  let goUp = true;
  for (let i = 0; i < cols.length; i += 2) {
    const rightCol = cols[i];
    const leftCol = cols[i + 1];

    const rStart = goUp ? size - 1 : 0;
    const rEnd = goUp ? -1 : size;
    const step = goUp ? -1 : 1;

    for (let r = rStart; r !== rEnd; r += step) {
      if (rightCol !== undefined && !isFunctionOrVersionPattern(r, rightCol, size, version)) {
        coords.push([r, rightCol]);
      }
      if (leftCol !== undefined && !isFunctionOrVersionPattern(r, leftCol, size, version)) {
        coords.push([r, leftCol]);
      }
    }
    goUp = !goUp;
  }
  return coords;
}

export function createQrMatrix(text: string, options?: QrCreateOptions): QrMatrix {
  const eccLevel = options?.eccLevel ?? 'M';
  if (!text) throw new Error('Text cannot be empty.');
  const codewords = encodeQrPayload(text, eccLevel).codewords;
  let version = 1;
  while (version <= 20 && getQrVersionSpec(version, eccLevel).totalCodewords !== codewords.length) version++;
  if (version > 20) throw new Error('Payload exceeds capacity');
  const size = getQrVersionSpec(version, eccLevel).size;
  const bitStream: boolean[] = [];
  for (const b of codewords) {
    for (let bit = 7; bit >= 0; bit--) bitStream.push(Boolean((b >> bit) & 1));
  }
  const totalBits = getQrVersionSpec(version, eccLevel).totalCodewords * 8;
  while (bitStream.length < totalBits) bitStream.push((bitStream.length % 2 === 0));

  let bestMask = 0, minPenalty = Infinity, bestMatrix: boolean[][] = [];
  for (let mask = 0; mask < 8; mask++) {
    const tempM = populateBaseGrid(size, version);
    const formatBits = computeFormatBits(eccLevel, mask);
    const c1 = getFormatCoords1();
    const c2 = getFormatCoords2(size);
    c1.forEach(([r, c], i) => { tempM[r][c] = Boolean((formatBits >> (14 - i)) & 1) !== evaluateMaskBit(mask, r, c); });
    c2.forEach(([r, c], i) => { tempM[r][c] = Boolean((formatBits >> (14 - i)) & 1) !== evaluateMaskBit(mask, r, c); });

    const coords = getZigzagCoordinates(size, version);
    for (let i = 0; i < coords.length; i++) {
      const [r, c] = coords[i];
      const dataBit = i < bitStream.length ? bitStream[i] : (i % 2 === 0);
      tempM[r][c] = dataBit !== evaluateMaskBit(mask, r, c);
    }
    const penalty = computeMatrixPenalty(tempM);
    if (penalty < minPenalty) { minPenalty = penalty; bestMask = mask; bestMatrix = tempM; }
  }
  return { version, size, eccLevel, mask: bestMask, modules: bestMatrix };
}

export function extractCodewordsFromMatrix(matrix: QrMatrix): Uint8Array {
  const { size, modules, mask, version } = matrix;
  const bitStream: boolean[] = [];
  const coords = getZigzagCoordinates(size, version);
  for (let i = 0; i < coords.length; i++) {
    const [r, c] = coords[i];
    bitStream.push(modules[r][c] !== evaluateMaskBit(mask, r, c));
  }
  const bytelen = Math.floor(bitStream.length / 8);
  const bytes = new Uint8Array(bytelen);
  for (let i = 0; i < bytelen; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) if (bitStream[i * 8 + j]) b |= (1 << (7 - j));
    bytes[i] = b;
  }
  return bytes;
}


