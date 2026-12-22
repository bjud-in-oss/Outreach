import { describe, it, expect } from 'vitest';
import {
  evaluatePlatformPushSupport,
  readBrowserPushEnvironment,
} from '../utils/platformPushSupport';
import {
  filterInvitesForBoard,
  evaluateMissionarySchedule,
} from '../utils/calendarAndSchedule';
import { createInviteCard } from '../contracts/inviteSchema';
import type { AreaFilterPreference } from '../contracts/inviteSchema';

type BoardFilterPreference = Pick<
  AreaFilterPreference,
  'selectedAreas' | 'includeCitywidePhoneMeetings' | 'audienceFilter' | 'watchedInviteIds'
>;

describe('TCK-076A2 - Härdning av iPadOS-detektion, isolerad miljöläsare och kalender-/schemalogik', () => {
  describe('iPadOS skrivbords-UA och isolerad miljöläsare', () => {
    it('skall hantera iPadOS skrivbords-UA korrekt utan att ge felaktig unsupported', () => {
      // icke-standalone iPadOS skrivbords-UA
      const ipadDesktopEnv = {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)',
        maxTouchPoints: 5,
        isStandalone: false,
        hasServiceWorker: false,
        hasPushManager: false,
        hasNotificationApi: false,
        notificationPermission: 'unsupported' as const,
      };
      const result1 = evaluatePlatformPushSupport(ipadDesktopEnv);
      expect(result1).toEqual({
        status: 'needs_ios_home_screen',
        canSubscribeNow: false,
        detectedPlatform: 'ios',
        iosVersion: null,
      });

      // standalone iPadOS skrivbords-UA med alla push APIer
      const ipadDesktopReadyEnv = {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)',
        maxTouchPoints: 5,
        isStandalone: true,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotificationApi: true,
        notificationPermission: 'default' as const,
      };
      const result2 = evaluatePlatformPushSupport(ipadDesktopReadyEnv);
      expect(result2).toEqual({
        status: 'ready',
        canSubscribeNow: true,
        detectedPlatform: 'ios',
        iosVersion: null,
      });

      // Känd iOS under 16.4 skall ge unsupported även med mobil UA
      const legacyIosEnv = {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15',
        maxTouchPoints: 5,
        isStandalone: true,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotificationApi: true,
        notificationPermission: 'default' as const,
      };
      const result3 = evaluatePlatformPushSupport(legacyIosEnv);
      expect(result3.status).toBe('unsupported');
    });

    it('skall isolerat läsa miljö från explicit env object utan fallback på window', () => {
      const explicitEnv = {
        navigator: {
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
          maxTouchPoints: 5,
          standalone: true,
        },
      };
      const envSnapshot = readBrowserPushEnvironment(explicitEnv);
      expect(envSnapshot).toEqual({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        maxTouchPoints: 5,
        isStandalone: true,
        hasServiceWorker: false,
        hasPushManager: false,
        hasNotificationApi: false,
        notificationPermission: 'unsupported',
      } as const);
    });
  });

  describe('Publikrespekt och filtrering på anslagstavla', () => {
    it('skall exkludera stadsomfattande telefonmöte för fel målgrupp men inkludera vid watching eller matchande målgrupp', () => {
      const citywidePhoneCard = createInviteCard({
        id: 'citywide-phone-1',
        purpose: 'vara_en_van',
        meetingMode: 'telefon_5_min',
        audience: 'man_eller_par',
        area: 'Hisingen',
        greeting: 'Stadsövergripande telefonsamtal för bröder',
        startsAtMs: 1_797_874_200_000,
        expiresAtMs: 1_797_877_800_000,
        hostLabel: 'Bror Markus',
        hostPhone: '0701122334',
        consentNoThirdPartyOrStreetAddress: true,
      });

      const baseNowMs = 1_797_850_800_000;

      // När audienceFilter är 'kvinnor' och includeCitywidePhoneMeetings är true -> exkluderas
      const preferenceKvinnor: BoardFilterPreference = {
        selectedAreas: [],
        includeCitywidePhoneMeetings: true,
        audienceFilter: 'kvinnor',
        watchedInviteIds: [],
      };
      const filteredOut = filterInvitesForBoard([citywidePhoneCard], preferenceKvinnor, baseNowMs);
      expect(filteredOut).toHaveLength(0);

      // När id finns i watchedInviteIds -> inkluderas trots kvinnofilter
      const preferenceKvinnorWatched: BoardFilterPreference = {
        selectedAreas: [],
        includeCitywidePhoneMeetings: true,
        audienceFilter: 'kvinnor',
        watchedInviteIds: ['citywide-phone-1'],
      };
      const includedByWatch = filterInvitesForBoard([citywidePhoneCard], preferenceKvinnorWatched, baseNowMs);
      expect(includedByWatch).toHaveLength(1);
      expect(includedByWatch[0].id).toBe('citywide-phone-1');

      // När audienceFilter är 'man' -> inkluderas
      const preferenceMan: BoardFilterPreference = {
        selectedAreas: [],
        includeCitywidePhoneMeetings: true,
        audienceFilter: 'man',
        watchedInviteIds: [],
      };
      const includedByMan = filterInvitesForBoard([citywidePhoneCard], preferenceMan, baseNowMs);
      expect(includedByMan).toHaveLength(1);

      // När audienceFilter är 'alla' -> inkluderas
      const preferenceAlla: BoardFilterPreference = {
        selectedAreas: [],
        includeCitywidePhoneMeetings: true,
        audienceFilter: 'alla',
        watchedInviteIds: [],
      };
      const includedByAll = filterInvitesForBoard([citywidePhoneCard], preferenceAlla, baseNowMs);
      expect(includedByAll).toHaveLength(1);
    });
  });

  describe('Sen hemkomst på sluttid i missionary-schema', () => {
    it('skall hantera schema-avslut efter 21:00 men senast 21:30 för olika tidszoner', () => {
      // (a) Vintertid (CET) tisdag 2026-12-22
      // 20:00 - 21:00 => inom_schema
      const winterOnTime = evaluateMissionarySchedule(1_797_966_000_000, 1_797_969_600_000);
      expect(winterOnTime.status).toBe('inom_schema');

      // 20:00 - 21:15 => sen_hemkomst_undervisning
      const winterLate = evaluateMissionarySchedule(1_797_966_000_000, 1_797_970_500_000);
      expect(winterLate.status).toBe('sen_hemkomst_undervisning');
      expect(winterLate.reason).toBe('sen_hemkomst_undervisning');

      // (b) Sommartid (CEST) tisdag 2026-07-07
      // 20:00 - 21:15 => sen_hemkomst_undervisning
      const summerLate = evaluateMissionarySchedule(1_783_447_200_000, 1_783_451_700_000);
      expect(summerLate.status).toBe('sen_hemkomst_undervisning');
      expect(summerLate.reason).toBe('sen_hemkomst_undervisning');
    });
  });
});
