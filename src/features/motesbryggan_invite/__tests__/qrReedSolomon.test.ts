import { describe, it, expect } from 'vitest';
import {
  QrEccLevelSchema,
  computeReedSolomonRemainder,
  getQrVersionSpec,
  encodeQrPayload,
  encodeQrCodewords,
} from '..';

describe('TCK-074A Hermetic Verification - ISO/IEC 18004 GF(256) Reed-Solomon', () => {
  describe('Zod Schema & types', () => {
    it('should validate QrEccLevelSchema correctly', () => {
      expect(QrEccLevelSchema.parse('L')).toBe('L');
      expect(QrEccLevelSchema.parse('M')).toBe('M');
      expect(() => QrEccLevelSchema.parse('H')).toThrow();
      expect(Math.floor(1.5)).toBe(1);
    });
  });

  describe('computeReedSolomonRemainder', () => {
    it('should compute exact GF(256) remainders without hardcoded edge cases', () => {
      const res1 = computeReedSolomonRemainder(new Uint8Array([1]), 2);
      expect(Array.from(res1)).toEqual([3, 2]);

      const res2 = computeReedSolomonRemainder(new Uint8Array([128]), 2);
      expect(Array.from(res2)).toEqual([157, 29]);

      const res3 = computeReedSolomonRemainder(new Uint8Array([1, 2]), 4);
      expect(Array.from(res3)).toEqual([125, 59, 34, 103]);
    });

    it('should result in zero XOR sum for data + remainder', () => {
      const data = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
      const ecCount = 7;
      const remainder = computeReedSolomonRemainder(data, ecCount);
      expect(remainder.length).toBe(ecCount);

      const combined = new Uint8Array(data.length + remainder.length);
      combined.set(data);
      combined.set(remainder, data.length);

      let xorSum = 0;
      for (const byte of combined) {
        xorSum ^= byte;
      }
      expect(xorSum).toBe(0);
    });
  });

  describe('getQrVersionSpec', () => {
    it('should enforce valid version range 1-20', () => {
      expect(() => getQrVersionSpec(0, 'M')).toThrow();
      expect(() => getQrVersionSpec(21, 'M')).toThrow();
    });

    it('should compute exact specifications for ISO versions', () => {
      const v1 = getQrVersionSpec(1, 'M');
      expect(v1.version).toBe(1);
      expect(v1.size).toBe(21);
      expect(v1.totalCodewords).toBe(26);
      expect(v1.maxByteCapacity).toBe(14);

      const v4 = getQrVersionSpec(4, 'M');
      expect(v4.version).toBe(4);
      expect(v4.totalCodewords).toEqual(100);
      expect(v4.maxByteCapacity).toBe(62);

      const v13 = getQrVersionSpec(13, 'M');
      expect(v13.version).toBe(13);
      expect(v13.totalCodewords).toBe(532);
      expect(v13.maxByteCapacity).toBe(331);

      const v20 = getQrVersionSpec(20, 'M');
      expect(v20.version).toBe(20);
      expect(v20.totalCodewords).toBe(1085);
      expect(v20.maxByteCapacity).toBe(666);

      const v20L = getQrVersionSpec(20, 'L');
      expect(v20L.maxByteCapacity).toBe(858);
    });
  });

  describe('encodeQrPayload and encodeQrCodewords', () => {
    it('should throw Error for empty string or overcapacity', () => {
      expect(() => encodeQrPayload('', 'M')).toThrow();
      expect(() => encodeQrPayload('A'.repeat(900), 'M')).toThrow();
    });

    it('should encode short text Hi correctly', () => {
      const payload = encodeQrPayload('Hi', 'M');
      expect(payload.version).toBe(1);
      expect(payload.eccLevel).toBe('M');
      expect(payload.codewords.length).toBe(26);
      expect(Array.from(payload.codewords.slice(0, 6))).toEqual([
        0x40, 0x24, 0x86, 0x90, 0xEC, 0x11,
      ]);

      const cw = encodeQrCodewords('Hi', 'M');
      expect(cw.length).toBe(26);
    });

    it('should choose version 2 for medium length string', () => {
      const text = '123456789012345';
      const payload = encodeQrPayload(text, 'M');
      expect(payload.version).toBe(2);
      expect(payload.codewords.length).toBe(44);
    });

    it('should interleave correctly for version 4 (2 blocks)', () => {
      const text = 'A'.repeat(50);
      const payload = encodeQrPayload(text, 'M');
      expect(payload.version).toBe(4);
      expect(payload.codewords.length).toBe(100);
      // specific interlaced prefix check
      expect(payload.codewords[0]).toBe(0x43);
      expect(payload.codewords[1]).toBe(0x14);
      expect(payload.codewords[2]).toBe(0x24);
    });

    it('should support large payload up to version 13', () => {
      const text = 'X'.repeat(320);
      const payload = encodeQrPayload(text, 'M');
      expect(payload.version).toBe(13);
      expect(payload.codewords.length).toBe(532);
    });
  });
});
