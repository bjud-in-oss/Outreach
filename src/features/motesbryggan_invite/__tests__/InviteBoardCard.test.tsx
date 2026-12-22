import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import {
  createInviteCard,
  AreaFilterPreference,
  GoteborgArea,
  InviteBoardCard,
  OpenInviteBoard,
  PlatformPushSupportResult,
} from '..';

const baseNowMs = 1_797_850_800_000; // Måndag 2026-12-21 kl. 12:00 CET

describe('TCK-076C2: Open Invite Board & Card Tests', () => {
  afterEach(() => {
    cleanup();
  });

  it('verifies InviteBoardCard displays all necessary details', () => {
    const invite = createInviteCard({
      purpose: 'vara_en_van',
      audience: 'alla',
      area: 'Hisingen',
      generalSpot: 'Vid Backaplan',
      greeting: 'Hej! Vill du ta en fika och prata om livet?',
      startsAtMs: 1_797_874_200_000,
      hostLabel: 'Missionär Söderberg',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true,
    });

    const { getByText } = render(
      <InviteBoardCard
        invite={invite}
        isWatched={false}
        onToggleWatch={() => {}}
      />
    );

    expect(getByText('Vara en vän')).toBeDefined();
    expect(getByText('Telefon (5 min varsel)')).toBeDefined();
    expect(getByText('Alla välkomna (även familj / par)')).toBeDefined();
    expect(getByText('18:30')).toBeDefined();
    expect(getByText('Hisingen')).toBeDefined();
    expect(getByText('Vid Backaplan')).toBeDefined();
    expect(getByText('Hej! Vill du ta en fika och prata om livet?')).toBeDefined();
    expect(getByText('Missionär Söderberg')).toBeDefined();

    const watchBtn = screen.getByRole('button', { name: 'Bevaka på min skärm' });
    expect(watchBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('verifies OpenInviteBoard calendar grouping, filtering, and watcher interactions', () => {
    const expiredInvite = createInviteCard({
      purpose: 'vara_en_van',
      area: 'Hisingen',
      greeting: 'Utgånget möte',
      startsAtMs: 1_797_840_000_000,
      hostLabel: 'Missionär 1',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true,
      expiresAtMs: 1_797_847_200_000,
      id: 'exp-1',
    });

    const idagInvite = createInviteCard({
      purpose: 'vara_en_van',
      area: 'Hisingen',
      greeting: 'Idag möte',
      startsAtMs: 1_797_874_200_000,
      hostLabel: 'Missionär 2',
      hostPhone: '+46701234568',
      consentNoThirdPartyOrStreetAddress: true,
      id: 'idag-1',
    });

    const imorgonInvite = createInviteCard({
      purpose: 'fa_naring_av_guds_ord',
      area: 'Kortedala Norra',
      greeting: 'Imorgon möte',
      startsAtMs: 1_797_930_000_000,
      hostLabel: 'Missionär 3',
      hostPhone: '+46701234569',
      consentNoThirdPartyOrStreetAddress: true,
      id: 'imorgon-1',
    });

    const kommandeInvite = createInviteCard({
      purpose: 'hjalpa_andra',
      area: 'Utby & Utbynäs',
      greeting: 'Kommande möte',
      startsAtMs: 1_798_034_400_000,
      hostLabel: 'Missionär 4',
      hostPhone: '+4670123570',
      consentNoThirdPartyOrStreetAddress: true,
      id: 'kommande-1',
    });

    const allInvites = [expiredInvite, idagInvite, imorgonInvite, kommandeInvite];

    let lastPreference: AreaFilterPreference | null = null;
    let pushSubscribed = false;

    const onChangePreference = (newPref: AreaFilterPreference) => {
      lastPreference = newPref;
    };

    const pushSupport: PlatformPushSupportResult = {
      status: 'ready',
      canSubscribeNow: true,
      pushProtocol: 'web-push',
    };

    const defaultPreference: AreaFilterPreference = {
      selectedAreas: [],
      audienceFilter: 'alla',
      includeCitywidePhoneMeetings: true,
      language: 'sv',
      highContrast: false,
      watchedInviteIds: [],
    };

    render(
      <OpenInviteBoard
        invites={allInvites}
        baseNowMs={baseNowMs}
        preference={defaultPreference}
        onChangePreference={onChangePreference}
        pushSupport={pushSupport}
        isPushSubscribed={pushSubscribed}
        onSubscribePush={() => { pushSubscribed = true; }}
      />
    );

    // Verify header and footer
    expect(screen.getByText('Mötesbryggan')).toBeDefined();
    expect(screen.getByText('Mosiah 2:17')).toBeDefined();
    expect(screen.getByText('Ingen sparning av tredje mans uppgifter eller gatunamn.')).toBeDefined();

    // Verify language buttons
    expect(screen.getByRole('button', { name: 'Svenska' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'English' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Español' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Kiswahili' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Tiếng Việt' })).toBeDefined();

    // Verify High Contrast button
    expect(screen.getByRole('button', { name: 'Högkontrastläge för maximal läsbarhet' })).toBeDefined();

    // Verify expired card is hidden
    expect(screen.queryByText('Utgånget möte')).toBeNull();

    // Verify Calendar grouping
    expect(screen.getByText('Idag')).toBeDefined();
    expect(screen.getByText('18:30')).toBeDefined();
    expect(screen.getByText('Imorgon')).toBeDefined();
    expect(screen.getByText('10:00')).toBeDefined();
    expect(screen.getByText('Kommande dagar')).toBeDefined();
    expect(screen.getByText('15:00')).toBeDefined();

    // Switch to English
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(lastPreference).not.toBeNull();
    expect(lastPreference?.language).toBe('en');

    // Toggle high contrast
    fireEvent.click(screen.getByRole('button', { name: 'Högkontrastläge för maximal läsbarhet' }));
    expect(lastPreference?.highContrast).toBe(true);

    // Watch an invite
    const watchButtons = screen.getAllByRole('button', { name: 'Bevaka på min skärm' });
    fireEvent.click(watchButtons[0]);

    // Re-render with updated watchedInviteIds
    const updatedPreference: AreaFilterPreference = {
      ...defaultPreference,
      watchedInviteIds: [idagInvite.id],
      highContrast: true,
      language: 'en',
    };

    cleanup();
    render(
      <OpenInviteBoard
        invites={allInvites}
        baseNowMs={baseNowMs}
        preference={updatedPreference}
        onChangePreference={onChangePreference}
        pushSupport={pushSupport}
        isPushSubscribed={pushSubscribed}
        onSubscribePush={() => { pushSubscribed = true; }}
      />
    );

    // Verify watched section
    expect(screen.getByText('Mina bevakade aktiviteter')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Bevakar på min skärm' })).toBeDefined();

    // Filter to something that matches nothing
    const noMatchPreference: AreaFilterPreference = {
      ...defaultPreference,
      selectedAreas: ['Kungälv' as GoteborgArea],
      audienceFilter: 'man',
      includeCitywidePhoneMeetings: false,
    };

    cleanup();
    render(
      <OpenInviteBoard
        invites={allInvites}
        baseNowMs={baseNowMs}
        preference={noMatchPreference}
        onChangePreference={onChangePreference}
        pushSupport={pushSupport}
        isPushSubscribed={pushSubscribed}
        onSubscribePush={() => { pushSubscribed = true; }}
      />
    );

    expect(screen.getByText('Inga inbjudningar matchar dina val just nu.')).toBeDefined();
  });
});
