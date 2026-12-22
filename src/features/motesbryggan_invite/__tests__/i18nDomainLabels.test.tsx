import { describe, it, expect } from 'vitest';
import { createInviteCard, InviteCard } from '../contracts/inviteSchema';
import { LANGUAGE_NATIVE_NAMES, getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import { STOCKHOLM_TIME_ZONE, formatStockholmDateKey, formatStockholmTime, classifyCalendarBucket, evaluateMissionarySchedule, groupInvitesByCalendar, filterInvitesForBoard } from '../utils/calendarAndSchedule';

describe('TCK-076A: Femspråkig ordbok, kalendergruppering och missionärsschemasystem', () => {
  const baseNowMs = 1_797_850_800_000;

  it('ska verifiera runtime anchor och grundläggande tidsuppslag', () => {
    expect(new Date(baseNowMs).getTime()).toBe(baseNowMs);
  });

  it('1. ska validera 5-språkiga domänetiketter och strikta nyckeluppslag', () => {
    expect(LANGUAGE_NATIVE_NAMES).toEqual({ sv: 'Svenska', en: 'English', es: 'Español', sw: 'Kiswahili', vi: 'Tiếng Việt' });
    (['sv', 'en', 'es', 'sw', 'vi'] as const).forEach(lang => {
      const labels = getLocalizedDomainLabels(lang);
      expect(labels.purposes.vara_en_van).toBeTruthy();
      expect(labels.purposes.fa_naring_av_guds_ord).toBeTruthy();
      expect(labels.purposes.hjalpa_andra).toBeTruthy();
      expect(labels.meetingModes.telefon_5_min).toBeTruthy();
      expect(labels.meetingModes.video).toBeTruthy();
      expect(labels.meetingModes.pa_plats).toBeTruthy();
      expect(labels.audiences.alla).toBeTruthy();
      expect(labels.audiences.kvinnor_eller_par).toBeTruthy();
      expect(labels.audiences.man_eller_par).toBeTruthy();
      expect(labels.audienceFilters.alla).toBeTruthy();
      expect(labels.audienceFilters.kvinnor).toBeTruthy();
      expect(labels.audienceFilters.man).toBeTruthy();
    });
    expect(() => getLocalizedDomainLabels('fr')).toThrow();
  });

  it('2. ska validera 5-språkig UI-ordbok med specifika krav för svenska', () => {
    (['sv', 'en', 'es', 'sw', 'vi'] as const).forEach(lang => {
      const d = getInviteUiDictionary(lang);
      expect([d.appTitle, d.scriptureQuote, d.scriptureRef, d.today, d.tomorrow, d.upcomingDays, d.myWatchedActivities, d.receiveInvitations, d.filterAreas, d.citywidePhoneLabel, d.onlyVisibleToYou, d.highContrastLabel, d.emptyBoardMessage, d.privacyPromise, d.watchOnMyScreen, d.watchingOnMyScreen, d.iosGuideTitle, d.iosGuideIntro, d.iosGuideInAppBrowserHint, d.iosGuideDeniedHint, d.iosGuideDismiss, d.pushNotSupported, d.pDayNotice, d.curfewNotice].every(Boolean)).toBe(true);
      expect(Array.isArray(d.iosGuideSteps) && d.iosGuideSteps.length === 3).toBe(true);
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
    expect(() => getInviteUiDictionary('fr')).toThrow();
  });

  it('3. ska verifiera DST-säker tidszonsformatering och klassificering', () => {
    expect(STOCKHOLM_TIME_ZONE).toBe('Europe/Stockholm');
    const ts = 1_797_895_800_000;
    expect(formatStockholmDateKey(ts)).toBe('2026-12-22');
    expect(formatStockholmTime(ts)).toBe('00:30');
    expect(classifyCalendarBucket(ts, baseNowMs)).toBe('imorgon');
  });

  it('4. ska utvärdera generella missionärsschemaregler utan hårdkodade tidsstämplar', () => {
    const r1 = evaluateMissionarySchedule(1_797_858_000_000);
    expect(r1.isMondayPDay).toBe(true);
    expect(r1.status).toBe('utanfor_schema');
    expect(r1.reason).toBe('mandag_pday_dagtid');

    const r2 = evaluateMissionarySchedule(1_783_353_600_000);
    expect(r2.isMondayPDay).toBe(true);
    expect(r2.status).toBe('inom_schema');
    expect(r2.reason).toBe('ok');

    const r3 = evaluateMissionarySchedule(1_797_928_200_000);
    expect(r3.isMondayPDay).toBe(false);
    expect(r3.status).toBe('utanfor_schema');
    expect(r3.reason).toBe('fore_schema');

    const r4 = evaluateMissionarySchedule(1_783_409_400_000);
    expect(r4.isMondayPDay).toBe(false);
    expect(r4.status).toBe('utanfor_schema');
    expect(r4.reason).toBe('fore_schema');

    const r5 = evaluateMissionarySchedule(1_797_930_000_000);
    expect(r5.status).toBe('inom_schema');
    expect(r5.reason).toBe('ok');

    const r6 = evaluateMissionarySchedule(1_797_967_800_000, 1_797_971_400_000);
    expect(r6.status).toBe('sen_hemkomst_undervisning');
    expect(r6.reason).toBe('sen_hemkomst_undervisning');

    const r7 = evaluateMissionarySchedule(1_797_967_800_000, 1_797_972_300_000);
    expect(r7.status).toBe('utanfor_schema');
    expect(r7.reason).toBe('efter_hemkomst');

    const r8 = evaluateMissionarySchedule(1_797_976_800_000, 1_797_982_200_000);
    expect(r8.status).toBe('utanfor_schema');
    expect(r8.reason).toBe('efter_hemkomst');

    const r9 = evaluateMissionarySchedule(1_783_456_200_000, 1_783_462_500_000);
    expect(r9.status).toBe('utanfor_schema');
    expect(r9.reason).toBe('efter_hemkomst');
  });

  it('5. ska gruppera inbjudningar korrekt och exkludera utgångna kort', () => {
    const common = { greeting: 'Hej', hostLabel: 'Äldste', hostPhone: '070', consentNoThirdPartyOrStreetAddress: true as const, area: 'Hisingen' as const, purpose: 'vara_en_van' as const };
    const cExp = createInviteCard({ ...common, id: 'cExp', startsAtMs: 1_797_840_000_000, expiresAtMs: 1_797_847_200_000 });
    const cMon = createInviteCard({ ...common, id: 'cMon', startsAtMs: 1_797_874_200_000 });
    const cTue = createInviteCard({ ...common, id: 'cTue', startsAtMs: 1_797_930_000_000 });
    const cWed = createInviteCard({ ...common, id: 'cWed', startsAtMs: 1_798_034_400_000 });

    const grouped = groupInvitesByCalendar([cExp, cMon, cTue, cWed], baseNowMs);
    expect(grouped.idag.map(i => i.id)).toEqual(['cMon']);
    expect(grouped.imorgon.map(i => i.id)).toEqual(['cTue']);
    expect(grouped.kommande_dagar.map(i => i.id)).toEqual(['cWed']);
  });

  it('6. ska filtrera inbjudningar för tavlan baserat på områden och publik', () => {
    const common = { greeting: 'Välkomna', hostLabel: 'Miss', hostPhone: '070', consentNoThirdPartyOrStreetAddress: true as const, purpose: 'vara_en_van' as const };
    const cExp = createInviteCard({ ...common, id: 'cExp', area: 'Hisingen', startsAtMs: 1_797_840_000_000, expiresAtMs: 1_797_847_200_000 });
    const c1 = createInviteCard({ ...common, id: 'c1', area: 'Hisingen', meetingMode: 'telefon_5_min', audience: 'alla', startsAtMs: 1_797_874_200_000 });
    const c2 = createInviteCard({ ...common, id: 'c2', area: 'Hisingen', meetingMode: 'pa_plats', audience: 'alla', startsAtMs: 1_797_876_000_000 });
    const c3 = createInviteCard({ ...common, id: 'c3', area: 'Kortedala Norra', meetingMode: 'video', audience: 'man_eller_par', startsAtMs: 1_797_878_000_000 });
    const invWatch = createInviteCard({ ...common, id: 'inv-watch', area: 'Angered & Hjällbo', meetingMode: 'video', audience: 'man_eller_par', startsAtMs: 1_797_880_000_000 });

    const all = [cExp, c1, c2, c3, invWatch];

    const rA = filterInvitesForBoard(all, { selectedAreas: ['Kortedala Norra'], includeCitywidePhoneMeetings: true, audienceFilter: 'kvinnor', watchedInviteIds: ['inv-watch'] }, baseNowMs);
    expect(rA.map(i => i.id)).toEqual(['c1', 'inv-watch']);

    const rB = filterInvitesForBoard(all, { selectedAreas: [], includeCitywidePhoneMeetings: true, audienceFilter: 'kvinnor', watchedInviteIds: ['inv-watch'] }, baseNowMs);
    expect(rB.map(i => i.id)).toEqual(['c1', 'c2', 'inv-watch']);

    const rC = filterInvitesForBoard(all, { selectedAreas: [], includeCitywidePhoneMeetings: true, audienceFilter: 'alla', watchedInviteIds: ['inv-watch'] }, baseNowMs);
    expect(rC.map(i => i.id)).toEqual(['c1', 'c2', 'c3', 'inv-watch']);
  });
});
