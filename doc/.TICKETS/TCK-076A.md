# TCK-076A: 5-språkig ordbok, kalendergruppering i Europe/Stockholm och missionärernas schemaregler

**Måldomän:** motesbryggan_invite (src/features/motesbryggan_invite/)
**Målfiler:** src/features/motesbryggan_invite/utils/i18nDomainLabels.ts, src/features/motesbryggan_invite/utils/i18nDictionary.ts, src/features/motesbryggan_invite/utils/calendarAndSchedule.ts, src/features/motesbryggan_invite/index.ts
**Förutsättning:** TCK-071 måste vara VERIFIED (samt del 075C1 och del 075C2 för sällskapskrav och publikfilter i motesbryggan_invite).

## 1. MÅL (Zon 1 — 0 % deltagardata, 0 nya npm-beroenden)
Skapa de webbläsarrena logikmodulerna bakom Mötesbryggans klickbara kalendervy:
1. Fem språk (sv, en, es, sw, vi) för domänetiketter och UI-texter inkl. Mosiah 2:17, dagrubriker (Idag / Imorgon / Kommande dagar), P-day/hemkomstnotiser och de skördade texterna till IosPushGuide.tsx.
2. Deterministisk kalendergruppering i tidszonen Europe/Stockholm samt anonymt tavlafilter där publikfilter alltid respekteras även vid tomt områdesfilter, utgångna kort alltid filtreras bort och lokalt bevakade aktiviteter alltid har företräde.
3. Rådgivande bedömning av missionärernas schemaregler: måndag P-day 18:00–21:00, tis–sön 10:00–21:00, hemkomst 21:00 (senast 21:30 vid pågående undervisning, aldrig efter 21:30 eller över midnatt).

## 2. DESTRUKTIVA HANDLINGSSTEG
- Inga befintliga filer eller tester raderas.
- Ändra endast src/features/motesbryggan_invite/index.ts med apply_patch för att re-exportera de tre nya modulerna; skapa de tre nya filerna under utils/ med save_code utan oanvända importer.
- Håll varje .ts-fil strikt under 250 rader (sikta på < 210 rader), använd endast webbläsarren ESM utan Node-importer, utan WebSocket/window och med Zod-validering vid ingångar.

## 3. MEKANISK ACCEPTANS
**Mekanisk Acceptans:**
Ett hermetiskt Vitest-test (i ren Node-miljö utan React/DOM, utan syntetiska spioner och utan WebSocket/window) importerar direkt från ../features/motesbryggan_invite/utils/i18nDomainLabels, ../features/motesbryggan_invite/utils/i18nDictionary, ../features/motesbryggan_invite/utils/calendarAndSchedule samt createInviteCard från ../features/motesbryggan_invite/contracts/inviteSchema, och bevisar med det fasta tidsankaret baseNowMs = 1_797_850_800_000 (måndag 2026-12-21 kl. 12:00 CET i Europe/Stockholm) att:
1. `LANGUAGE_NATIVE_NAMES` innehåller exakt Svenska, English, Español, Kiswahili och Tiếng Việt för sv, en, es, sw, vi. `getLocalizedDomainLabels` returnerar fullständiga icke-tomma etiketter för purposes (vara_en_van, fa_naring_av_guds_ord, hjalpa_andra), meetingModes (telefon_5_min, video, pa_plats), audiences (alla, kvinnor_eller_par, man_eller_par) och audienceFilters (alla, kvinnor, man) för alla 5 språk, och kastar fel vid ogiltig språkkod som fr.
2. `getInviteUiDictionary` returnerar för alla 5 språk en icke-tom ordbok (appTitle, scriptureQuote, scriptureRef, today, tomorrow, upcomingDays, myWatchedActivities, receiveInvitations, filterAreas, citywidePhoneLabel, onlyVisibleToYou, highContrastLabel, emptyBoardMessage, privacyPromise, watchOnMyScreen, watchingOnMyScreen, iosGuideTitle, iosGuideIntro, iosGuideSteps som 3-elementig strängarray, iosGuideInAppBrowserHint, iosGuideDeniedHint, iosGuideDismiss, pushNotSupported, pDayNotice, curfewNotice). För sv gäller exakt:
   - today === 'Idag', tomorrow === 'Imorgon', upcomingDays === 'Kommande dagar', scriptureRef === 'Mosiah 2:17'
   - iosGuideTitle === 'Installera på iPhone / iPad'
   - iosGuideSteps[0] === 'Klicka på Dela-knappen i Safari (fyrkant med pil uppåt).'
   - iosGuideSteps[1] === 'Scrolla ner och välj "Lägg till på hemskärmen".'
   - iosGuideSteps[2] === 'Öppna appen från din hemskärm och anslut aviseringarna igen!'
   - iosGuideInAppBrowserHint === 'Öppna sidan i Safari eller telefonens vanliga webbläsare för att slå på notiser.'
   - iosGuideDismiss === 'Inte nu — jag läser direkt på tavlan'
   Ogiltig språkkod kastar fel.
