import { describe, it, expect, beforeEach } from 'vitest';
import { createInMemoryPushSubscriptionStore } from '../services/firebasePushStore';
import { createVapidPushRelayService } from '../services/vapidPushRelay';
import { createInviteCard, InviteEventEmitter } from '../contracts/inviteSchema';
import { DEFAULT_PUSH_SUBSCRIPTION_TTL_MS } from '../contracts/vapidPushSchema';

interface EmittedEvent {
  event: string;
  payload: unknown;
}

describe('TCK-075C2: Anonymt audienceFilter i vapidPushRelay', () => {
  let store: ReturnType<typeof createInMemoryPushSubscriptionStore>;
  let emittedEvents: EmittedEvent[];
  let eventBus: InviteEventEmitter;
  let service: ReturnType<typeof createVapidPushRelayService>;

  beforeEach(() => {
    store = createInMemoryPushSubscriptionStore();
    emittedEvents = [];
    eventBus = {
      emit(event: string, payload: unknown) {
        emittedEvents.push({ event, payload });
      },
    };
    service = createVapidPushRelayService({ store, eventBus });
  });

  it('1. registerSubscription sparar audienceFilter och emitterar event utan keys', async () => {
    const customInput = {
      endpoint: 'https://push.example.com/sub/kvinna',
      keys: {
        p256dh: 'p256dhKey12345678901234567890',
        auth: 'authKey12345678',
      },
      selectedAreas: ['Hisingen'] as const,
      audienceFilter: 'kvinnor' as const,
    };

    const sub1 = await service.registerSubscription(customInput);
    expect(sub1.audienceFilter).toBe('kvinnor');

    const subs = await store.getAllSubscriptions();
    expect(subs[sub1.id]).toBeDefined();
    expect(subs[sub1.id]?.audienceFilter).toBe('kvinnor');

    const subEvent = emittedEvents.find((e) => e.event === 'motesbryggan.push.subscribed' && (e.payload as { id: string }).id === sub1.id);
    expect(subEvent).toBeDefined();
    expect(subEvent?.payload).toBeDefined();
    expect('keys' in (subEvent?.payload as object)).toBe(false);

    const defaultInput = {
      endpoint: 'https://push.example.com/sub/default',
      keys: {
        p256dh: 'p256dhKey12345678901234567890',
        auth: 'authKey12345678',
      },
      selectedAreas: ['Hisingen'] as const,
    };

    const sub2 = await service.registerSubscription(defaultInput);
    expect(sub2.audienceFilter).toBe('alla');
  });

  it('2. matchSubscribersForInvite filtrerar enligt facitmatris för ny_inbjudan', async () => {
    const subAlla = await service.registerSubscription({
      endpoint: 'https://push.example.com/sub/alla',
      keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
      selectedAreas: ['Hisingen'],
      audienceFilter: 'alla',
    });

    const subKvinnor = await service.registerSubscription({
      endpoint: 'https://push.example.com/sub/kvinnor',
      keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
      selectedAreas: ['Hisingen'],
      audienceFilter: 'kvinnor',
    });

    const subMan = await service.registerSubscription({
      endpoint: 'https://push.example.com/sub/man',
      keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
      selectedAreas: ['Hisingen'],
      audienceFilter: 'man',
    });

    const inviteAlla = createInviteCard({
      purpose: 'vara_en_van',
      audience: 'alla',
      area: 'Hisingen',
      greeting: 'Hej alla',
      startsAtMs: 5000,
      hostLabel: 'Värd',
      hostPhone: '0700000000',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const matchAlla = await service.matchSubscribersForInvite(inviteAlla, 'ny_inbjudan');
    const matchAllaIds = new Set(matchAlla.map((m) => m.id));
    expect(matchAllaIds.has(subAlla.id)).toBe(true);
    expect(matchAllaIds.has(subKvinnor.id)).toBe(true);
    expect(matchAllaIds.has(subMan.id)).toBe(true);
    expect(matchAlla.length).toBe(3);

    const inviteKvinnor = createInviteCard({
      purpose: 'vara_en_van',
      audience: 'kvinnor_eller_par',
      meetingMode: 'telefon_5_min',
      area: 'Hisingen',
      greeting: 'Hej systrar',
      startsAtMs: 5000,
      hostLabel: 'Värd',
      hostPhone: '0700000000',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const matchKvinnor = await service.matchSubscribersForInvite(inviteKvinnor, 'ny_inbjudan');
    const matchKvinnorIds = new Set(matchKvinnor.map((m) => m.id));
    expect(matchKvinnorIds.has(subAlla.id)).toBe(true);
    expect(matchKvinnorIds.has(subKvinnor.id)).toBe(true);
    expect(matchKvinnorIds.has(subMan.id)).toBe(false);
    expect(matchKvinnor.length).toBe(2);

    const inviteMan = createInviteCard({
      purpose: 'vara_en_van',
      audience: 'man_eller_par',
      meetingMode: 'telefon_5_min',
      area: 'Hisingen',
      greeting: 'Hej bröder',
      startsAtMs: 5000,
      hostLabel: 'Värd',
      hostPhone: '0700000000',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const matchMan = await service.matchSubscribersForInvite(inviteMan, 'ny_inbjudan');
    const matchManIds = new Set(matchMan.map((m) => m.id));
    expect(matchManIds.has(subAlla.id)).toBe(true);
    expect(matchManIds.has(subMan.id)).toBe(true);
    expect(matchManIds.has(subKvinnor.id)).toBe(false);
    expect(matchMan.length).toBe(2);
  });

  it('3. watchedInviteIds har företräde före audienceFilter för icke-utgångna prenumerationer', async () => {
    const inviteKvinnor = createInviteCard({
      purpose: 'vara_en_van',
      audience: 'kvinnor_eller_par',
      area: 'Hisingen',
      greeting: 'Hej',
      startsAtMs: 5000,
      hostLabel: 'Värd',
      hostPhone: '0700000000',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const activeWatcher = await service.registerSubscription({
      endpoint: 'https://push.example.com/sub/watched',
      keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
      selectedAreas: ['Hisingen'],
      audienceFilter: 'man',
      watchedInviteIds: [inviteKvinnor.id],
    });

    const matchTid = await service.matchSubscribersForInvite(inviteKvinnor, 'tid_eller_plats_andrad');
    expect(matchTid.some((m) => m.id === activeWatcher.id)).toBe(true);

    const matchSallskap = await service.matchSubscribersForInvite(inviteKvinnor, 'sallskap_hittat');
    expect(matchSallskap.some((m) => m.id === activeWatcher.id)).toBe(true);

    const nowExpired = 5000 + DEFAULT_PUSH_SUBSCRIPTION_TTL_MS + 1000;
    const matchExpired = await service.matchSubscribersForInvite(inviteKvinnor, 'tid_eller_plats_andrad', nowExpired);
    expect(matchExpired.some((m) => m.id === activeWatcher.id)).toBe(false);
  });

  it('4. updateSubscriptionPreferences uppdaterar audienceFilter och ändrar matchning', async () => {
    const sub = await service.registerSubscription({
      endpoint: 'https://push.example.com/sub/upd',
      keys: { p256dh: 'p256dhKey12345678901234567890', auth: 'authKey12345678' },
      selectedAreas: ['Hisingen'],
      audienceFilter: 'alla',
    });

    await service.updateSubscriptionPreferences(sub.id, { audienceFilter: 'kvinnor' });
    const updatedSub = await store.getAllSubscriptions();
    expect(updatedSub[sub.id]?.audienceFilter).toBe('kvinnor');

    const inviteMan = createInviteCard({
      purpose: 'vara_en_van',
      audience: 'man_eller_par',
      area: 'Hisingen',
      greeting: 'Hej bröder',
      startsAtMs: 5000,
      hostLabel: 'Värd',
      hostPhone: '0700000000',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const matches = await service.matchSubscribersForInvite(inviteMan, 'ny_inbjudan');
    expect(matches.some((m) => m.id === sub.id)).toBe(false);
  });
});
