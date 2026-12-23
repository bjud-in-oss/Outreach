import {
  AreaFilterPreference,
  AreaFilterPreferenceSchema,
  HostUnlockSession,
  HostUnlockSessionSchema,
  IcsDownloadPayload,
  createFirebaseRestInviteRelayStore,
  createInMemoryInviteRelayStore,
  createInMemoryOtpAuthenticator,
  createInviteCard,
  createInviteRelayService,
  isHostUnlockSessionValid,
  resolveHostSessionPersistence,
} from './features/motesbryggan_invite';

export interface MotesbrygganRoute {
  view: 'board' | 'invite' | 'host';
  inviteId: string | null;
}

export function parseMotesbrygganHash(hash?: string): MotesbrygganRoute {
  const h = (hash ?? window.location.hash).trim();
  if (!h || h === '#' || h === '#board') {
    return { view: 'board', inviteId: null };
  }
  if (h === '#host') {
    return { view: 'host', inviteId: null };
  }
  if (h.startsWith('#invite/')) {
    const id = h.substring('#invite/'.length);
    return { view: 'invite', inviteId: id };
  }
  return { view: 'board', inviteId: null };
}

export function loadAreaFilterPreference(): AreaFilterPreference {
  const fallback = AreaFilterPreferenceSchema.parse({ selectedAreas: [] });
  try {
    const raw = localStorage.getItem('motesbryggan_area_preference');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const safe = AreaFilterPreferenceSchema.safeParse(parsed);
    if (!safe.success) return fallback;
    return safe.data;
  } catch (err) {
    console.warn('Error loading area filter preference:', err);
    return fallback;
  }
}

export function saveAreaFilterPreference(pref: AreaFilterPreference): void {
  try {
    const validated = AreaFilterPreferenceSchema.parse(pref);
    localStorage.setItem('motesbryggan_area_preference', JSON.stringify(validated));
  } catch (err) {
    console.warn('Error saving area filter preference:', err);
  }
}

export function loadStoredHostSession(nowMs: number): { session: HostUnlockSession | null; sharedDevice: boolean } {
  try {
    const sessionStr = sessionStorage.getItem('motesbryggan_host_session');
    if (sessionStr) {
      const parsed = JSON.parse(sessionStr);
      const safe = HostUnlockSessionSchema.safeParse(parsed);
      if (safe.success && isHostUnlockSessionValid(safe.data, nowMs)) {
        return { session: safe.data, sharedDevice: true };
      }
    }
  } catch (err) {
    console.warn('Error checking sessionStorage host session:', err);
  }

  try {
    const sessionStr = localStorage.getItem('motesbryggan_host_session');
    if (sessionStr) {
      const parsed = JSON.parse(sessionStr);
      const safe = HostUnlockSessionSchema.safeParse(parsed);
      if (safe.success && isHostUnlockSessionValid(safe.data, nowMs)) {
        return { session: safe.data, sharedDevice: false };
      }
    }
  } catch (err) {
    console.warn('Error checking localStorage host session:', err);
  }

  return { session: null, sharedDevice: false };
}

export function saveStoredHostSession(session: HostUnlockSession | null, nowMs: number, sharedDevice: boolean): void {
  const persistence = resolveHostSessionPersistence(session, nowMs, sharedDevice);
  if (persistence.shouldPersistLocally && session) {
    localStorage.setItem('motesbryggan_host_session', JSON.stringify(session));
    sessionStorage.removeItem('motesbryggan_host_session');
  } else if (persistence.isUnlocked && session) {
    sessionStorage.setItem('motesbryggan_host_session', JSON.stringify(session));
    localStorage.removeItem('motesbryggan_host_session');
  } else {
    localStorage.removeItem('motesbryggan_host_session');
    sessionStorage.removeItem('motesbryggan_host_session');
  }
}

export function canonizeSwedishPhone(phone: string): string {
  const cleaned = phone.replace(/[\s-]/g, '');
  if (/^0\d{9}$/.test(cleaned)) {
    return '+46' + cleaned.substring(1);
  }
  return cleaned;
}

export function createMotesbrygganRuntime(nowMs: number, onDemoOtp: (code: string) => void) {
  const envPhonesStr = import.meta.env.VITE_ALLOWED_MISSIONARY_PHONES;
  const allowedPhones = envPhonesStr
    ? envPhonesStr.split(',').map((p: string) => canonizeSwedishPhone(p.trim())).filter(Boolean)
    : ['+46701234567'];

  const seedCards = [
    createInviteCard({
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      audience: 'alla',
      area: 'Kortedala Norra',
      greeting: 'Hej! Vill gärna ta ett kort samtal och lära känna dig i området.',
      startsAtMs: nowMs + 3600_000,
      expiresAtMs: nowMs + 86400_000,
      hostLabel: 'Äldste Svensson',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true,
    }),
    createInviteCard({
      purpose: 'fa_naring_av_guds_ord',
      meetingMode: 'video',
      audience: 'kvinnor_eller_par',
      area: 'Hisingen',
      greeting: 'Välkommen på ett digitalt bibelsamtal över Google Meet.',
      startsAtMs: nowMs + 7200_000,
      expiresAtMs: nowMs + 86400_000,
      hostLabel: 'Syster Lindberg',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true,
    }),
    createInviteCard({
      purpose: 'hjalpa_andra',
      meetingMode: 'pa_plats',
      audience: 'man_eller_par',
      area: 'Angered & Hjällbo',
      greeting: 'Vi hjälper gärna till i trädgården eller med praktiska sysslor.',
      startsAtMs: nowMs + 10800_000,
      expiresAtMs: nowMs + 86400_000,
      hostLabel: 'Äldste Hansen',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true,
    }),
  ];

  const firebaseRelayUrl = import.meta.env.VITE_FIREBASE_RELAY_URL;
  const store = firebaseRelayUrl?.startsWith('https://')
    ? createFirebaseRestInviteRelayStore({ databaseUrl: firebaseRelayUrl })
    : createInMemoryInviteRelayStore(seedCards);

  const relayService = createInviteRelayService({ store, allowedPhones });
  const otpAuth = createInMemoryOtpAuthenticator({
    allowedPhones,
    sendSmsCode: (_p, code) => onDemoOtp(code),
  });

  return { relayService, otpAuth, allowedPhones };
}

export function triggerIcsDownload(payload: IcsDownloadPayload): void {
  const blob = new Blob([payload.content], { type: payload.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = payload.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function registerMotesbrygganSw(): void {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((e) => {
      console.warn('Failed to register service worker for Mötesbryggan:', e);
    });
  }
}
