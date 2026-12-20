import { describe, it, expect } from 'vitest';
import {
  urlBase64ToUint8Array,
  isPushSubscriptionExpired,
  buildPushNotificationPayload,
  AnonymousPushSubscriptionInputSchema,
  createInMemoryPushSubscriptionStore,
  createFirebaseRestPushSubscriptionStore,
} from '..';

describe('TCK-075B1 VAPID Push Contracts and Asynchronous Store', () => {
  describe('urlBase64ToUint8Array (RFC 4648 Base64URL)', () => {
    it('decodes valid base64url strings accurately', () => {
      expect(urlBase64ToUint8Array('SGVsbG8')).toEqual(
        new Uint8Array([72, 101, 108, 108, 111])
      );
      expect(urlBase64ToUint8Array('-_-_')).toEqual(
        new Uint8Array([251, 255, 191])
      );
      expect(urlBase64ToUint8Array('AQ')).toEqual(new Uint8Array([1]));
    });

    it('rejects empty, spaced, invalid length, or non-base64url inputs', () => {
      expect(() => urlBase64ToUint8Array('')).toThrow();
      expect(() => urlBase64ToUint8Array('   ')).toThrow();
      expect(() => urlBase64ToUint8Array('A')).toThrow();
      expect(() => urlBase64ToUint8Array('!!!')).toThrow();
    });
  });

  describe('AnonymousPushSubscriptionInputSchema & Validation', () => {
    it('accepts valid https subscription with defaults', () => {
      const input = {
        endpoint: 'https://push.example.com/sub/123',
        keys: {
          p256dh: 'BBPXm3844_aaabbbcccdddeeefff---ggg',
          auth: '1234567890abcdef',
        },
        selectedAreas: ['Kortedala Norra', 'Hisingen'],
        createdAtMs: Date.now(),
        expiresAtMs: Date.now() + 86400000,
      };

      const parsed = AnonymousPushSubscriptionInputSchema.parse(input);
      expect(parsed.includeCitywidePhoneMeetings).toBe(true);
      expect(parsed.watchedInviteIds).toEqual([]);
      expect(parsed.reminderOptIn).toEqual({
        enabled: false,
        intervalMinutes: 15,
      });
      expect(parsed.endpoint).toBe('https://push.example.com/sub/123');
    });

    it('rejects insecure http endpoint', () => {
      const input = {
        endpoint: 'http://push.example.com/sub/123',
        keys: {
          p256dh: 'BBPXm3844_aaabbbcccdddeeefff---ggg',
          auth: '1234567890abcdef',
        },
      };

      expect(() => AnonymousPushSubscriptionInputSchema.parse(input)).toThrow();
    });

    it('rejects invalid reminder interval', () => {
      const input = {
        endpoint: 'https://push.example.com/sub/123',
        keys: {
          p256dh: 'BBPXm3844_aaabbbcccdddeeefff---ggg',
          auth: '1234567890abcdef',
        },
        reminderOptIn: {
          enabled: true,
          intervalMinutes: 4,
        },
      };

      expect(() => AnonymousPushSubscriptionInputSchema.parse(input)).toThrow();
    });

    it('rejects PII fields (name, phone, email, userId, streetAddress)', () => {
      const invalidInput = {
        endpoint: 'https://push.example.com/sub/123',
        keys: {
          p256dh: 'BBPXm3844_aaabbbcccdddeeefff---ggg',
          auth: '1234567890abcdef',
        },
        name: 'Sven Svensson',
      };

      expect(() =>
        AnonymousPushSubscriptionInputSchema.parse(invalidInput)
      ).toThrow();
    });
  });

  describe('isPushSubscriptionExpired', () => {
    it('returns true when expiresAtMs is past or equal to nowMs', () => {
      const sub = {
        id: 'sub-1',
        endpoint: 'https://push.example.com/sub/123',
        keys: { p256dh: 'abc', auth: '123' },
        createdAtMs: 1000,
        expiresAtMs: 5000,
      };

      expect(isPushSubscriptionExpired(sub, 5000)).toBe(true);
      expect(isPushSubscriptionExpired(sub, 6000)).toBe(true);
      expect(isPushSubscriptionExpired(sub, 4999)).toBe(false);
    });
  });

  describe('buildPushNotificationPayload', () => {
    it('generates standard payload when reminderAttempt is 0 or omitted', () => {
      const payload = buildPushNotificationPayload({
        notificationId: 'notif-1',
        inviteId: 'inv-1',
        reason: 'ny_inbjudan',
        title: 'Ny inbjudan',
        body: 'Du har blivit inbjuden.',
      });

      expect(payload.tag).toBe('notif-1');
      expect(payload.requiresFreshAlert).toBe(false);
      expect(payload.actions).toEqual([]);
    });

    it('generates refresh alert payload when reminderAttempt >= 1', () => {
      const payload = buildPushNotificationPayload({
        notificationId: 'notif-1',
        inviteId: 'inv-1',
        reason: 'paminnelse',
        title: 'Påminnelse',
        body: 'Snart börjar mötet.',
        reminderAttempt: 1,
      });

      expect(payload.tag).toBe('notif-1-r1');
      expect(payload.requiresFreshAlert).toBe(true);
      expect(payload.actions).toContainEqual(
        expect.objectContaining({ action: 'dismiss' })
      );
      expect(payload.actions).toContainEqual(
        expect.objectContaining({ action: 'snooze' })
      );
    });
  });

  describe('createInMemoryPushSubscriptionStore', () => {
    it('handles async CRUD operations for subscriptions and receipts', async () => {
      const store = createInMemoryPushSubscriptionStore();

      await store.putSubscription({
        id: 'sub-id-1',
        endpoint: 'https://push.example.com/sub/123',
        keys: { p256dh: 'abc', auth: '123' },
        createdAtMs: 1000,
        expiresAtMs: 2000,
      });

      const subs = await store.getAllSubscriptions();
      expect(subs['sub-id-1']).toBeDefined();
      expect(subs['sub-id-1'].id).toBe('sub-id-1');

      await store.removeSubscription('sub-id-1');
      const emptySubs = await store.getAllSubscriptions();
      expect(emptySubs['sub-id-1']).toBeUndefined();

      await store.putReceipt({
        receiptKey: 'rec-id-1',
        notificationId: 'notif-1',
        inviteId: 'inv-1',
        subscriptionId: 'sub-id-1',
        acknowledgedAtMs: 1500,
        expiresAtMs: 3000,
      });

      const receipts = await store.getAllReceipts();
      expect(receipts['rec-id-1']).toBeDefined();
      expect(receipts['rec-id-1'].notificationId).toBe('notif-1');

      await store.removeReceipt('rec-id-1');
      const emptyReceipts = await store.getAllReceipts();
      expect(emptyReceipts['rec-id-1']).toBeUndefined();
    });
  });

  describe('createFirebaseRestPushSubscriptionStore', () => {
    it('throws immediately on http endpoint without https', () => {
      expect(() =>
        createFirebaseRestPushSubscriptionStore({
          databaseUrl: 'http://insecure.example.com',
        })
      ).toThrow();
    });

    it('sends legitimate GET, PUT, DELETE REST calls with auth tokens', async () => {
      const recordedRequests: Array<{ url: string; method: string; headers?: Record<string, string>; body?: string }> = [];

      const mockFetch = async (url: string | URL, init?: RequestInit) => {
        recordedRequests.push({
          url: url.toString(),
          method: init?.method || 'GET',
          headers: init?.headers as Record<string, string>,
          body: init?.body ? String(init.body) : undefined,
        });

        if ((init?.method || 'GET') === 'GET') {
          return new Response(JSON.stringify({}), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      };

      const store = createFirebaseRestPushSubscriptionStore({
        databaseUrl: 'https://example-relay.firebaseio.com',
        authToken: 'tok-1',
        fetchFn: mockFetch as unknown as typeof fetch,
      });

      await store.getAllSubscriptions();
      await store.putSubscription({
        id: 'sub-id-run',
        endpoint: 'https://push.example.com/sub/123',
        keys: { p256dh: 'abc', auth: '123' },
        createdAtMs: 1000,
        expiresAtMs: 2000,
      });
      await store.removeSubscription('sub-id-run');
      await store.getAllReceipts();
      await store.putReceipt({
        receiptKey: 'rec-id-run',
        notificationId: 'notif-1',
        inviteId: 'inv-1',
        subscriptionId: 'sub-id-run',
        acknowledgedAtMs: 1500,
        expiresAtMs: 3000,
      });
      await store.removeReceipt('rec-id-run');

      expect(recordedRequests.some((r) => r.method === 'GET' && r.headers?.Authorization === 'Bearer tok-1')).toBe(true);
      expect(recordedRequests.some((r) => r.method === 'PUT' && r.headers?.Authorization === 'Bearer tok-1')).toBe(true);
      expect(recordedRequests.some((r) => r.method === 'DELETE' && r.headers?.Authorization === 'Bearer tok-1')).toBe(true);
    });
  });
});
