import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { ExpiredInviteLockView } from '../ui/ExpiredInviteLockView';
import { InviteDetailView } from '../ui/InviteDetailView';
import { InviteReplyPanel } from '../ui/InviteReplyPanel';
import { createInviteCard } from '../utils/inviteLinksAndIcs';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';

afterEach(() => {
  cleanup();
});

describe('TCK-077A2 Hermetic Integration & Lock Tests', () => {
  const baseNowMs = 1_797_850_800_000; // 2026-12-21 15:00:00 UTC

  const activeInvite = createInviteCard({
    startsAtMs: 1_797_874_200_000, // 2026-12-21 21:30:00 UTC
    expiresAtMs: 1_797_877_800_000,
    area: 'Kortedala Norra',
    generalSpot: 'Vid torget',
    purpose: 'vara_en_van',
    meetingMode: 'pa_plats',
    audience: 'kvinnor_eller_par',
    hostLabel: 'Syster Andersson',
    hostPhone: '+46701234567',
    greeting: 'Välkommen på enkel middag i närområdet!'
  });

  const expiredInvite = createInviteCard({
    startsAtMs: 1_797_840_000_000,
    expiresAtMs: 1_797_847_200_000,
    area: 'Kortedala Norra',
    purpose: 'vara_en_van',
    meetingMode: 'pa_plats',
    audience: 'alla',
    hostLabel: 'Syster Andersson',
    hostPhone: '+46701234567',
    greeting: 'Utgången inbjudan'
  });

  const foundCompanyInvite = createInviteCard({
    startsAtMs: 1_797_874_200_000,
    expiresAtMs: 1_797_877_800_000,
    area: 'Kortedala Norra',
    purpose: 'vara_en_van',
    meetingMode: 'pa_plats',
    audience: 'alla',
    hostLabel: 'Syster Andersson',
    hostPhone: '+46701234567',
    greeting: 'Sällskap hittat'
  });
  foundCompanyInvite.status = 'sallskap_hittat';

  const readyPushSupport: PlatformPushSupportResult = {
    status: 'ready',
    canSubscribeNow: true,
    detectedPlatform: 'android',
    iosVersion: null
  };

  const blockedPushSupport: PlatformPushSupportResult = {
    status: 'needs_ios_home_screen',
    canSubscribeNow: false,
    detectedPlatform: 'ios',
    iosVersion: { major: 16, minor: 5 }
  };

  test('ExpiredInviteLockView renders correctly for utgangen_tid', () => {
    let backClicked = false;
    render(
      <ExpiredInviteLockView
        reason="utgangen_tid"
        language="sv"
        highContrast={false}
        onBackToBoard={() => { backClicked = true; }}
      />
    );

    const section = screen.getByRole('region');
    expect(section.getAttribute('data-invite-lock')).toBe('expired');
    expect(section.getAttribute('data-lock-reason')).toBe('utgangen_tid');
    expect(section.getAttribute('data-high-contrast')).toBe('false');

    expect(screen.getByText('Denna inbjudan är avslutad')).toBeDefined();
    expect(screen.getByText('Tiden för denna träff har passerat och inbjudan har raderats automatiskt.')).toBeDefined();
    expect(screen.getByText('Ingen sparning av tredje mans uppgifter eller gatunamn.')).toBeDefined();

    const backButton = screen.getByText('Tillbaka till anslagstavlan');
    fireEvent.click(backButton);
    expect(backClicked).toBe(true);
  });

  test('ExpiredInviteLockView renders correctly for sallskap_hittat with high contrast', () => {
    render(
      <ExpiredInviteLockView
        reason="sallskap_hittat"
        language="en"
        highContrast={true}
      />
    );

    const section = screen.getByRole('region');
    expect(section.getAttribute('data-invite-lock')).toBe('expired');
    expect(section.getAttribute('data-lock-reason')).toBe('sallskap_hittat');
    expect(section.getAttribute('data-high-contrast')).toBe('true');

    expect(screen.getByText('This invitation is ended')).toBeDefined();
    expect(screen.getByText('Company has already been found and this invitation is closed.')).toBeDefined();
  });

  test('InviteDetailView renders active pa_plats invite correctly', () => {
    render(
      <InviteDetailView
        invite={activeInvite}
        baseNowMs={baseNowMs}
        language="sv"
        highContrast={false}
        pushSupport={readyPushSupport}
        isPushWatchActive={false}
      />
    );

    expect(screen.getByText('2026-12-21')).toBeDefined();
    expect(screen.getByText('18:30')).toBeDefined();
    expect(screen.getByText('19:30')).toBeDefined();
    expect(screen.getByText('Kortedala Norra')).toBeDefined();
    expect(screen.getByText('Vid torget')).toBeDefined();
    expect(screen.getByText('Vara en vän')).toBeDefined();
    expect(screen.getByText('Syster (18+) eller gift par')).toBeDefined();
    expect(screen.getByText('Syster Andersson')).toBeDefined();
    expect(screen.getByText('+46701234567')).toBeDefined();
    expect(screen.getByText('Ingen sparning av tredje mans uppgifter eller gatunamn.')).toBeDefined();

    const privacyNote = screen.getByRole('note');
    expect(privacyNote.getAttribute('data-privacy-notice')).toBe('home-visit');
  });

  test('InviteDetailView locks view when expired', () => {
    render(
      <InviteDetailView
        invite={expiredInvite}
        baseNowMs={baseNowMs}
        pushSupport={readyPushSupport}
        isPushWatchActive={false}
      />
    );

    const section = screen.getByRole('region');
    expect(section.getAttribute('data-lock-reason')).toBe('utgangen_tid');

    expect(screen.queryByText('+46701234567')).toBeNull();
    expect(screen.queryByText('Öppna SMS-appen')).toBeNull();
    expect(screen.queryByText('.ics')).toBeNull();
  });

  test('InviteReplyPanel shows correct push help text and avoids homeVisitPrivacyNotice', () => {
    let pushWatchToggled: boolean | null = null;
    render(
      <InviteReplyPanel
        invite={activeInvite}
        pushSupport={blockedPushSupport}
        isPushWatchActive={false}
        onTogglePushWatch={(next) => { pushWatchToggled = next; }}
        baseNowMs={baseNowMs}
      />
    );

    const checkbox = screen.getByRole('checkbox');
    expect(checkbox.getAttribute('disabled')).not.toBeNull();

    expect(screen.getByText('För att få notiser när nya inbjudningar publiceras, installera Mötesbryggan som en webbapp direkt på din hemskärm.')).toBeDefined();
    expect(screen.queryByText('Ingen sparning av tredje mans uppgifter eller gatunamn.')).toBeNull();
  });
});
