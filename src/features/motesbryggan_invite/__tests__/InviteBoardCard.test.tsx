import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import {
  createInviteCard,
  OpenInviteBoard,
  InviteBoardCard,
  BoardPushAndFilterPanel,
} from '..';
import { AreaFilterPreference } from '../contracts/inviteSchema';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';

afterEach(cleanup);

describe('TCK-076C2 OpenInviteBoard and InviteBoardCard Hermetic Tests', () => {
  const baseNowMs = 1_797_850_800_000;
  const pushSupport: PlatformPushSupportResult = {
    status: 'ready',
    canSubscribeNow: true,
    detectedPlatform: 'android',
    iosVersion: null,
  };

  const sampleCard1 = createInviteCard({
    purpose: 'vara_en_van',
    area: 'Hisingen',
    greeting: 'Hej på dig',
    startsAtMs: 1_797_874_200_000,
    expiresAtMs: 1_797_890_000_000,
    hostLabel: 'Äldste Svensson',
    hostPhone: '0700000000',
    consentNoThirdPartyOrStreetAddress: true,
  });

  const sampleCard2 = createInviteCard({
    purpose: 'fa_naring_av_guds_ord',
    area: 'Kortedala Norra',
    greeting: 'Läs Mormons bok',
    startsAtMs: 1_797_930_000_000,
    expiresAtMs: 1_797_950_000_000,
    hostLabel: 'Syster Andersson',
    hostPhone: '0700000001',
    consentNoThirdPartyOrStreetAddress: true,
  });

  const sampleCard3 = createInviteCard({
    purpose: 'hjalpa_andra',
    area: 'Utby & Utbynäs',
    greeting: 'Hjälp med flytt',
    startsAtMs: 1_798_034_400_000,
    expiresAtMs: 1_798_060_000_000,
    hostLabel: 'Bror Lindgren',
    hostPhone: '0700000002',
    consentNoThirdPartyOrStreetAddress: true,
  });

  const expiredCard = createInviteCard({
    purpose: 'vara_en_van',
    area: 'Kungälv',
    greeting: 'Gammal inbjudan',
    startsAtMs: 1_797_840_000_000,
    expiresAtMs: 1_797_847_200_000,
    hostLabel: 'Bror Utgången',
    hostPhone: '0700000003',
    consentNoThirdPartyOrStreetAddress: true,
  });

  const allCards = [expiredCard, sampleCard1, sampleCard2, sampleCard3];

  test('renders OpenInviteBoard with calendar grouping and no expired cards', () => {
    let lastPreference: AreaFilterPreference | null = null;
    let subscribeCalled = false;
    let selectedInvite: typeof sampleCard1 | null = null;

    const initialPref: AreaFilterPreference = {
      selectedAreas: [],
      audienceFilter: 'alla',
      includeCitywidePhoneMeetings: true,
      language: 'sv',
      highContrast: false,
      watchedInviteIds: [],
    };

    render(
      <OpenInviteBoard
        invites={allCards}
        baseNowMs={baseNowMs}
        preference={initialPref}
        onChangePreference={(pref) => {
          lastPreference = pref;
        }}
        pushSupport={pushSupport}
        isPushSubscribed={false}
        onSubscribePush={() => {
          subscribeCalled = true;
        }}
        onSelectInvite={(inv) => {
          selectedInvite = inv;
        }}
      />
    );

    const mainElement = screen.getByRole('main');
    expect(mainElement.getAttribute('data-high-contrast')).toBe('false');
    expect(mainElement.getAttribute('data-language')).toBe('sv');

    expect(screen.getByText('Mötesbryggan')).toBeTruthy();
    expect(screen.getByText('När ni är i era medmänniskors tjänst är ni helt enkelt i er Guds tjänst.')).toBeTruthy();
    expect(screen.getByText('Mosiah 2:17')).toBeTruthy();

    expect(screen.getByText('Svenska')).toBeTruthy();
    expect(screen.getByText('English')).toBeTruthy();
    expect(screen.getByText('Español')).toBeTruthy();
    expect(screen.getByText('Kiswahili')).toBeTruthy();
    expect(screen.getByText('Tiếng Việt')).toBeTruthy();

    expect(screen.getByText('Högkontrastläge för maximal läsbarhet')).toBeTruthy();

    expect(screen.getByText('Ingen sparning av tredje mans uppgifter eller gatunamn.')).toBeTruthy();

    const sections = screen.getAllByRole('region');
    const idagSection = sections.find((s) => s.getAttribute('data-calendar-bucket') === 'idag');
    const imorgonSection = sections.find((s) => s.getAttribute('data-calendar-bucket') === 'imorgon');
    const kommandeSection = sections.find((s) => s.getAttribute('data-calendar-bucket') === 'kommande_dagar');

    expect(idagSection).toBeTruthy();
    expect(imorgonSection).toBeTruthy();
    expect(kommandeSection).toBeTruthy();

    expect(idagSection?.textContent?.includes('18:30')).toBe(true);
    expect(imorgonSection?.textContent?.includes('10:00')).toBe(true);
    expect(kommandeSection?.textContent?.includes('15:00')).toBe(true);

    expect(screen.queryByText('Gammal inbjudan')).toBeNull();
  });

  test('handles watching invites and language switching correctly', () => {
    const activePrefWithWatch: AreaFilterPreference = {
      selectedAreas: [],
      audienceFilter: 'alla',
      includeCitywidePhoneMeetings: true,
      language: 'en',
      highContrast: true,
      watchedInviteIds: [sampleCard1.id],
    };

    render(
      <OpenInviteBoard
        invites={allCards}
        baseNowMs={baseNowMs}
        preference={activePrefWithWatch}
        onChangePreference={() => {}}
        pushSupport={pushSupport}
        isPushSubscribed={true}
        onSubscribePush={() => {}}
        onUnsubscribePush={() => {}}
      />
    );

    const mainElement = screen.getByRole('main');
    expect(mainElement.getAttribute('data-high-contrast')).toBe('true');
    expect(mainElement.getAttribute('data-language')).toBe('en');

    expect(screen.getByText('My watched activities')).toBeTruthy();

    const watchButtons = screen.getAllByText('Watching on my screen');
    expect(watchButtons.length > 0).toBe(true);
    for (const btn of watchButtons) {
      expect(btn.getAttribute('aria-pressed')).toBe('true');
    }
  });

  test('render InviteBoardCard directly', () => {
    let toggledId: string | null = null;
    let selected: any = null;

    render(
      <InviteBoardCard
        invite={sampleCard1}
        language="sv"
        isWatched={false}
        onToggleWatch={(id) => {
          toggledId = id;
        }}
        onSelectInvite={(inv) => {
          selected = inv;
        }}
      />
    );

    expect(screen.getByText('Hej på dig')).toBeTruthy();
    expect(screen.getByText('Äldste Svensson')).toBeTruthy();

    const watchBtn = screen.getByText('Bevaka på min skärm');
    expect(watchBtn).toBeTruthy();
    expect(watchBtn.getAttribute('aria-pressed')).toBe('false');
  });

  test('renders empty state message when no invites match', () => {
    const emptyPref: AreaFilterPreference = {
      selectedAreas: ['Kungälv'],
      audienceFilter: 'alla',
      includeCitywidePhoneMeetings: false,
      language: 'sv',
      highContrast: false,
      watchedInviteIds: [],
    };

    render(
      <OpenInviteBoard
        invites={allCards}
        baseNowMs={baseNowMs}
        preference={emptyPref}
        onChangePreference={() => {}}
        pushSupport={pushSupport}
        isPushSubscribed={false}
        onSubscribePush={() => {}}
      />
    );

    expect(screen.getByText('Inga inbjudningar matchar dina val just nu.')).toBeTruthy();
  });
});
