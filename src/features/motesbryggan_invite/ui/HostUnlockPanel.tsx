import React, { useState } from 'react';
import { HOST_UI_STRINGS_SV, resolveHostSessionPersistence } from '../utils/hostFlowHelpers';

export interface HostUnlockPanelProps {
  session: unknown;
  nowMs: number;
  sharedDevice: boolean;
  language?: string;
  highContrast?: boolean;
  onToggleSharedDevice: (shared: boolean) => void;
  onRequestOtp: (phone: string) => void | Promise<void>;
  onVerifyOtp: (phone: string, code: string) => void | Promise<void>;
  onLogout: () => void;
}

export function HostUnlockPanel({
  session,
  nowMs,
  sharedDevice,
  onToggleSharedDevice,
  onRequestOtp,
  onVerifyOtp,
  onLogout,
}: HostUnlockPanelProps) {
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const persistenceResult = resolveHostSessionPersistence(session, nowMs, sharedDevice);
  const { isUnlocked, statusText } = persistenceResult;

  const handleRequest = async () => {
    setError(null);
    try {
      await onRequestOtp(phone);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleVerify = async () => {
    setError(null);
    try {
      await onVerifyOtp(phone, otpCode);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  if (isUnlocked) {
    const hostPhone = (session as { hostPhone?: string })?.hostPhone ?? '';
    return (
      <div>
        <span data-testid="host-phone">{hostPhone}</span>
        <span data-testid="status-text">{statusText}</span>
        <button onClick={onLogout}>{HOST_UI_STRINGS_SV.logoutButtonText}</button>
      </div>
    );
  }

  return (
    <div>
      {error && <div role="alert" data-testid="error-alert">{error}</div>}
      <div>
        <label>
          Telefonnummer:
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+46701234567"
            data-testid="phone-input"
          />
        </label>
      </div>
      <div>
        <label>
          6-siffrig kod:
          <input
            type="text"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value)}
            maxLength={6}
            placeholder="123456"
            data-testid="otp-input"
          />
        </label>
      </div>
      <div>
        <button onClick={handleRequest}>{HOST_UI_STRINGS_SV.sendSmsButtonText}</button>
        <button onClick={handleVerify}>{HOST_UI_STRINGS_SV.unlockButtonText}</button>
      </div>
      <div>
        <label>
          <input
            type="checkbox"
            checked={sharedDevice}
            onChange={(e) => onToggleSharedDevice(e.target.checked)}
          />
          {HOST_UI_STRINGS_SV.sharedDeviceLabel}
        </label>
      </div>
    </div>
  );
}
