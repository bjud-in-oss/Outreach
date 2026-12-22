import {
  InviteCard,
  INVITE_PURPOSE_LABELS,
  isInviteExpired,
} from '../contracts/inviteSchema';

export { createInviteCard } from '../contracts/inviteSchema';

export const PUSH_WATCH_SMS_LINE = '(Jag får notis i appen om tiden ändras.)';

export const QUICK_REPLY_TEMPLATES_SV = [
  'Jag kan vara med via telefon — ring när ni är igång!',
  'Hej! Jag kommer gärna!',
  'Jag vill gärna delta, ses där!',
  'Jag kommer och tar med mig en vän!',
  'Vi ses på plats vid angiven tid!',
] as const;

export function detectSmsPlatform(
  userAgent: string = '',
  maxTouchPoints: number = 0
): 'ios' | 'android' {
  const ua = userAgent.toLowerCase();
  const isWindowsPhone = ua.includes('windows phone');
  const isIosDevice =
    (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) &&
    !isWindowsPhone;
  const isIPadOS = ua.includes('macintosh') && maxTouchPoints > 1;

  if (isIosDevice || isIPadOS) {
    return 'ios';
  }
  return 'android';
}

export function normalizePhoneUriNumber(phone: string): string {
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, '');

  if (trimmed.startsWith('0') && !trimmed.startsWith('00') && digits.length === 10) {
    return digits;
  }

  if (digits.length < 7 || digits.length > 15) {
    throw new Error('Invalid phone number length');
  }

  const hasLeadingPlus = trimmed.startsWith('+');
  return (hasLeadingPlus ? '+' : '') + digits;
}

export interface BuildSmsReplyBodyParams {
  replyText: string;
  invite: InviteCard;
  pushWatchActive?: boolean;
}

export function buildSmsReplyBody(params: BuildSmsReplyBodyParams): string {
  const purposeLabel = INVITE_PURPOSE_LABELS[params.invite.purpose];
  const lines = [
    params.replyText,
    `Gällande: ${purposeLabel} i ${params.invite.area}.`,
  ];

  if (params.pushWatchActive) {
    lines.push(PUSH_WATCH_SMS_LINE);
  }

  return lines.join('\n');
}

export interface BuildSmsHrefParams {
  phone: string;
  body?: string;
  encodedBody?: string;
  userAgent?: string;
  maxTouchPoints?: number;
  platform?: 'ios' | 'android';
}

export function buildSmsHref(params: BuildSmsHrefParams): string {
  const platform = params.platform ?? detectSmsPlatform(params.userAgent, params.maxTouchPoints);
  const normalizedNumber = normalizePhoneUriNumber(params.phone);
  const bodyText = params.encodedBody ? decodeURIComponent(params.encodedBody) : (params.body ?? '');
  const encodedBody = encodeURIComponent(bodyText);
  const separator = platform === 'ios' ? '&' : '?';

  return `sms:${normalizedNumber}${separator}body=${encodedBody}`;
}

export function buildTelHref(phone: string): string {
  const normalizedNumber = normalizePhoneUriNumber(phone);
  return `tel:${normalizedNumber}`;
}

function escapeIcsText(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '');
}

function formatIcsTimestamp(ms: number): string {
  const dateObj = new Date(ms);
  const pad = (n: number) => n.toString().padStart(2, '0');
  const year = dateObj.getUTCFullYear();
  const month = pad(dateObj.getUTCMonth() + 1);
  const day = pad(dateObj.getUTCDate());
  const hours = pad(dateObj.getUTCHours());
  const minutes = pad(dateObj.getUTCMinutes());
  const seconds = pad(dateObj.getUTCSeconds());
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

export function buildInviteIcs(invite: InviteCard, nowMs: number = Date.now()): string {
  if (isInviteExpired(invite, nowMs)) {
    throw new Error('Cannot export ICS for an expired or deleted invite');
  }

  const purposeLabel = INVITE_PURPOSE_LABELS[invite.purpose];
  const locationText = invite.generalSpot
    ? `${invite.area}, ${invite.generalSpot}`
    : invite.area;

  const escapedSummary = escapeIcsText(purposeLabel);
  const escapedLocation = escapeIcsText(locationText);

  const dtStamp = formatIcsTimestamp(nowMs);
  const dtStart = formatIcsTimestamp(invite.startsAtMs);
  const dtEnd = formatIcsTimestamp(invite.expiresAtMs);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Motesbryggan//Invite//SV',
    'BEGIN:VEVENT',
    `UID:${invite.id}@motesbryggan.se`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapedSummary}`,
    `LOCATION:${escapedLocation}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}
