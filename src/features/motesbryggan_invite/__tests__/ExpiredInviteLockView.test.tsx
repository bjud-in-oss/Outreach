import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { createInviteCard } from '../contracts/inviteSchema';
import { ExpiredInviteLockView } from '../ui/ExpiredInviteLockView';
import { InviteDetailView } from '../ui/InviteDetailView';

describe('TCK-077A2 Compact Test Suite', () => {
  afterEach(cleanup);

  it('verifies ExpiredInviteLockView for sv and en', () => {
    let call1 = false, call2 = false;
    const { rerender } = render(<ExpiredInviteLockView reason="utgangen_tid" language="sv" highContrast={false} onBackToBoard={() => { call1 = true; }} />);
    const sec1 = screen.getByRole('region');
    expect(sec1.getAttribute('data-invite-lock')).toBe('expired');
    expect(sec1.getAttribute('data-lock-reason')).toBe('utgangen_tid');
    expect(sec1.getAttribute('data-high-contrast')).toBe('false');
    expect(screen.getByText('Denna inbjudan är avslutad')).toBeDefined();
    expect(screen.getByText('Ingen sparning av tredje mans uppgifter eller gatunamn.')).toBeDefined();
    expect(screen.getByText('Tiden för denna träff har passerat och inbjudan har raderats automatiskt.')).toBeDefined();
    const btn1 = screen.getByRole('button', { name: 'Tillbaka till anslagstavlan' });
    fireEvent.click(btn1);
    expect(call1).toBe(true);

    rerender(<ExpiredInviteLockView reason="sallskap_hittat" language="en" highContrast={true} onBackToBoard={() => { call2 = true; }} />);
    const sec2 = screen.getByRole('region');
    expect(sec2.getAttribute('data-lock-reason')).toBe('sallskap_hittat');
    expect(sec2.getAttribute('data-high-contrast')).toBe('true');
    expect(screen.getByText('This invitation is ended')).toBeDefined();
    expect(screen.getByText('Company has already been found and this invitation is closed.')).toBeDefined();
    const btn2 = screen.getByRole('button', { name: 'Back to the board' });
    fireEvent.click(btn2);
    expect(call2).toBe(true);
  });

  it('verifies InviteDetailView active pa_plats and english highContrast', () => {
    const invite = createInviteCard({
      startsAtMs: 1_797_874_200_000,
      expiresAtMs: 1_797_877_800_000,
      area: 'Kortedala Norra',
      generalSpot: 'Vid torget',
      purpose: 'vara_en_van',
      meetingMode: 'pa_plats',
      audience: 'kvinnor_eller_par',
      hostLabel: 'Syster Andersson',
      hostPhone: '+46701234567',
      greeting: 'Välkommen',
      consentNoThirdPartyOrStreetAddress: true,
    });
    const pushReady = { status: 'ready' as const, canSubscribeNow: true, detectedPlatform: 'android' as const, iosVersion: null };

    const { rerender, container } = render(
      <InviteDetailView invite={invite} baseNowMs={1_797_850_800_000} language="sv" pushSupport={pushReady} isPushWatchActive={false} />
    );

    expect(screen.getByText('2026-12-21').tagName).toBe('SPAN');
    expect(screen.getByText('18:30').tagName).toBe('SPAN');
    expect(screen.getByText('19:30').tagName).toBe('SPAN');
    expect(screen.getByText('+46701234567').tagName).toBe('SPAN');
    expect(screen.getByText('Ingen sparning av tredje mans uppgifter eller gatunamn.').tagName).toBe('SPAN');
    const notice = document.querySelector('aside[data-privacy-notice="home-visit"]');
    expect(notice).not.toBeNull();
    expect(notice?.getAttribute('role')).toBe('note');

    rerender(
      <InviteDetailView invite={invite} baseNowMs={1_797_850_800_000} language="en" highContrast={true} pushSupport={pushReady} isPushWatchActive={false} />
    );
    expect(container.firstChild instanceof HTMLElement && container.firstChild.getAttribute('data-high-contrast')).toBe('true');
    expect(screen.getByText('Be a friend')).toBeDefined();
    expect(screen.getByText('Sister (18+) or married couple')).toBeDefined();
    expect(screen.getByText('No saving of third-party details or street addresses.')).toBeDefined();
  });

  it('verifies telefon_5_min mode, push hint, and absence of home-visit notice', () => {
    const invite = createInviteCard({
      startsAtMs: 1_797_874_200_000,
      expiresAtMs: 1_797_877_800_000,
      area: 'Kortedala Norra',
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      hostLabel: 'Syster Andersson',
      hostPhone: '+46701234567',
      greeting: 'Hej',
      consentNoThirdPartyOrStreetAddress: true,
    });
    const pushFallback = { status: 'needs_ios_home_screen' as const, canSubscribeNow: false, detectedPlatform: 'ios' as const, iosVersion: { major: 16, minor: 5 } };

    render(<InviteDetailView invite={invite} baseNowMs={1_797_850_800_000} language="sv" pushSupport={pushFallback} isPushWatchActive={false} />);
    expect(document.querySelector('aside[data-privacy-notice="home-visit"]')).toBeNull();
    expect(screen.getByText('För att få notiser när nya inbjudningar publiceras, installera Mötesbryggan som en webbapp direkt på din hemskärm.')).toBeDefined();
  });

  it('verifies utgangen_tid and sallskap_hittat locks', () => {
    const expired = createInviteCard({
      startsAtMs: 1_797_840_000_000,
      expiresAtMs: 1_797_847_200_000,
      area: 'Kortedala Norra',
      purpose: 'vara_en_van',
      hostLabel: 'Syster Andersson',
      hostPhone: '+46701234567',
      greeting: 'Slut',
      consentNoThirdPartyOrStreetAddress: true,
    });
    const pushUnsupp = { status: 'unsupported' as const, canSubscribeNow: false, detectedPlatform: 'android' as const, iosVersion: null };

    const { rerender } = render(<InviteDetailView invite={expired} baseNowMs={1_797_850_800_000} language="sv" pushSupport={pushUnsupp} isPushWatchActive={false} />);
    const sec1 = screen.getByRole('region');
    expect(sec1.getAttribute('data-lock-reason')).toBe('utgangen_tid');
    expect(screen.queryByText('+46701234567')).toBeNull();
    expect(screen.queryByText('Öppna SMS-appen')).toBeNull();

    const found = createInviteCard({
      startsAtMs: 1_797_900_000_000,
      expiresAtMs: 1_797_910_000_000,
      area: 'Kortedala Norra',
      purpose: 'vara_en_van',
      hostLabel: 'Syster Andersson',
      hostPhone: '+46701234567',
      greeting: 'Hittat',
      consentNoThirdPartyOrStreetAddress: true,
    });
    found.status = 'sallskap_hittat';

    rerender(<InviteDetailView invite={found} baseNowMs={1_797_850_800_000} language="sv" pushSupport={pushUnsupp} isPushWatchActive={false} />);
    const sec2 = screen.getByRole('region');
    expect(sec2.getAttribute('data-lock-reason')).toBe('sallskap_hittat');
    expect(screen.queryByText('+46701234567')).toBeNull();
    expect(screen.queryByText('Öppna SMS-appen')).toBeNull();
  });
});
