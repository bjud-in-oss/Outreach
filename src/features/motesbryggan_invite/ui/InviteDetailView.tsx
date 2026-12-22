import React from 'react';
import { InviteCard, InviteLanguage, isInviteExpired } from '../contracts/inviteSchema';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';
import { formatStockholmDateKey, formatStockholmTime } from '../utils/calendarAndSchedule';
import { getInviteDetailDictionary, IcsDownloadPayload } from '../utils/inviteDetailDictionary';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import { getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { ExpiredInviteLockView } from './ExpiredInviteLockView';
import { InviteReplyPanel } from './InviteReplyPanel';

export interface InviteDetailViewProps {
  invite: InviteCard;
  baseNowMs?: number;
  language?: InviteLanguage;
  highContrast?: boolean;
  pushSupport: PlatformPushSupportResult;
  isPushWatchActive: boolean;
  onTogglePushWatch?: (nextActive: boolean) => void;
  onBackToBoard?: () => void;
  onDownloadIcs?: (payload: IcsDownloadPayload) => void;
}

export function InviteDetailView({ invite, baseNowMs, language = 'sv', highContrast = false, pushSupport, isPushWatchActive, onTogglePushWatch, onBackToBoard, onDownloadIcs }: InviteDetailViewProps) {
  let lang: InviteLanguage = 'sv';
  try { lang = language; } catch { lang = 'sv'; }
  const now = baseNowMs ?? Date.now();
  const isExpired = isInviteExpired(invite, now);

  if (isExpired) {
    const reason = invite.status === 'sallskap_hittat' ? 'sallskap_hittat' : 'utgangen_tid';
    return (
      <div data-invite-wrapper="detail-container">
        <ExpiredInviteLockView reason={reason} language={lang} highContrast={highContrast} onBackToBoard={onBackToBoard} />
      </div>
    );
  }

  const detailDict = getInviteDetailDictionary(lang);
  const uiDict = getInviteUiDictionary(lang);
  const labels = getLocalizedDomainLabels(lang);
  const theme = highContrast ? 'bg-black text-white border-2 border-white' : 'bg-stone-50 text-stone-900 border border-stone-200';

  return (
    <div data-high-contrast={highContrast ? 'true' : 'false'} className={`p-6 rounded-2xl shadow-sm space-y-6 ${theme}`}>
      <div className="border-b pb-4 space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wider opacity-70">Datum & Tid</div>
        <div className="flex flex-wrap gap-4 text-sm font-medium">
          <div>Datum: <span>{formatStockholmDateKey(invite.startsAtMs)}</span></div>
          <div>Start: <span>{formatStockholmTime(invite.startsAtMs)}</span></div>
          <div>Slut: <span>{formatStockholmTime(invite.expiresAtMs)}</span></div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div><span className="block text-xs font-semibold opacity-70 uppercase tracking-wider">Område</span><span className="font-medium text-base">{invite.area}</span></div>
        {invite.generalSpot && <div><span className="block text-xs font-semibold opacity-70 uppercase tracking-wider">Mötesplats</span><span className="font-medium text-base">{invite.generalSpot}</span></div>}
        <div><span className="block text-xs font-semibold opacity-70 uppercase tracking-wider">Syfte</span><span className="font-medium text-base">{labels.purposes[invite.purpose] || invite.purpose}</span></div>
        <div><span className="block text-xs font-semibold opacity-70 uppercase tracking-wider">Mötesform</span><span className="font-medium text-base">{labels.meetingModes[invite.meetingMode] || invite.meetingMode}</span></div>
        <div><span className="block text-xs font-semibold opacity-70 uppercase tracking-wider">Sällskapskrav</span><span className="font-medium text-base">{labels.audiences[invite.audience] || invite.audience}</span></div>
        <div><span className="block text-xs font-semibold opacity-70 uppercase tracking-wider">Värd</span><span className="font-medium text-base">{invite.hostLabel}</span></div>
      </div>

      <div className="p-4 rounded-xl bg-current/5 border border-current/10 space-y-2">
        <span className="block text-xs font-semibold opacity-70 uppercase tracking-wider">Hälsning</span>
        <p className="text-base italic font-serif">"{invite.greeting}"</p>
      </div>

      {invite.meetingMode === 'pa_plats' && (
        <aside role="note" data-privacy-notice="home-visit" className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
          <span>{detailDict.homeVisitPrivacyNotice}</span>
        </aside>
      )}

      <div className="pt-4 border-t border-current/10 space-y-2 text-xs opacity-80">
        <div>Kontakttelefon: <span>{invite.hostPhone}</span></div>
        <div>Integritetslöfte: <span>{uiDict.privacyPromise}</span></div>
      </div>

      <div className="pt-6 border-t border-current/10">
        <InviteReplyPanel invite={invite} language={lang} highContrast={highContrast} pushSupport={pushSupport} isPushWatchActive={isPushWatchActive} onTogglePushWatch={onTogglePushWatch} baseNowMs={baseNowMs} onDownloadIcs={onDownloadIcs} />
      </div>
    </div>
  );
}
