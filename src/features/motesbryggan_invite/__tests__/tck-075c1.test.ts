import { describe, it, expect } from 'vitest';
import {
  INVITE_AUDIENCES,
  AUDIENCE_FILTERS,
  INVITE_AUDIENCE_LABELS,
  AUDIENCE_FILTER_LABELS,
  InviteAudienceSchema,
  AudienceFilterSchema,
  InviteCardCreateInputSchema,
  AreaFilterPreferenceSchema,
  createInviteCard,
  InviteEventEmitter,
} from '../contracts/inviteSchema';
import {
  AnonymousPushSubscriptionInputSchema,
  AnonymousPushSubscriptionSchema,
  PushPreferencePatchSchema,
} from '../contracts/vapidPushSchema';

describe('TCK-075C1 - Handboksanpassat sällskapskrav och anonymt filter', () => {
  it('1. validerar konstanter och etiketter i inviteSchema', () => {
    expect(INVITE_AUDIENCES).toEqual(['alla', 'kvinnor_eller_par', 'man_eller_par']);
    expect(AUDIENCE_FILTERS).toEqual(['alla', 'kvinnor', 'man']);
    expect(INVITE_AUDIENCE_LABELS.kvinnor_eller_par).toBe('Syster (18+) eller gift par');
    expect(AUDIENCE_FILTER_LABELS.man).toBe('Bröder / män & alla');
    expect(InviteAudienceSchema.parse('kvinnor_eller_par')).toBe('kvinnor_eller_par');
    expect(AudienceFilterSchema.parse('man')).toBe('man');
  });

  it('2. validerar createInviteCard med och utan audience samt ogiltigt värde', () => {
    const minInput = {
      purpose: 'vara_en_van' as const,
      area: 'Göteborg / Centrum' as any,
      greeting: 'Hej på er',
      startsAtMs: Date.now() + 3600000,
      hostLabel: 'Värdnamn',
      hostPhone: '0701234567',
      consentNoThirdPartyOrStreetAddress: true as const,
    };

    // A: med audience: 'kvinnor_eller_par'
    const emittedEvents: Array<{ event: string; payload: any }> = [];
    const mockBus: InviteEventEmitter = {
      emit: (event, payload) => emittedEvents.push({ event, payload }),
    };

    const card1 = createInviteCard({ ...minInput, audience: 'kvinnor_eller_par' }, { eventBus: mockBus });
    expect(card1.audience).toBe('kvinnor_eller_par');
    expect(emittedEvents.length).toBe(1);
    expect(emittedEvents[0].payload).toHaveProperty('audience', 'kvinnor_eller_par');

    // B: när audience utelämnas blir default 'alla'
    const card2 = createInviteCard(minInput);
    expect(card2.audience).toBe('alla');

    // C: ogiltigt värde avvisas
    expect(() => {
      InviteCardCreateInputSchema.parse({
        ...minInput,
        audience: 'ungdom',
      });
    }).toThrow();
  });

  it('3. validerar AreaFilterPreferenceSchema', () => {
    const validWithFilter = AreaFilterPreferenceSchema.parse({
      selectedAreas: [],
      audienceFilter: 'man',
    });
    expect(validWithFilter.audienceFilter).toBe('man');

    const validDefault = AreaFilterPreferenceSchema.parse({
      selectedAreas: [],
    });
    expect(validDefault.audienceFilter).toBe('alla');
  });

  it('4. validerar vapidPushSchema kontraktsdeltan', () => {
    const mockKey = { p256dh: 'BN123456789012345678901234567890123456789012345678901234567890123456789', auth: 'authauthauth' };
    const baseSubInput = {
      endpoint: 'https://push.example.com',
      keys: mockKey,
    };

    const inputRes = AnonymousPushSubscriptionInputSchema.parse({
      ...baseSubInput,
      audienceFilter: 'kvinnor',
    });
    expect(inputRes.audienceFilter).toBe('kvinnor');

    const inputDefault = AnonymousPushSubscriptionInputSchema.parse(baseSubInput);
    expect(inputDefault.audienceFilter).toBe('alla');

    const subRes = AnonymousPushSubscriptionSchema.parse({
      id: 'sub-1',
      endpoint: 'https://push.example.com',
      keys: mockKey,
      reminderOptIn: { enabled: false, intervalMinutes: 15 },
      createdAtMs: Date.now(),
      expiresAtMs: Date.now() + 10000,
      audienceFilter: 'kvinnor',
    });
    expect(subRes.audienceFilter).toBe('kvinnor');

    expect(() => {
      AnonymousPushSubscriptionInputSchema.parse({
        ...baseSubInput,
        audienceFilter: 'barn',
      });
    }).toThrow();

    expect(() => {
      AnonymousPushSubscriptionInputSchema.parse({
        ...baseSubInput,
        name: 'Olga',
      });
    }).toThrow();

    const patchRes = PushPreferencePatchSchema.parse({
      audienceFilter: 'kvinnor',
    });
    expect(patchRes.audienceFilter).toBe('kvinnor');

    const patchEmpty = PushPreferencePatchSchema.parse({});
    expect(patchEmpty.audienceFilter).toBeUndefined();
  });
});
