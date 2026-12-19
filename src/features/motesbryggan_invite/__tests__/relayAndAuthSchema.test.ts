import { describe, it, expect } from 'vitest';
import {
  isAllowedMissionaryPhone,
  createInMemoryOtpAuthenticator,
  isHostUnlockSessionValid,
  HostUnlockSession,
} from '../contracts/relayAndAuthSchema';
import {
  createInMemoryInviteRelayStore,
  createFirebaseRestInviteRelayStore,
  createInviteRelayService,
} from '../services/firebaseInviteRelay';
import { InviteCardCreateInput } from '../contracts/inviteSchema';

describe('TCK-075A: 60-dagars SMS-upplåsning och tunn självraderande Firebase-relä', () => {
  const allowedPhones = ['+46701234567', '0707654321'];
  const nowMs = 1_700_000_000_000;

  it('verifierar grundläggande sessionshantering, OTP-utlösning och obehörighetsavslag', () => {
    // (1) exakt 60-dagars TTL 5_184_000_000 ms, engångsförbrukning av 6-siffrig kod och avslag för +46700000000 mot tillåtet +46701234567
    expect(isAllowedMissionaryPhone('+46701234567', allowedPhones)).toBe(true);
    expect(isAllowedMissionaryPhone('0707654321', allowedPhones)).toBe(true);
    expect(isAllowedMissionaryPhone('+46700000000', allowedPhones)).toBe(false);
    expect(isAllowedMissionaryPhone('ogiltigt', allowedPhones)).toBe(false);

    let sentPhone = '';
    let sentCode = '';
    const authenticator = createInMemoryOtpAuthenticator({
      allowedPhones,
      sendSmsCode: (p, c) => {
        sentPhone = p;
        sentCode = c;
      },
    });

    expect(() => authenticator.requestOtp('+46700000000', '123456', nowMs)).toThrow();
    expect(() => authenticator.requestOtp('+46701234567', 'badcode', nowMs)).toThrow();

    authenticator.requestOtp('+46701234567', '112233', nowMs);
    expect(sentPhone).toBe('+46701234567');
    expect(sentCode).toBe('112233');

    // Verify OTP consumption (one-time use)
    const session = authenticator.verifyOtp('+46701234567', '112233', 'sess-1', nowMs);
    expect(session.sessionId).toBe('sess-1');
    expect(session.expiresAtMs).toBe(nowMs + 5_184_000_000);

    expect(() => authenticator.verifyOtp('+46701234567', '112233', 'sess-2', nowMs)).toThrow();

    // Session validitetskontroll
    expect(isHostUnlockSessionValid(session, nowMs, '+46701234567')).toBe(true);
    expect(isHostUnlockSessionValid(session, nowMs + 5_184_000_001, '+46701234567')).toBe(false);
    expect(isHostUnlockSessionValid(session, nowMs, '+46709999999')).toBe(false);
  });

  it('verifierar relälagring, fysisk radering vid utgång och obehöriga uppdateringar', async () => {
    // (2) fysisk radering ur storen vid listActiveInvites 1 h (3_600_000 ms) efter startsAtMs = 1_766_150_400_000 (utgång 1_766_154_000_000) samt vid markCompanyFoundAndRemove och avslag när annan missionär försöker ändra kortet
    const events: { event: string; payload: unknown }[] = [];
    const eventBus = {
      emit: (event: string, payload: unknown) => {
        events.push({ event, payload });
      },
    };

    const store = createInMemoryInviteRelayStore();
    const service = createInviteRelayService({
      store,
      allowedPhones,
      eventBus,
    });

    const sessionStartMs = 1_766_150_000_000;
    const session: HostUnlockSession = {
      sessionId: 'valid-sess',
      hostPhone: '+46701234567',
      unlockedAtMs: sessionStartMs,
      expiresAtMs: sessionStartMs + 5_184_000_000,
    };

    const inviteInput: InviteCardCreateInput = {
      purpose: 'vara_en_van',
      area: 'Hisingen',
      greeting: 'Hej på dig!',
      startsAtMs: 1_766_150_400_000,
      hostLabel: 'Äldste Svensson',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true,
    };

    const published = await service.publishInvite(inviteInput, session, sessionStartMs);
    expect(published.id).toBeDefined();

    const publishedEvent = events.find((e) => e.event === 'motesbryggan.relay.published');
    expect(publishedEvent).toBeDefined();

    // Before expiration
    let active = await service.listActiveInvites(sessionStartMs + 3_600_000); // 1h later
    expect(active.length).toBe(1);

    // After expiration (startsAtMs + 4h = 1_766_164_400_000)
    const afterExpirationMs = 1_766_170_000_000;
    active = await service.listActiveInvites(afterExpirationMs);
    expect(active.length).toBe(0);

    const purgedEvent = events.find((e) => e.event === 'motesbryggan.relay.purged');
    expect(purgedEvent).toBeDefined();

    // Test markCompanyFoundAndRemove and authorization rejection
    const inviteForRemovalInput: InviteCardCreateInput = {
      purpose: 'hjalpa_andra',
      area: 'Angered & Hjällbo',
      greeting: 'Hjälp med flytt',
      startsAtMs: 1_766_200_000_000,
      hostLabel: 'Äldste Larsson',
      hostPhone: '+46707654321',
      consentNoThirdPartyOrStreetAddress: true,
    };

    const sessionLarsson: HostUnlockSession = {
      sessionId: 'larsson-sess',
      hostPhone: '+46707654321',
      unlockedAtMs: sessionStartMs,
      expiresAtMs: sessionStartMs + 5_184_000_000,
    };

    const cardToRem = await service.publishInvite(inviteForRemovalInput, sessionLarsson, sessionStartMs);

    // Unauthorized attempt by Svensson to update Larsson's card
    const updatePayload = {
      startsAtMs: cardToRem.startsAtMs,
      greeting: 'Uppdaterad hälsning',
    };
    await expect(
      service.updateInviteSchedule(cardToRem.id, updatePayload, session, sessionStartMs)
    ).rejects.toThrow();

    // Unauthorized attempt by Svensson to remove Larsson's card
    await expect(
      service.markCompanyFoundAndRemove(cardToRem.id, session, sessionStartMs)
    ).rejects.toThrow();

    // Authorized removal
    const removalResult = await service.markCompanyFoundAndRemove(cardToRem.id, sessionLarsson, sessionStartMs);
    expect(removalResult.removedId).toBe(cardToRem.id);

    const removeEvent = events.find((e) => e.event === 'motesbryggan.relay.removed');
    expect(removeEvent).toBeDefined();
  });

  it('verifierar att Firebase rest store avvisar osäkra URLer och hanterar fetch korrekt', async () => {
    // (3) att createFirebaseRestInviteRelayStore avvisar http://insecure.example.com och skickar PUT/GET/DELETE mot https://example-relay.firebaseio.com via injicerad minnes-fetch
    expect(() => {
      createFirebaseRestInviteRelayStore({
        databaseUrl: 'http://insecure.example.com',
      });
    }).toThrow();

    const loggedFetches: { url: string; options?: RequestInit }[] = [];
    const mockFetch = (url: string | Request | URL, options?: RequestInit): Promise<Response> => {
      loggedFetches.push({ url: url.toString(), options });
      if (options?.method === 'GET' || !options?.method) {
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    };

    const secureStore = createFirebaseRestInviteRelayStore({
      databaseUrl: 'https://example-relay.firebaseio.com',
      fetchFn: mockFetch as any,
      authToken: 'secret-token',
    });

    const all = await secureStore.getAll();
    expect(all).toEqual({});

    const dummyCard = {
      id: 'card-123',
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min' as const,
      area: 'Hisingen' as const,
      greeting: 'Hej',
      startsAtMs: 1_766_150_400_000,
      expiresAtMs: 1_766_154_000_000,
      hostLabel: 'Äldste',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true as const,
      status: 'aktiv' as const,
    };

    await secureStore.put(dummyCard);
    expect(loggedFetches.some((f) => f.url.includes('invites/card-123.json') && f.options?.method === 'PUT')).toBe(true);

    await secureStore.remove('card-123');
    expect(loggedFetches.some((f) => f.url.includes('invites/card-123.json') && f.options?.method === 'DELETE')).toBe(true);
  });
});
