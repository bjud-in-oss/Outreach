import { z } from 'zod';
import { QrEccLevelSchema } from './qrReedSolomon';
import { createQrMatrix } from './qrMatrix';

export const QrSvgOptionsSchema = z.object({
  eccLevel: QrEccLevelSchema.optional(),
  quietZoneModules: z.number().optional(),
  sizePx: z.number().optional(),
  highContrast: z.boolean().optional(),
  title: z.string().optional(),
  foreground: z.string().optional(),
  background: z.string().optional(),
}).strict();

export type QrSvgOptions = z.infer<typeof QrSvgOptionsSchema>;

export function renderLocalQrSvg(text: string, options?: QrSvgOptions): string {
  const opts = options ? QrSvgOptionsSchema.parse(options) : {};
  const quietZone = opts.quietZoneModules ?? 4;
  if (quietZone < 4) {
    throw new Error('Quiet zone must be at least 4 modules');
  }

  if (text.startsWith('javascript:') || text.startsWith('data:')) {
    throw new Error('Unsafe URI scheme');
  }

  const eccLevel = opts.eccLevel ?? 'M';
  const matrix = createQrMatrix(text, { eccLevel });
  const rawSize = matrix.size;
  const totalSize = rawSize + quietZone * 2;
  const viewBox = `0 0 ${totalSize} ${totalSize}`;

  let rects = '';
  for (let r = 0; r < rawSize; r++) {
    for (let c = 0; c < rawSize; c++) {
      if (matrix.modules[r][c]) {
        const x = c + quietZone;
        const y = r + quietZone;
        rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${opts.foreground ?? '#1c1917'}"/>`;
      }
    }
  }

  const title = opts.title ?? 'QR-kod';
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="${viewBox}">\n` +
    `<title>${title}</title>\n` +
    `<rect width="${totalSize}" height="${totalSize}" fill="${opts.background ?? '#faf8f5'}"/>\n` +
    rects +
    `</svg>`;
}

export function buildInviteShareQrSvg(url: string, options?: QrSvgOptions): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Invalid protocol');
    }
  } catch (_e) {
    throw new Error('Invalid URL');
  }
  return renderLocalQrSvg(url, options);
}

export function buildSmsReplyQrSvg(smsHref: string, options?: QrSvgOptions): string {
  if (!smsHref.startsWith('sms:')) {
    throw new Error('Invalid SMS href');
  }
  return renderLocalQrSvg(smsHref, options);
}
