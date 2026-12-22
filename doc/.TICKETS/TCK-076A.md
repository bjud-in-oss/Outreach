# TCK-076A: 5-språkig ordbok, kalendergruppering i Europe/Stockholm och missionärernas schemaregler

**Måldomän:** motesbryggan_invite (src/features/motesbryggan_invite/)
**Målfiler:** src/features/motesbryggan_invite/utils/i18nDomainLabels.ts, src/features/motesbryggan_invite/utils/i18nDictionary.ts, src/features/motesbryggan_invite/utils/calendarAndSchedule.ts, src/features/motesbryggan_invite/index.ts
**Förutsättning:** TCK-071 måste vara VERIFIED (samt del 075C1 och del 075C2 för sällskapskrav och publikfilter).

## 1. MÅL (Zon 1 — 0 % deltagardata, 0 nya npm-beroenden)
Skapa de webbläsarrena logikmodulerna för Mötesbryggans klickbara kalendervy:
1. Strikt typade domänetiketter på 5 språk (sv, en, es, sw, vi) mot exakt de enum-nycklar som finns i contracts/inviteSchema.ts.
2. Fem-språkig UI-ordbok inkl. Mosiah 2:17, dagrubriker (Idag / Imorgon / Kommande dagar), P-day/hemkomstnotiser och de skördade texterna för IosPushGuide.tsx.
3. Generell, DST-säker kalendergruppering i Europe/Stockholm (utan hårdkodade tidsstämplar), anonymt tavlafilter som returnerar InviteCard[] och rådgivande schemaregler (måndag P-day 18:00–21:00, tis–sön 10:00–21:00, sen hemkomst 21:01–21:30, ej efter 21:30 eller över midnatt).

## 2. DESTRUKTIVA HANDLINGSSTEG
- Inga befintliga filer eller tester raderas.
- Rör ALDRIG src/features/motesbryggan_invite/contracts/inviteSchema.ts (tidsinvarianten expiresAtMs > startsAtMs ska vara orörd).
- Ändra endast src/features/motesbryggan_invite/index.ts med apply_patch för att re-exportera de tre nya modulerna; skapa de tre nya filerna under utils/ med save_code utan oanvända importer och under 250 rader per fil.

## 3. MEKANISK ACCEPTANS
**Mekanisk Acceptans:**
Ren Node-miljö utan React/DOM, utan WebSocket/window och utan syntetiska spioner. Importera direkt från ../features/motesbryggan_invite/utils/i18nDomainLabels, ../features/motesbryggan_invite/utils/i18nDictionary, ../features/motesbryggan_invite/utils/calendarAndSchedule samt createInviteCard från ../features/motesbryggan_invite/contracts/inviteSchema. Fast tidsankare: baseNowMs = 1_797_850_800_000 (måndag 2026-12-21 kl. 12:00 CET). Bevisa att:
1. `LANGUAGE_NATIVE_NAMES` har exakt Svenska, English, Español, Kiswahili och Tiếng Việt. `getLocalizedDomainLabels` returnerar strikt typade Record<InvitePurpose, string>, Record<MeetingMode, string>, Record<InviteAudience, string> och Record<AudienceFilter, string> för alla 5 språk. Verifiera för varje språk uttryckliga icke-tomma nyckeluppslag på purposes.vara_en_van, purposes.fa_naring_av_guds_ord, purposes.hjalpa_andra, meetingModes.telefon_5_min, meetingModes.video, meetingModes.pa_plats, audiences.alla, audiences.kvinnor_eller_par, audiences.man_eller_par, audienceFilters.alla, audienceFilters.kvinnor och audienceFilters.man. Ogiltig språkkod som fr kastar fel.
2. `getInviteUiDictionary` returnerar för alla 5 språk en icke-tom ordbok (appTitle, scriptureQuote, scriptureRef, today, tomorrow, upcomingDays, myWatchedActivities, receiveInvitations, filterAreas, citywidePhoneLabel, onlyVisibleToYou, highContrastLabel, emptyBoardMessage, privacyPromise, watchOnMyScreen, watchingOnMyScreen, iosGuideTitle, iosGuideIntro, iosGuideSteps som 3-elementig strängarray, iosGuideInAppBrowserHint, iosGuideDeniedHint, iosGuideDismiss, pushNotSupported, pDayNotice, curfewNotice). För sv gäller exakt:
   - today === 'Idag', tomorrow === 'Imorgon', upcomingDays === 'Kommande dagar', scriptureRef === 'Mosiah 2:17'
   - iosGuideTitle === 'Installera på iPhone / iPad'
   - iosGuideSteps[0] === 'Klicka på Dela-knappen i Safari (fyrkant med pil uppåt).'
   - iosGuideSteps[1] === 'Scrolla ner och välj "Lägg till på hemskärmen".'
   - iosGuideSteps[2] === 'Öppna appen från din hemskärm och anslut aviseringarna igen!'
   - iosGuideInAppBrowserHint === 'Öppna sidan i Safari eller telefonens vanliga webbläsare för att slå på notiser.'
   - iosGuideDismiss === 'Inte nu — jag läser direkt på tavlan'
   Ogiltig språkkod kastar fel.
