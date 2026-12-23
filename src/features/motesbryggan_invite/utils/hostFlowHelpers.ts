import {
  InvitePurpose,
  MeetingMode,
  InviteAudience,
  GoteborgArea,
  InviteLanguage,
  InviteCardCreateInput,
  InviteCardCreateInputSchema,
} from '../contracts/inviteSchema';
import {
  HostUnlockSession,
  isHostUnlockSessionValid,
} from '../contracts/relayAndAuthSchema';
import { getInviteUiDictionary } from './i18nDictionary';
import { evaluateMissionarySchedule } from './calendarAndSchedule';

export const HOST_UI_STRINGS_SV = {
  sharedDeviceLabel: "Delad dator / FamilySearch-centret",
  sessionPersistLabel: "Inloggad i 60 dagar på denna enhet",
  logoutButton: "Logga ut nu",
  sendSmsButton: "Skicka SMS-kod",
  unlockButton: "Lås upp",
  consentLabel: "Inga tredje parts uppgifter, namn eller gatuadresser delas här.",
  publishButton: "Publicera inbjudan",
  editScheduleButton: "Ändra tid/plats",
  saveScheduleButton: "Spara ändring",
  companyFoundButton: "Sällskap hittat — ta bort lappen",
  showQrButton: "Visa delnings-QR",
  hideQrButton: "Dölj delnings-QR",
  activeInvitesHeading: "Mina aktiva lappar",
} as const;

export interface HostInviteDraft {
  purpose: InvitePurpose;
  meetingMode: MeetingMode;
  audience: InviteAudience;
  area: GoteborgArea;
  generalSpot: string;
  greeting: string;
  startsAtMs: number;
  expiresAtMs: number;
  hostLabel: string;
  hostPhone: string;
  consentNoThirdPartyOrStreetAddress: boolean;
}

export function createDefaultHostInviteDraft(
  hostPhone: string,
  baseNowMs: number,
  startsAtMs?: number,
  expiresAtMs?: number
): HostInviteDraft {
  const effectiveStartsAt = startsAtMs ?? (baseNowMs + 3_600_000);
  const effectiveExpiresAt = expiresAtMs ?? (effectiveStartsAt + 3_600_000);

  return {
    purpose: 'fa_naring_av_guds_ord',
    meetingMode: 'telefon_5_min',
    audience: 'alla',
    area: 'Kortedala Norra',
    generalSpot: '',
    greeting: '',
    startsAtMs: effectiveStartsAt,
    expiresAtMs: effectiveExpiresAt,
    hostLabel: '',
    hostPhone,
    consentNoThirdPartyOrStreetAddress: false,
  };
}

export function validateAndBuildHostInviteInput(
  draft: HostInviteDraft,
  baseNowMs: number
): InviteCardCreateInput {
  if (!draft.consentNoThirdPartyOrStreetAddress) {
    throw new Error('Samtycke till att inte dela');
  }
  if (draft.startsAtMs < baseNowMs) {
    throw new Error('Start time cannot be in the past');
  }
  if (draft.expiresAtMs <= draft.startsAtMs) {
    throw new Error('Expiration time must be after start time');
  }

  const rawInput: Record<string, unknown> = {
    ...draft,
    consentNoThirdPartyOrStreetAddress: true,
    hostLabel: (draft.hostLabel && draft.hostLabel.trim() !== '') ? draft.hostLabel : 'Missionär',
  };

  if (typeof draft.generalSpot === 'string' && draft.generalSpot.trim() === '') {
    delete rawInput.generalSpot;
  }

  return InviteCardCreateInputSchema.parse(rawInput);
}

export interface ScheduleNoticeResult {
  kind: 'pday' | 'curfew' | 'none';
  message: string;
}

export function getHostScheduleNotice(
  startsAtMs: number,
  expiresAtMs: number,
  language: InviteLanguage = 'sv'
): ScheduleNoticeResult {
  const evalResult = evaluateMissionarySchedule(startsAtMs, expiresAtMs);
  const dict = getInviteUiDictionary(language);

  if (evalResult.reason === 'mandag_pday_dagtid') {
    return {
      kind: 'pday',
      message: dict.pDayNotice,
    };
  }

  if (evalResult.reason === 'sen_hemkomst_undervisning' || evalResult.reason === 'efter_hemkomst') {
    return {
      kind: 'curfew',
      message: dict.curfewNotice,
    };
  }

  return {
    kind: 'none',
    message: '',
  };
}

export interface HostSessionPersistenceResult {
  isUnlocked: boolean;
  shouldPersistLocally: boolean;
  statusText: string;
}

export function resolveHostSessionPersistence(
  session: HostUnlockSession | null,
  nowMs: number,
  sharedDevice: boolean
): HostSessionPersistenceResult {
  const isUnlocked = session !== null && isHostUnlockSessionValid(session, nowMs);
  const shouldPersistLocally = isUnlocked && !sharedDevice;
  
  let statusText = '';
  if (isUnlocked) {
    statusText = sharedDevice
      ? HOST_UI_STRINGS_SV.sharedDeviceLabel
      : HOST_UI_STRINGS_SV.sessionPersistLabel;
  }

  return {
    isUnlocked,
    shouldPersistLocally,
    statusText,
  };
}
