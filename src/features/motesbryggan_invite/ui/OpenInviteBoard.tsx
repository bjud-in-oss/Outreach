import React from 'react';
import { InviteCard, AreaFilterPreference, SUPPORTED_LANGUAGES } from '../contracts/inviteSchema';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import { LANGUAGE_NATIVE_NAMES } from '../utils/i18nDomainLabels';
import {
  filterInvitesForBoard, groupInvitesByCalendar, isInviteExpired,
} from '../utils/calendarAndSchedule';
import { BoardPushAndFilterPanel } from './BoardPushAndFilterPanel';
import { InviteBoardCard } from './InviteBoardCard';

export interface OpenInviteBoardProps {
  invites: InviteCard[];
  baseNowMs?: number;
  preference: AreaFilterPreference;
  onChangePreference: (next: AreaFilterPreference) => void;
  pushSupport: PlatformPushSupportResult;
  isPushSubscribed: boolean;
  onSubscribePush: () => void | Promise<void>;
  onUnsubscribePush?: () => void | Promise<void>;
  onSelectInvite?: (invite: InviteCard) => void;
}

export const OpenInviteBoard: React.FC<OpenInviteBoardProps> = ({
  invites, baseNowMs = Date.now(), preference, onChangePreference,
  pushSupport, isPushSubscribed, onSubscribePush, onUnsubscribePush, onSelectInvite,
}) => {
  const dict = (() => {
    try { return getInviteUiDictionary(preference.language); }
    catch { return getInviteUiDictionary('sv'); }
  })();

  const nowMs = baseNowMs;
  const activeAll = invites.filter((i) => !isInviteExpired(i, nowMs));
  const filtered = filterInvitesForBoard(invites, preference, nowMs);
  const watchedInvites = activeAll.filter(
    (i) => preference.watchedInviteIds.includes(i.id)
  );
  const watchedIdSet = new Set(watchedInvites.map((w) => w.id));
  const nonWatchedFiltered = filtered.filter((f) => !watchedIdSet.has(f.id));
  const grouped = groupInvitesByCalendar(nonWatchedFiltered, nowMs);

  const handleToggleWatch = (inviteId: string) => {
    const exists = preference.watchedInviteIds.includes(inviteId);
    const nextIds = exists
      ? preference.watchedInviteIds.filter((id) => id !== inviteId)
      : [...preference.watchedInviteIds, inviteId];
    onChangePreference({ ...preference, watchedInviteIds: nextIds });
  };

  const cardProps = (card: InviteCard, isWatched?: boolean) => ({
    invite: card,
    language: preference.language,
    isWatched: isWatched ?? preference.watchedInviteIds.includes(card.id),
    onToggleWatch: handleToggleWatch,
    onSelectInvite,
  });

  return (
    <main data-high-contrast={preference.highContrast} data-language={preference.language}>
      <header>
        <h1>{dict.appTitle}</h1>
        <blockquote>
          <p>{dict.scriptureQuote}</p>
          <cite>{dict.scriptureRef}</cite>
        </blockquote>
        <div>
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button key={lang} type="button" aria-pressed={preference.language === lang} onClick={() => onChangePreference({ ...preference, language: lang })}>
              {LANGUAGE_NATIVE_NAMES[lang]}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={preference.highContrast} onClick={() => onChangePreference({ ...preference, highContrast: !preference.highContrast })}>
          {dict.highContrastLabel}
        </button>
      </header>

      <BoardPushAndFilterPanel
        preference={preference}
        language={preference.language}
        highContrast={preference.highContrast}
        pushSupport={pushSupport}
        isPushSubscribed={isPushSubscribed}
        onSubscribePush={onSubscribePush}
        onUnsubscribePush={onUnsubscribePush}
        onChangePreference={(pref) => onChangePreference({ ...preference, ...pref })}
      />

      {watchedInvites.length > 0 && (
        <section data-section="watched">
          <h2>{dict.myWatchedActivities}</h2>
          {watchedInvites.map((c) => <InviteBoardCard key={c.id} {...cardProps(c, true)} />)}
        </section>
      )}

      {filtered.length === 0 ? (
        <p>{dict.emptyBoardMessage}</p>
      ) : (
        <>
          <section data-calendar-bucket="idag">
            <h2>{dict.today}</h2>
            {grouped.idag.map((c) => <InviteBoardCard key={c.id} {...cardProps(c)} />)}
          </section>
          <section data-calendar-bucket="imorgon">
            <h2>{dict.tomorrow}</h2>
            {grouped.imorgon.map((c) => <InviteBoardCard key={c.id} {...cardProps(c)} />)}
          </section>
          <section data-calendar-bucket="kommande_dagar">
            <h2>{dict.upcomingDays}</h2>
            {grouped.kommande_dagar.map((c) => <InviteBoardCard key={c.id} {...cardProps(c)} />)}
          </section>
        </>
      )}

      <footer>{dict.privacyPromise}</footer>
    </main>
  );
};
