import React from 'react';
import { InviteCard, InviteLanguage, isInviteExpired } from '../contracts/inviteSchema';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';
import { formatStockholmDateKey, formatStockholmTime } from '../utils/calendarAndSchedule';
import { getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import { getInviteDetailDictionary, IcsDownloadPayload } from '../utils/inviteDetailDictionary';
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

export function InviteDetailView({
  invite,
  baseNowMs = Date.now(),
  language = 'sv',
  highContrast = false,
  pushSupport,
  isPushWatchActive,
  onTogglePushWatch,
  onBackToBoard,
  onDownloadIcs,
}: InviteDetailViewProps) {
  if (isInviteExpired(invite, baseNowMs)) {
    const lockReason = invite.status === 'sallskap_hittat' ? 'sallskap_hittat' : 'utgangen_tid';
    return (
      <div data-high-contrast={highContrast ? 'true' : 'false'}>
        <ExpiredInviteLockView reason={lockReason} language={language} highContrast={highContrast} onBackToBoard={onBackToBoard} />
      </div>
    );
  }

  let domainLabels = getLocalizedDomainLabels('sv');
  try { domainLabels = getLocalizedDomainLabels(language); } catch (err) { console.error(err); }

  let uiDict = getInviteUiDictionary('sv');
  try { uiDict = getInviteUiDictionary(language); } catch (err) { console.error(err); }

  let detailDict = getInviteDetailDictionary('sv');
  try { detailDict = getInviteDetailDictionary(language); } catch (err) { console.error(err); }

  const dateStr = formatStockholmDateKey(invite.startsAtMs);
  const startTimeStr = formatStockholmTime(invite.startsAtMs);
  const endTimeStr = formatStockholmTime(invite.expiresAtMs);

  const purposeLabel = domainLabels.purposes[invite.purpose] || invite.purpose;
  const audienceLabel = domainLabels.audiences[invite.audience] || invite.audience;
  const meetingModeLabel = domainLabels.meetingModes[invite.meetingMode] || invite.meetingMode;

  const themeClasses = highContrast ? 'bg-black text-white border-2 border-white' : 'bg-white text-stone-900 border border-stone-200';

  return (
    <div data-high-contrast={highContrast ? 'true' : 'false'} className={`p-5 rounded-2xl shadow-lg space-y-5 text-sm ${themeClasses}`}>
      <div className="border-b pb-3 flex items-center justify-between">
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-100">{meetingModeLabel}</span>
        {onBackToBoard && <button type="button" onClick={onBackToBoard} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">← Tillbaka</button>}
      </div>

      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">{invite.hostLabel}</h2>
        <p className="text-sm font-medium text-stone-600 dark:text-stone-300 mt-1">{invite.greeting}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-medium bg-stone-50 dark:bg-stone-900 p-3.5 rounded-xl border border-stone-200 dark:border-stone-800">
        <div>
          <span className="block opacity-60 text-[11px] uppercase tracking-wider font-bold">Datum & Tid</span>
          <span className="text-sm font-bold text-stone-900 dark:text-white">
            <span>{dateStr}</span> kl. <span>{startTimeStr}</span> – <span>{endTimeStr}</span>
          </span>
        </div>
        <div><span className="block opacity-60 text-[11px] uppercase tracking-wider font-bold">Stadsdel</span><span className="text-sm font-bold text-stone-900 dark:text-white">{invite.area}</span></div>
        {invite.generalSpot && <div><span className="block opacity-60 text-[11px] uppercase tracking-wider font-bold">Allmän mötesplats</span><span className="font-semibold text-stone-900 dark:text-white">{invite.generalSpot}</span></div>}
        <div><span className="block opacity-60 text-[11px] uppercase tracking-wider font-bold">Syfte</span><span className="font-semibold text-stone-900 dark:text-white">{purposeLabel}</span></div>
        <div><span className="block opacity-60 text-[11px] uppercase tracking-wider font-bold">Sällskapskrav</span><span className="font-semibold text-stone-900 dark:text-white">{audienceLabel}</span></div>
      </div>

      {invite.consentNoThirdPartyOrStreetAddress && (
        <aside role="note" data-privacy-notice="home-visit" className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 italic font-medium">
          🛡️ <span>{detailDict.homeVisitPrivacyNotice}</span>
        </aside>
      )}

      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <span>🛡️</span>
          <span>{uiDict.privacyPromise}</span>
        </span>
        <span className="font-bold text-emerald-900 dark:text-emerald-100">(Kontakt: <span>{invite.hostPhone}</span>)</span>
      </div>

      <div className="pt-3 border-t">
        <InviteReplyPanel invite={invite} language={language} highContrast={highContrast} pushSupport={pushSupport} isPushWatchActive={isPushWatchActive} onTogglePushWatch={onTogglePushWatch} baseNowMs={baseNowMs} onDownloadIcs={onDownloadIcs} />
      </div>
    </div>
  );
}
