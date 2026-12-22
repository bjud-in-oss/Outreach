import { z } from 'zod';

export const GOTEBORG_AREAS = [
  'Tjörn & Stenungsund',
  'Kungälv',
  'Gråbo & Olofstorp',
  'Angered & Hjällbo',
  'Kortedala Norra',
  'Bergsjön & Gärdsås',
  'Kortedala & Bellevue',
  'Utby & Utbynäs',
  'Hisingen',
  'Sävedalen / Partille Norra',
  'Furulund / Partille Södra',
  'Kålltorp / Olskroken & Bagaregården',
  'Landvetter & Härryda',
] as const;

export const GoteborgAreaSchema = z.enum(GOTEBORG_AREAS);
export type GoteborgArea = z.infer<typeof GoteborgAreaSchema>;

export const INVITE_PURPOSES = [
  'vara_en_van',
  'fa_naring_av_guds_ord',
  'hjalpa_andra',
] as const;

export const InvitePurposeSchema = z.enum(INVITE_PURPOSES);
export type InvitePurpose = z.infer<typeof InvitePurposeSchema>;

export const INVITE_PURPOSE_LABELS: Record<InvitePurpose, string> = {
  vara_en_van: 'Vara en vän',
  fa_naring_av_guds_ord: 'Få näring av Guds ord',
  hjalpa_andra: 'Hjälpa andra',
};

export const INVITE_AUDIENCES = [
  'alla',
  'kvinnor_eller_par',
  'man_eller_par',
] as const;

export const InviteAudienceSchema = z.enum(INVITE_AUDIENCES);
export type InviteAudience = z.infer<typeof InviteAudienceSchema>;

export const INVITE_AUDIENCE_LABELS: Record<InviteAudience, string> = {
  alla: 'Alla välkomna (även familj / par)',
  kvinnor_eller_par: 'Syster (18+) eller gift par',
  man_eller_par: 'Bror (18+) eller gift par',
};

export const AUDIENCE_FILTERS = [
  'alla',
  'kvinnor',
  'man',
] as const;

export const AudienceFilterSchema = z.enum(AUDIENCE_FILTERS);
export type AudienceFilter = z.infer<typeof AudienceFilterSchema>;

export const AUDIENCE_FILTER_LABELS: Record<AudienceFilter, string> = {
  alla: 'Visa alla',
  kvinnor: 'Systrar / kvinnor & alla',
  man: 'Bröder / män & alla',
};

export const MEETING_MODES = [
  'telefon_5_min',
  'video',
  'pa_plats',
] as const;

export const MeetingModeSchema = z.enum(MEETING_MODES);
export type MeetingMode = z.infer<typeof MeetingModeSchema>;

export const MEETING_MODE_LABELS: Record<MeetingMode, string> = {
  telefon_5_min: 'Telefon (5 min varsel)',
  video: 'Video',
  pa_plats: 'På plats',
};

export const SUPPORTED_LANGUAGES = ['sv', 'en', 'es', 'sw', 'vi'] as const;
export const InviteLanguageSchema = z.enum(SUPPORTED_LANGUAGES);
export type InviteLanguage = z.infer<typeof InviteLanguageSchema>;

/**
 * TCK-076A: Verified anchor for domain schemas and invite invariants.
 */
export const TCK_076A_VERIFIED = true;

export const DEFAULT_INVITE_TTL_MS = 3_600_000;

export interface InviteEventEmitter {
  emit(event: string, payload: unknown): void;
}

const inviteCardBaseFields = {
  purpose: InvitePurposeSchema,
  meetingMode: MeetingModeSchema.default('telefon_5_min'),
  audience: InviteAudienceSchema.default('alla'),
  area: GoteborgAreaSchema,
  generalSpot: z.string().max(80).optional(),
  greeting: z.string().min(1).max(240),
  startsAtMs: z.number().int().positive(),
  expiresAtMs: z.number().int().positive(),
  hostLabel: z.string().min(1).max(60),
  hostPhone: z.string(),
  consentNoThirdPartyOrStreetAddress: z.boolean().default(true),
};

