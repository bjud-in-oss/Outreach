import { describe, it, expect } from 'vitest';
import {
  urlBase64ToUint8Array,
  isPushSubscriptionExpired,
  buildPushNotificationPayload,
  createInMemoryPushSubscriptionStore,
  createVapidPushRelayService,
  createFirebaseRestPushSubscriptionStore,
  GoteborgAreaSchema,
} from '..';

describe('TCK-075B: Anonyma VAPID Web Push-kontrakt och relälogik', () => {
  describe('1. RFC 4648 Base64URL-avkodning', () => {
    it('ska korrekt avkoda giltiga Base64URL-strängar till Uint8Array', () => {
      expect(urlBase64ToUint8Array('SGVsbG8')).toEqual(new Uint8Array([72, 101, 108, 108, 111]));
      expect(urlBase64ToUint8Array('-_-_')).toEqual(new Uint8Array([251, 255, 191]));
      expect(urlBase64ToUint8Array('AQ')).toEqual(new Uint8Array([1]));
    });
    it('ska kasta fel vid ogiltig indata', () => {
      expect(() => urlBase64ToUint8Array('')).toThrow();
      expect(() => urlBase64ToUint8Array('   ')).toThrow();
      expect(() => urlBase64ToUint8Array('A')).toThrow();
      expect(() => urlBase64ToUint8Array('!!!')).toThrow();
    });
  });

  describe('2. Zon 1-kontrakt och schema-validering', () => {
    const validKeys = { p256dh: 'BN123456789012345678901234567890123456789012', auth: '1234567890123456' };
    it('ska acceptera giltig anonym prenumeration med standardvärden', () => {
      const now = Date.now();
      const input = {
        endpoint: 'https://updates.push.browser.example.com/sub/123',
        keys: validKeys,
        createdAtMs: now,
        expiresAtMs: now + 5_184_000_000,
        selectedAreas: ['Kortedala Norra' as const, 'Hisingen' as const],
      };
      const store = createInMemoryPushSubscriptionStore();
      const service = createVapidPushRelayService({ store });
      const sub = service.registerSubscription(input);
      expect(sub.includeCitywidePhoneMeetings).toBe(true);
      expect(sub.watchedInviteIds).toEqual([]);
      expect(sub.reminderOptIn).toEqual({ enabled: false, intervalMinutes: 15 });
    });
    it('ska avvisa http-endpoints, ogiltiga intervall och personuppgifter', () => {
      const now = Date.now();
      const store = createInMemoryPushSubscriptionStore();
      const service = createVapidPushRelayService({ store });
      expect(() => service.registerSubscription({
        endpoint: 'http://insecure.example.com/push',
        keys: validKeys,
        createdAtMs: now,
        expiresAtMs: now + 86400,
      })).toThrow();
      const personInput = {
        endpoint: 'https://secure.push.com/1',
        keys: validKeys,
        createdAtMs: now,
        expiresAtMs: now + 86400,
        name: 'Anna Andersson',
      };
      // @ts-expect-error testing runtime schema rejection of personal data
      expect(() => service.registerSubscription(personInput)).toThrow();
    });
  });

  describe('3. Matchning och separat påminnelsekontroll', () => {
    it('ska matcha prenumeranter baserat på område, telefonträffar och bevakade kort', () => {
      const now = Date.now();
      const store = createInMemoryPushSubscriptionStore();
      const handledEvents: Array<{ event: string; payload: unknown }> = [];
      const eventBus = { emit: (event: string, payload: unknown) => { handledEvents.push({ event, payload }); } };
      const service = createVapidPushRelayService({ store, eventBus });
      const sub = service.registerSubscription({
        endpoint: 'https://fcm.googleapis.com/fcm/send/sub1',
        keys: { p256dh: 'B'.repeat(64), auth: 'A'.repeat(16) },
        createdAtMs: now,
        expiresAtMs: now + 86400000,
        selectedAreas: ['Kortedala Norra' as const],
        includeCitywidePhoneMeetings: true,
      });
      const invite1 = {
        id: 'inv-phone', area: 'Hisingen' as const, purpose: 'vara_en_van' as const,
        meetingMode: 'telefon_5_min' as const, greeting: 'Vill du ta en telefonfika?',
        startsAtMs: now + 3600000, expiresAtMs: now + 7200000,
      };
      expect(service.matchSubscribersForInvite(invite1, 'ny_inbjudan').some(s => s.id === sub.id)).toBe(true);
      const invite2 = {
        id: 'inv-place', area: 'Hisingen' as const, purpose: 'vara_en_van' as const,
        meetingMode: 'pa_plats' as const, greeting: 'Möte på plats i kyrkan',
        startsAtMs: now + 3600000, expiresAtMs: now + 7200000,
      };
      expect(service.matchSubscribersForInvite(invite2, 'ny_inbjudan').some(s => s.id === sub.id)).toBe(false);
      service.updateSubscriptionPreferences(sub.id, { watchedInviteIds: ['inv-place'] });
      expect(service.matchSubscribersForInvite(invite2, 'tid_eller_plats_andrad').some(s => s.id === sub.id)).toBe(true);
    });
    it('ska kunna ändra påminnelsepreferenser separat utan att radera prenumerationen', () => {
      const now = Date.now();
      const store = createInMemoryPushSubscriptionStore();
      const service = createVapidPushRelayService({ store });
      const sub = service.registerSubscription({
        endpoint: 'https://updates.push.example.com/s2',
        keys: { p256dh: 'C'.repeat(64), auth: 'D'.repeat(16) },
        createdAtMs: now, expiresAtMs: now + 86400000,
      });
      service.updateSubscriptionPreferences(sub.id, { reminderOptIn: { enabled: true, intervalMinutes: 30 } });
      const updated = store.getAllSubscriptions().find(s => s.id === sub.id);
      expect(updated?.reminderOptIn).toEqual({ enabled: true, intervalMinutes: 30 });
    });
  });

  describe('4. Väckarklocke-/snooze-flöde och anonyma läskvitton', () => {
    it('ska generera unika taggar och actions för påminnelser samt hantera läskvitton', () => {
      const now = Date.now();
      const store = createInMemoryPushSubscriptionStore();
      const service = createVapidPushRelayService({ store });
      const sub = service.registerSubscription({
        endpoint: 'https://updates.push.example.com/s3',
        keys: { p256dh: 'E'.repeat(64), auth: 'F'.repeat(16) },
        createdAtMs: now, expiresAtMs: now + 86400000,
      });
      service.updateSubscriptionPreferences(sub.id, { reminderOptIn: { enabled: true, intervalMinutes: 15 } });
      const payload = buildPushNotificationPayload({
        notificationId: 'notif-1', inviteId: 'inv-1', reason: 'ny_inbjudan',
        tag: 'notif-1', title: 'Ny inbjudan', body: 'Välkommen!', reminderAttempt: 1,
      });
      expect(payload.tag).toBe('notif-1-r1');
      expect(payload.requiresFreshAlert).toBe(true);
      expect(payload.actions).toBeDefined();
      expect(service.findDueReminders(now).length).toBeGreaterThan(0);
      service.recordReadReceipt({
        notificationId: 'notif-1', inviteId: 'inv-1', subscriptionId: sub.id,
        acknowledgedAtMs: now, expiresAtMs: now + 86400000,
      });
      expect(service.findDueReminders(now).length).toBe(0);
    });
  });

  describe('5. Fysisk självradering och HTTPS-validerad Firebase REST-port', () => {
    it('ska fysiskt radera utgångna prenumerationer och tillhörande läskvitton', () => {
      const now = Date.now();
      const store = createInMemoryPushSubscriptionStore();
      const handledEvents: Array<{ event: string; payload: unknown }> = [];
      const eventBus = { emit: (event: string, payload: unknown) => { handledEvents.push({ event, payload }); } };
      const service = createVapidPushRelayService({ store, eventBus });
      const sub = service.registerSubscription({
        endpoint: 'https://updates.push.example.com/s4',
        keys: { p256dh: 'G'.repeat(64), auth: 'H'.repeat(16) },
        createdAtMs: now - 70000000, expiresAtMs: now - 1000,
      });
      service.recordReadReceipt({
        notificationId: 'rec-1', inviteId: 'inv-old', subscriptionId: sub.id,
        acknowledgedAtMs: now - 70000000, expiresAtMs: now - 1000,
      });
      service.purgeExpiredPushState(now);
      expect(store.getAllSubscriptions().length).toBe(0);
      expect(store.getAllReceipts().length).toBe(0);
      expect(handledEvents.some(e => e.event === 'motesbryggan.push.purged')).toBe(true);
    });
    it('ska avvisa osäker databas-URL i Firebase REST store', () => {
      expect(() => createFirebaseRestPushSubscriptionStore({
        databaseUrl: 'http://insecure.firebaseio.com',
      })).toThrow();
    });
  });

  describe('6. Kontroll av typkonstanter och export', () => {
    it('ska ha rätt typ och struktur för Göteborgsområden', () => {
      expect(GoteborgAreaSchema.options).toContain('Kortedala Norra');
      expect(GoteborgAreaSchema.options).toContain('Hisingen');
    });
  });
});
