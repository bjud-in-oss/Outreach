import { describe, it, expect } from 'vitest';
import { createVapidPushRelayService } from '../services/vapidPushRelay';
import { createInMemoryPushSubscriptionStore } from '../services/firebasePushStore';
import { createInviteCard } from '../contracts/inviteSchema';

describe('TCK-075B2 Asynkron VAPID Web Push-relätjänst', () => {
  it('skall hantera prenumerationslivscykel och separat påminnelsepreferens (Testfall 1)', async () => {
    const store = createInMemoryPushSubscriptionStore();
    const captured: Array<{ event: string; payload: unknown }> = [];
    const eventBus = { emit(e: string, p: unknown) { captured.push({ event: e, payload: p }); } };

    const service = createVapidPushRelayService({ store, eventBus });
    const now = 1_766_150_000_000;

    const sub = await service.registerSubscription(
      {
        endpoint: 'https://push.example.com/sub/1',
        keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
      },
      now
    );

    expect(sub.expiresAtMs).toBe(now + 5_184_000_000);
    expect(sub.reminderOptIn.enabled).toBe(false);

    const subEvents = captured.filter((c) => c.event === 'motesbryggan.push.subscribed');
    expect(subEvents.length).toBe(1);
    expect('keys' in (subEvents[0].payload as Record<string, unknown>)).toBe(false);

    const updated = await service.updateSubscriptionPreferences(
      sub.id,
      { reminderOptIn: { enabled: true, intervalMinutes: 15 } },
      now + 100_000
    );
    expect(updated.reminderOptIn.enabled).toBe(true);
    expect(updated.id).toBe(sub.id);

    const disabled = await service.updateSubscriptionPreferences(
      sub.id,
      { reminderOptIn: { enabled: false } },
      now + 200_000
    );
    expect(disabled.reminderOptIn.enabled).toBe(false);

    const storageSubs = await store.getAllSubscriptions();
    expect(Object.keys(storageSubs)).toContain(sub.id);
  });

  it('skall matcha prenumerationsmottagare deterministiskt efter syfte och orsak (Testfall 2)', async () => {
    const store = createInMemoryPushSubscriptionStore();
    const service = createVapidPushRelayService({ store });
    const now = 1_766_150_000_000;

    const phoneInv = createInviteCard({
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      area: 'Hisingen',
      greeting: 'Telefonmöte',
      startsAtMs: now + 3600_000,
      hostLabel: 'Vän',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const paPlatsInv = createInviteCard({
      purpose: 'vara_en_van',
      meetingMode: 'pa_plats',
      area: 'Hisingen',
      greeting: 'På plats',
      startsAtMs: now + 3600_000,
      hostLabel: 'Vän',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true,
    });

    await service.registerSubscription(
      {
        endpoint: 'https://push.example.com/sub/a',
        keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
        selectedAreas: ['Kortedala Norra'],
        includeCitywidePhoneMeetings: true,
      },
      now
    );

    const matchesPhone = await service.matchSubscribersForInvite(phoneInv, 'ny_inbjudan', now);
    expect(matchesPhone.length).toBe(1);

    const matchesPaPlats = await service.matchSubscribersForInvite(paPlatsInv, 'ny_inbjudan', now);
    expect(matchesPaPlats.length).toBe(0);

    const activeKortedala = createInviteCard({
      purpose: 'vara_en_van',
      meetingMode: 'pa_plats',
      area: 'Kortedala Norra',
      greeting: 'Kort i Kortedala',
      startsAtMs: now + 3600_000,
      hostLabel: 'Vän',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true,
    });

    await service.registerSubscription(
      {
        endpoint: 'https://push.example.com/sub/b',
        keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
        selectedAreas: ['Kortedala Norra'],
        watchedInviteIds: [activeKortedala.id],
      },
      now
    );

    const matchTid = await service.matchSubscribersForInvite(
      activeKortedala,
      'tid_eller_plats_andrad',
      now
    );
    expect(matchTid.length).toBe(1);
    expect(matchTid[0].selectedAreas).toContain('Kortedala Norra');

    const matchSallskap = await service.matchSubscribersForInvite(
      activeKortedala,
      'sallskap_hittat',
      now
    );
    expect(matchSallskap.length).toBe(1);
    expect(matchSallskap[0].selectedAreas).toContain('Kortedala Norra');
  });

  it('skall styra väckarklocka, snooze-interval och anonyma läskvitton korrekt (Testfall 3)', async () => {
    const store = createInMemoryPushSubscriptionStore();
    const service = createVapidPushRelayService({ store });
    const now = 1_766_150_000_000;

    const subRem = await service.registerSubscription(
      {
        endpoint: 'https://push.example.com/sub/rem',
        keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
        reminderOptIn: { enabled: true, intervalMinutes: 15 },
        watchedInviteIds: ['inv-1'],
      },
      now
    );

    const inviteRem = createInviteCard({
      id: 'inv-1',
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      area: 'Hisingen',
      greeting: 'Påminnelse-inbjudan',
      startsAtMs: now - 3600_000,
      expiresAtMs: now + 7200_000,
      hostLabel: 'Vän',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const dueEarly = await service.findDueReminders(inviteRem, 'notif-1', now, now + 840_000);
    expect(dueEarly.length).toBe(0);

    const dueOnTime = await service.findDueReminders(inviteRem, 'notif-1', now, now + 900_000);
    expect(dueOnTime.length).toBe(1);
    expect(dueOnTime[0].subscriptionId).toBe(subRem.id);
    expect(dueOnTime[0].attempt).toBe(1);
    expect(dueOnTime[0].payload.tag).toBe('notif-1-r1');
    expect(dueOnTime[0].payload.requiresFreshAlert).toBe(true);

    await service.recordReadReceipt({
      notificationId: 'notif-1',
      inviteId: 'inv-1',
      subscriptionId: subRem.id,
      acknowledgedAtMs: now + 910_000,
      expiresAtMs: inviteRem.expiresAtMs,
    });

    const dueAfterReceipt = await service.findDueReminders(inviteRem, 'notif-1', now, now + 900_000);
    expect(dueAfterReceipt.length).toBe(0);

    const dueAfterExpiry = await service.findDueReminders(inviteRem, 'notif-1', now, inviteRem.expiresAtMs + 1000);
    expect(dueAfterExpiry.length).toBe(0);
  });

  it('skall utföra fysisk självradering av utgångna tillstånd (Testfall 4)', async () => {
    const store = createInMemoryPushSubscriptionStore();
    const captured: Array<{ event: string; payload: unknown }> = [];
    const eventBus = { emit(e: string, p: unknown) { captured.push({ event: e, payload: p }); } };

    const service = createVapidPushRelayService({ store, eventBus });
    const now = 1_766_150_000_000;

    await service.registerSubscription(
      {
        id: 'sub-expired',
        endpoint: 'https://push.example.com/sub/exp',
        keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
        watchedInviteIds: ['kept-inv', 'removed-inv'],
      },
      now - 6_000_000_000
    );

    await service.registerSubscription(
      {
        id: 'sub-active',
        endpoint: 'https://push.example.com/sub/act',
        keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
        watchedInviteIds: ['kept-inv', 'removed-inv'],
      },
      now
    );

    await service.recordReadReceipt({
      notificationId: 'n1',
      inviteId: 'kept-inv',
      subscriptionId: 'sub-expired',
      acknowledgedAtMs: now - 5_999_000_000,
      expiresAtMs: now + 1000,
    });

    const purgeResult = await service.purgeExpiredPushState(now, ['kept-inv']);
    expect(purgeResult.purgedSubscriptionIds).toContain('sub-expired');
    expect(purgeResult.purgedReceiptKeys).toContain('n1__sub-expired');
    expect(purgeResult.cleanedWatchCount).toBe(1);

    const purgeEvents = captured.filter((c) => c.event === 'motesbryggan.push.purged');
    expect(purgeEvents.length).toBeGreaterThan(0);

    const subsAfterPurge = await store.getAllSubscriptions();
    expect('sub-expired' in subsAfterPurge).toBe(false);
    expect('sub-active' in subsAfterPurge).toBe(true);
    expect(subsAfterPurge['sub-active'].watchedInviteIds).toEqual(['kept-inv']);

    await service.unregisterSubscription('sub-active');
    const subsFinal = await store.getAllSubscriptions();
    expect('sub-active' in subsFinal).toBe(false);

    const receiptFinal = await store.getAllReceipts();
    expect(Object.keys(receiptFinal).length).toBe(0);
  });
});
