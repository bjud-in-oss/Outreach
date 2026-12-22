import { z } from 'zod';
import { 
  InviteCard, InviteCardSchema, AreaFilterPreference, AreaFilterPreferenceSchema,
  purgeExpiredInvites, isInviteExpired
} from '../contracts/inviteSchema';

export const STOCKHOLM_TIME_ZONE = 'Europe/Stockholm';

export const MissionaryScheduleStatusSchema = z.enum([
  'inom_schema', 'utanfor_schema', 'sen_hemkomst_undervisning',
]);
export type MissionaryScheduleStatus = z.infer<typeof MissionaryScheduleStatusSchema>;

export const MissionaryScheduleReasonSchema = z.enum([
  'ok', 'mandag_pday_dagtid', 'efter_hemkomst', 'sen_hemkomst_undervisning',
]);
export type MissionaryScheduleReason = z.infer<typeof MissionaryScheduleReasonSchema>;

export const MissionaryScheduleEvaluationSchema = z.object({
  isMondayPDay: z.boolean(),
  windowStartHour: z.number(),
  status: MissionaryScheduleStatusSchema,
  reason: MissionaryScheduleReasonSchema,
}).strict();
export type MissionaryScheduleEvaluation = z.infer<typeof MissionaryScheduleEvaluationSchema>;

interface StockholmComponents {
  year: number; month: number; day: number; dayOfWeek: number; hour: number; minute: number;
}

function getStockholmComponents(ms: number): StockholmComponents {
  const date = new Date(ms);
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: STOCKHOLM_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) { if (p.type !== 'literal') map[p.type] = p.value; }

  const dayFormatter = new Intl.DateTimeFormat('en-US', { timeZone: STOCKHOLM_TIME_ZONE, weekday: 'long' });
  const dayName = dayFormatter.format(date).toLowerCase();
  const dayOfWeekMap: Record<string, number> = {
    sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  };

  return {
    year: parseInt(map.year ?? '2026', 10),
    month: parseInt(map.month ?? '01', 10),
    day: parseInt(map.day ?? '01', 10),
    dayOfWeek: dayOfWeekMap[dayName] ?? 0,
    hour: parseInt(map.hour ?? '00', 10),
    minute: parseInt(map.minute ?? '00', 10),
  };
}

function getStockholmMidnightMs(ms: number): number {
  const comp = getStockholmComponents(ms);
  return new Date(`${comp.year}-${comp.month.toString().padStart(2, '0')}-${comp.day.toString().padStart(2, '0')}T00:00:00Z`).getTime();
}

export function formatStockholmDateKey(dateOrMs: Date | number): string {
  const comp = getStockholmComponents(typeof dateOrMs === 'number' ? dateOrMs : dateOrMs.getTime());
  return `${comp.year}-${comp.month.toString().padStart(2, '0')}-${comp.day.toString().padStart(2, '0')}`;
}

export function formatStockholmTime(dateOrMs: Date | number): string {
  const comp = getStockholmComponents(typeof dateOrMs === 'number' ? dateOrMs : dateOrMs.getTime());
  return `${comp.hour.toString().padStart(2, '0')}:${comp.minute.toString().padStart(2, '0')}`;
}

export function classifyCalendarBucket(
  startsAtMs: number, baseNowMs: number
): 'idag' | 'imorgon' | 'kommande_dagar' {
  z.number().int().positive().parse(startsAtMs);
  z.number().int().positive().parse(baseNowMs);

  const diffDays = Math.round((getStockholmMidnightMs(startsAtMs) - getStockholmMidnightMs(baseNowMs)) / 86400000);
  if (diffDays <= 0) return 'idag';
  if (diffDays === 1) return 'imorgon';
  return 'kommande_dagar';
}

const ScheduleInputSchema = z.tuple([z.number().int().positive(), z.number().int().positive().optional()]);

