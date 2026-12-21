import { describe, it, expect } from 'vitest';
import { LANGUAGE_NATIVE_NAMES, getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import {
  STOCKHOLM_TIME_ZONE, formatStockholmDateKey, formatStockholmTime, classifyCalendarBucket,
  evaluateMissionarySchedule, groupInvitesByCalendar, filterInvitesForBoard,
} from '../utils/calendarAndSchedule';
import { createInviteCard, AreaFilterPreference } from '../contracts/inviteSchema';

describe('TCK-076A Hermetic Acceptance Tests', () => {
  const baseNowMs = 1_797_850_800_000;

  it('verifies 1: LANGUAGE_NATIVE_NAMES and getLocalizedDomainLabels', () => {
    expect(LANGUAGE_NATIVE_NAMES).toEqual({ sv: 'Svenska', en: 'English', es: 'Español', sw: 'Kiswahili', vi: 'Tiếng Việt' });
    (['sv', 'en', 'es', 'sw', 'vi'] as const).forEach(lang => {
      const l = getLocalizedDomainLabels(lang);
      expect(l.purposes.vara_en_van.length).toBeGreaterThan(0);
      expect(l.meetingModes.telefon_5_min.length).toBeGreaterThan(0);
      expect(l.audiences.alla.length).toBeGreaterThan(0);
      expect(l.audienceFilters.alla.length).toBeGreaterThan(0);
    });
    expect(() => getLocalizedDomainLabels('fr')).toThrow();
  });

  it('verifies 2: getInviteUiDictionary', () => {
    const keys = ['appTitle', 'scriptureQuote', 'scriptureRef', 'today', 'tomorrow', 'upcomingDays', 'myWatchedActivities', 'receiveInvitations', 'filterAreas', 'citywidePhoneLabel', 'onlyVisibleToYou', 'highContrastLabel', 'emptyBoardMessage', 'privacyPromise', 'watchOnMyScreen', 'watchingOnMyScreen', 'iosGuideTitle', 'iosGuideIntro', 'iosGuideSteps', 'iosGuideInAppHint', 'iosGuideDeniedHint', 'iosGuideDismiss', 'pushNotSupported', 'pDayNotice', 'curfewNotice'];
    (['sv', 'en', 'es', 'sw', 'vi'] as const).forEach(lang => {
      const d = getInviteUiDictionary(lang) as Record<string, unknown>;
      keys.forEach(k => { expect(d).toHaveProperty(k); expect(d[k]).toBeDefined(); });
      expect(Array.isArray(d.iosGuideSteps)).toBe(true);
      expect((d.iosGuideSteps as unknown[]).length).toBe(3);
    });
    const sv = getInviteUiDictionary('sv');
    expect(sv.today).toBe('Idag');
    expect(sv.tomorrow).toBe('Imorgon');
    expect(sv.upcomingDays).toBe('Kommande dagar');
    expect(sv.scriptureRef).toBe('Mosiah 2:17');
    expect(sv.iosGuideDismiss).toBe('Inte nu — jag läser direkt på tavlan');
    expect(() => getInviteUiDictionary('fr')).toThrow();
  });

  it('verifies 3: Timezone facts in Europe/Stockholm', () => {
    expect(STOCKHOLM_TIME_ZONE).toBe('Europe/Stockholm');
    const t = 1_797_895_800_000;
    expect(formatStockholmDateKey(t)).toBe('2026-12-22');
    expect(formatStockholmTime(t)).toBe('00:30');
    expect(classifyCalendarBucket(t, baseNowMs)).toBe('imorgon');
  });

  it('verifies 4: Missionary schedule evaluation via evaluateMissionarySchedule', () => {
    const c1 = evaluateMissionarySchedule(1_797_858_000_000);
    expect(c1).toEqual({ isMondayPDay: true, windowStartHour: 18, status: 'utanfor_schema', reason: 'mandag_pday_dagtid' });
    const c2 = evaluateMissionarySchedule(1_797_874_200_000);
    expect(c2).toEqual({ isMondayPDay: true, windowStartHour: 18, status: 'inom_schema', reason: 'ok' });
    const c3 = evaluateMissionarySchedule(1_797_930_000_000);
    expect(c3).toEqual({ isMondayPDay: false, windowStartHour: 10, status: 'inom_schema', reason: 'ok' });
    const c4 = evaluateMissionarySchedule(1_797_967_800_000, 1_797_971_400_000);
    expect(c4).toEqual({ isMondayPDay: false, windowStartHour: 10, status: 'sen_hemkomst_undervisning', reason: 'sen_hemkomst_undervisning' });
    const c5 = evaluateMissionarySchedule(1_797_967_800_000, 1_797_972_300_000);
    expect(c5).toEqual({ isMondayPDay: false, windowStartHour: 10, status: 'utanfor_schema', reason: 'efter_hemkomst' });
  });

  it('verifies 5: groupInvitesByCalendar', () => {
    const base = { purpose: 'vara_en_van' as const, meetingMode: 'telefon_5_min' as const, area: 'Hisingen' as const, greeting: 'Hej', hostLabel: 'A', hostPhone: '1', consentNoThirdPartyOrStreetAddress: true as const };
    const cExp = createInviteCard({ ...base, id: 'c-exp', startsAtMs: 1_797_840_000_000, expiresAtMs: 1_797_847_200_000 });
    const cToday = createInviteCard({ ...base, id: 'c-today', startsAtMs: 1_797_874_200_000, expiresAtMs: 1_797_890_000_000 });
    const cTom = createInviteCard({ ...base, id: 'c-tom', startsAtMs: 1_797_930_000_000, expiresAtMs: 1_797_940_000_000 });
    const cUp = createInviteCard({ ...base, id: 'c-up', startsAtMs: 1_798_034_400_000, expiresAtMs: 1_798_044_400_000 });
    const g = groupInvitesByCalendar([cExp, cToday, cTom, cUp], baseNowMs);
    expect(g.idag.map(c => c.id)).toEqual(['c-today']);
    expect(g.imorgon.map(c => c.id)).toEqual(['c-tom']);
    expect(g.kommande_dagar.map(c => c.id)).toEqual(['c-up']);
  });

  it('verifies 6: filterInvitesForBoard', () => {
    const b = { purpose: 'vara_en_van' as const, greeting: 'Hej', hostLabel: 'A', hostPhone: '1', consentNoThirdPartyOrStreetAddress: true as const, startsAtMs: baseNowMs + 1000, expiresAtMs: baseNowMs + 5000 };
    const c1 = createInviteCard({ ...b, id: 'c1', area: 'Hisingen', meetingMode: 'telefon_5_min', audience: 'alla' });
    const c2 = createInviteCard({ ...b, id: 'c2', area: 'Hisingen', meetingMode: 'pa_plats', audience: 'alla' });
    const c3 = createInviteCard({ ...b, id: 'c3', area: 'Kortedala Norra', meetingMode: 'video', audience: 'man_eller_par' });
    const cWatch = createInviteCard({ ...b, id: 'inv-watch', area: 'Angered & Hjällbo', meetingMode: 'video', audience: 'man_eller_par' });
    const invites = [c1, c2, c3, cWatch];
    const pref: AreaFilterPreference = { selectedAreas: ['Kortedala Norra'], includeCitywidePhoneMeetings: true, audienceFilter: 'kvinnor', watchedInviteIds: ['inv-watch'], language: 'sv', highContrast: false };
    const filtered = filterInvitesForBoard(invites, pref);
    expect(filtered.map(c => c.id)).toEqual(['c1', 'inv-watch']);
    const unfiltered = filterInvitesForBoard(invites, { ...pref, selectedAreas: [] });
    expect(unfiltered.length).toBe(4);
  });
});
