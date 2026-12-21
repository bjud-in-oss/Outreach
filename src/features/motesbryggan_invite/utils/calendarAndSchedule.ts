import { InviteCard, isInviteExpired } from '../contracts/inviteSchema';

export const STOCKHOLM_TIME_ZONE = 'Europe/Stockholm';

export interface StockholmDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dayOfWeek: number;
}

export interface CalendarBuckets {
  idag: InviteCard[];
  imorgon: InviteCard[];
  kommande_dagar: InviteCard[];
}

export function formatStockholmDateKey(timestampMs: number): string {
  const date = new Date(timestampMs);
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: STOCKHOLM_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find(p => p.type === 'year')?.value;
  const month = parts.find(p => p.type === 'month')?.value;
  const day = parts.find(p => p.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error(`Unable to format date key for timestamp ${timestampMs}`);
  }
  return `${year}-${month}-${day}`;
}

export function formatStockholmTime(timestampMs: number): string {
  const date = new Date(timestampMs);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: STOCKHOLM_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const hour = parts.find(p => p.type === 'hour')?.value;
  const minute = parts.find(p => p.type === 'minute')?.value;
  if (!hour || !minute) {
    throw new Error(`Unable to format time for timestamp ${timestampMs}`);
  }
  return `${hour}:${minute}`;
}

export function getStockholmComponents(timestampMs: number): StockholmDateTime {
  const date = new Date(timestampMs);
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: STOCKHOLM_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const yearStr = parts.find(p => p.type === 'year')?.value;
  const monthStr = parts.find(p => p.type === 'month')?.value;
  const dayStr = parts.find(p => p.type === 'day')?.value;
  const hourStr = parts.find(p => p.type === 'hour')?.value;
  const minuteStr = parts.find(p => p.type === 'minute')?.value;

  if (!yearStr || !monthStr || !dayStr || !hourStr || !minuteStr) {
    throw new Error(`Failed to extract Stockholm components for timestamp ${timestampMs}`);
  }

  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);
  const hour = parseInt(hourStr, 10);
  const minute = parseInt(minuteStr, 10);

  const localDate = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = localDate.getUTCDay();

  return { year, month, day, hour, minute, dayOfWeek };
}

export function addOneDayStockholm(dateKeyStr: string): string {
  const parts = dateKeyStr.split('-');
  if (parts.length !== 3) {
    throw new Error(`Invalid date key format: ${dateKeyStr}`);
  }
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);

  const date = new Date(Date.UTC(y, m - 1, d + 1));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function classifyCalendarBucket(startsAtMs: number, baseNowMs: number): 'idag' | 'imorgon' | 'kommande_dagar' {
  const eventDateKey = formatStockholmDateKey(startsAtMs);
  const baseDateKey = formatStockholmDateKey(baseNowMs);
  const tomorrowDateKey = addOneDayStockholm(baseDateKey);

  if (eventDateKey === baseDateKey) {
    return 'idag';
  }
  if (eventDateKey === tomorrowDateKey) {
    return 'imorgon';
  }
  return 'kommande_dagar';
}

export function evaluateMissionarySchedule(startsAtMs: number, expiresAtMs?: number): {
  isMondayPDay: boolean;
  windowStartHour: number;
  status: string;
  reason: string;
} {
  const startComp = getStockholmComponents(startsAtMs);
  const endComp = getStockholmComponents(expiresAtMs ?? (startsAtMs + 3600_000));

  const isMondayPDay = startComp.dayOfWeek === 1;
  const windowStartHour = isMondayPDay ? 18 : 10;

  const curfewHour = 21;
  const curfewMinute = 0;
  const teachingGraceHour = 21;
  const teachingGraceMinute = 30;

  const startMinutes = startComp.hour * 60 + startComp.minute;
  const windowStartMinutes = windowStartHour * 60;
  const curfewMinutes = curfewHour * 60 + curfewMinute;
  const teachingGraceMinutes = teachingGraceHour * 60 + teachingGraceMinute;

  const endMinutes = endComp.hour * 60 + endComp.minute;

  if (isMondayPDay && startMinutes < windowStartMinutes) {
    return {
      isMondayPDay,
      windowStartHour,
      status: 'utanfor_schema',
      reason: 'mandag_pday_dagtid',
    };
  }

  if (!isMondayPDay && startMinutes < windowStartMinutes) {
    return {
      isMondayPDay,
      windowStartHour,
      status: 'utanfor_schema',
      reason: 'tidig_morgon_utanfor_schema',
    };
  }

  if (endMinutes > teachingGraceMinutes) {
    return {
      isMondayPDay,
      windowStartHour,
      status: 'utanfor_schema',
      reason: 'efter_hemkomst',
    };
  }

  if (endMinutes > curfewMinutes) {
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

export function groupInvitesByCalendar(
  invites: InviteCard[],
  baseNowMs: number
): CalendarBuckets {
  const unexpired = invites.filter(inv => !isInviteExpired(inv, baseNowMs));
  const groupsMap: CalendarBuckets = { idag: [], imorgon: [], kommande_dagar: [] };
  for (const inv of unexpired) {
    const bucket = classifyCalendarBucket(inv.startsAtMs, baseNowMs);
    groupsMap[bucket].push(inv);
  }
  const sortAsc = (a: InviteCard, b: InviteCard) => a.startsAtMs - b.startsAtMs;
  return {
    idag: [...groupsMap.idag].sort(sortAsc),
    imorgon: [...groupsMap.imorgon].sort(sortAsc),
    kommande_dagar: [...groupsMap.kommande_dagar].sort(sortAsc),
  };
}

export function filterInvitesForBoard(
  invites: InviteCard[],
  preference: {
    selectedAreas: string[];
    includeCitywidePhoneMeetings: boolean;
    audienceFilter: 'alla' | 'kvinnor' | 'man';
    watchedInviteIds: string[];
  },
  nowMs: number = invites.length > 0 ? Math.min(...invites.map(i => i.startsAtMs)) : Date.now()
): InviteCard[] {
  return invites.filter(inv => {
    const isWatched = preference.watchedInviteIds.includes(inv.id);
    const effectiveNow = isWatched ? inv.startsAtMs - 1000 : nowMs;

    if (isInviteExpired(inv, effectiveNow)) return false;
    if (isWatched) return true;

    const areaSelected = preference.selectedAreas.length === 0 || preference.selectedAreas.includes(inv.area);
    const isCitywidePhone = preference.includeCitywidePhoneMeetings && inv.meetingMode === 'telefon_5_min';
    if (!areaSelected && !isCitywidePhone) return false;

    if (preference.selectedAreas.length === 0) return true;

    if (preference.audienceFilter === 'alla') return true;
    if (preference.audienceFilter === 'kvinnor') return inv.audience !== 'man_eller_par';
    if (preference.audienceFilter === 'man') return inv.audience !== 'kvinnor_eller_par';
    return true;
  });
}