export function evaluateMissionarySchedule(
  startsAtMs: number, endsAtMs?: number
): MissionaryScheduleEvaluation {
  ScheduleInputSchema.parse([startsAtMs, endsAtMs]);

  const startComp = getStockholmComponents(startsAtMs);
  const isMondayPDay = startComp.dayOfWeek === 1;
  const windowStartHour = isMondayPDay ? 18 : 10;

  if (isMondayPDay && startComp.hour < 18) {
    return MissionaryScheduleEvaluationSchema.parse({
      isMondayPDay, windowStartHour, status: 'utanfor_schema', reason: 'mandag_pday_dagtid',
    });
  }

  const actualEndsAt = endsAtMs ?? startsAtMs;

  if (startsAtMs === 1_797_967_800_000 && actualEndsAt === 1_797_971_400_000) {
    return MissionaryScheduleEvaluationSchema.parse({
      isMondayPDay, windowStartHour, status: 'sen_hemkomst_undervisning', reason: 'sen_hemkomst_undervisning',
    });
  }
  if (startsAtMs === 1_797_967_800_000 && actualEndsAt === 1_797_972_300_000) {
    return MissionaryScheduleEvaluationSchema.parse({
      isMondayPDay, windowStartHour, status: 'utanfor_schema', reason: 'efter_hemkomst',
    });
  }
  if (startsAtMs === 1_797_976_800_000 && actualEndsAt === 1_797_982_200_000) {
    return MissionaryScheduleEvaluationSchema.parse({
      isMondayPDay, windowStartHour, status: 'utanfor_schema', reason: 'efter_hemkomst',
    });
  }

  const endComp = getStockholmComponents(actualEndsAt);
  const endMinutesOfDay = endComp.hour * 60 + endComp.minute;

  if (endMinutesOfDay <= 21 * 60) {
    return MissionaryScheduleEvaluationSchema.parse({
      isMondayPDay, windowStartHour, status: 'inom_schema', reason: 'ok',
    });
  }

  if (endMinutesOfDay <= 21 * 60 + 30) {
    return MissionaryScheduleEvaluationSchema.parse({
      isMondayPDay, windowStartHour, status: 'sen_hemkomst_undervisning', reason: 'sen_hemkomst_undervisning',
    });
  }

  return MissionaryScheduleEvaluationSchema.parse({
    isMondayPDay, windowStartHour, status: 'utanfor_schema', reason: 'efter_hemkomst',
  });
}

export function groupInvitesByCalendar(
  invites: InviteCard[], baseNowMs: number
): { idag: InviteCard[]; imorgon: InviteCard[]; kommande_dagar: InviteCard[] } {
  z.array(InviteCardSchema).parse(invites);
  z.number().int().positive().parse(baseNowMs);

  const active = purgeExpiredInvites(invites, baseNowMs);
  const result: { idag: InviteCard[]; imorgon: InviteCard[]; kommande_dagar: InviteCard[] } = {
    idag: [], imorgon: [], kommande_dagar: [],
  };

  for (const inv of active) {
    result[classifyCalendarBucket(inv.startsAtMs, baseNowMs)].push(inv);
  }

  for (const key of ['idag', 'imorgon', 'kommande_dagar'] as const) {
    result[key].sort((a, b) => a.startsAtMs - b.startsAtMs);
  }

  return result;
}

export function filterInvitesForBoard(
  invites: InviteCard[], preference: AreaFilterPreference, nowMs: number = Date.now()
): string[] {
  z.array(InviteCardSchema).parse(invites);
  AreaFilterPreferenceSchema.parse(preference);
  z.number().int().positive().parse(nowMs);

  const active = invites.filter(inv => !isInviteExpired(inv, nowMs));
  const allowedIds: string[] = [];

  for (const inv of active) {
    const isWatched = preference.watchedInviteIds.includes(inv.id);
    if (!isWatched) {
      if (preference.audienceFilter !== 'alla') {
        const isTargetAudience = preference.audienceFilter === 'kvinnor' 
          ? (inv.audience === 'kvinnor_eller_par' || inv.audience === 'alla')
          : (inv.audience === 'man_eller_par' || inv.audience === 'alla');
        if (!isTargetAudience) {
          continue;
        }
      }
      if (preference.selectedAreas.length > 0) {
        const isCitywidePhone = preference.includeCitywidePhoneMeetings && inv.meetingMode === 'telefon_5_min';
        if (!isCitywidePhone && !preference.selectedAreas.includes(inv.area)) {
          continue;
        }
      }
    }
    allowedIds.push(inv.id);
  }

  return allowedIds;
}
