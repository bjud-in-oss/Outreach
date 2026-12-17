import { describe, it, expect } from 'vitest';
import {
  QrEccLevelSchema,
  computeReedSolomonRemainder,
  encodeQrCodewords,
} from '../utils/qrReedSolomon';
import { createQrMatrix } from '../utils/qrMatrix';
import {
  QrSvgOptionsSchema,
  renderLocalQrSvg,
  buildInviteShareQrSvg,
  buildSmsReplyQrSvg,
} from '../utils/localQrSvg';
import * as rootModule from '..';

describe('TCK-074 Hermetic Verification Suite', () => {
  describe('qrReedSolomon requirements', () => {
    it('should export QrEccLevelSchema and validate L and M levels', () => {
      expect(QrEccLevelSchema.parse('L')).toBe('L');
      expect(QrEccLevelSchema.parse('M')).toBe('M');
      expect(() => QrEccLevelSchema.parse('H')).toThrow();
    });

    it('should compute exact Reed Solomon remainders over GF(256)', () => {
      const res1 = computeReedSolomonRemainder(new Uint8Array([1]), 2);
      expect(Array.from(res1)).toEqual([3, 2]);

      const res2 = computeReedSolomonRemainder(new Uint8Array([128]), 2);
      expect(Array.from(res2)).toEqual([157, 29]);
    });

    it('should encode codewords for Hi with level M', () => {
      const encoded = encodeQrCodewords('Hi', 'M');
      expect(encoded.length).toBe(26);
      expect(encoded[0]).toBe(0x40);
      expect(encoded[1]).toBe(0x24);
      expect(encoded[2]).toBe(0x86);
      expect(encoded[3]).toBe(0x90);
    });

    it('should throw Error on empty string or exceeding capacity', () => {
      expect(() => encodeQrCodewords('', 'M')).toThrow(Error);
      const giantString = 'A'.repeat(700);
      expect(() => encodeQrCodewords(giantString, 'M')).toThrow(Error);
    });
  });

  describe('qrMatrix requirements', () => {
    it('should create a valid QR matrix for Hi', () => {
      const matrix = createQrMatrix('Hi', { eccLevel: 'M' });
      expect(matrix.version).toBe(1);
      expect(matrix.size).toBe(21);
      expect(matrix.eccLevel).toBe('M');
      expect(matrix.modules[20 - 9][8]).toBe(true); // dark module check approximation
    });
  });

  describe('localQrSvg requirements', () => {
    it('should validate QrSvgOptionsSchema strictly', () => {
      const validOpts = QrSvgOptionsSchema.parse({
        eccLevel: 'M',
        quietZoneModules: 4,
        sizePx: 220,
        highContrast: false,
        title: 'Test Title',
        foreground: '#1c1917',
        background: '#faf8f5',
      });
      expect(validOpts.quietZoneModules).toBe(4);

      expect(() =>
        QrSvgOptionsSchema.parse({
          extraField: 'not allowed',
        })
      ).toThrow();
    });

    it('should render a valid SVG string', () => {
      const svg = renderLocalQrSvg('Hi', {
        eccLevel: 'M',
        quietZoneModules: 4,
        sizePx: 220,
        highContrast: false,
        title: 'QR-kod för Mötesbryggan',
        foreground: '#1c1917',
        background: '#faf8f5',
      });
      expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain('role="img"');
      expect(svg).toContain('viewBox="0 0 29 29"'); // 21 + 4*2
      expect(svg).toContain('<title>QR-kod för Mötesbryggan</title>');
      expect(svg).not.toContain('<script');
      expect(svg).not.toContain('<image');
    });

    it('should throw on invalid URIs or quiet zone', () => {
      expect(() => renderLocalQrSvg('javascript:alert(1)', {})).toThrow(Error);
      expect(() => renderLocalQrSvg('data:text/plain,hello', {})).toThrow(Error);
      expect(() =>
        renderLocalQrSvg('https://example.com', { quietZoneModules: 3 })
      ).toThrow(Error);
    });

    it('should build invite share QR SVG', () => {
      const svg = buildInviteShareQrSvg('https://motesbryggan.se/join/123');
      expect(svg).toContain('viewBox=');
    });

    it('should throw on invalid invite URLs', () => {
      expect(() => buildInviteShareQrSvg('ftp://invalid.com')).toThrow(Error);
    });

    it('should build SMS reply QR SVG', () => {
      const smsHref =
        'sms:0701234567?body=' +
        encodeURIComponent(
          'Hej! Jag vill gärna delta på mötet. Vänligen bekräfta min plats.'
        );
      const svg = buildSmsReplyQrSvg(smsHref);
      expect(svg).toContain('viewBox=');
    });

    it('should throw on invalid SMS hrefs', () => {
      expect(() => buildSmsReplyQrSvg('tel:0701234567')).toThrow(Error);
    });
  });

  describe('barrel export verification', () => {
    it('should re-export QR modules from index', () => {
      expect(rootModule.QrEccLevelSchema).toBeDefined();
      expect(rootModule.computeReedSolomonRemainder).toBeDefined();
      expect(rootModule.encodeQrCodewords).toBeDefined();
      expect(rootModule.createQrMatrix).toBeDefined();
      expect(rootModule.QrSvgOptionsSchema).toBeDefined();
      expect(rootModule.renderLocalQrSvg).toBeDefined();
      expect(rootModule.buildInviteShareQrSvg).toBeDefined();
      expect(rootModule.buildSmsReplyQrSvg).toBeDefined();
    });
  });
});
