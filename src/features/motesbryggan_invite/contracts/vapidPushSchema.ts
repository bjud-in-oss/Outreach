import { z } from 'zod';
import {
  GoteborgAreaSchema,
  InviteCard,
  InviteEventEmitter,
  INVITE_PURPOSE_LABELS,
} from './inviteSchema';

export const DEFAULT_PUSH_SUBSCRIPTION_TTL_MS = 5_184_000_000;
export const MIN_REMINDER_INTERVAL_MINUTES = 5;
export const MAX_REMINDER_INTERVAL_MINUTES = 120;
export const PUSH_NOTIFICATION_REASONS = [
  'ny_inbjudan',
  'tid_eller_plats_andrad',
  'sallskap_hittat',
  'paminnelse',
] as const;

export const VapidKeysSchema = z.object({
  p256dh: z.string().min(16),
  auth: z.string().min(8),
}).strict();
export type VapidKeys = z.infer<typeof VapidKeysSchema>;

export const ReminderOptInSchema = z.object({
  enabled: z.boolean().default(false),
  intervalMinutes: z.number().int().min(MIN_REMINDER_INTERVAL_MINUTES).max(MAX_REMINDER_INTERVAL_MINUTES).default(15),
}).strict();
export type ReminderOptIn = z.infer<typeof ReminderOptInSchema>;

export const AnonymousPushSubscriptionInputSchema = z.object({
  endpoint: z.string(),
  keys: VapidKeysSchema,
  selectedAreas: z.array(GoteborgAreaSchema).default([]),
  includeCitywidePhoneMeetings: z.boolean().default(true),
  watchedInviteIds: z.array(z.string()).default([]),
  reminderOptIn: ReminderOptInSchema.default({ enabled: false, intervalMinutes: 15 }),
  createdAtMs: z.number().int().positive().optional(),
  expiresAtMs: z.number().int().positive().optional(),
}).strict();
export type AnonymousPushSubscriptionInput = z.infer<typeof AnonymousPushSubscriptionInputSchema>;

export const AnonymousPushSubscriptionSchema = z.object({
  id: z.string().default(''),
  endpoint: z.string().refine((val) => val.startsWith('https://'), 'Endpoint must start with https://'),
  keys: VapidKeysSchema,
  selectedAreas: z.array(GoteborgAreaSchema).default([]),
  includeCitywidePhoneMeetings: z.boolean().default(true),
  watchedInviteIds: z.array(z.string()).default([]),
  reminderOptIn: ReminderOptInSchema.default({ enabled: false, intervalMinutes: 15 }),
  createdAtMs: z.number().int().positive(),
  expiresAtMs: z.number().int().positive(),
}).strict().refine((data) => {
  const forbidden = ['name', 'phone', 'email', 'userId', 'streetAddress'];
  return !Object.keys(data).some((k) => forbidden.includes(k));
}, 'Personidentificerande fält är förbjudna i Zon 1').refine((data) => data.expiresAtMs > data.createdAtMs, {
  message: 'expiresAtMs must be strictly greater than createdAtMs',
  path: ['expiresAtMs'],
});
export type AnonymousPushSubscription = z.infer<typeof AnonymousPushSubscriptionSchema>;

export const PushPreferencePatchSchema = z.object({
  selectedAreas: z.array(GoteborgAreaSchema).optional(),
  includeCitywidePhoneMeetings: z.boolean().optional(),
  watchedInviteIds: z.array(z.string()).optional(),
  reminderOptIn: ReminderOptInSchema.optional(),
}).strict();
export type PushPreferencePatch = z.infer<typeof PushPreferencePatchSchema>;

export const PushReadReceiptSchema = z.object({
  receiptKey: z.string().min(1),
  notificationId: z.string().min(1),
  inviteId: z.string().min(1),
  subscriptionId: z.string().min(1),
  acknowledgedAtMs: z.number().int().positive(),
  expiresAtMs: z.number().int().positive(),
}).strict().refine((data) => data.expiresAtMs > data.acknowledgedAtMs, {
  message: 'expiresAtMs must be strictly greater than acknowledgedAtMs',
  path: ['expiresAtMs'],
});
export type PushReadReceipt = z.infer<typeof PushReadReceiptSchema>;

export const PushNotificationPayloadSchema = z.object({
  notificationId: z.string().min(1),
  inviteId: z.string().min(1),
  reason: z.enum(PUSH_NOTIFICATION_REASONS),
  tag: z.string().min(1),
  title: z.string().min(1).max(100),
  body: z.string().min(1).max(300),
  actions: z.array(z.object({ action: z.string(), title: z.string() })).default([]),
  requiresFreshAlert: z.boolean(),
}).strict();
export type PushNotificationPayload = z.infer<typeof PushNotificationPayloadSchema>;

export function urlBase64ToUint8Array(base64Url: string): Uint8Array {
  if (typeof base64Url !== 'string') {
    throw new Error('Input must be a string');
  }
  const trimmed = base64Url.trim();
  if (trimmed === '') {
    throw new Error('Base64Url string cannot be empty');
  }
  if (base64Url.includes(' ')) {
    throw new Error('Base64Url string cannot contain spaces');
  }
  if (/^[A-Za-z0-9\-_]+$/.test(trimmed) === false) {
    throw new Error('Invalid characters in base64url string');
  }
  if (trimmed.length % 4 === 1) {
    throw new Error('Invalid base64url length');
  }

  let base64 = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }

  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function isPushSubscriptionExpired(sub: { expiresAtMs: number }, nowMs: number = Date.now()): boolean {
  return sub.expiresAtMs <= nowMs;
}

export function buildPushNotificationPayload(params: {
  notificationId?: string;
  inviteId: string;
  reason: typeof PUSH_NOTIFICATION_REASONS[number];
  title: string;
  body: string;
  reminderAttempt?: number;
}): PushNotificationPayload {
  const nId = params.notificationId ?? ('notif-' + Math.random().toString(36).substring(2, 9));
  const attempt = params.reminderAttempt ?? 0;

  let tag = nId;
  let requiresFreshAlert = false;
  let actions: { action: string; title: string }[] = [];

  if (attempt >= 1) {
    tag = `${nId}-r${attempt}`;
    requiresFreshAlert = true;
    actions = [
      { action: 'dismiss', title: 'Avbryt påminnelse' },
      { action: 'snooze', title: 'Pausa (Snooze)' },
    ];
  }

  return PushNotificationPayloadSchema.parse({
    notificationId: nId,
    inviteId: params.inviteId,
    reason: params.reason,
    tag,
    title: params.title,
    body: params.body,
    actions,
    requiresFreshAlert,
  });
}
