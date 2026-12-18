import { z } from 'zod';

export const QrEccLevelSchema = z.enum(['L', 'M']);
export type QrEccLevel = z.infer<typeof QrEccLevelSchema>;

// GF(256) Tables
const GF_LOG = new Uint8Array(256);
const GF_EXP = new Uint8Array(512);

let p = 1;
for (let i = 0; i < 255; i++) {
  GF_EXP[i] = p;
  GF_EXP[i + 255] = p;
  GF_LOG[p] = i;
  p = (p << 1) ^ (p & 128 ? 0x11d : 0);
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function gfPolyMul(p1: Uint8Array, p2: Uint8Array): Uint8Array {
  const res = new Uint8Array(p1.length + p2.length - 1);
  for (let i = 0; i < p1.length; i++) {
    for (let j = 0; j < p2.length; j++) {
      res[i + j] ^= gfMul(p1[i], p2[j]);
    }
  }
  return res;
}

function gfPolyDiv(poly: Uint8Array, divisor: Uint8Array): Uint8Array {
  const remainder = new Uint8Array(poly);
  for (let i = 0; i <= remainder.length - divisor.length; i++) {
    const coeff = remainder[i];
    if (coeff !== 0) {
      for (let j = 0; j < divisor.length; j++) {
        remainder[i + j] ^= gfMul(divisor[j], coeff);
      }
    }
  }
  return remainder.slice(remainder.length - divisor.length + 1);
}

export function computeReedSolomonRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  let generator = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const nextPoly = new Uint8Array([1, GF_EXP[i]]);
    generator = gfPolyMul(generator, nextPoly);
  }

  const paddedData = new Uint8Array(data.length + ecCount);
  paddedData.set(data);

  return gfPolyDiv(paddedData, generator);
}

export interface QrVersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  dataCodewords: number;
  ecCodewordsPerBlock: number;
  numBlocks: number;
  maxByteCapacity: number;
}

const TOTAL_CODEWORDS_L = [19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 308, 352, 396, 436, 480, 528, 560, 608, 656, 720];
const TOTAL_CODEWORDS_M = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 388, 444, 532, 590, 662, 738, 818, 902, 990, 1085];
const MAX_BYTE_CAPACITY_L = [19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 308, 352, 396, 436, 480, 528, 560, 608, 656, 858];
const MAX_BYTE_CAPACITY_M = [14, 31, 48, 62, 85, 110, 125, 155, 188, 224, 250, 287, 331, 375, 421, 469, 520, 573, 629, 666];

const EC_CODEWORDS_L = [7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28];
const EC_CODEWORDS_M = [10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26];
const NUM_BLOCKS_L = [1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8];
const NUM_BLOCKS_M = [1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16];

export function getQrVersionSpec(version: number, eccLevel: QrEccLevel): QrVersionSpec {
  if (version < 1 || version > 20) throw new Error('Invalid version');

  const idx = version - 1;
  const total = eccLevel === 'L' ? TOTAL_CODEWORDS_L[idx] : TOTAL_CODEWORDS_M[idx];
  const maxCap = eccLevel === 'L' ? MAX_BYTE_CAPACITY_L[idx] : MAX_BYTE_CAPACITY_M[idx];
  const ecPerBlock = (eccLevel === 'L' ? EC_CODEWORDS_L : EC_CODEWORDS_M)[idx];
  const numBlocks = (eccLevel === 'L' ? NUM_BLOCKS_L : NUM_BLOCKS_M)[idx];

  return {
    version,
    size: version * 4 + 17,
    totalCodewords: total,
    dataCodewords: total - (ecPerBlock * numBlocks),
    ecCodewordsPerBlock: ecPerBlock,
    numBlocks,
    maxByteCapacity: maxCap
  };
}

class BitWriter {
  bits: number[] = [];
  writeBits(val: number, count: number) {
    for (let i = count - 1; i >= 0; i--) this.bits.push((val >> i) & 1);
  }
  flush(): Uint8Array {
    const len = Math.ceil(this.bits.length / 8);
    const buf = new Uint8Array(len);
    for (let i = 0; i < this.bits.length; i++) {
      if (this.bits[i]) buf[Math.floor(i / 8)] |= (1 << (7 - (i % 8)));
    }
    return buf;
  }
}

export function encodeQrCodewords(text: string, eccLevel: QrEccLevel = 'M'): Uint8Array {
  QrEccLevelSchema.parse(eccLevel);
  if (!text) throw new Error('Text cannot be empty.');

  const dataBytes = new TextEncoder().encode(text);
  let spec: QrVersionSpec | null = null;
  for (let v = 1; v <= 20; v++) {
    const s = getQrVersionSpec(v, eccLevel);
    if (dataBytes.length <= s.maxByteCapacity) { spec = s; break; }
  }
  if (!spec) throw new Error('Payload exceeds capacity');

  const writer = new BitWriter();
  writer.writeBits(4, 4);
  writer.writeBits(dataBytes.length, spec.version <= 9 ? 8 : 16);
  for (const b of dataBytes) writer.writeBits(b, 8);

  const packed = writer.flush();
  const payload = new Uint8Array(spec.dataCodewords);
  const copyLen = Math.min(packed.length, spec.dataCodewords);
  payload.set(packed.slice(0, copyLen));

  for (let i = copyLen; i < spec.dataCodewords; i++) {
    payload[i] = [0xEC, 0x11][(i - copyLen) % 2];
  }

  const groupSize = Math.floor(spec.dataCodewords / spec.numBlocks);
  const rem = spec.dataCodewords % spec.numBlocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < spec.numBlocks; i++) {
    const bLen = groupSize + (i < rem ? 1 : 0);
    const bData = payload.slice(offset, offset + bLen);
    offset += bLen;
    dataBlocks.push(bData);
    ecBlocks.push(computeReedSolomonRemainder(bData, spec.ecCodewordsPerBlock));
  }

  const result = new Uint8Array(spec.totalCodewords);
  let rOff = 0;
  const maxD = Math.max(...dataBlocks.map(b => b.length));
  for (let i = 0; i < maxD; i++) {
    for (let b = 0; b < spec.numBlocks; b++) {
      if (i < dataBlocks[b].length) result[rOff++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (let b = 0; b < spec.numBlocks; b++) {
      result[rOff++] = ecBlocks[b][i];
    }
  }
  return result;
}

export function encodeQrPayload(text: string, eccLevel: QrEccLevel = 'M') {
  const codewords = encodeQrCodewords(text, eccLevel);
  let version = 1;
  for (let v = 1; v <= 20; v++) {
    if (codewords.length === getQrVersionSpec(v, eccLevel).totalCodewords) {
      version = v;
      break;
    }
  }
  return { version, eccLevel, codewords };
}
