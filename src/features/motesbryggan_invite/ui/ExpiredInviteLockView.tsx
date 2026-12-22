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

const LOCALIZED_LOCK_TEXTS: Record<InviteLanguage, { utgangen_tid: string; sallskap_hittat: string; knapp: string }> = {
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
    sallskap_hittat: 'Wenza tayari wamepatikana na mwaliko huu umefungwa.',
    knapp: 'Rudi kwenye ubao',
  },
  vi: {
    utgangen_tid: 'Thời gian cho cuộc gặp này đã qua và lời mời đã được tự động xóa.',
    sallskap_hittat: 'Đã tìm được người đồng hành và lời mời này đã đóng.',
    knapp: 'Quay lại bảng tin',
  },
};

export function ExpiredInviteLockView({
  reason,
  language = 'sv',
  highContrast = false,
  onBackToBoard,
}: ExpiredInviteLockViewProps) {
  let lang: InviteLanguage = 'sv';
  try {
    lang = language;
  } catch {
    lang = 'sv';
  }

  const detailDict = getInviteDetailDictionary(lang);
  const uiDict = getInviteUiDictionary(lang);
  const texts = LOCALIZED_LOCK_TEXTS[lang] || LOCALIZED_LOCK_TEXTS.sv;

  const themeClasses = highContrast
    ? 'bg-stone-900 border-2 border-stone-100 text-stone-100'
    : 'bg-stone-100 border border-stone-300 text-stone-800';

  const buttonClasses = highContrast
    ? 'bg-white text-stone-900 font-bold border border-white hover:bg-stone-200'
    : 'bg-stone-900 text-white font-semibold hover:bg-stone-800';

  return (
    <section
      role="region"
      data-invite-lock="expired"
      data-lock-reason={reason}
      data-high-contrast={highContrast ? 'true' : 'false'}
      className={`p-6 rounded-2xl shadow-sm space-y-4 text-center ${themeClasses}`}
    >
      <h2 className="text-xl font-bold tracking-tight">{detailDict.expiredHeading}</h2>
      <p className="text-sm max-w-md mx-auto leading-relaxed">{texts[reason]}</p>
      
      {onBackToBoard && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onBackToBoard}
            className={`px-5 py-2.5 rounded-xl transition-colors shadow-sm text-sm ${buttonClasses}`}
          >
            {texts.knapp}
          </button>
        </div>
      )}

      <div className="pt-4 border-t border-current/10 text-xs opacity-80">
        <p>{uiDict.privacyPromise}</p>
      </div>
    </section>
  );
}
