import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HostInviteDraft } from '../utils/hostFlowHelpers';
import { InviteCardCreateInput } from '../contracts/inviteSchema';
import { HostInviteFields } from '../ui/HostInviteFields';
import { HostInviteForm } from '../ui/HostInviteForm';

afterEach(() => {
  cleanup();
});

describe('transient_TCK-077B2 1-minutsformulär integration och enhetstester', () => {
  it('skall rendera HostInviteFields och propagera ändringar via onChange', () => {
    let updatedDraft: HostInviteDraft | null = null;
    const initialDraft: HostInviteDraft = {
      purpose: 'fa_naring_av_guds_ord',
      meetingMode: 'telefon_5_min',
      audience: 'alla',
      area: 'Kortedala Norra',
      generalSpot: '',
      greeting: '',
      startsAtMs: 1_797_858_000_000,
      expiresAtMs: 1_797_861_600_000,
      hostLabel: '',
      hostPhone: '+46700000000',
      consentNoThirdPartyOrStreetAddress: false,
    };

    render(
      <HostInviteFields
        draft={initialDraft}
        language="sv"
        onChange={(draft) => {
          updatedDraft = draft;
        }}
      />
    );

    const hostLabelInput = screen.getByLabelText(/värdnamn/i) as HTMLInputElement;
    fireEvent.change(hostLabelInput, { target: { value: 'Äldste Svensson' } });

    expect(updatedDraft).not.toBeNull();
    if (updatedDraft) {
      expect(updatedDraft.hostLabel).toBe('Äldste Svensson');
    }
  });

  it('skall hantera HostInviteForm tillstånd, schemapåminnelser och validerad submit', () => {
    let submittedInput: InviteCardCreateInput | null = null;
    const baseNowMs = 1_797_850_800_000;
    const initialStartsAtMs = 1_797_858_000_000;
    const initialExpiresAtMs = 1_797_861_600_000;

    const { rerender } = render(
      <HostInviteForm
        hostPhone="+46700000000"
        baseNowMs={baseNowMs}
        initialStartsAtMs={initialStartsAtMs}
        initialExpiresAtMs={initialExpiresAtMs}
        language="sv"
        highContrast={true}
        onSubmit={(input) => {
          submittedInput = input;
        }}
      />
    );

    const container = screen.getByRole('form', { hidden: true }) || screen.getByTestId('host-invite-form-container');
    expect(container.getAttribute('data-high-contrast')).toBe('true');

    const pdayNoticeAside = screen.getByRole('note');
    expect(pdayNoticeAside.getAttribute('data-schedule-notice')).toBe('pday');
    expect(pdayNoticeAside.textContent).toContain('Måndag eftermiddag är missionärernas förberedelsedag');

    const publishButton = screen.getByRole('button', { name: /publicera inbjudan/i }) as HTMLButtonElement;
    expect(publishButton.disabled).toBe(true);

    const consentCheckbox = screen.getByLabelText(/Inga tredje parts uppgifter, namn eller gatuadresser delas här./i) as HTMLInputElement;
    fireEvent.click(consentCheckbox);

    const hostLabelInput = screen.getByLabelText(/värdnamn/i) as HTMLInputElement;
    fireEvent.change(hostLabelInput, { target: { value: 'Äldste Svensson' } });

    const greetingInput = screen.getByLabelText(/hälsning/i) as HTMLInputElement;
    fireEvent.change(greetingInput, { target: { value: 'Välkomna på samtal om evangeliet!' } });

    expect(publishButton.disabled).toBe(false);

    fireEvent.click(publishButton);

    expect(submittedInput).not.toBeNull();
    if (submittedInput) {
      expect(submittedInput.hostLabel.trim()).toBe('Äldste Svensson');
      expect(submittedInput.greeting.trim()).toBe('Välkomna på samtal om evangeliet!');
      expect(submittedInput.consentNoThirdPartyOrStreetAddress).toBe(true);
      expect(submittedInput.area).toBe('Kortedala Norra');
    }

    const curfewStartMs = 1_797_966_000_000;
    const curfewExpiresMs = 1_797_970_500_000;

    rerender(
      <HostInviteForm
        hostPhone="+46700000000"
        baseNowMs={baseNowMs}
        initialStartsAtMs={curfewStartMs}
        initialExpiresAtMs={curfewExpiresMs}
        language="sv"
        onSubmit={() => {}}
      />
    );

    const curfewNoticeAside = screen.getByRole('note');
    expect(curfewNoticeAside.getAttribute('data-schedule-notice')).toBe('curfew');
    expect(curfewNoticeAside.textContent).toContain('Kvällens undervisning avslutas senast kl. 21.30');
  });

  it('skall inte rendera schedule notice när schemat är inom normala ramar', () => {
    const baseNowMs = 1_797_850_800_000;
    const normalStartsAtMs = 1_797_874_200_000;
    const normalExpiresAtMs = 1_797_877_800_000;

    render(
      <HostInviteForm
        hostPhone="+46700000000"
        baseNowMs={baseNowMs}
        initialStartsAtMs={normalStartsAtMs}
        initialExpiresAtMs={normalExpiresAtMs}
        language="sv"
        onSubmit={() => {}}
      />
    );

    const noticeAside = screen.queryByRole('note');
    expect(noticeAside).toBeNull();
  });
});
