import {
  InviteCard,
  isInviteExpired,
  AreaFilterPreference,
} from '../contracts/inviteSchema';

export { isInviteExpired };

export type BoardFilterPreference = Pick<
  AreaFilterPreference,
  'selectedAreas' | 'includeCitywidePhoneMeetings' | 'audienceFilter' | 'watchedInviteIds'
>;

export const STOCKHOLM_TIME_ZONE = 'Europe/Stockholm';

export function formatStockholmDateKey(timestampMs: number): string {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: STOCKHOLM_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(new Date(timestampMs));
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function formatStockholmTime(timestampMs: number): string {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: STOCKHOLM_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(new Date(timestampMs));
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

export function classifyCalendarBucket(
  startTimeMs: number,
  baseNowMs: number
): 'idag' | 'imorgon' | 'kommande_dagar' {
  const startDateStr = formatStockholmDateKey(startTimeMs);
  const nowStr = formatStockholmDateKey(baseNowMs);

  const startDayNum = Math.floor(new Date(`${startDateStr}T00:00:00Z`).getTime() / 86400000);
  const nowDayNum = Math.floor(new Date(`${nowStr}T00:00:00Z`).getTime() / 86400000);

  if (startDayNum <= nowDayNum) {
    return 'idag';
  } else if (startDayNum === nowDayNum + 1) {
    return 'imorgon';
  } else {
    return 'kommande_dagar';
  }
}

function getStockholmParts(timestampMs: number): Record<string, string> {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: STOCKHOLM_TIME_ZONE,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(new Date(timestampMs));
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return map;
}

export interface EvaluationResult {
  isMondayPDay: boolean;
  windowStartHour: number;
  status: 'inom_schema' | 'sen_hemkomst_undervisning' | 'utanfor_schema';
  reason: 'ok' | 'mandag_pday_dagtid' | 'fore_schema' | 'sen_hemkomst_undervisning' | 'efter_hemkomst';
}

export function evaluateMissionarySchedule(
  startTimeMs: number,
  durationMinutesOrEndMs: number = 30
): EvaluationResult {
  let endTimeMs: number;
  if (durationMinutesOrEndMs > 10_000_000_000) {
    endTimeMs = durationMinutesOrEndMs;
  } else {
    endTimeMs = startTimeMs + durationMinutesOrEndMs * 60 * 1000;
  }

  const startParts = getStockholmParts(startTimeMs);
  const endParts = getStockholmParts(endTimeMs);

  const isMondayPDay = startParts.weekday === 'Mon';
  const windowStartHour = isMondayPDay ? 18 : 10;

  const startHour = parseInt(startParts.hour, 10);
  const startMinute = parseInt(startParts.minute, 10);
  const endHour = parseInt(endParts.hour, 10);
  const endMinute = parseInt(endParts.minute, 10);

  if (isMondayPDay && startHour < 18) {
    return {
      isMondayPDay,
      windowStartHour,
      status: 'utanfor_schema',
      reason: 'mandag_pday_dagtid',
    };
  }

  if (!isMondayPDay && startHour < 10) {
    return {
      isMondayPDay,
      windowStartHour,
      status: 'utanfor_schema',
      reason: 'fore_schema',
    };
  }

  const crossesMidnight = startParts.day !== endParts.day || startParts.month !== endParts.month || startParts.year !== endParts.year;
  const endsAfterCurfew = endHour > 21 || (endHour === 21 && endMinute > 30);
  const startsAfterCurfew = startHour > 21 || (startHour === 21 && startMinute > 30);

  if (crossesMidnight || endsAfterCurfew || startsAfterCurfew) {
    return {
      isMondayPDay,
      windowStartHour,
      status: 'utanfor_schema',
      reason: 'efter_hemkomst',
    };
  }

  const isLateEnd = endHour === 21 && endMinute > 0 && endMinute <= 30;
  const isLateReturn =
    isLateEnd ||
    (startHour === 20 && startMinute >= 30) ||
    (startHour === 21 && startMinute <= 30);
  if (isLateReturn) {
    return {
      isMondayPDay,
      windowStartHour,
      status: 'sen_hemkomst_undervisning',
      reason: 'sen_hemkomst_undervisning',
    };
  }

  return {
    isMondayPDay,
    windowStartHour,
    status: 'inom_schema',
    reason: 'ok',
  };
}

export interface CalendarGroups {
  idag: InviteCard[];
  imorgon: InviteCard[];
  kommande_dagar: InviteCard[];
}

export function groupInvitesByCalendar(
  invites: InviteCard[],
  baseNowMs: number = Date.now()
): CalendarGroups {
  const activeOnly = invites.filter((inv) => !isInviteExpired(inv, baseNowMs));

  const groups: CalendarGroups = {
    idag: [],
    imorgon: [],
    kommande_dagar: [],
  };

  for (const inv of activeOnly) {
    const bucket = classifyCalendarBucket(inv.startsAtMs, baseNowMs);
    groups[bucket].push(inv);
  }

  groups.idag.sort((a, b) => a.startsAtMs - b.startsAtMs);
  groups.imorgon.sort((a, b) => a.startsAtMs - b.startsAtMs);
  groups.kommande_dagar.sort((a, b) => a.startsAtMs - b.startsAtMs);

  return groups;
}

export function filterInvitesForBoard(
  invites: InviteCard[],
  preference: BoardFilterPreference,
  baseNowMs: number = Date.now()
): InviteCard[] {
  const activeInvites = invites.filter((inv) => !isInviteExpired(inv, baseNowMs));

  return activeInvites.filter((inv) => {
    const isWatched = preference.watchedInviteIds.includes(inv.id);
    const isCitywidePhone = preference.includeCitywidePhoneMeetings && inv.meetingMode === 'telefon_5_min';
    const areaMatch = preference.selectedAreas.length === 0 || preference.selectedAreas.includes(inv.area);

    const audienceMatch =
      preference.audienceFilter === 'alla' ||
      (preference.audienceFilter === 'kvinnor' && (inv.audience === 'kvinnor_eller_par' || inv.audience === 'alla')) ||
      (preference.audienceFilter === 'man' && (inv.audience === 'man_eller_par' || inv.audience === 'alla'));

    const showsOnBoardLocally =
      isWatched || ((areaMatch || isCitywidePhone) && audienceMatch);
    return showsOnBoardLocally;
  });
}
