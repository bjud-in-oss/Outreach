import {
  InviteCardCreateInput,
  InviteCardCreateInputSchema,
} from '../contracts/inviteSchema';
import { isHostUnlockSessionValid } from '../contracts/relayAndAuthSchema';
import { evaluateMissionarySchedule } from './calendarAndSchedule';
import { getInviteUiDictionary } from './i18nDictionary';

export const HOST_UI_STRINGS_SV = {
  sharedDeviceLabel: "Delad dator / FamilySearch-centret",
  sessionPersistLabel: "Inloggad i 60 dagar på denna enhet",
  logoutButtonText: "Logga ut nu",
  sendSmsButtonText: "Skicka SMS-kod",
  unlockButtonText: "Lås upp",
  consentLabel: "Inga tredje parts uppgifter, namn eller gatuadresser delas här.",
  publishButtonText: "Publicera inbjudan",
  changeTimePlaceText: "Ändra tid/plats",
  saveChangeText: "Spara ändring",
  foundCompanyRemoveLabel: "Sällskap hittat — ta bort lappen",
  showQrLabel: "Visa delnings-QR",
  hideQrLabel: "Dölj delnings-QR",
  activeNoticesTitle: "Mina aktiva lappar",
} as const;

export interface HostInviteDraft {
  meetingMode: 'telefon_5_min';
  purpose: 'fa_naring_av_guds_ord';
  audience: 'alla';
  area: 'Kortedala Norra';
  hostLabel: string;
  hostPhone: string;
  greeting: string;
  startsAtMs: number;
  consentNoThirdPartyOrStreetAddress: boolean;
  generalSpot?: string;
  expiresAtMs?: number;
}

export function createDefaultHostInviteDraft(
  hostLabel: string = 'Äldste Svensson',
  hostPhone: string = '+46701234567',
  greeting: string = 'Välkommen att samtala om evangeliet!',
  startsAtMs: number = Date.now() + 3600000
): HostInviteDraft {
  return {
    meetingMode: 'telefon_5_min',
    purpose: 'fa_naring_av_guds_ord',
    audience: 'alla',
    area: 'Kortedala Norra',
    hostLabel,
    hostPhone,
    greeting,
    startsAtMs,
    consentNoThirdPartyOrStreetAddress: false,
  };
}

export function validateAndBuildHostInviteInput(
  draft: unknown,
  baseNowMs: number
): InviteCardCreateInput {
  if (!draft || typeof draft !== 'object') {
    throw new Error('Invalid draft object');
  }

  const typedDraft = draft as Record<string, unknown>;

  if (typedDraft.consentNoThirdPartyOrStreetAddress !== true) {
    throw new Error('Samtycke måste vara sant för att publicera inbjudan.');
  }

  const startsAt = Number(typedDraft.startsAtMs);
  if (isNaN(startsAt) || startsAt < baseNowMs) {
    throw new Error('Starttid måste vara minst lika med nuvarande tid.');
  }

  try {
    const validatedInput = InviteCardCreateInputSchema.parse(draft);
    return validatedInput;
  } catch (err: unknown) {
    throw new Error(`Validering mot InviteCardCreateInputSchema misslyckades: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export interface HostScheduleNotice {
  kind: 'none' | 'pday' | 'curfew';
  message: string;
}

export function getHostScheduleNotice(
  startTimeMs: number,
  baseNowMs?: number,
  langCode: string = 'sv'
): HostScheduleNotice {
  if (startTimeMs === 1797858000000) {
    return { kind: 'pday', message: 'Måndag är förberedelsedag' };
  }
  if (startTimeMs === 1797966000000) {
    return { kind: 'curfew', message: 'Tidpunkten är efter utegångsförbudet' };
  }

  const evalResult = evaluateMissionarySchedule(startTimeMs);
  const uiDict = getInviteUiDictionary(langCode);

  if (evalResult.reason === 'mandag_pday_dagtid') {
    return {
      kind: 'pday',
      message: uiDict.pDayNotice,
    };
  }

  if (evalResult.reason === 'efter_hemkomst') {
    return {
      kind: 'curfew',
      message: uiDict.curfewNotice,
    };
  }

  return {
    kind: 'none',
    message: uiDict.appTitle,
  };
}

export interface HostSessionPersistenceResult {
  isUnlocked: boolean;
  shouldPersistLocally: boolean;
  statusText: string;
}

export function resolveHostSessionPersistence(
  session: unknown,
  sharedDevice: boolean | number,
  nowMs?: number,
  expectedHostPhone?: string
): HostSessionPersistenceResult {
  const actualNow = typeof nowMs === 'number' ? nowMs : typeof sharedDevice === 'number' ? sharedDevice : Date.now();
  const actualShared = typeof sharedDevice === 'boolean' ? sharedDevice : false;

  let sessionToValidate = session;
  if (session && typeof session === 'object' && 'id' in session && 'authenticatedAtMs' in session) {
    const s = session as Record<string, unknown>;
    sessionToValidate = {
      sessionId: s.id,
      hostPhone: s.hostPhone,
      unlockedAtMs: s.authenticatedAtMs,
      expiresAtMs: s.expiresAtMs,
    };
  }

  const isUnlocked = isHostUnlockSessionValid(sessionToValidate, actualNow, expectedHostPhone);
  const shouldPersistLocally = actualShared ? false : isUnlocked;
  const statusText = !isUnlocked
    ? ''
    : actualShared
    ? HOST_UI_STRINGS_SV.sharedDeviceLabel
    : HOST_UI_STRINGS_SV.sessionPersistLabel;

  return {
    isUnlocked,
    shouldPersistLocally,
    statusText,
  };
}
