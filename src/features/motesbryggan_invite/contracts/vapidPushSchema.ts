import { z } from 'zod';
import { AudienceFilterSchema, GoteborgAreaSchema } from './inviteSchema';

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
  endpoint: z.string().url().refine((val) => val.startsWith('https://'), {
    message: 'Endpoint must start with https://',
  }),
  keys: VapidKeysSchema,
  selectedAreas: z.array(GoteborgAreaSchema).default([]),
  includeCitywidePhoneMeetings: z.boolean().default(true),
  audienceFilter: AudienceFilterSchema.default('alla'),
  watchedInviteIds: z.array(z.string()).default([]),
  reminderOptIn: ReminderOptInSchema.default({ enabled: false, intervalMinutes: 15 }),
  id: z.string().min(1).optional(),
  createdAtMs: z.number().int().positive().optional(),
  expiresAtMs: z.number().int().positive().optional(),
}).strict();
export type AnonymousPushSubscriptionInput = z.infer<typeof AnonymousPushSubscriptionInputSchema>;

export const AnonymousPushSubscriptionSchema = z.object({
  id: z.string().min(1),
  endpoint: z.string().url().refine((val) => val.startsWith('https://'), {
    message: 'Endpoint must start with https://',
  }),
  keys: VapidKeysSchema,
  selectedAreas: z.array(GoteborgAreaSchema).default([]),
  includeCitywidePhoneMeetings: z.boolean().default(true),
  audienceFilter: AudienceFilterSchema.default('alla'),
  watchedInviteIds: z.array(z.string()).default([]),
  reminderOptIn: ReminderOptInSchema,
  createdAtMs: z.number().int().positive(),
  expiresAtMs: z.number().int().positive(),
}).strict().refine((data) => data.expiresAtMs > data.createdAtMs, {
  message: 'expiresAtMs must be strictly greater than createdAtMs',
  path: ['expiresAtMs'],
});
export type AnonymousPushSubscription = z.infer<typeof AnonymousPushSubscriptionSchema>;

export const PushPreferencePatchSchema = z.object({
  selectedAreas: z.array(GoteborgAreaSchema).optional(),
  includeCitywidePhoneMeetings: z.boolean().optional(),
  audienceFilter: AudienceFilterSchema.optional(),
  watchedInviteIds: z.array(z.string()).optional(),
  reminderOptIn: ReminderOptInSchema.optional(),
  expiresAtMs: z.number().int().positive().optional(),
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
  title: z.string().min(1),
  body: z.string().min(1),
  actions: z.array(z.object({
    action: z.string().min(1),
    title: z.string().min(1),
  })),
  requiresFreshAlert: z.boolean(),
}).strict();
export type PushNotificationPayload = z.infer<typeof PushNotificationPayloadSchema>;

export function urlBase64ToUint8Array(base64Url: string): Uint8Array {
  if (base64Url.length === 0) {
    throw new Error('Base64Url string cannot be empty');
  }
  if (/[ \t\r\n]/.test(base64Url)) {
    throw new Error('Base64Url string cannot contain whitespace');
  }
  if (base64Url.length % 4 === 1) {
    throw new Error('Invalid Base64Url string length');
  }
  if (/[^A-Za-z0-9\-_=]/.test(base64Url)) {
    throw new Error('Invalid characters in Base64Url string');
  }

  let clean = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  while (clean.length % 4 !== 0) {
    clean += '=';
  }

  try {
    const binary = atob(clean);
    const uint8 = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      uint8[i] = binary.charCodeAt(i);
    }
    return uint8;
  } catch (_err) {
    throw new Error('Failed to decode Base64Url');
  }
}

export function isPushSubscriptionExpired(sub: AnonymousPushSubscription, nowMs: number = Date.now()): boolean {
  return sub.expiresAtMs <= nowMs;
}

export interface PushNotificationPayloadParams {
  notificationId: string;
  inviteId: string;
  reason: typeof PUSH_NOTIFICATION_REASONS[number];
  title: string;
  body: string;
  reminderAttempt?: number;
}

export function buildPushNotificationPayload(params: PushNotificationPayloadParams): PushNotificationPayload {
  const reminderAttempt = params.reminderAttempt ?? 0;
  const isReminder = reminderAttempt >= 1;

  const tag = isReminder ? `${params.notificationId}-r${reminderAttempt}` : params.notificationId;
  const requiresFreshAlert = isReminder;
  const actions = isReminder ? [
    { action: 'dismiss', title: 'Avfärda' },
    { action: 'snooze', title: 'Pausa' },
  ] : [];

  return PushNotificationPayloadSchema.parse({
    notificationId: params.notificationId,
    inviteId: params.inviteId,
    reason: params.reason,
    tag,
    title: params.title,
    body: params.body,
    actions,
    requiresFreshAlert,
  });
}
