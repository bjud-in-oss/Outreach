import { z } from 'zod';
import { QrEccLevelSchema } from './qrReedSolomon';
import { createQrMatrix } from './qrMatrix';

export const QrSvgOptionsSchema = z.object({
  eccLevel: QrEccLevelSchema.default('M'),
  quietZoneModules: z.number().int().min(4).default(4),
  sizePx: z.number().int().min(64).max(1024).default(220),
  highContrast: z.boolean().default(false),
  title: z.string().min(1).max(120).default('QR-kod för Mötesbryggan'),
  foreground: z.string().default('#1c1917'),
  background: z.string().default('#faf8f5'),
}).strict();

export type QrSvgOptions = z.infer<typeof QrSvgOptionsSchema>;

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
}

export function renderLocalQrSvg(text: string, options?: unknown): string {
  if (!text || text.trim().length === 0) {
    throw new Error('Text cannot be empty or blank.');
  }

  const lowerText = text.toLowerCase().trim();
  if (lowerText.startsWith('javascript:') || lowerText.startsWith('data:')) {
    throw new Error('Forbidden URI scheme.');
  }

  const parsedOpts = QrSvgOptionsSchema.strict().parse(options ?? {});

  const matrix = createQrMatrix(text, { eccLevel: parsedOpts.eccLevel });
  const Q = parsedOpts.quietZoneModules;
  const N = matrix.size + Q * 2;

  let fg = parsedOpts.foreground;
  let bg = parsedOpts.background;
  if (parsedOpts.highContrast) {
    fg = '#000000';
    bg = '#FFFFFF';
  }

  const pathSegments: string[] = [];
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.modules[r][c]) {
        const x = c + Q;
        const y = r + Q;
        pathSegments.push(`M ${x} ${y} h 1 v 1 h -1 Z`);
      }
    }
  }
  const d = pathSegments.join(' ');

  const escapedTitle = escapeXml(parsedOpts.title);
  const escapedBg = escapeXml(bg);
  const escapedFg = escapeXml(fg);

  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapedTitle}" width="${parsedOpts.sizePx}" height="${parsedOpts.sizePx}" viewBox="0 0 ${N} ${N}"><title>${escapedTitle}</title><rect width="${N}" height="${N}" fill="${escapedBg}" /><path d="${d}" fill="${escapedFg}" /></svg>`;
}

export function buildInviteShareQrSvg(inviteUrl: string, options?: unknown): string {
  if (!inviteUrl || (!inviteUrl.startsWith('https://') && !inviteUrl.startsWith('http://') && !inviteUrl.startsWith('#'))) {
    throw new Error('Invalid invite URL scheme.');
  }
  return renderLocalQrSvg(inviteUrl, options);
}

export function buildSmsReplyQrSvg(smsHref: string, options?: unknown): string {
  if (!smsHref || !smsHref.toLowerCase().startsWith('sms:')) {
    throw new Error('Invalid sms href scheme.');
  }
  return renderLocalQrSvg(smsHref, options);
}
