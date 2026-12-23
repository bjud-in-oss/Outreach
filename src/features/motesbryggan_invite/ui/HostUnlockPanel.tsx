import React, { useState } from 'react';
import { HostUnlockSession } from '../contracts/relayAndAuthSchema';
import { InviteLanguage } from '../contracts/inviteSchema';
import { HOST_UI_STRINGS_SV, resolveHostSessionPersistence } from '../utils/hostFlowHelpers';

export interface HostUnlockPanelProps {
  session: HostUnlockSession | null;
  nowMs: number;
  sharedDevice: boolean;
  language?: InviteLanguage;
  highContrast?: boolean;
  errorMessage?: string;
  onToggleSharedDevice: (shared: boolean) => void;
  onRequestOtp: (phone: string) => void;
  onVerifyOtp: (phone: string, code: string) => void;
  onLogout: () => void;
}

export const HostUnlockPanel: React.FC<HostUnlockPanelProps> = ({
  session,
  nowMs,
  sharedDevice,
  language = 'sv',
  highContrast = false,
  errorMessage,
  onToggleSharedDevice,
  onRequestOtp,
  onVerifyOtp,
  onLogout,
}) => {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const persistence = resolveHostSessionPersistence(session, nowMs, sharedDevice);

  const handleRequest = () => {
    setError(null);
    try {
      onRequestOtp(phone);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to request OTP');
    }
  };

  const handleVerify = () => {
    setError(null);
    try {
      onVerifyOtp(phone, code);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to unlock session');
    }
  };

  return (
    <div role="region" data-high-contrast={highContrast ? 'true' : 'false'} className="p-4 border rounded">
      {(errorMessage || error) && (
        <div role="alert" className="p-2 mb-4 bg-red-100 text-red-800 rounded">
          {errorMessage || error}
        </div>
      )}

      {persistence.isUnlocked && session ? (
        <div className="flex flex-col gap-2">
          <div>
            <span>{session.hostPhone}</span>
          </div>
          <div>
            <span>{persistence.statusText}</span>
          </div>
          <button onClick={onLogout} className="px-4 py-2 bg-red-600 text-white rounded">
            {HOST_UI_STRINGS_SV.logoutButton}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div>
            <label className="block mb-1">Telefonnummer</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+46..."
              className="p-2 border rounded"
            />
          </div>
          <div>
            <label className="block mb-1">6-siffrig kod</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              maxLength={6}
              className="p-2 border rounded"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={handleRequest} className="px-4 py-2 bg-blue-600 text-white rounded">
              {HOST_UI_STRINGS_SV.sendSmsButton}
            </button>
            <button onClick={handleVerify} className="px-4 py-2 bg-green-600 text-white rounded">
              {HOST_UI_STRINGS_SV.unlockButton}
            </button>
          </div>
          <div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={sharedDevice}
                onChange={(e) => onToggleSharedDevice(e.target.checked)}
              />
              <span>{HOST_UI_STRINGS_SV.sharedDeviceLabel}</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
