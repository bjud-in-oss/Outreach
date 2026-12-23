import React, { useState, useEffect } from 'react';
import { InviteCardCreateInput, InviteLanguage } from '../contracts/inviteSchema';
import { HostInviteDraft, createDefaultHostInviteDraft, getHostScheduleNotice, HOST_UI_STRINGS_SV, validateAndBuildHostInviteInput } from '../utils/hostFlowHelpers';
import { HostInviteFields } from './HostInviteFields';

export interface HostInviteFormProps {
  hostPhone: string;
  baseNowMs: number;
  initialStartsAtMs?: number;
  initialExpiresAtMs?: number;
  language?: InviteLanguage;
  highContrast?: boolean;
  onSubmit: (input: InviteCardCreateInput) => void | Promise<void>;
}

export const HostInviteForm: React.FC<HostInviteFormProps> = ({
  hostPhone,
  baseNowMs,
  initialStartsAtMs,
  initialExpiresAtMs,
  language = 'sv',
  highContrast = false,
  onSubmit,
}) => {
  const [draft, setDraft] = useState<HostInviteDraft>(() =>
    createDefaultHostInviteDraft(hostPhone, baseNowMs, initialStartsAtMs, initialExpiresAtMs)
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialStartsAtMs !== undefined && initialExpiresAtMs !== undefined) {
      setDraft((prev) => ({
        ...prev,
        startsAtMs: initialStartsAtMs,
        expiresAtMs: initialExpiresAtMs,
      }));
    }
  }, [initialStartsAtMs, initialExpiresAtMs]);

  const notice = getHostScheduleNotice(draft.startsAtMs, draft.expiresAtMs, language);
  const isDisabled = !draft.consentNoThirdPartyOrStreetAddress || !draft.hostLabel.trim() || !draft.greeting.trim();

  const handleSubmit = async () => {
    setError(null);
    try {
      const validatedInput = validateAndBuildHostInviteInput(draft, baseNowMs);
      await onSubmit(validatedInput);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to publish invitation');
    }
  };

  return (
    <form aria-label="host-invite-form" data-testid="host-invite-form-container" data-high-contrast={highContrast ? 'true' : 'false'} className="p-4 border rounded max-w-2xl mx-auto" onSubmit={(e) => e.preventDefault()}>
      {error && (
        <div role="alert" className="p-2 mb-4 bg-red-100 text-red-800 rounded text-sm">
          {error}
        </div>
      )}

      {(notice.kind === 'pday' || notice.kind === 'curfew') && (
        <aside role="note" data-schedule-notice={notice.kind} className="p-3 mb-4 bg-amber-50 border border-amber-200 rounded text-amber-900 text-sm">
          <span>{notice.message}</span>
        </aside>
      )}

      <HostInviteFields draft={draft} language={language} onChange={setDraft} />

      <div className="mt-4 flex flex-col gap-4">
        <label className="flex items-center gap-2 text-sm cursor-pointer p-2 border rounded">
          <input
            type="checkbox"
            checked={draft.consentNoThirdPartyOrStreetAddress}
            onChange={(e) => setDraft({ ...draft, consentNoThirdPartyOrStreetAddress: e.target.checked })}
          />
          <span>{HOST_UI_STRINGS_SV.consentLabel}</span>
        </label>

        <button
          onClick={handleSubmit}
          disabled={isDisabled}
          className="px-4 py-2 bg-blue-600 text-white rounded font-medium disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {HOST_UI_STRINGS_SV.publishButton}
        </button>
      </div>
    </form>
  );
};
