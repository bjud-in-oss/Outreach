import React from 'react';
import { InviteLanguage } from '../contracts/inviteSchema';
import { getInviteDetailDictionary } from '../utils/inviteDetailDictionary';
import { getInviteUiDictionary } from '../utils/i18nDictionary';

export interface ExpiredInviteLockViewProps {
  reason: 'sallskap_hittat' | 'utgangen_tid';
  language?: InviteLanguage;
  highContrast?: boolean;
  onBackToBoard?: () => void;
}

const LOCAL_EXPIRED_TEXTS: Record<InviteLanguage, { utgangen_tid: string; sallskap_hittat: string; knapp: string }> = {
  sv: {
    utgangen_tid: 'Tiden för denna träff har passerat och inbjudan har raderats automatiskt.',
    sallskap_hittat: 'Sällskap har redan hittats och inbjudan har stängts.',
    knapp: 'Tillbaka till anslagstavlan',
  },
  en: {
    utgangen_tid: 'The time for this meeting has passed and the invitation was removed automatically.',
    sallskap_hittat: 'Company has already been found and this invitation is closed.',
    knapp: 'Back to the board',
  },
  es: {
    utgangen_tid: 'El tiempo para este encuentro ha pasado y la invitación se ha eliminado automáticamente.',
    sallskap_hittat: 'Ya se ha encontrado compañía y esta invitación se ha cerrado.',
    knapp: 'Volver al tablero',
  },
  sw: {
    utgangen_tid: 'Muda wa mkutano huu umepita na mwaliko umeondolewa kiotomatiki.',
    sallskap_hittat: 'Msindikizaji ameshapatikana na mwaliko huu umefungwa.',
    knapp: 'Rudi kwenye ubao',
  },
  vi: {
    utgangen_tid: 'Thời gian cho cuộc gặp gỡ này đã qua và lời mời đã bị xóa tự động.',
    sallskap_hittat: 'Đã tìm thấy người tham gia và lời mời này đã đóng.',
    knapp: 'Quay lại bảng tin',
  },
};

export function ExpiredInviteLockView({
  reason,
  language = 'sv',
  highContrast = false,
  onBackToBoard,
}: ExpiredInviteLockViewProps) {
  let expiredHeading = 'Denna inbjudan är avslutad';
  let privacyPromise = 'Ingen sparning av tredje mans uppgifter eller gatunamn.';

  try {
    const detailDict = getInviteDetailDictionary(language);
    if (detailDict?.expiredHeading) expiredHeading = detailDict.expiredHeading;
  } catch (err) { console.error(err); }

  try {
    const uiDict = getInviteUiDictionary(language);
    if (uiDict?.privacyPromise) privacyPromise = uiDict.privacyPromise;
  } catch (err) { console.error(err); }

  const texts = LOCAL_EXPIRED_TEXTS[language] || LOCAL_EXPIRED_TEXTS.sv;
  const reasonText = texts[reason];
  const containerClasses = highContrast
    ? 'p-6 rounded-2xl bg-black text-white border-4 border-amber-400 shadow-xl space-y-4'
    : 'p-6 rounded-2xl bg-amber-50/80 text-amber-950 border border-amber-200 shadow-sm space-y-4';

  return (
    <section
      role="region"
      aria-label={expiredHeading}
      data-invite-lock="expired"
      data-lock-reason={reason}
      data-high-contrast={highContrast ? 'true' : 'false'}
      className={containerClasses}
    >
      <div className="flex items-center gap-3 border-b border-amber-300 dark:border-amber-700 pb-3">
        <div className="p-2.5 rounded-full bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100 font-bold text-xl">🔒</div>
        <div>
          <h2 className="text-xl font-bold tracking-tight">{expiredHeading}</h2>
          <p className="text-xs opacity-75 font-medium">Status: {reason}</p>
        </div>
      </div>
      <p className="text-base leading-relaxed font-medium">{reasonText}</p>
      <div className="p-3 rounded-lg bg-white/60 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs italic text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
        <span>🛡️</span>
        <span>{privacyPromise}</span>
      </div>
      {onBackToBoard && (
        <div className="pt-2">
          <button type="button" onClick={onBackToBoard} className="w-full sm:w-auto px-6 py-3 rounded-xl font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-md transition-all text-sm flex items-center justify-center gap-2">
            Tillbaka till anslagstavlan
          </button>
        </div>
      )}
    </section>
  );
}
