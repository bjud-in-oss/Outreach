import { describe, it, expect } from 'vitest';
import * as motes from '..';

describe('TCK-071: Mötesbryggan Invite Hermetic Specification', () => {
  it('should export exact constants, schemas, and types', () => {
    expect(motes.GOTEBORG_AREAS).toHaveLength(13);
    expect(motes.INVITE_PURPOSES).toEqual(['vara_en_van', 'fa_naring_av_guds_ord', 'hjalpa_andra']);
    expect(motes.MEETING_MODES).toEqual(['telefon_5_min', 'video', 'pa_plats']);
    expect(motes.SUPPORTED_LANGUAGES).toEqual(['sv', 'en', 'es', 'sw', 'vi']);
    expect(motes.DEFAULT_INVITE_TTL_MS).toBe(3_600_000);
    expect(motes.PUSH_WATCH_SMS_LINE).toBe('(Jag får notis i appen om tiden ändras.)');
    expect(motes.QUICK_REPLY_TEMPLATES_SV).toHaveLength(5);
  });

  it('should validate InviteCardSchema correctly and reject unknown fields/bad consent', () => {
    const validInput = {
      id: 'inv-123',
      purpose: 'vara_en_van' as const,
      meetingMode: 'telefon_5_min' as const,
      area: 'Kortedala Norra',
      greeting: 'Hej!',
      startsAtMs: 1734393600000,
      expiresAtMs: 1734397200000,
      hostLabel: 'Test',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true,
      status: 'aktiv' as const,
    };
    expect(motes.InviteCardSchema.strict().safeParse(validInput).success).toBe(true);

    const invalidInput = { ...validInput, participants: ['Anna'], streetAddress: 'Storgatan' };
    expect(motes.InviteCardSchema.strict().safeParse(invalidInput).success).toBe(false);

    const badConsent = { ...validInput, consentNoThirdPartyOrStreetAddress: false };
    expect(motes.InviteCardSchema.strict().safeParse(badConsent).success).toBe(false);
  });

  it('should validate AreaFilterPreference with defaults', () => {
    const pref = motes.AreaFilterPreferenceSchema.strict().parse({ selectedAreas: ['Hisingen'] });
    expect(pref.includeCitywidePhoneMeetings).toBe(true);
    expect(pref.language).toBe('sv');
    expect(pref.highContrast).toBe(false);
    expect(pref.watchedInviteIds).toEqual([]);
  });

  it('should compute expiresAt and throw on invalid timeframe', () => {
    const start = 1000000000000;
    expect(motes.computeInviteExpiresAt(start, start + 7200000)).toBe(start + 7200000);
    expect(motes.computeInviteExpiresAt(start)).toBe(start + motes.DEFAULT_INVITE_TTL_MS);
    expect(() => motes.computeInviteExpiresAt(start, start - 1000)).toThrow();
  });

  it('should create invite card and emit event without synthetic spies', () => {
    let emittedEvent: string | null = null;
    let emittedPayload: any = null;
    const mockEventBus = { emit: (e: string, p: any) => { emittedEvent = e; emittedPayload = p; } };

    const input = {
      id: 'inv-live-1',
      purpose: 'fa_naring_av_guds_ord' as const,
      area: 'Utby & Utbynäs',
      greeting: 'Bibelläsning',
      startsAtMs: 1734393600000,
      hostLabel: 'Äldste Björn',
      hostPhone: '+46709876543',
      consentNoThirdPartyOrStreetAddress: true as const,
    };

    const card = motes.createInviteCard(input, { eventBus: mockEventBus });
    expect(card.meetingMode).toBe('telefon_5_min');
    expect(emittedEvent).toBe('motesbryggan.invite.created');
    expect(emittedPayload?.id).toBe('inv-live-1');
  });

  it('should check if invite is expired correctly', () => {
    const now = 2000000000000;
    const active = {
      id: 'c1', purpose: 'hjalpa_andra' as const, meetingMode: 'pfel' as const,
      area: 'Tjörn & Stenungsund', greeting: 'Hjälp', startsAtMs: now - 3600000,
      expiresAtMs: now + 3600000, hostLabel: 'Karin', hostPhone: '+46701239988',
      consentNoThirdPartyOrStreetAddress: true as const, status: 'aktiv' as const,
    };
    expect(motes.isInviteExpired(active, now)).toBe(false);
    expect(motes.isInviteExpired({ ...active, id: 'c2', expiresAtMs: now - 1000 }, now)).toBe(true);
    expect(motes.isInviteExpired({ ...active, id: 'c3', status: 'sallskap_hittat' as const }, now)).toBe(true);
  });

  it('should purge expired/taken invites and emit purged event', () => {
    const now = 3000000000000;
    let purgedIds: string[] = [];
    const mockEventBus = { emit: (e: string, p: any) => { if (e === 'motesbryggan.invite.purged') purgedIds = p.purgedIds; } };

    const base = {
      purpose: 'vara_en_van' as const, meetingMode: 'telefon_5_min' as const, area: 'Angered & Hjällbo',
      greeting: 'Hej', startsAtMs: now - 1000, expiresAtMs: now + 3600000, hostLabel: 'Test',
      hostPhone: '+46700000000', consentNoThirdPartyOrStreetAddress: true as const, status: 'aktiv' as const,
    };

    const list = [
      { ...base, id: 'keep-1' },
      { ...base, id: 'purge-taking', status: 'sallskap_hittat' as const },
      { ...base, id: 'purge-time', expiresAtMs: now - 1000 },
    ];

    const remaining = motes.purgeExpiredInvites(list, now, mockEventBus);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('keep-1');
    expect(purgedIds).toEqual(['purge-taking', 'purge-time']);
  });

  it('should detect SMS platforms and normalize phone numbers', () => {
    expect(motes.detectSmsPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X)')).toBe('ios');
    expect(motes.detectSmsPlatform('Mozilla/5.0 (Linux; Android 13)')).toBe('android');
    expect(motes.normalizePhoneUriNumber('+46701234567')).toBe('+46701234567');
    expect(motes.normalizePhoneUriNumber('0701234567')).toBe('0701234567');
    expect(() => motes.normalizePhoneUriNumber('123')).toThrow();
  });

  it('should build SMS reply body and platform specific hrefs', () => {
    const invite = { id: 'test', purpose: 'vara_en_van' as const, area: 'Furulund / Partille Södra' };
    const bodyWithoutPush = motes.buildSmsReplyBody({ invite, replyText: 'Glad', pushWatchActive: false });
    expect(bodyWithoutPush).toContain('Glad');
    expect(bodyWithoutPush).not.toContain(motes.PUSH_WATCH_SMS_LINE);

    const bodyWithPush = motes.buildSmsReplyBody({ invite, replyText: 'Glad', pushWatchActive: true });
    expect(bodyWithPush).toContain(motes.PUSH_WATCH_SMS_LINE);

    expect(motes.buildSmsHref({ platform: 'ios', phone: '+46701234567', encodedBody: 'Hej' })).toBe('sms:+46701234567&body=Hej');
    expect(motes.buildSmsHref({ platform: 'android', phone: '+46701234567', encodedBody: 'Hej' })).toBe('sms:+46701234567?body=Hej');
    expect(motes.buildTelHref('+46701234567')).toBe('tel:+46701234567');
  });

  it('should generate RFC 5545 valid VCALENDAR string without attendee lines', () => {
    const validInvite = {
      id: 'ics-1', purpose: 'fa_naring_av_guds_ord' as const, meetingMode: 'pa_plats' as const,
      area: 'Kålltorp / Olskroken & Bagaregården', generalSpot: 'Trädet', greeting: 'Samtal',
      startsAtMs: 1734393600000, expiresAtMs: 1734397200000, hostLabel: 'Erik', hostPhone: '+46709998877',
      consentNoThirdPartyOrStreetAddress: true as const, status: 'aktiv' as const,
    };

    const ics = motes.buildInviteIcs(validInvite, 1000000000000);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Få näring av Guds ord');
    expect(ics).toContain('LOCATION:Kålltorp / Olskroken & Bagaregården\\, Trädet');
    expect(ics).not.toContain('ATTENDEE');
    expect(ics).toContain('\r\n');

    expect(() => motes.buildInviteIcs({ ...validInvite, expiresAtMs: 1000 }, 1000000000000)).toThrow();
  });
});
