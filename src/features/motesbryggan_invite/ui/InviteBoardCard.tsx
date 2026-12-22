import React from 'react';
import { InviteCard, InviteLanguage } from '../contracts/inviteSchema';
import { getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { formatStockholmTime } from '../utils/calendarAndSchedule';
import { getInviteUiDictionary } from '../utils/i18nDictionary';

export interface InviteBoardCardProps {
  invite: InviteCard;
  language?: InviteLanguage;
  isWatched: boolean;
  onToggleWatch: (inviteId: string) => void;
  onSelectInvite?: (invite: InviteCard) => void;
}

export const InviteBoardCard: React.FC<InviteBoardCardProps> = ({
  invite,
  language = 'sv',
  isWatched,
  onToggleWatch,
  onSelectInvite,
}) => {
  const domainLabels = (() => {
    try {
      return getLocalizedDomainLabels(language);
    } catch {
      return getLocalizedDomainLabels('sv');
    }
  })();

  const dict = (() => {
    try {
      return getInviteUiDictionary(language);
    } catch {
      return getInviteUiDictionary('sv');
    }
  })();

  const timeStr = formatStockholmTime(invite.startsAtMs);
  const purposeLabel = domainLabels.purposes[invite.purpose];
  const meetingModeLabel = domainLabels.meetingModes[invite.meetingMode];
  const audienceLabel = domainLabels.audiences[invite.audience];

  const buttonText = isWatched ? dict.watchingOnMyScreen : dict.watchOnMyScreen;

  return (
    <article
      onClick={() => onSelectInvite?.(invite)}
      style={{ cursor: onSelectInvite ? 'pointer' : 'default' }}
    >
      <div>
        <span>{timeStr}</span>
        {' '}
        <span>{invite.area}</span>
        {invite.generalSpot && (
          <span>
            {' '}
            (
            {invite.generalSpot}
            )
          </span>
        )}
      </div>

      <h3>{purposeLabel}</h3>
      <p>{invite.greeting}</p>

      <div>
        <span>{meetingModeLabel}</span>
        {' • '}
        <span>{audienceLabel}</span>
      </div>

      <div>
        <strong>{invite.hostLabel}</strong>
      </div>

      <div>
        <button
          type="button"
          aria-pressed={isWatched}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWatch(invite.id);
          }}
        >
          {buttonText}
        </button>
      </div>
    </article>
  );
};
