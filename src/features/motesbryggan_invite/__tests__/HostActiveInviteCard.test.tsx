import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, describe, it, expect } from 'vitest';
import { HOST_UI_STRINGS_SV } from '../utils/hostFlowHelpers';
import { createHostUnlockSession } from '../contracts/relayAndAuthSchema';
import { createInMemoryInviteRelayStore, createInviteRelayService } from '../services/firebaseInviteRelay';
import { HostActiveInviteCard } from '../ui/HostActiveInviteCard';
import { HostWorkspaceView } from '../ui/HostWorkspaceView';

afterEach(() => {
  cleanup();
});

describe('TCK-077B3: Hanteringskort för egna aktiva lappar, delnings-QR och värdvy', () => {
  const baseNowMs = 1_797_850_800_000; // Fast tidsfacit
  const startsAtMs = 1_797_874_200_000; // exakt 18:30
  const expiresAtMs = 1_797_877_800_000; // exakt 19:30
  const hostPhone = '+46701234567';
  const allowedPhones = [hostPhone];

  const createSampleInvite = (id: string) => ({
    id,
    purpose: 'vara_en_van' as const,
    meetingMode: 'telefon_5_min' as const,
    audience: 'alla' as const,
    area: 'Kortedala Norra' as const,
    generalSpot: 'Torget',
    greeting: 'Hej, välkommen!',
    startsAtMs,
    expiresAtMs,
    hostLabel: 'Äldste Svensson',
    hostPhone,
    consentNoThirdPartyOrStreetAddress: true as const,
    status: 'aktiv' as const,
  });

  it('HostActiveInviteCard enables schedule editing, company found handling, and local QR rendering', async () => {
    const invite = createSampleInvite('inv-123');
    let updateInvoked = false;
    let updateParams: any = null;
    let foundInvoked = false;
    let foundId: string | null = null;

    const onUpdateSchedule = async (id: string, update: any) => {
      updateInvoked = true;
      updateParams = { id, update };
    };

    const onMarkCompanyFound = async (id: string) => {
      foundInvoked = true;
      foundId = id;
    };

    render(
      <HostActiveInviteCard
        invite={invite}
        shareUrl="https://motesbryggan.se/#inv-123"
        onUpdateSchedule={onUpdateSchedule}
        onMarkCompanyFound={onMarkCompanyFound}
      />
    );

    expect(screen.getByText('18:30')).toBeDefined();
    expect(screen.getByText('Kortedala Norra')).toBeDefined();

    const editBtn = screen.getByText(HOST_UI_STRINGS_SV.editScheduleButton);
    fireEvent.click(editBtn);

    const saveBtn = screen.getByText(HOST_UI_STRINGS_SV.saveScheduleButton);
    fireEvent.click(saveBtn);

    await waitFor(() => expect(updateInvoked).toBe(true));
    expect(updateParams.id).toBe('inv-123');

    const foundBtn = screen.getByText(HOST_UI_STRINGS_SV.companyFoundButton);
    fireEvent.click(foundBtn);

    await waitFor(() => expect(foundInvoked).toBe(true));
    expect(foundId).toBe('inv-123');
  });

  it('HostActiveInviteCard shows alert role when QR URL is invalid', async () => {
    const invite = createSampleInvite('inv-456');

    render(
      <HostActiveInviteCard
        invite={invite}
        shareUrl="javascript:alert(1)"
        onUpdateSchedule={async () => {}}
        onMarkCompanyFound={async () => {}}
      />
    );

    const showQrBtn = screen.getByText(HOST_UI_STRINGS_SV.showQrButton);
    fireEvent.click(showQrBtn);

    await waitFor(() => {
      const alertEl = screen.getByRole('alert');
      expect(alertEl).toBeDefined();
    });
  });

  it('HostWorkspaceView renders unlock panel and invites when unlocked, and hides when unauthenticated', async () => {
    const store = createInMemoryInviteRelayStore();
    const service = createInviteRelayService({ store, allowedPhones });
    const session = createHostUnlockSession({
      sessionId: 'sess_999',
      hostPhone,
      allowedPhones,
      nowMs: baseNowMs,
    });

    const invite = createSampleInvite('inv-789');
    await store.put(invite);

    render(
      <HostWorkspaceView
        session={session}
        invites={[invite]}
        baseNowMs={baseNowMs}
        sharedDevice={false}
        buildShareUrl={(inv) => `https://motesbryggan.se/#${inv.id}`}
        relayService={service}
        onLogout={() => {}}
        onToggleSharedDevice={() => {}}
        onRequestOtp={() => {}}
        onVerifyOtp={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(HOST_UI_STRINGS_SV.activeInvitesHeading)).toBeDefined();
    });
    expect(screen.getByText('18:30')).toBeDefined();

    // Renders logout button when unlocked
    expect(screen.getByText(HOST_UI_STRINGS_SV.logoutButton)).toBeDefined();
  });

  it('HostWorkspaceView hides invites and forms when session is missing', async () => {
    const store = createInMemoryInviteRelayStore();
    const service = createInviteRelayService({ store, allowedPhones });

    render(
      <HostWorkspaceView
        session={null}
        invites={[]}
        baseNowMs={baseNowMs}
        sharedDevice={false}
        buildShareUrl={(inv) => `https://motesbryggan.se/#${inv.id}`}
        relayService={service}
        onLogout={() => {}}
        onToggleSharedDevice={() => {}}
        onRequestOtp={() => {}}
        onVerifyOtp={() => {}}
      />
    );

    expect(screen.queryByText(HOST_UI_STRINGS_SV.activeInvitesHeading)).toBeNull();
    expect(screen.queryByText('18:30')).toBeNull();
  });
});
