import React, { useState } from 'react';
import { InviteCard, InviteLanguage } from '../contracts/inviteSchema';
import { buildSmsHref, buildSmsReplyBody, buildTelHref } from '../utils/inviteLinksAndIcs';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';
import { buildSmsReplyQrSvg } from '../utils/localQrSvg';
import { buildInviteIcsDownloadPayload, getInviteDetailDictionary, IcsDownloadPayload } from '../utils/inviteDetailDictionary';
import { getInviteUiDictionary } from '../utils/i18nDictionary';

export interface InviteReplyPanelProps {
  invite: InviteCard;
  language?: InviteLanguage;
  highContrast?: boolean;
  pushSupport: PlatformPushSupportResult;
  isPushWatchActive: boolean;
  onTogglePushWatch?: (nextActive: boolean) => void;
  baseNowMs?: number;
  onDownloadIcs?: (payload: IcsDownloadPayload) => void;
}

function QrScannerBlock({ smsHref, highContrast }: { smsHref: string; highContrast: boolean }) {
  const qrSvgHtml = buildSmsReplyQrSvg(smsHref, { highContrast, sizePx: 200 });
  return (
    <div className="p-3 rounded-lg bg-white text-stone-900 border border-stone-300 flex flex-col items-center space-y-2">
      <p className="text-[11px] font-semibold text-center text-stone-700">Skanna med mobilkameran för att öppna SMS-utkastet direkt:</p>
      <div dangerouslySetInnerHTML={{ __html: qrSvgHtml }} className="p-1 bg-white rounded shadow-sm" />
    </div>
  );
}

export function InviteReplyPanel({ invite, language = 'sv', highContrast = false, pushSupport, isPushWatchActive, onTogglePushWatch, baseNowMs, onDownloadIcs }: InviteReplyPanelProps) {
  let dict = getInviteDetailDictionary('sv');
  try {
    dict = getInviteDetailDictionary(language);
  } catch {
    dict = getInviteDetailDictionary('sv');
  }

  let uiDict = getInviteUiDictionary('sv');
  try {
    uiDict = getInviteUiDictionary(language || 'sv');
  } catch {
    uiDict = getInviteUiDictionary('sv');
  }

  const [replyText, setReplyText] = useState(() => dict.quickReplies[0]);
  const [showQr, setShowQr] = useState(false);

  const canPush = pushSupport.canSubscribeNow;
  const effectivePushActive = canPush ? isPushWatchActive : false;
  const smsBody = buildSmsReplyBody({ replyText, invite, pushWatchActive: effectivePushActive });
  const smsHref = buildSmsHref({ phone: invite.hostPhone, body: smsBody, platform: pushSupport.detectedPlatform });
  const telHref = buildTelHref(invite.hostPhone);

  const handleDownloadIcs = () => {
    try {
      const payload = buildInviteIcsDownloadPayload(invite, baseNowMs);
      onDownloadIcs?.(payload);
    } catch (err) {
      console.error('Failed to prepare ICS download:', err);
    }
  };

  let pushHelpText = '';
  if (!canPush && pushSupport && 'status' in pushSupport) {
    const status = pushSupport.status;
    if (status === 'needs_ios_home_screen') {
      pushHelpText = uiDict.iosGuideIntro;
    } else if (status === 'open_in_system_browser') {
      pushHelpText = uiDict.iosGuideInAppBrowserHint;
    } else if (status === 'permission_denied') {
      pushHelpText = uiDict.iosGuideDeniedHint;
    } else if (status === 'unsupported') {
      pushHelpText = uiDict.pushNotSupported;
    }
  }

  const themeClasses = highContrast ? 'bg-black text-white border-2 border-white' : 'bg-stone-50 text-stone-900 border border-stone-200';

  return (
    <div className={`p-4 rounded-xl shadow-sm space-y-4 text-sm ${themeClasses}`}>
      <h3 className="text-lg font-bold border-b pb-2">{dict.replyToHostHeading}</h3>
      <div>
        <label className="block font-semibold mb-1.5 text-xs">Välj snabbsvar eller skriv eget:</label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-2">
          {dict.quickReplies.map((template, idx) => (
            <button key={idx} type="button" onClick={() => setReplyText(template)} className="p-2 text-xs text-left rounded border bg-white text-stone-900 border-stone-300 truncate">
              "{template}"
            </button>
          ))}
        </div>
        <textarea value={replyText} onChange={(e) => setReplyText(e.target.value)} maxLength={240} rows={3} className="w-full p-2.5 rounded border bg-white text-stone-900 border-stone-300" placeholder="Skriv svar..." />
      </div>

      <div className="space-y-2 pt-1 border-t">
        <label className={`flex items-center gap-2.5 p-2 rounded border text-xs cursor-pointer ${!canPush ? 'opacity-60 cursor-not-allowed bg-stone-100' : ''}`}>
          <input type="checkbox" disabled={!canPush} checked={effectivePushActive} onChange={(e) => onTogglePushWatch?.(e.target.checked)} aria-label={dict.pushWatchCheckboxLabel} />
          <span className="font-medium">{dict.pushWatchCheckboxLabel}</span>
        </label>
        {!canPush && pushHelpText && <p className="text-[11px] text-stone-500 italic px-1">{pushHelpText}</p>}
      </div>

      <div className="flex flex-wrap gap-2 pt-2 border-t">
        <a href={telHref} className="flex-1 min-w-[120px] text-center px-3 py-2.5 rounded font-semibold bg-emerald-700 text-white shadow text-xs flex items-center justify-center gap-1.5">{dict.callHost}</a>
        <a href={smsHref} className="flex-1 min-w-[120px] text-center px-3 py-2.5 rounded font-semibold bg-blue-600 text-white shadow text-xs flex items-center justify-center gap-1.5">{dict.openSmsApp}</a>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <button type="button" onClick={handleDownloadIcs} className="px-3 py-2 rounded bg-stone-200 text-stone-900 font-medium border border-stone-300">{dict.downloadIcs}</button>
        <button type="button" onClick={() => setShowQr(!showQr)} className="px-3 py-2 rounded bg-stone-200 text-stone-900 font-medium border border-stone-300">{dict.desktopQrToggle}</button>
      </div>

      {showQr && <QrScannerBlock smsHref={smsHref} highContrast={highContrast} />}
    </div>
  );
}
