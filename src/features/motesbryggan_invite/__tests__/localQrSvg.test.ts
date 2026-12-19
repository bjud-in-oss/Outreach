import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  QrSvgOptionsSchema,
  renderLocalQrSvg,
  buildInviteShareQrSvg,
  buildSmsReplyQrSvg,
} from '../utils/localQrSvg';

describe('TCK-074C2: Local QR SVG Renderer', () => {
  it('validates options schema defaults and constraints', () => {
    const defaultOpts = QrSvgOptionsSchema.parse({});
    expect(defaultOpts.eccLevel).toBe('M');
    expect(defaultOpts.quietZoneModules).toBe(4);
    expect(defaultOpts.sizePx).toBe(220);
    expect(defaultOpts.highContrast).toBe(false);
    expect(defaultOpts.title).toBe('QR-kod för Mötesbryggan');
    expect(defaultOpts.foreground).toBe('#1c1917');
    expect(defaultOpts.background).toBe('#faf8f5');

    expect(() => QrSvgOptionsSchema.parse({ quietZoneModules: 3 })).toThrow();
    expect(() => QrSvgOptionsSchema.parse({ sizePx: 50 })).toThrow();
    expect(() => QrSvgOptionsSchema.parse({ title: '' })).toThrow();
    expect(() => QrSvgOptionsSchema.parse({ eccLevel: 'H' })).toThrow();
  });

  it('renders valid SVG and applies high contrast', () => {
    const svg = renderLocalQrSvg('Hi', { quietZoneModules: 4, sizePx: 300 });
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('viewBox="0 0 29 29"');
    expect(svg).toContain('width="300"');
    expect(svg).toContain('height="300"');
    expect(svg).toContain('<rect');
    expect(svg).toContain('<path');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('<image');

    const hcSvg = renderLocalQrSvg('Hi', { highContrast: true });
    expect(hcSvg).toContain('fill="#000000"');
    expect(hcSvg).toContain('fill="#FFFFFF"');
  });

  it('throws on invalid text or protocols', () => {
    expect(() => renderLocalQrSvg('', {})).toThrow();
    expect(() => renderLocalQrSvg('   ', {})).toThrow();
    expect(() => renderLocalQrSvg('javascript:alert(1)', {})).toThrow();
    expect(() => renderLocalQrSvg('DATA:text/html,test', {})).toThrow();
    expect(() => renderLocalQrSvg('Hi', { quietZoneModules: 2 } as any)).toThrow();
  });

  it('builds invite share QR and handles sms links', () => {
    const inviteSvg = buildInviteShareQrSvg('https://example.com', {});
    expect(inviteSvg).toContain('viewBox="0 0 33 33"');

    expect(() => buildInviteShareQrSvg('ftp://bad.com', {})).toThrow();

    const longSmsBody = 'sms:0701234567?body=' + 'a'.repeat(250);
    const smsSvg = buildSmsReplyQrSvg(longSmsBody, {});
    expect(smsSvg).toContain('role="img"');

    expect(() => buildSmsReplyQrSvg('tel:0701234567', {})).toThrow();
  });
});