3. Tidszonsfacit i Europe/Stockholm (`STOCKHOLM_TIME_ZONE` === 'Europe/Stockholm', använd hourCycle h23): för 1_797_895_800_000 (2026-12-21T23:30:00Z = 00:30 CET tisdag) ger `formatStockholmDateKey` exakt '2026-12-22', `formatStockholmTime` exakt '00:30' och `classifyCalendarBucket` med baseNowMs exakt 'imorgon'.
4. Generella schemaregler via `evaluateMissionarySchedule` utan hårdkodade tidsstämplar (status: inom_schema | sen_hemkomst_undervisning | utanfor_schema; reason: ok | mandag_pday_dagtid | fore_schema | sen_hemkomst_undervisning | efter_hemkomst):
   - Måndag vintertid 14:00 CET (1_797_858_000_000): isMondayPDay true, windowStartHour 18, status 'utanfor_schema', reason 'mandag_pday_dagtid'.
   - Måndag sommartid 18:00 CEST (1_783_353_600_000): isMondayPDay true, windowStartHour 18, status 'inom_schema', reason 'ok'.
   - Tisdag vintertid 09:30 CET (1_797_928_200_000) OCH tisdag sommartid 09:30 CEST (1_783_409_400_000): isMondayPDay false, windowStartHour 10, status 'utanfor_schema', reason 'fore_schema'.
   - Tisdag 10:00 CET (1_797_930_000_000): status 'inom_schema', reason 'ok'.
   - Tisdag 20:30–21:30 CET (1_797_967_800_000 till 1_797_971_400_000): status 'sen_hemkomst_undervisning', reason 'sen_hemkomst_undervisning'.
   - Tisdag 20:30–21:45 CET (1_797_967_800_000 till 1_797_972_300_000): status 'utanfor_schema', reason 'efter_hemkomst'.
   - Midnattsspill i både CET (23:00–00:30: 1_797_976_800_000 till 1_797_982_200_000) OCH CEST (22:30–00:15: 1_783_456_200_000 till 1_783_462_500_000): båda ger status 'utanfor_schema', reason 'efter_hemkomst'.
5. `groupInvitesByCalendar` med baseNowMs på 4 kort i Hisingen — cExp (startsAtMs 1_797_840_000_000, expiresAtMs 1_797_847_200_000), cMon (1_797_874_200_000), cTue (1_797_930_000_000) och cWed (1_798_034_400_000) — exkluderar cExp och returnerar { idag, imorgon, kommande_dagar } med 1 kort i varje grupp sorterat stigande på startsAtMs.
6. `filterInvitesForBoard` har returtyp InviteCard[] (aldrig bara ID-strängar) och default nowMs = aktuell tid. Anropa alltid med 3 argument (invites, preference, baseNowMs) på 5 giltiga kort där cExp har startsAtMs 1_797_840_000_000 och expiresAtMs 1_797_847_200_000 (strikt expiresAtMs > startsAtMs), samt c1 (Hisingen, telefon_5_min, alla), c2 (Hisingen, pa_plats, alla), c3 (Kortedala Norra, video, man_eller_par) och inv-watch (Angered & Hjällbo, video, man_eller_par):
   - selectedAreas ['Kortedala Norra'], includeCitywidePhoneMeetings true, audienceFilter 'kvinnor', watchedInviteIds ['inv-watch'] -> kort-ID exakt ['c1', 'inv-watch'].
   - selectedAreas [], includeCitywidePhoneMeetings true, audienceFilter 'kvinnor', watchedInviteIds ['inv-watch'] -> kort-ID exakt ['c1', 'c2', 'inv-watch'].
   - selectedAreas [], includeCitywidePhoneMeetings true, audienceFilter 'alla', watchedInviteIds ['inv-watch'] -> kort-ID exakt ['c1', 'c2', 'c3', 'inv-watch'].
7. src/features/motesbryggan_invite/index.ts re-exporterar samtliga tre nya moduler och pnpm verify passerar med exit 0.

## 4. SCENARIOTRIAD
- **ATT FÖLJA:** Besökare på alla fem språk möts av riktiga domänetiketter, tydliga kalendergrupper i svensk tid, skördade iPhone-hjälptexter och äkta rådgivning för måndag P-day och kvällshemkomst året runt.
- **ATT VÄNDA OM:** Inga hårdkodade tidsstämplar, inga lösa påhittade nycklar, inga skador på inviteSchema.ts och inga utgångna kort eller avstängda publikfilter får passera.
- **ATT FÖRLIKAS:** Språkval och anonyma områdes-/publikfilter hjälper varje besökare i Zon 1 utan att någonsin dölja lokalt bevakade aktiviteter.
