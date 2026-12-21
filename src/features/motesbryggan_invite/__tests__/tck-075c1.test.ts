import { describe, it, expect } from 'vitest';
import {
  INVITE_AUDIENCES,
  AUDIENCE_FILTERS,
  INVITE_AUDIENCE_LABELS,
  AUDIENCE_FILTER_LABELS,
  GOTEBORG_AREAS,
  createInviteCard,
  AreaFilterPreferenceSchema,
} from '../contracts/inviteSchema';
import {
  AnonymousPushSubscriptionInputSchema,
  AnonymousPushSubscriptionSchema,
  PushPreferencePatchSchema,
} from '../contracts/vapidPushSchema';

describe('TCK-075C1 - Audience and Audience Filter Contract Tests', () => {
  it('1. Verifies exact audience exports, audience filter exports, and labels', () => {
    expect(INVITE_AUDIENCES).toEqual(['alla', 'kvinnor_eller_par', 'man_eller_par']);
    expect(AUDIENCE_FILTERS).toEqual(['alla', 'kvinnor', 'man']);
    expect(INVITE_AUDIENCE_LABELS.kvinnor_eller_par).toBe('Syster (18+) eller gift par');
    expect(AUDIENCE_FILTER_LABELS.man).toBe('Bröder / män & alla');
  });

  it('2. Verifies createInviteCard audience handling, omissions, rejections, and area immutability', () => {
    const validBase = {
      purpose: 'vara_en_van' as const,
      area: 'Hisingen' as const,
      greeting: 'Hej! Vill du fika?',
      startsAtMs: Date.now() + 3600_000,
      expiresAtMs: Date.now() + 7200_000,
      hostLabel: 'Systrar i grupp 1',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true as const,
    };

    // Valid audience
    const eventEmitted: { id?: string; area?: string; audience?: string } = {};
    const mockEventBus = {
      emit: (event: string, payload: unknown) => {
        if (event === 'motesbryggan.invite.created') {
          Object.assign(eventEmitted, payload);
        }
      },
    };

    const card = createInviteCard(
      {
        ...validBase,
        audience: 'kvinnor_eller_par',
      },
      { eventBus: mockEventBus }
    );

    expect(card.audience).toBe('kvinnor_eller_par');
    expect(eventEmitted.audience).toBe('kvinnor_eller_par');

    // Omission creates default 'alla'
    const cardOmitted = createInviteCard(validBase);
    expect(cardOmitted.audience).toBe('alla');

    // Rejection of invalid value
    expect(() => {
      createInviteCard({
        ...validBase,
        // @ts-expect-error testing runtime validation
        audience: 'ungdom',
      });
    }).toThrow();

    // GOTEBORG_AREAS integrity
    expect(GOTEBORG_AREAS).toHaveLength(13);
    expect(GOTEBORG_AREAS).toContain('Landvetter & Härryda');
    expect(GOTEBORG_AREAS).not.toContain('Göteborg / Centrum');
  });

  it('3. Verifies AreaFilterPreferenceSchema audienceFilter default and acceptance', () => {
    const validPreference = {
      selectedAreas: ['Hisingen' as const],
    };

    const withFilter = AreaFilterPreferenceSchema.parse({
      ...validPreference,
      audienceFilter: 'man',
    });
    expect(withFilter.audienceFilter).toBe('man');

    const withoutFilter = AreaFilterPreferenceSchema.parse(validPreference);
    expect(withoutFilter.audienceFilter).toBe('alla');
  });

  it('4. Verifies AnonymousPushSubscription schemas audienceFilter and rejection of personal fields/unknown values', () => {
    const validKeys = { p256dh: '12345678901234567890123456789012345678901234', auth: '1234567890123456' };

    // Input schema
    const rawInput = {
      endpoint: 'https://push.example.com',
      keys: validKeys,
      audienceFilter: 'kvinnor',
    };
    const parsedInput = AnonymousPushSubscriptionInputSchema.parse(rawInput);
    expect(parsedInput.audienceFilter).toBe('kvinnor');

    const ommittedInput = AnonymousPushSubscriptionInputSchema.parse({
      endpoint: 'https://push.example.com',
      keys: validKeys,
    });
    expect(ommittedInput.audienceFilter).toBe('alla');

    // Subscription schema
    const rawSub = {
      id: 'sub-123',
      endpoint: 'https://push.example.com',
      keys: validKeys,
      createdAtMs: Date.now() - 3600_000,
      expiresAtMs: Date.now() + 3600_000,
      reminderOptIn: { enabled: false },
      audienceFilter: 'kvinnor',
    };
    const parsedSub = AnonymousPushSubscriptionSchema.parse(rawSub);
    expect(parsedSub.audienceFilter).toBe('kvinnor');

    // Patch schema
    const patch = PushPreferencePatchSchema.parse({
      audienceFilter: 'kvinnor',
    });
    expect(patch.audienceFilter).toBe('kvinnor');

    const emptyPatch = PushPreferencePatchSchema.parse({});
    expect(emptyPatch.audienceFilter).toBeUndefined();

    // Rejection of unknown filter value
    expect(() => {
      PushPreferencePatchSchema.parse({ audienceFilter: 'barn' });
    }).toThrow();

    // Rejection of personal field
    expect(() => {
      // @ts-expect-error testing runtime rejection
      AnonymousPushSubscriptionInputSchema.parse({
        endpoint: 'https://push.example.com',
        keys: validKeys,
        name: 'Kalle',
      });
    }).toThrow();
  });
});
