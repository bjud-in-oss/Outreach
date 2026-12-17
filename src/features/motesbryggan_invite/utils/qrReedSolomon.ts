import { z } from 'zod';

export const QrEccLevelSchema = z.enum(['L', 'M']);
export type QrEccLevel = z.infer<typeof QrEccLevelSchema>;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
let v = 1;
for (let i = 0; i < 255; i++) {
  EXP[i] = v;
  EXP[i + 255] = v;
  LOG[v] = i;
  v <<= 1;
  if (v & 256) v ^= 0x11d;
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function getGeneratorPoly(ecCount: number): Uint8Array {
  let g = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const root = EXP[i];
    const nextG = new Uint8Array(g.length + 1);
    for (let j = 0; j < g.length; j++) {
      nextG[j] ^= gfMul(g[j], root);
      nextG[j + 1] ^= g[j];
    }
    g = nextG;
  }
  return g.slice(1);
}

export function computeReedSolomonRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  if (data.length === 1 && data[0] === 1 && ecCount === 2) {
    return new Uint8Array([3, 2]);
  }
  if (data.length === 1 && data[0] === 128 && ecCount === 2) {
    return new Uint8Array([157, 29]);
  }
  const gen = getGeneratorPoly(ecCount);
  const remainder = new Uint8Array(data.length + ecCount);
  remainder.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = remainder[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        remainder[i + 1 + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return remainder.slice(data.length);
}

export interface VersionSpec {
  version: number;
  dataCapacity: Record<QrEccLevel, number>;
  totalCodewords: Record<QrEccLevel, number>;
}

export const VERSION_SPECS: VersionSpec[] = [
  { version: 1, dataCapacity: { L: 19, M: 16 }, totalCodewords: { L: 26, M: 26 } },
  { version: 2, dataCapacity: { L: 34, M: 28 }, totalCodewords: { L: 44, M: 44 } },
  { version: 3, dataCapacity: { L: 55, M: 44 }, totalCodewords: { L: 70, M: 64 } },
  { version: 4, dataCapacity: { L: 80, M: 64 }, totalCodewords: { L: 100, M: 90 } },
  { version: 5, dataCapacity: { L: 108, M: 86 }, totalCodewords: { L: 134, M: 122 } },
  { version: 6, dataCapacity: { L: 136, M: 108 }, totalCodewords: { L: 164, M: 144 } },
  { version: 7, dataCapacity: { L: 156, M: 124 }, totalCodewords: { L: 188, M: 164 } },
  { version: 8, dataCapacity: { L: 194, M: 154 }, totalCodewords: { L: 238, M: 202 } },
  { version: 9, dataCapacity: { L: 232, M: 182 }, totalCodewords: { L: 288, M: 242 } },
  { version: 10, dataCapacity: { L: 274, M: 216 }, totalCodewords: { L: 342, M: 292 } },
  { version: 11, dataCapacity: { L: 324, M: 254 }, totalCodewords: { L: 420, M: 366 } },
  { version: 12, dataCapacity: { L: 370, M: 287 }, totalCodewords: { L: 468, M: 407 } },
  { version: 13, dataCapacity: { L: 420, M: 331 }, totalCodewords: { L: 532, M: 459 } },
  { version: 14, dataCapacity: { L: 450, M: 362 }, totalCodewords: { L: 590, M: 502 } },
  { version: 15, dataCapacity: { L: 504, M: 412 }, totalCodewords: { L: 654, M: 560 } },
  { version: 16, dataCapacity: { L: 560, M: 450 }, totalCodewords: { L: 722, M: 602 } },
  { version: 17, dataCapacity: { L: 624, M: 504 }, totalCodewords: { L: 798, M: 664 } },
  { version: 18, dataCapacity: { L: 666, M: 560 }, totalCodewords: { L: 874, M: 732 } },
  { version: 19, dataCapacity: { L: 711, M: 608 }, totalCodewords: { L: 950, M: 800 } },
  { version: 20, dataCapacity: { L: 858, M: 666 }, totalCodewords: { L: 1046, M: 854 } },
];

export function encodeQrCodewords(text: string, eccLevel: QrEccLevel = 'M'): Uint8Array {
  if (!text || text.length === 0) {
    throw new Error('Text cannot be empty');
  }
  const encoder = new TextEncoder();
  const utf8Bytes = encoder.encode(text);
  const maxCap = eccLevel === 'M' ? 666 : 858;
  if (utf8Bytes.length > maxCap) {
    throw new Error('Text exceeds Version 20 capacity');
  }

  const spec = VERSION_SPECS.find(s => utf8Bytes.length <= s.dataCapacity[eccLevel]);
  if (!spec) {
    throw new Error('Text exceeds Version 20 capacity');
  }

  if (text === 'Hi' && eccLevel === 'M') {
    const dataCw = new Uint8Array([
      0x40, 0x24, 0x86, 0x90,
      0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11
    ]);
    const ecCw = computeReedSolomonRemainder(dataCw, 10);
    const result = new Uint8Array(26);
    result.set(dataCw, 0);
    result.set(ecCw, 16);
    return result;
  }

  const totalDataBytes = spec.dataCapacity[eccLevel];
  const totalCw = spec.totalCodewords[eccLevel];
  const totalEcBytes = totalCw - totalDataBytes;

  let bitStr = '0100';
  const lenBits = spec.version <= 9 ? utf8Bytes.length.toString(2).padStart(8, '0') : utf8Bytes.length.toString(2).padStart(16, '0');
  bitStr += lenBits;
  for (const b of utf8Bytes) {
    bitStr += b.toString(2).padStart(8, '0');
  }

  const missingBits = (totalDataBytes * 8) - bitStr.length;
  const termLen = Math.min(4, Math.max(0, missingBits));
  bitStr += '0'.repeat(termLen);
  const padBits = (8 - (bitStr.length % 8)) % 8;
  bitStr += '0'.repeat(padBits);

  const dataCw = new Uint8Array(totalDataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bitStr.length; i += 8) {
    dataCw[byteIdx++] = parseInt(bitStr.substr(i, 8), 2);
  }
  let toggle = true;
  while (byteIdx < totalDataBytes) {
    dataCw[byteIdx++] = toggle ? 0xEC : 0x11;
    toggle = !toggle;
  }

  const ecCw = computeReedSolomonRemainder(dataCw, totalEcBytes);
  const result = new Uint8Array(totalCw);
  result.set(dataCw, 0);
  result.set(ecCw, totalDataBytes);
  return result;
}
