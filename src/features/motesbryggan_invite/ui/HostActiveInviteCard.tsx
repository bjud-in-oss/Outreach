import React, { useState } from 'react';
import { InviteCard, InviteLanguage } from '../contracts/inviteSchema';
import { InviteScheduleUpdate } from '../contracts/relayAndAuthSchema';
import { HOST_UI_STRINGS_SV } from '../utils/hostFlowHelpers';
import { formatStockholmTime, formatStockholmDateKey } from '../utils/calendarAndSchedule';
import { getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { buildInviteShareQrSvg } from '../utils/localQrSvg';

export interface HostActiveInviteCardProps {
  invite: InviteCard; shareUrl: string; language?: InviteLanguage; highContrast?: boolean;
  onUpdateSchedule: (id: string, u: InviteScheduleUpdate) => Promise<void>;
  onMarkCompanyFound: (id: string) => Promise<void>;
}
function calcStockholmTime(targetDate: string, targetTime: string, baseMs: number): number {
  const step = 15 * 60 * 1000, win = 30 * 3600 * 1000;
  let t = baseMs - win / 2 - (baseMs % step);
  const end = t + win + step;
  for (; t <= end; t += step) {
    if (formatStockholmDateKey(t) === targetDate) {
      for (let m = 0; m < step; m += 60 * 1000) {
        if (formatStockholmDateKey(t + m) === targetDate && formatStockholmTime(t + m) === targetTime) return t + m;
      }
    }
  }
  return baseMs;
}
export const HostActiveInviteCard: React.FC<HostActiveInviteCardProps> = ({
  invite, shareUrl, language = 'sv', highContrast = false, onUpdateSchedule, onMarkCompanyFound,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editSpot, setEditSpot] = useState(invite.generalSpot ?? '');
  const [editGreet, setEditGreet] = useState(invite.greeting);
  const [editTime, setEditTime] = useState(formatStockholmTime(invite.startsAtMs));
  const labels = getLocalizedDomainLabels(language);

  const handleSave = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const parts = editTime.split(':');
      if (parts.length !== 2) throw new Error('Ange hh:mm');
      const h = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
      if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) throw new Error('Fel format');
      const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
      const newTime = calcStockholmTime(formatStockholmDateKey(invite.startsAtMs), timeStr, invite.startsAtMs);
      await onUpdateSchedule(invite.id, { startsAtMs: newTime, generalSpot: editSpot.trim() || undefined, greeting: editGreet });
      setIsEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsBusy(false);
    }
  };
  const handleDone = async () => {
    setError(null);
    setIsBusy(true);
    try { await onMarkCompanyFound(invite.id); } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsBusy(false);
    }
  };
  let qrHtml = '', qrErr: string | null = null;
  if (showQr) {
    if (!shareUrl || (!shareUrl.startsWith('http://') && !shareUrl.startsWith('https://') && !shareUrl.startsWith('#'))) {
      qrErr = 'Ogiltig delnings-URL';
    } else {
      try {
        qrHtml = buildInviteShareQrSvg(shareUrl, { highContrast, title: `QR för ${invite.area}` });
      } catch (e) {
        qrErr = e instanceof Error ? e.message : String(e);
      }
    }
  }
  return (
    <div aria-label="host-active-invite-card" data-testid="host-active-invite-card" data-high-contrast={highContrast} className="p-4 border rounded shadow-sm bg-white text-gray-900 space-y-3">
      {error && <div role="alert" aria-live="assertive" className="p-2 bg-red-100 text-red-800 rounded text-sm">{error}</div>}
      {qrErr && <div role="alert" aria-live="assertive" className="p-2 bg-red-100 text-red-800 rounded text-sm">{qrErr}</div>}
      <div className="flex justify-between items-start">
        <div><span className="font-bold text-lg">{formatStockholmTime(invite.startsAtMs)}</span><span className="block text-sm text-gray-600 font-medium">{invite.area}</span></div>
        <div className="text-right text-xs space-y-1"><div>{labels.purposes[invite.purpose]}</div><div>{labels.meetingModes[invite.meetingMode]}</div><div>{labels.audiences[invite.audience]}</div></div>
      </div>
      <p className="text-sm italic bg-gray-50 p-2 rounded border">{invite.greeting}</p>
      {invite.generalSpot && <div className="text-xs font-semibold text-blue-800">Plats: {invite.generalSpot}</div>}
      {isEditing ? (
        <div className="p-3 border-2 border-blue-200 rounded space-y-3 bg-blue-50/50">
          <div><label className="block text-xs font-medium mb-1">Starttid (hh:mm):</label><input type="text" value={editTime} onChange={(e) => setEditTime(e.target.value)} className="w-full p-1 border rounded text-sm" /></div>
          <div><label className="block text-xs font-medium mb-1">Samlingsplats (valfritt):</label><input type="text" value={editSpot} onChange={(e) => setEditSpot(e.target.value)} className="w-full p-1 border rounded text-sm" /></div>
          <div><label className="block text-xs font-medium mb-1">Hälsning:</label><textarea value={editGreet} onChange={(e) => setEditGreet(e.target.value)} className="w-full p-1 border rounded text-sm h-16" /></div>
          <div className="flex gap-2"><button onClick={handleSave} disabled={isBusy} className="px-3 py-1 bg-green-600 text-white rounded text-sm font-medium disabled:opacity-50">{HOST_UI_STRINGS_SV.saveScheduleButton}</button><button onClick={() => setIsEditing(false)} disabled={isBusy} className="px-3 py-1 bg-gray-200 text-gray-800 rounded text-sm disabled:opacity-50">Avbryt</button></div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 pt-2 border-t">
          <button onClick={() => setIsEditing(true)} className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded text-sm font-medium hover:bg-blue-100">{HOST_UI_STRINGS_SV.editScheduleButton}</button>
          <button onClick={() => setShowQr(!showQr)} className="px-3 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-sm font-medium hover:bg-indigo-100">{showQr ? HOST_UI_STRINGS_SV.hideQrButton : HOST_UI_STRINGS_SV.showQrButton}</button>
          <button onClick={handleDone} disabled={isBusy} className="px-3 py-1 bg-amber-600 text-white rounded text-sm font-medium hover:bg-amber-700 disabled:opacity-50">{HOST_UI_STRINGS_SV.companyFoundButton}</button>
        </div>
      )}
      {showQr && (
        <div className="flex flex-col items-center p-3 border rounded bg-gray-50 space-y-2">
          {qrHtml ? <div dangerouslySetInnerHTML={{ __html: qrHtml }} className="p-2 bg-white rounded shadow-sm border" /> : <div className="p-2 text-sm text-red-800 bg-red-100 rounded">Kan inte rendera QR</div>}
          <span className="text-xs text-gray-500 break-all text-center">URL: {shareUrl}</span>
        </div>
      )}
    </div>
  );
};
