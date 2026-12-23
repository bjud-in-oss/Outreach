import React, { useState } from 'react';
import { HostUnlockSession } from '../contracts/relayAndAuthSchema';
import { InviteCard, InviteLanguage, InviteCardCreateInput, isInviteExpired } from '../contracts/inviteSchema';
import { HOST_UI_STRINGS_SV, resolveHostSessionPersistence } from '../utils/hostFlowHelpers';
import { normalizePhoneUriNumber } from '../utils/inviteLinksAndIcs';
import { HostUnlockPanel } from './HostUnlockPanel';
import { HostInviteForm } from './HostInviteForm';
import { HostActiveInviteCard } from './HostActiveInviteCard';

export interface RelayServiceSubset {
  publishInvite: (input: InviteCardCreateInput, session: unknown, nowMs: number) => Promise<InviteCard>;
  updateInviteSchedule: (inviteId: string, update: unknown, session: unknown, nowMs: number) => Promise<InviteCard>;
  markCompanyFoundAndRemove: (inviteId: string, session: unknown, nowMs: number) => Promise<{ removedId: string }>;
}

export interface HostWorkspaceViewProps {
  session: HostUnlockSession | null;
  invites: InviteCard[];
  baseNowMs: number;
  sharedDevice: boolean;
  buildShareUrl: (invite: InviteCard) => string;
  relayService: RelayServiceSubset;
  onInvitesChanged?: () => void;
  language?: InviteLanguage;
  highContrast?: boolean;
  onToggleSharedDevice: (shared: boolean) => void;
  onRequestOtp: (phone: string) => void;
  onVerifyOtp: (phone: string, code: string) => void;
  onLogout: () => void;
}

export const HostWorkspaceView: React.FC<HostWorkspaceViewProps> = ({
  session, invites, baseNowMs, sharedDevice, buildShareUrl, relayService,
  onInvitesChanged, language = 'sv', highContrast = false,
  onToggleSharedDevice, onRequestOtp, onVerifyOtp, onLogout,
}) => {
  const [globalError, setGlobalError] = useState<string | null>(null);
  const persistence = resolveHostSessionPersistence(session, baseNowMs, sharedDevice);

  const ownActiveInvites = persistence.isUnlocked && session ? invites.filter((inv) =>
    !isInviteExpired(inv, baseNowMs) && normalizePhoneUriNumber(inv.hostPhone) === normalizePhoneUriNumber(session.hostPhone)
  ) : [];

  const handlePublish = async (input: InviteCardCreateInput) => {
    setGlobalError(null);
    try {
      await relayService.publishInvite(input, session, baseNowMs);
      if (onInvitesChanged) onInvitesChanged();
    } catch (e) {
      setGlobalError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleUpdateSchedule = async (inviteId: string, update: unknown) => {
    setGlobalError(null);
    try {
      await relayService.updateInviteSchedule(inviteId, update, session, baseNowMs);
      if (onInvitesChanged) onInvitesChanged();
    } catch (e) {
      setGlobalError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleMarkCompanyFound = async (inviteId: string) => {
    setGlobalError(null);
    try {
      await relayService.markCompanyFoundAndRemove(inviteId, session, baseNowMs);
      if (onInvitesChanged) onInvitesChanged();
    } catch (e) {
      setGlobalError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div aria-label="host-workspace-view" data-testid="host-workspace-view" data-high-contrast={highContrast} className="p-4 space-y-6">
      <h2 className="text-xl font-bold">Värdvy (Workspace)</h2>
      {globalError && <div role="alert" aria-live="assertive" className="p-3 bg-red-100 text-red-800 rounded">{globalError}</div>}
      <HostUnlockPanel
        session={session} nowMs={baseNowMs} sharedDevice={sharedDevice} language={language}
        highContrast={highContrast} onToggleSharedDevice={onToggleSharedDevice}
        onRequestOtp={onRequestOtp} onVerifyOtp={onVerifyOtp} onLogout={onLogout}
      />
      {persistence.isUnlocked && session && (
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold mb-3">Skapa ny inbjudan</h3>
            <HostInviteForm hostPhone={session.hostPhone} baseNowMs={baseNowMs} language={language} highContrast={highContrast} onSubmit={handlePublish} />
          </div>
          <div>
            <h3 className="text-lg font-semibold mb-3">{HOST_UI_STRINGS_SV.activeInvitesHeading}</h3>
            {ownActiveInvites.length === 0 ? (
              <p className="text-gray-500 text-sm">Inga aktiva egna inbjudningar hittades.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {ownActiveInvites.map((inv) => (
                  <HostActiveInviteCard
                    key={inv.id} invite={inv} shareUrl={buildShareUrl(inv)}
                    language={language} highContrast={highContrast}
                    onUpdateSchedule={handleUpdateSchedule} onMarkCompanyFound={handleMarkCompanyFound}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
