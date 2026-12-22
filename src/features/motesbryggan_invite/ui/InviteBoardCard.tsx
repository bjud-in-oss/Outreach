import React from 'react';
import { InviteCard, InviteLanguage } from '../contracts/inviteSchema';
import { formatStockholmTime } from '../utils/calendarAndSchedule';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import { getLocalizedDomainLabels } from '../utils/i18nDomainLabels';

export interface InviteBoardCardProps {
  invite: InviteCard;
  language?: InviteLanguage;
  isWatched: boolean;
  onToggleWatch: (inviteId: string) => void;
  onSelectInvite?: (invite: InviteCard) => void;
}

export const InviteBoardCard: React.FC<InviteBoardCardProps> = ({
  invite, language = 'sv', isWatched, onToggleWatch, onSelectInvite,
}) => {
  const dict = (() => {
    try { return getInviteUiDictionary(language); }
    catch { return getInviteUiDictionary('sv'); }
  })();

  const domainLabels = (() => {
    try { return getLocalizedDomainLabels(language); }
    catch { return getLocalizedDomainLabels('sv'); }
  })();

  const timeDisplay = formatStockholmTime(invite.startsAtMs);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectInvite?.(invite);
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleWatch(invite.id);
  };

  return (
    <article
      onClick={onSelectInvite ? handleClick : undefined}
      data-testid="invite-board-card"
    >
      <header>
        <h3>{domainLabels.purposes[invite.purpose] || invite.purpose}</h3>
        <span>{timeDisplay}</span>
      </header>

      <div>
        <p>
          <strong>{domainLabels.audiences[invite.audience]}</strong>
          {' '}
          <span className="invite-area">{domainLabels.areas[invite.area] || invite.area}</span>
          {invite.generalSpot ? (
            <>
              , <span className="invite-spot">{invite.generalSpot}</span>
            </>
          ) : null}
        </p>
        <p>{domainLabels.meetingModes[invite.meetingMode] || invite.meetingMode}</p>
        <p>{invite.greeting}</p>
        <p>{invite.hostLabel}</p>
      </div>

      <footer>
        <button type="button" aria-pressed={isWatched} onClick={handleToggle}>
          {isWatched ? dict.watchingOnMyScreen : dict.watchOnMyScreen}
        </button>
      </footer>
    </article>
  );
};
