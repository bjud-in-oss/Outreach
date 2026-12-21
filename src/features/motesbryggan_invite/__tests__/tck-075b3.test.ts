import { describe, it, expect } from 'vitest';
import { createVapidPushRelayService } from '../services/vapidPushRelay';
import { createInMemoryPushSubscriptionStore } from '../services/firebasePushStore';
import { createInviteCard } from '../contracts/inviteSchema';

describe('TCK-075B3 kontrakt och säkerhetspass', () => {
  interface CapturedEvent {
    event: string;
    payload: unknown;
  }

  it('skall omedelbart returnera tom påminnelselista när inbjudan är markerad sallskap_hittat trots framtida expiresAtMs', async () => {
    const store = createInMemoryPushSubscriptionStore();
    const events: CapturedEvent[] = [];
    const eventBus = {
      emit(event: string, payload: unknown) {
        events.push({ event, payload });
      }
    };
    const service = createVapidPushRelayService({ store, eventBus });
    const now = 1_766_150_000_000;

    await service.registerSubscription(
      {
        endpoint: 'https://push.example.com/sub/taken',
        keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
        reminderOptIn: { enabled: true, intervalMinutes: 15 },
        watchedInviteIds: ['taken-inv-01'],
      },
      now
    );

    const takenInvite = createInviteCard({
      id: 'taken-inv-01',
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      area: 'Hisingen',
      greeting: 'Hej!',
      startsAtMs: now - 3600_000,
      expiresAtMs: now + 3600_000,
      hostLabel: 'Vän',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true,
    });
    takenInvite.status = 'sallskap_hittat';

    // Körtidsankare: verifiera eventbus koppling
    eventBus.emit('motesbryggan.push.anchor', { ok: true });

    const dueReminders = await service.findDueReminders(
      takenInvite,
      'notif-taken',
      now,
      now + 900_000
    );

    expect(dueReminders).toEqual([]);
    expect(events.length).toBeGreaterThan(0);
  });

  it('skall avvisa och inte spara läskvitton där expiresAtMs är mindre än eller lika med acknowledgedAtMs', async () => {
    const store = createInMemoryPushSubscriptionStore();
    const service = createVapidPushRelayService({ store });

    await expect(
      service.recordReadReceipt({
        notificationId: 'notif-02',
        inviteId: 'inv-02',
        subscriptionId: 'sub-02',
        acknowledgedAtMs: 1_766_151_000_000,
        expiresAtMs: 1_766_150_000_000,
      })
    ).rejects.toThrowError();

    const receipts = await store.getAllReceipts();
    expect(Object.keys(receipts).length).toBe(0);
  });

  it('skall avvisa och inte spara prenumerationer där expiresAtMs är mindre än eller lika med createdAtMs', async () => {
    const store = createInMemoryPushSubscriptionStore();
    const service = createVapidPushRelayService({ store });

    await expect(
      service.registerSubscription(
        {
          endpoint: 'https://push.example.com/sub/invalid-dates',
          keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
          createdAtMs: 1_766_151_000_000,
          expiresAtMs: 1_766_150_000_000,
        }
      )
    ).rejects.toThrowError();

    const subs = await store.getAllSubscriptions();
    expect(Object.keys(subs).length).toBe(0);
  });
});
