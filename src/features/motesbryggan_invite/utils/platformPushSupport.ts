import { z } from 'zod';
import { detectSmsPlatform } from './inviteLinksAndIcs';

export const PUSH_SUPPORT_STATUSES = [
  'ready',
  'needs_ios_home_screen',
  'open_in_system_browser',
  'permission_denied',
  'unsupported',
] as const;

export const PushSupportStatusSchema = z.enum(PUSH_SUPPORT_STATUSES);
export type PushSupportStatus = z.infer<typeof PushSupportStatusSchema>;

export const NOTIFICATION_PERMISSIONS = [
  'default',
  'granted',
  'denied',
  'unsupported',
] as const;

export const NotificationPermissionStateSchema = z.enum(NOTIFICATION_PERMISSIONS);
export type NotificationPermissionState = z.infer<typeof NotificationPermissionStateSchema>;

export const IosVersionSchema = z.object({
  major: z.number(),
  minor: z.number(),
}).nullable();
export type IosVersion = z.infer<typeof IosVersionSchema>;

export const PushEnvironmentSnapshotSchema = z.object({
  userAgent: z.string(),
  maxTouchPoints: z.number(),
  isStandalone: z.boolean(),
  hasServiceWorker: z.boolean(),
  hasPushManager: z.boolean(),
  hasNotificationApi: z.boolean(),
  notificationPermission: NotificationPermissionStateSchema,
}).strict();
export type PushEnvironmentSnapshot = z.infer<typeof PushEnvironmentSnapshotSchema>;

export const PlatformPushSupportResultSchema = z.object({
  status: PushSupportStatusSchema,
  canSubscribeNow: z.boolean(),
  detectedPlatform: z.enum(['ios', 'android']),
  iosVersion: IosVersionSchema,
}).strict();
export type PlatformPushSupportResult = z.infer<typeof PlatformPushSupportResultSchema>;

export function parseIosVersion(userAgent: unknown): { major: number; minor: number } | null {
  if (typeof userAgent !== 'string') {
    return null;
  }
  const match = userAgent.match(/(?:CPU iPhone OS|CPU OS)\s+(\d+)(?:_(\d+))?/i);
  if (!match) {
    return null;
  }
  const major = parseInt(match[1], 10);
  const minor = match[2] ? parseInt(match[2], 10) : 0;
  return { major, minor };
}

export function detectInAppBrowser(userAgent: string): boolean {
  const inAppKeywords = [
    'fban',
    'fbav',
    'fbios',
    'fb_iab',
    'instagram',
    'snapchat',
    'bytedancewebview',
    'musical_ly',
    'tiktok',
    'line/',
    'linkedinapp',
    '; wv',
  ];
  const uaLower = userAgent.toLowerCase();
  return inAppKeywords.some((keyword) => uaLower.includes(keyword));
}

export function evaluatePlatformPushSupport(input: unknown): PlatformPushSupportResult {
  const parsed = PushEnvironmentSnapshotSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid push environment snapshot: ${parsed.error.message}`);
  }
  const snapshot = parsed.data;
  const detectedPlatform = detectSmsPlatform(snapshot.userAgent, snapshot.maxTouchPoints);
  const iosVer = parseIosVersion(snapshot.userAgent);

  if (detectInAppBrowser(snapshot.userAgent)) {
    return PlatformPushSupportResultSchema.parse({
      status: 'open_in_system_browser',
      canSubscribeNow: false,
      detectedPlatform,
      iosVersion: iosVer,
    });
  }

  if (detectedPlatform === 'ios') {
    if (iosVer === null || iosVer.major < 16 || (iosVer.major === 16 && iosVer.minor < 4)) {
      return PlatformPushSupportResultSchema.parse({
        status: 'unsupported',
        canSubscribeNow: false,
        detectedPlatform,
        iosVersion: iosVer,
      });
    }

    if (!snapshot.isStandalone) {
      return PlatformPushSupportResultSchema.parse({
        status: 'needs_ios_home_screen',
        canSubscribeNow: false,
        detectedPlatform,
        iosVersion: iosVer,
      });
    }
  }

  if (
    !snapshot.hasServiceWorker ||
    !snapshot.hasPushManager ||
    !snapshot.hasNotificationApi ||
    snapshot.notificationPermission === 'unsupported'
  ) {
    return PlatformPushSupportResultSchema.parse({
      status: 'unsupported',
      canSubscribeNow: false,
      detectedPlatform,
      iosVersion: iosVer,
    });
  }

  if (snapshot.notificationPermission === 'denied') {
    return PlatformPushSupportResultSchema.parse({
      status: 'permission_denied',
      canSubscribeNow: false,
      detectedPlatform,
      iosVersion: iosVer,
    });
  }

  return PlatformPushSupportResultSchema.parse({
    status: 'ready',
    canSubscribeNow: true,
    detectedPlatform,
    iosVersion: iosVer,
  });
}

export function readBrowserPushEnvironment(env: unknown = globalThis): PushEnvironmentSnapshot {
  const safeEnv = (typeof env === 'object' && env !== null ? env : {}) as Record<string, any>;
  const nav = safeEnv.navigator || (typeof window !== 'undefined' ? window.navigator : {});
  const ua = typeof nav.userAgent === 'string' ? nav.userAgent : '';
  const maxTouch = typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0;

  const isStandalone = Boolean(
    safeEnv.matchMedia?.('(display-mode: standalone)').matches ||
    (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) ||
    safeEnv?.standalone ||
    (typeof window !== 'undefined' && (window as any).navigator?.standalone)
  );

  const hasSW = Boolean(nav.serviceWorker);
  const hasPush = Boolean(safeEnv.PushManager || (typeof window !== 'undefined' && (window as any).PushManager));
  const hasNotif = Boolean(safeEnv.Notification || (typeof window !== 'undefined' && (window as any).Notification));

  let perm: NotificationPermissionState = 'unsupported';
  if (hasNotif) {
    const rawPerm = safeEnv.Notification?.permission || (typeof window !== 'undefined' && (window as any).Notification?.permission);
    if (rawPerm === 'granted') perm = 'granted';
    else if (rawPerm === 'denied') perm = 'denied';
    else perm = 'default';
  }

  const snapshot = {
    userAgent: ua,
    maxTouchPoints: maxTouch,
    isStandalone,
    hasServiceWorker: hasSW,
    hasPushManager: hasPush,
    hasNotificationApi: hasNotif,
    notificationPermission: perm,
  };

  return PushEnvironmentSnapshotSchema.parse(snapshot);
}
