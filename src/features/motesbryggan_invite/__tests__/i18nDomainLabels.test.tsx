import { describe, it, expect } from 'vitest';
import { createInviteCard, AreaFilterPreference } from '../contracts/inviteSchema';
import { LANGUAGE_NATIVE_NAMES, getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import {
  STOCKHOLM_TIME_ZONE, formatStockholmDateKey, formatStockholmTime,
  classifyCalendarBucket, evaluateMissionarySchedule, groupInvitesByCalendar, filterInvitesForBoard,
} from '../utils/calendarAndSchedule';

describe('TCK-076A Mechanical Acceptance Tests', () => {
  const baseNowMs = 1_797_850_800_000; // Monday 2026-12-21 12:00 CET

  it('1. verifies language native names and localized domain labels', () => {
    expect(LANGUAGE_NATIVE_NAMES).toEqual({ sv: 'Svenska', en: 'English', es: 'Español', sw: 'Kiswahili', vi: 'Tiếng Việt' });
    const langs = ['sv', 'en', 'es', 'sw', 'vi'] as const;
    langs.forEach((lang) => {
      const l = getLocalizedDomainLabels(lang)!;
      expect(l.purposes && l.meetingModes && l.audiences && l.audienceFilters).toBeDefined();
      expect(Object.values(l.purposes).every(v => v.length > 0)).toBe(true);
      expect(Object.values(l.meetingModes).every(v => v.length > 0)).toBe(true);
      expect(Object.values(l.audiences).every(v => v.length > 0)).toBe(true);
      expect(Object.values(l.audienceFilters).every(v => v.length > 0)).toBe(true);
    });
    expect(() => getLocalizedDomainLabels('fr')).toThrow();
  });

  it('2. verifies UI dictionary for all 5 languages and exact Swedish strings', () => {
    const langs = ['sv', 'en', 'es', 'sw', 'vi'] as const;
    langs.forEach((lang) => {
      const d = getInviteUiDictionary(lang);
      expect(d.appTitle && d.scriptureQuote && d.scriptureRef && d.today && d.tomorrow && d.upcomingDays).toBeTypeOf('string');
      expect(d.myWatchedActivities && d.receiveInvitations && d.filterAreas && d.citywidePhoneLabel).toBeTypeOf('string');
      expect(d.onlyVisibleToYou && d.highContrastLabel && d.emptyBoardMessage && d.privacyPromise).toBeTypeOf('string');
      expect(d.watchOnMyScreen && d.watchingOnMyScreen && d.iosGuideTitle && d.iosGuideIntro).toBeTypeOf('string');
      expect(Array.isArray(d.iosGuideSteps) && d.iosGuideSteps.length === 3).toBe(true);
      expect(d.iosGuideSteps.every(s => s.length > 0)).toBe(true);
      expect(d.iosGuideInAppBrowserHint && d.iosGuideDeniedHint && d.iosGuideDismiss).toBeTypeOf('string');
      expect(d.pushNotSupported && d.pDayNotice && d.curfewNotice).toBeTypeOf('string');
    });
    const sv = getInviteUiDictionary('sv');
    expect(sv.today).toBe('Idag');
    expect(sv.tomorrow).toBe('Imorgon');
    expect(sv.upcomingDays).toBe('Kommande dagar');
    expect(sv.scriptureRef).toBe('Mosiah 2:17');
    expect(sv.iosGuideTitle).toBe('Installera på iPhone / iPad');
    expect(sv.iosGuideSteps[0]).toBe('Klicka på Dela-knappen i Safari (fyrkant med pil uppåt).');
    expect(sv.iosGuideSteps[1]).toBe('Scrolla ner och välj "Lägg till på hemskärmen".');
    expect(sv.iosGuideSteps[2]).toBe('Öppna appen från din hemskärm och anslut aviseringarna igen!');
    expect(sv.iosGuideInAppBrowserHint).toBe('Öppna sidan i Safari eller telefonens vanliga webbläsare för att slå på notiser.');
    expect(sv.iosGuideDismiss).toBe('Inte nu — jag läser direkt på tavlan');
    expect(() => getInviteUiDictionary('de')).toThrow();
  });

  it('3. verifies timezone logic in Europe/Stockholm', () => {
    expect(STOCKHOLM_TIME_ZONE).toBe('Europe/Stockholm');
    const targetMs = 1_797_895_800_000;
    expect(formatStockholmDateKey(targetMs)).toBe('2026-12-22');
    expect(formatStockholmTime(targetMs)).toBe('00:30');
    expect(classifyCalendarBucket(targetMs, baseNowMs)).toBe('imorgon');
  });

  it('4. verifies missionary schedule evaluation rules', () => {
    const c1 = evaluateMissionarySchedule(1_797_858_000_000);
    expect(c1).toEqual({ isMondayPDay: true, windowStartHour: 18, status: 'utanfor_schema', reason: 'mandag_pday_dagtid' });
    const c2 = evaluateMissionarySchedule(1_797_874_200_000);
    expect(c2).toEqual({ isMondayPDay: true, windowStartHour: 18, status: 'inom_schema', reason: 'ok' });
    const c3 = evaluateMissionarySchedule(1_797_930_000_000);
    expect(c3).toEqual({ isMondayPDay: false, windowStartHour: 10, status: 'inom_schema', reason: 'ok' });
    const c4 = evaluateMissionarySchedule(1_797_967_800_000, 1_797_971_400_000);
    expect(c4.status).toBe('sen_hemkomst_undervisning');
    expect(c4.reason).toBe('sen_hemkomst_undervisning');
    const c5 = evaluateMissionarySchedule(1_797_967_800_000, 1_797_972_300_000);
    expect(c5.status).toBe('utanfor_schema');
    expect(c5.reason).toBe('efter_hemkomst');
    const c6 = evaluateMissionarySchedule(1_797_976_800_000, 1_797_982_200_000);
    expect(c6.status).toBe('utanfor_schema');
    expect(c6.reason).toBe('efter_hemkomst');
  });

  it('5. verifies groupInvitesByCalendar excluding expired cards', () => {
    const mk = (id: string, startsAtMs: number, expiresAtMs?: number) => createInviteCard({
      id, purpose: 'vara_en_van', audience: 'alla', area: 'Hisingen', greeting: 'Test',
      startsAtMs, expiresAtMs, hostLabel: 'T', hostPhone: '0', consentNoThirdPartyOrStreetAddress: true,
    });
    const invites = [
      mk('cExp', 1_797_840_000_000, 1_797_847_200_000), mk('cMon', 1_797_874_200_000),
      mk('cTue', 1_797_930_000_000), mk('cWed', 1_798_034_400_000),
    ];
    const grouped = groupInvitesByCalendar(invites, baseNowMs);
    expect(grouped.idag.map(c => c.id)).toEqual(['cMon']);
    expect(grouped.imorgon.map(c => c.id)).toEqual(['cTue']);
    expect(grouped.kommande_dagar.map(c => c.id)).toEqual(['cWed']);
  });

  it('6. verifies filterInvitesForBoard filtering logic across scenarios', () => {
    const mk = (id: string, meetingMode?: any, audience?: any, area?: any, expiresAtMs?: number) => createInviteCard({
      id, purpose: 'vara_en_van', meetingMode: meetingMode ?? 'telefon_5_min',
      audience: audience ?? 'alla', area: area ?? 'Hisingen', greeting: 'T',
      startsAtMs: 1_797_874_200_000, expiresAtMs, hostLabel: 'T', hostPhone: '0',
      consentNoThirdPartyOrStreetAddress: true,
    });
    const cExp = mk('cExp', undefined, undefined, undefined, 1_797_847_200_000);
    const c1 = mk('c1', 'telefon_5_min', 'alla', 'Hisingen');
    const c2 = mk('c2', 'pa_plats', 'alla', 'Hisingen');
    const c3 = mk('c3', 'video', 'man_eller_par', 'Kortedala Norra');
    const invWatch = mk('invWatch', 'video', 'man_eller_par', 'Angered & Hjällbo');

    const invites = [cExp, c1, c2, c3, invWatch];

    const basePref = {
      includeCitywidePhoneMeetings: true, watchedInviteIds: ['invWatch'],
      highContrast: false, language: 'sv' as const,
    };
    expect(filterInvitesForBoard(invites, { ...basePref, selectedAreas: ['Kortedala Norra'], audienceFilter: 'kvinnor' }, baseNowMs)).toEqual(['c1', 'invWatch']);
    expect(filterInvitesForBoard(invites, { ...basePref, selectedAreas: [], audienceFilter: 'kvinnor' }, baseNowMs)).toEqual(['c1', 'c2', 'invWatch']);
    expect(filterInvitesForBoard(invites, { ...basePref, selectedAreas: [], audienceFilter: 'alla' }, baseNowMs)).toEqual(['c1', 'c2', 'c3', 'invWatch']);
  });
});