3. Tidszonsfacit i Europe/Stockholm (STOCKHOLM_TIME_ZONE === 'Europe/Stockholm'): för 1_797_895_800_000 (2026-12-21T23:30:00Z, vilket är 00:30 CET nästa dygn i Stockholm) returnerar `formatStockholmDateKey` exakt '2026-12-22', `formatStockholmTime` exakt '00:30' och `classifyCalendarBucket` med baseNowMs exakt 'imorgon'.
4. Schemaregler via `evaluateMissionarySchedule`:
   - Måndag 14:00 CET (1_797_858_000_000, utan explicit sluttid) ger isMondayPDay === true, windowStartHour === 18, status === 'utanfor_schema' och reason === 'mandag_pday_dagtid'.
   - Måndag 18:30 CET (1_797_874_200_000) ger isMondayPDay === true, status === 'inom_schema' och reason === 'ok'.
   - Tisdag 10:00 CET (1_797_930_000_000) ger isMondayPDay === false, windowStartHour === 10, status === 'inom_schema' och reason === 'ok'.
   - Tisdag 20:30–21:30 CET (1_797_967_800_000 till 1_797_971_400_000) ger status === 'sen_hemkomst_undervisning' och reason === 'sen_hemkomst_undervisning'.
   - Tisdag 20:30–21:45 CET (1_797_967_800_000 till 1_797_972_300_000) ger status === 'utanfor_schema' och reason === 'efter_hemkomst'.
   - Tisdag 23:00–00:30 CET nästa dygn (1_797_976_800_000 till 1_797_982_200_000) ger status === 'utanfor_schema' och reason === 'efter_hemkomst'.
5. `groupInvitesByCalendar` med baseNowMs på 4 kort i området Hisingen — ett utgånget (expiresAtMs 1_797_847_200_000), måndag 18:30 (1_797_874_200_000), tisdag 10:00 (1_797_930_000_000) och onsdag 2026-12-23 15:00 CET (1_798_034_400_000) — exkluderar det utgångna kortet och returnerar { idag, imorgon, kommande_dagar } med 1 kort i varje grupp sorterat stigande på startsAtMs.
6. `filterInvitesForBoard` anropas alltid med 3 argument (invites, preference, nowMs — default för nowMs i källkoden ska vara aktuell tid, aldrig kortens starttid). Testa med baseNowMs på 5 kort: cExp (utgånget med expiresAtMs 1_797_847_200_000), c1 (Hisingen, telefon_5_min, audience 'alla'), c2 (Hisingen, pa_plats, audience 'alla'), c3 (Kortedala Norra, video, audience 'man_eller_par') och inv-watch (Angered & Hjällbo, video, audience 'man_eller_par'):
   - Med selectedAreas ['Kortedala Norra'], includeCitywidePhoneMeetings true, audienceFilter 'kvinnor', watchedInviteIds ['inv-watch'] och baseNowMs returneras exakt ['c1', 'inv-watch'] (cExp, c2 och c3 filtreras bort).
   - Med selectedAreas [], includeCitywidePhoneMeetings true, audienceFilter 'kvinnor', watchedInviteIds ['inv-watch'] och baseNowMs returneras exakt ['c1', 'c2', 'inv-watch'] (publikfiltret 'kvinnor' filtrerar fortfarande bort c3 trots tomt områdesfilter!).
   - Med selectedAreas [], includeCitywidePhoneMeetings true, audienceFilter 'alla', watchedInviteIds ['inv-watch'] och baseNowMs returneras exakt ['c1', 'c2', 'c3', 'inv-watch'] (cExp förblir bortfiltrerat).
7. src/features/motesbryggan_invite/index.ts re-exporterar samtliga tre nya moduler och pnpm verify passerar med exit 0.

## 4. SCENARIOTRIAD
- **ATT FÖLJA:** Besökare på alla fem språk möts av varma, tydliga kalendergrupper i svensk tid (Idag, Imorgon, Kommande dagar), exakta skördade iPhone-hjälptexter och rådgivande schemavägledning för måndag P-day och hemkomsttider.
- **ATT VÄNDA OM:** Inga personuppgifter, inga externa bibliotek, inga UTC-glidningar kring svensk midnatt och inga publikfilter som tyst slås av vid tomt områdesfilter får passera; utgångna kort rensas alltid.
- **ATT FÖRLIKAS:** Språkval och anonyma områdes-/publikfilter hjälper varje besökare utan att någonsin dölja lokalt bevakade aktiviteter eller tvinga in någon i ett konto.
