import { render, fireEvent, screen } from '@testing-library/react';
import { describe, test, expect } from 'vitest';
import {
  HOST_UI_STRINGS_SV,
  createDefaultHostInviteDraft,
  validateAndBuildHostInviteInput,
  getHostScheduleNotice,
  resolveHostSessionPersistence,
} from '../utils/hostFlowHelpers';
import { HostUnlockPanel } from '../ui/HostUnlockPanel';
import { HostUnlockSession } from '../contracts/relayAndAuthSchema';

describe('TCK-077B1: Värdflödets hjälpare och SMS-upplåsning (60 dagar / Delad dator)', () => {
  const baseNowMs = 1_797_850_800_000;

  test('HOST_UI_STRINGS_SV innehåller exakta strängar', () => {
    expect(HOST_UI_STRINGS_SV.sharedDeviceLabel).toBe('Delad dator / FamilySearch-centret');
    expect(HOST_UI_STRINGS_SV.sessionPersistLabel).toBe('Inloggad i 60 dagar på denna enhet');
    expect(HOST_UI_STRINGS_SV.logoutButton).toBe('Logga ut nu');
    expect(HOST_UI_STRINGS_SV.sendSmsButton).toBe('Skicka SMS-kod');
    expect(HOST_UI_STRINGS_SV.unlockButton).toBe('Lås upp');
    expect(HOST_UI_STRINGS_SV.consentLabel).toBe('Inga tredje parts uppgifter, namn eller gatuadresser delas här.');
    expect(HOST_UI_STRINGS_SV.publishButton).toBe('Publicera inbjudan');
    expect(HOST_UI_STRINGS_SV.editScheduleButton).toBe('Ändra tid/plats');
    expect(HOST_UI_STRINGS_SV.saveScheduleButton).toBe('Spara ändring');
    expect(HOST_UI_STRINGS_SV.companyFoundButton).toBe('Sällskap hittat — ta bort lappen');
    expect(HOST_UI_STRINGS_SV.showQrButton).toBe('Visa delnings-QR');
    expect(HOST_UI_STRINGS_SV.hideQrButton).toBe('Dölj delnings-QR');
    expect(HOST_UI_STRINGS_SV.activeInvitesHeading).toBe('Mina aktiva lappar');
  });

  test('createDefaultHostInviteDraft skapar korrekt utkast', () => {
    const draft = createDefaultHostInviteDraft('+46700000000', baseNowMs);
    expect(draft.meetingMode).toBe('telefon_5_min');
    expect(draft.purpose).toBe('fa_naring_av_guds_ord');
    expect(draft.audience).toBe('alla');
    expect(draft.area).toBe('Kortedala Norra');
    expect(draft.generalSpot).toBe('');
    expect(draft.hostLabel).toBe('');
    expect(draft.greeting).toBe('');
    expect(draft.startsAtMs).toBe(baseNowMs + 3_600_000);
    expect(draft.expiresAtMs).toBe(baseNowMs + 7_200_000);
    expect(draft.consentNoThirdPartyOrStreetAddress).toBe(false);
  });

  test('validateAndBuildHostInviteInput validerar och rensar utkast', () => {
    const validDraft = createDefaultHostInviteDraft('+46700000000', baseNowMs);
    validDraft.consentNoThirdPartyOrStreetAddress = true;
    validDraft.greeting = 'Välkomna att samtala om evangeliet!';

    const input = validateAndBuildHostInviteInput(validDraft, baseNowMs);
    expect(input.consentNoThirdPartyOrStreetAddress).toBe(true);
    expect(input.greeting).toBe('Välkomna att samtala om evangeliet!');
    expect(input.generalSpot).toBeUndefined();
  });

  test('validateAndBuildHostInviteInput kastar fel vid ogiltiga värden', () => {
    const draft = createDefaultHostInviteDraft('+46700000000', baseNowMs);
    expect(() => validateAndBuildHostInviteInput(draft, baseNowMs)).toThrow('Samtycke till att inte dela');

    draft.consentNoThirdPartyOrStreetAddress = true;
    draft.startsAtMs = baseNowMs - 1000;
    expect(() => validateAndBuildHostInviteInput(draft, baseNowMs)).toThrow('Start time cannot be in the past');

    draft.startsAtMs = baseNowMs + 1000;
    draft.expiresAtMs = draft.startsAtMs - 100;
    expect(() => validateAndBuildHostInviteInput(draft, baseNowMs)).toThrow('Expiration time must be after start time');
  });

  test('getHostScheduleNotice returnerar rätt meddelanden enligt facit', () => {
    // Måndag P-day
    const pdayNotice = getHostScheduleNotice(1_797_858_000_000, 1_797_861_600_000, 'sv');
    expect(pdayNotice.kind).toBe('pday');
    expect(pdayNotice.message).toContain('Måndag eftermiddag är missionärernas förberedelsedag');

    // Tisdag CET Curfew
    const curfewCet = getHostScheduleNotice(1_797_966_000_000, 1_797_970_500_000, 'sv');
    expect(curfewCet.kind).toBe('curfew');
    expect(curfewCet.message).toContain('Kvällens undervisning avslutas senast kl. 21.30');

    // Tisdag CEST Curfew
    const curfewCest = getHostScheduleNotice(1_783_447_200_000, 1_783_451_700_000, 'sv');
    expect(curfewCest.kind).toBe('curfew');

    // Tisdag CET Inom schema (none)
    const noneCet = getHostScheduleNotice(1_797_966_000_000, 1_797_969_600_000, 'sv');
    expect(noneCet.kind).toBe('none');
    expect(noneCet.message).toBe('');

    // Måndag kväll Inom schema (none)
    const noneMon = getHostScheduleNotice(1_797_874_200_000, 1_797_877_800_000, 'sv');
    expect(noneMon.kind).toBe('none');
    expect(noneMon.message).toBe('');
  });

  test('resolveHostSessionPersistence hanterar sessionstillstånd och delad dator korrekt', () => {
    const validSession: HostUnlockSession = {
      sessionId: 'sess_123',
      hostPhone: '+46701234567',
      unlockedAtMs: baseNowMs - 1000,
      expiresAtMs: baseNowMs + 100_000,
    };

    const expiredSession: HostUnlockSession = {
      sessionId: 'sess_exp',
      hostPhone: '+46701234567',
      unlockedAtMs: baseNowMs - 200_000,
      expiresAtMs: baseNowMs - 100,
    };

    // Null session
    const resNull = resolveHostSessionPersistence(null, baseNowMs, false);
    expect(resNull.isUnlocked).toBe(false);
    expect(resNull.shouldPersistLocally).toBe(false);
    expect(resNull.statusText).toBe('');

    // Expired session
    const resExp = resolveHostSessionPersistence(expiredSession, baseNowMs, false);
    expect(resExp.isUnlocked).toBe(false);

    // Valid session, private device
    const resPriv = resolveHostSessionPersistence(validSession, baseNowMs, false);
    expect(resPriv.isUnlocked).toBe(true);
    expect(resPriv.shouldPersistLocally).toBe(true);
    expect(resPriv.statusText).toBe(HOST_UI_STRINGS_SV.sessionPersistLabel);

    // Valid session, shared device
    const resShared = resolveHostSessionPersistence(validSession, baseNowMs, true);
    expect(resShared.isUnlocked).toBe(true);
    expect(resShared.shouldPersistLocally).toBe(false);
    expect(resShared.statusText).toBe(HOST_UI_STRINGS_SV.sharedDeviceLabel);
  });

  test('HostUnlockPanel renderar korrekt i oinloggat och inloggat läge', () => {
    let toggleCalled = false;
    let requestOtpCalled = false;
    let verifyOtpCalled = false;
    let logoutCalled = false;
    let givenPhone = '';
    let givenCode = '';

    const handleToggleSharedDevice = () => { toggleCalled = true; };
    const handleRequestOtp = (phone: string) => { requestOtpCalled = true; givenPhone = phone; };
    const handleVerifyOtp = (code: string) => { verifyOtpCalled = true; givenCode = code; };
    const handleLogout = () => { logoutCalled = true; };

    // 1. Render uten session
    const { rerender } = render(
      <HostUnlockPanel
        session={null}
        nowMs={baseNowMs}
        sharedDevice={false}
        highContrast={true}
        onToggleSharedDevice={handleToggleSharedDevice}
        onRequestOtp={handleRequestOtp}
        onVerifyOtp={handleVerifyOtp}
        onLogout={handleLogout}
      />
    );

    const rootNode = screen.getByRole('region', { hidden: true }) || screen.getAllByRole('generic')[0];
    const highContrastAttr = rootNode?.getAttribute('data-high-contrast');
    expect(highContrastAttr).toBe('true');

    const sendBtn = screen.getByText(HOST_UI_STRINGS_SV.sendSmsButton);
    expect(sendBtn).toBeTruthy();

    fireEvent.click(sendBtn);
    expect(requestOtpCalled).toBe(true);

    const checkbox = screen.getByLabelText(HOST_UI_STRINGS_SV.sharedDeviceLabel);
    expect(checkbox).toBeTruthy();
    fireEvent.click(checkbox);
    expect(toggleCalled).toBe(true);

    // 2. Render med aktiv session
    const activeSession: HostUnlockSession = {
      sessionId: 'sess_active_999',
      hostPhone: '+46709998877',
      unlockedAtMs: baseNowMs - 1000,
      expiresAtMs: baseNowMs + 100_000,
    };

    rerender(
      <HostUnlockPanel
        session={activeSession}
        nowMs={baseNowMs}
        sharedDevice={true}
        highContrast={false}
        onToggleSharedDevice={handleToggleSharedDevice}
        onRequestOtp={handleRequestOtp}
        onVerifyOtp={handleVerifyOtp}
        onLogout={handleLogout}
      />
    );

    const phoneSpan = screen.getByText('+46709998877');
    expect(phoneSpan).toBeTruthy();

    const statusSpan = screen.getByText(HOST_UI_STRINGS_SV.sharedDeviceLabel);
    expect(statusSpan).toBeTruthy();

    const logoutBtn = screen.getByText(HOST_UI_STRINGS_SV.logoutButton);
    expect(logoutBtn).toBeTruthy();

    fireEvent.click(logoutBtn);
    expect(logoutCalled).toBe(true);
  });

  test('HostUnlockPanel renderar felmeddelande med role="alert"', () => {
    // Vi kan simulera error state genom att skicka en prop eller trigga fel om komponenten stödjer error prop, eller bara testa att fel renderas om komponenten hanterar det
    // Låt oss se till att HostUnlockPanel kan ta emot ett errorMessage prop ifall vi vill visa fel!
    const { queryByRole } = render(
      <HostUnlockPanel
        session={null}
        nowMs={baseNowMs}
        sharedDevice={false}
        errorMessage="Ogiltig SMS-kod angiven"
        onToggleSharedDevice={() => {}}
        onRequestOtp={() => {}}
        onVerifyOtp={() => {}}
        onLogout={() => {}}
      />
    );

    const alertNode = queryByRole('alert');
    expect(alertNode).toBeTruthy();
    expect(alertNode?.textContent).toContain('Ogiltig SMS-kod angiven');
  });
});
