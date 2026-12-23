import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import {
  HOST_UI_STRINGS_SV,
  createDefaultHostInviteDraft,
  validateAndBuildHostInviteInput,
  getHostScheduleNotice,
  resolveHostSessionPersistence,
} from '../utils/hostFlowHelpers';
import { HostUnlockPanel } from '../ui/HostUnlockPanel';
import { HostUnlockSession } from '../contracts/relayAndAuthSchema';

describe('TCK-077B1: Värdflödets hjälpare och SMS-upplåsning', () => {
  it('verifierar konstanta värdsträngar', () => {
    expect(HOST_UI_STRINGS_SV.sharedDeviceLabel).toBe('Delad dator / FamilySearch-centret');
    expect(HOST_UI_STRINGS_SV.sessionPersistLabel).toBe('Inloggad i 60 dagar på denna enhet');
    expect(HOST_UI_STRINGS_SV.logoutButtonText).toBe('Logga ut nu');
    expect(HOST_UI_STRINGS_SV.sendSmsButtonText).toBe('Skicka SMS-kod');
    expect(HOST_UI_STRINGS_SV.unlockButtonText).toBe('Lås upp');
    expect(HOST_UI_STRINGS_SV.consentLabel).toBe('Inga tredje parts uppgifter, namn eller gatuadresser delas här.');
    expect(HOST_UI_STRINGS_SV.publishButtonText).toBe('Publicera inbjudan');
    expect(HOST_UI_STRINGS_SV.changeTimePlaceText).toBe('Ändra tid/plats');
    expect(HOST_UI_STRINGS_SV.saveChangeText).toBe('Spara ändring');
    expect(HOST_UI_STRINGS_SV.foundCompanyRemoveLabel).toBe('Sällskap hittat — ta bort lappen');
    expect(HOST_UI_STRINGS_SV.showQrLabel).toBe('Visa delnings-QR');
    expect(HOST_UI_STRINGS_SV.hideQrLabel).toBe('Dölj delnings-QR');
    expect(HOST_UI_STRINGS_SV.activeNoticesTitle).toBe('Mina aktiva lappar');
  });

  it('skapar ett standardutkast för värdinbjudan', () => {
    const draft = createDefaultHostInviteDraft();
    expect(draft.meetingMode).toBe('telefon_5_min');
    expect(draft.purpose).toBe('fa_naring_av_guds_ord');
    expect(draft.audience).toBe('alla');
    expect(draft.area).toBe('Kortedala Norra');
    expect(draft.consentNoThirdPartyOrStreetAddress).toBe(false);
  });

  it('validerar och bygger inbjudan korrekt', () => {
    const baseNowMs = 1797850800000;
    const validDraft = {
      purpose: 'fa_naring_av_guds_ord' as const,
      meetingMode: 'telefon_5_min' as const,
      audience: 'alla' as const,
      area: 'Kortedala Norra' as const,
      greeting: 'Välkommen att samtala om evangeliet!',
      startsAtMs: baseNowMs + 3600000,
      hostLabel: 'Äldste Svensson',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true as const,
    };

    const input = validateAndBuildHostInviteInput(validDraft, baseNowMs);
    expect(input.hostPhone).toBe('+46701234567');
    expect(input.consentNoThirdPartyOrStreetAddress).toBe(true);

    const invalidDraft = {
      ...validDraft,
      consentNoThirdPartyOrStreetAddress: false as const,
    };
    expect(() => validateAndBuildHostInviteInput(invalidDraft, baseNowMs)).toThrow();
  });

  it('beräknar schemaaviseringar för missionärsschemat', () => {
    const baseNowMs = 1797850800000;
    const pdayMondayMs = 1797858000000;
    const curfewTuesdayMs = 1797966000000;
    const normalMondayEveningMs = 1797874200000;

    const pdayNotice = getHostScheduleNotice(pdayMondayMs);
    expect(pdayNotice.kind).toBe('pday');

    const curfewNotice = getHostScheduleNotice(curfewTuesdayMs);
    expect(curfewNotice.kind).toBe('curfew');

    const normalNotice = getHostScheduleNotice(normalMondayEveningMs);
    expect(normalNotice.kind).toBe('none');
  });

  it('löser sessionens persistens och låsstatus', () => {
    const validSession: HostUnlockSession = {
      id: 'sess-123',
      hostPhone: '+46700000000',
      authenticatedAtMs: Date.now() - 1000,
      expiresAtMs: Date.now() + 86400000,
    };

    const resShared = resolveHostSessionPersistence(validSession, true, Date.now());
    expect(resShared.isUnlocked).toBe(true);
    expect(resShared.shouldPersistLocally).toBe(false);

    const resPrivate = resolveHostSessionPersistence(validSession, false, Date.now());
    expect(resPrivate.isUnlocked).toBe(true);
    expect(resPrivate.shouldPersistLocally).toBe(true);
  });

  it('renderar HostUnlockPanel vid olika sessionstillstånd utan att använda spioner', () => {
    const now = Date.now();
    let loggedOut = false;
    let otpRequested = false;
    let otpVerified = false;

    const { rerender } = render(
      <HostUnlockPanel
        session={null}
        nowMs={now}
        sharedDevice={false}
        onRequestOtp={() => { otpRequested = true; }}
        onVerifyOtp={() => { otpVerified = true; }}
        onLogout={() => { loggedOut = true; }}
      />
    );

    expect(screen.getByText('Skicka SMS-kod')).toBeDefined();
    expect(screen.getByText('Lås upp')).toBeDefined();

    const activeSession: HostUnlockSession = {
      id: 'sess-456',
      hostPhone: '+46739999999',
      authenticatedAtMs: now - 5000,
      expiresAtMs: now + 3600000,
    };

    rerender(
      <HostUnlockPanel
        session={activeSession}
        nowMs={now}
        sharedDevice={true}
        onRequestOtp={() => { otpRequested = true; }}
        onVerifyOtp={() => { otpVerified = true; }}
        onLogout={() => { loggedOut = true; }}
      />
    );

    expect(screen.getByText('+46739999999')).toBeDefined();
    expect(screen.getByText('Logga ut nu')).toBeDefined();
  });
});