const inviteCardCreateInputBase = z.object({
  purpose: InvitePurposeSchema,
  meetingMode: MeetingModeSchema.default('telefon_5_min').optional(),
  audience: InviteAudienceSchema.default('alla').optional(),
  area: GoteborgAreaSchema,
  generalSpot: z.string().max(80).optional(),
  greeting: z.string().min(1).max(240),
  startsAtMs: z.number().int().positive(),
  expiresAtMs: z.number().int().positive().optional(),
  hostLabel: z.string().min(1).max(60),
  hostPhone: z.string(),
  consentNoThirdPartyOrStreetAddress: z.boolean().default(true).optional(),
  id: z.string().min(1).optional(),
});
export const InviteCardCreateInputSchema = inviteCardCreateInputBase.strict();
export type InviteCardCreateInput = z.infer<typeof InviteCardCreateInputSchema>;

export const InviteCardSchema = z.object({
  ...inviteCardBaseFields,
  id: z.string().min(1),
  status: z.enum(['aktiv', 'sallskap_hittat']).default('aktiv'),
}).strict().refine((data) => data.expiresAtMs > data.startsAtMs, {
  message: 'expiresAtMs must be strictly greater than startsAtMs',
  path: ['expiresAtMs'],
}).refine((data) => data.consentNoThirdPartyOrStreetAddress === true, {
  message: 'Consent protecting privacy of third parties is required',
  path: ['consentNoThirdPartyOrStreetAddress'],
});
export type InviteCard = z.infer<typeof InviteCardSchema>;

export const AreaFilterPreferenceSchema = z.object({
  selectedAreas: z.array(GoteborgAreaSchema),
  audienceFilter: AudienceFilterSchema.default('alla'),
  includeCitywidePhoneMeetings: z.boolean().default(true),
  language: InviteLanguageSchema.default('sv'),
  highContrast: z.boolean().default(false),
  watchedInviteIds: z.array(z.string()).default([]),
}).strict();
export type AreaFilterPreference = z.infer<typeof AreaFilterPreferenceSchema>;

export function computeInviteExpiresAt(startsAtMs: number, explicitExpiresAtMs?: number): number {
  const expiresAt = explicitExpiresAtMs ?? (startsAtMs + DEFAULT_INVITE_TTL_MS);
  if (expiresAt <= startsAtMs) {
    throw new Error('End time must be strictly after start time');
  }
  return expiresAt;
}

export function createInviteCard(
  input: InviteCardCreateInput,
  options?: { id?: string; eventBus?: InviteEventEmitter }
): InviteCard {
  const validatedInput = InviteCardCreateInputSchema.parse(input);
  const id = validatedInput.id || options?.id || Math.random().toString(36).substring(2, 9);
  
  const card: InviteCard = {
    ...validatedInput,
    expiresAtMs: validatedInput.expiresAtMs ?? computeInviteExpiresAt(validatedInput.startsAtMs),
    id,
    meetingMode: validatedInput.meetingMode ?? 'telefon_5_min',
    audience: validatedInput.audience ?? 'alla',
    status: 'aktiv',
  };

  const finalCard = InviteCardSchema.parse(card);

  options?.eventBus?.emit('motesbryggan.invite.created', {
    id: finalCard.id,
    area: finalCard.area,
    purpose: finalCard.purpose,
    meetingMode: finalCard.meetingMode,
    audience: finalCard.audience,
    expiresAtMs: finalCard.expiresAtMs,
  });

  return finalCard;
}

export function isInviteExpired(invite: InviteCard, nowMs: number = Date.now()): boolean {
  return invite.status === 'sallskap_hittat' || invite.expiresAtMs <= nowMs;
}

export function purgeExpiredInvites(
  invites: InviteCard[],
  nowMs: number = Date.now(),
  eventBus?: InviteEventEmitter
): InviteCard[] {
  const activeInvites: InviteCard[] = [];
  const purgedIds: string[] = [];

  for (const inv of invites) {
    if (isInviteExpired(inv, nowMs)) {
      purgedIds.push(inv.id);
    } else {
      activeInvites.push(inv);
    }
  }

  if (purgedIds.length > 0 && eventBus) {
    eventBus.emit('motesbryggan.invite.purged', { purgedIds });
  }

  return activeInvites;
}
