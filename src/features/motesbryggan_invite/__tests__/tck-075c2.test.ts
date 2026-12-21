import { describe, it, expect } from 'vitest';
import {
  createInMemoryPushSubscriptionStore,
  createVapidPushRelayService,
  createInviteCard,
  InviteEventEmitter,
  AnonymousPushSubscriptionInput,
} from '..';

describe('TCK-075C2: Anonymous audienceFilter and push relay dynamics', () => {
  const baseNowMs = 1_766_150_000_000;

  class SimpleEventBus implements InviteEventEmitter {
    public events: Array<{ event: string; payload: unknown }> = [];

    emit(event: string, payload: unknown): void {
      this.events.push({ event, payload });
    }

    getLastEvent() {
      return this.events[this.events.length - 1];
    }
  }

  it('verifies hermetic push relay dynamics with anonymous audience filters and watched invite precedence', async () => {
    const store = createInMemoryPushSubscriptionStore();
    const eventBus = new SimpleEventBus();
    const relay = createVapidPushRelayService({ store, eventBus });

    const createSubInput = (overrides?: Partial<AnonymousPushSubscriptionInput>): AnonymousPushSubscriptionInput => {
      return {
        endpoint: 'https://push.example.com/sub/123',
        keys: {
          p256dh: 'BNy1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
          auth: 'authSecret123',
        },
        selectedAreas: ['Hisingen'],
        includeCitywidePhoneMeetings: true,
        audienceFilter: 'alla',
        watchedInviteIds: [],
        reminderOptIn: { enabled: false, intervalMinutes: 15 },
        ...overrides,
      };
    };

    // Requirement 1: registerSubscription with audienceFilter: 'kvinnor' and omitted audienceFilter
    const subDefault = await relay.registerSubscription(createSubInput({ audienceFilter: undefined }), baseNowMs);
    expect(subDefault.audienceFilter).toBe('alla');

    const subKvinnorInput = createSubInput({
      id: 'sub-kvinnor',
      audienceFilter: 'kvinnor',
    });
    const subKvinnor = await relay.registerSubscription(subKvinnorInput, baseNowMs);
    expect(subKvinnor.audienceFilter).toBe('kvinnor');

    // Verify emitted event does not contain keys
    const lastEvent = eventBus.getLastEvent();
    expect(lastEvent?.event).toBe('motesbryggan.push.subscribed');
    const payload = lastEvent?.payload as any;
    expect(payload).toHaveProperty('id', 'sub-kvinnor');
    expect(payload).not.toHaveProperty('keys');

    // Requirement 2: matchSubscribersForInvite for 3 subscribers in Hisingen with alla, kvinnor, man
    const subAlla = await relay.registerSubscription(createSubInput({ id: 'sub-alla', audienceFilter: 'alla', selectedAreas: ['Hisingen'] }), baseNowMs);
    const subMan = await relay.registerSubscription(createSubInput({ id: 'sub-man', audienceFilter: 'man', selectedAreas: ['Hisingen'] }), baseNowMs);

    const inviteAlla = createInviteCard({
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      audience: 'alla',
      area: 'Hisingen',
      greeting: 'Hej!',
      startsAtMs: baseNowMs + 3_600_000,
      hostLabel: 'Värd Alla',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const inviteKvinnorOrCouple = createInviteCard({
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      audience: 'kvinnor_eller_par',
      area: 'Hisingen',
      greeting: 'Hej!',
      startsAtMs: baseNowMs + 3_600_000,
      hostLabel: 'Värd Kvinnor',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const inviteManOrCouple = createInviteCard({
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      audience: 'man_eller_par',
      area: 'Hisingen',
      greeting: 'Hej!',
      startsAtMs: baseNowMs + 3_600_000,
      hostLabel: 'Värd Man',
      hostPhone: '01234567',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const matchesAllaCard = await relay.matchSubscribersForInvite(inviteAlla, 'ny_inbjudan', baseNowMs);
    const matchIdsAlla = matchesAllaCard.map((m) => m.id);
    expect(matchIdsAlla).toContain('sub-alla');
    expect(matchIdsAlla).toContain('sub-kvinnor');
    expect(matchIdsAlla).toContain('sub-man');

    const matchesKvinnorCard = await relay.matchSubscribersForInvite(inviteKvinnorOrCouple, 'ny_inbjudan', baseNowMs);
    const matchIdsKvinnor = matchesKvinnorCard.map((m) => m.id);
    expect(matchIdsKvinnor).toContain('sub-alla');
    expect(matchIdsKvinnor).toContain('sub-kvinnor');
    expect(matchIdsKvinnor).not.toContain('sub-man');

    const matchesManCard = await relay.matchSubscribersForInvite(inviteManOrCouple, 'ny_inbjudan', baseNowMs);
    const matchIdsMan = matchesManCard.map((m) => m.id);
    expect(matchIdsMan).toContain('sub-alla');
    expect(matchIdsMan).toContain('sub-man');
    expect(matchIdsMan).not.toContain('sub-kvinnor');

    // Requirement 3: watchedInviteIds precedence over audienceFilter and selectedAreas
    const watchedInvite = createInviteCard({
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      audience: 'kvinnor_eller_par',
      area: 'Kortedala Norra',
      greeting: 'Hej!',
      startsAtMs: baseNowMs + 3_600_000,
      hostLabel: 'Värd Bevakat',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true,
      id: 'watched-invite-123',
    });

    const watcherSub = await relay.registerSubscription(createSubInput({
      id: 'sub-watcher',
      selectedAreas: ['Hisingen'],
      audienceFilter: 'man',
      watchedInviteIds: ['watched-invite-123'],
    }), baseNowMs);

    const matchesWatchedNow = await relay.matchSubscribersForInvite(watchedInvite, 'tid_eller_plats_andrad', baseNowMs);
    expect(matchesWatchedNow.map((m) => m.id)).toContain('sub-watcher');

    const matchesWatchedSallskap = await relay.matchSubscribersForInvite(watchedInvite, 'sallskap_hittat', baseNowMs);
    expect(matchesWatchedSallskap.map((m) => m.id)).toContain('sub-watcher');

    const expiryCheckTime = watcherSub.expiresAtMs + 1000;
    const matchesWatchedExpired = await relay.matchSubscribersForInvite(watchedInvite, 'tid_eller_plats_andrad', expiryCheckTime);
    expect(matchesWatchedExpired.map((m) => m.id)).not.toContain('sub-watcher');

    // Requirement 4: updateSubscriptionPreferences changes audienceFilter and affects matching
    const prefSub = await relay.registerSubscription(createSubInput({
      id: 'sub-pref-test',
      audienceFilter: 'alla',
      selectedAreas: ['Hisingen'],
    }), baseNowMs);

    await relay.updateSubscriptionPreferences(prefSub.id, { audienceFilter: 'kvinnor' }, baseNowMs + 1000);

    const matchesManAfterUpdate = await relay.matchSubscribersForInvite(inviteManOrCouple, 'ny_inbjudan', baseNowMs + 1000);
    expect(matchesManAfterUpdate.map((m) => m.id)).not.toContain('sub-pref-test');
  });
});
