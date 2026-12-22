import React from 'react';
import { AreaFilterPreference, InviteCard, InviteLanguage, isInviteExpired } from '../contracts/inviteSchema';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';
import { filterInvitesForBoard, groupInvitesByCalendar, BoardFilterPreference } from '../utils/calendarAndSchedule';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import { LANGUAGE_NATIVE_NAMES } from '../utils/i18nDomainLabels';
import { InviteBoardCard } from './InviteBoardCard';
import { BoardPushAndFilterPanel } from './BoardPushAndFilterPanel';

export interface OpenInviteBoardProps {
  invites: InviteCard[];
  baseNowMs?: number;
  preference: AreaFilterPreference;
  onChangePreference: (newPref: AreaFilterPreference) => void;
  pushSupport: PlatformPushSupportResult;
  isPushSubscribed: boolean;
  onSubscribePush: () => void | Promise<void>;
  onUnsubscribePush?: () => void | Promise<void>;
  onSelectInvite?: (invite: InviteCard) => void;
}

export const OpenInviteBoard: React.FC<OpenInviteBoardProps> = ({
  invites, baseNowMs, preference, onChangePreference, pushSupport,
  isPushSubscribed, onSubscribePush, onUnsubscribePush, onSelectInvite,
}) => {
  const now = baseNowMs ?? Date.now();
  const dict = (() => { try { return getInviteUiDictionary(preference.language); } catch { return getInviteUiDictionary('sv'); } })();
  const handleToggleWatch = (id: string) => {
    const next = preference.watchedInviteIds.includes(id) ? preference.watchedInviteIds.filter((i) => i !== id) : [...preference.watchedInviteIds, id];
    onChangePreference({ ...preference, watchedInviteIds: next });
  };
  const boardPref: BoardFilterPreference = {
    selectedAreas: preference.selectedAreas,
    includeCitywidePhoneMeetings: preference.includeCitywidePhoneMeetings,
    audienceFilter: preference.audienceFilter,
    watchedInviteIds: preference.watchedInviteIds,
  };
  const activeInvites = invites.filter((inv) => !isInviteExpired(inv, now));
  const watchedCards = activeInvites.filter((inv) => preference.watchedInviteIds.includes(inv.id));
  const boardFiltered = filterInvitesForBoard(invites, boardPref, now).filter((inv) => !preference.watchedInviteIds.includes(inv.id));
  const calendarGroups = groupInvitesByCalendar(boardFiltered, now);
  const buckets = [
    { key: 'idag', header: dict.today, list: calendarGroups.idag },
    { key: 'imorgon', header: dict.tomorrow, list: calendarGroups.imorgon },
    { key: 'kommande_dagar', header: dict.upcomingDays, list: calendarGroups.kommande_dagar },
  ];
  const isEmpty = watchedCards.length === 0 && buckets.every((b) => b.list.length === 0);

  return (
    <main data-high-contrast={preference.highContrast ? 'true' : 'false'} data-language={preference.language}>
      <header>
        <h1>{dict.appTitle}</h1>
        <blockquote><p>{dict.scriptureQuote}</p><cite>{dict.scriptureRef}</cite></blockquote>
        <div><button type="button" onClick={() => onChangePreference({ ...preference, highContrast: !preference.highContrast })}>Högkontrastläge för maximal läsbarhet</button></div>
        <div>{Object.values(LANGUAGE_NATIVE_NAMES).map((name) => {
          const code = (Object.keys(LANGUAGE_NATIVE_NAMES) as InviteLanguage[]).find((k) => LANGUAGE_NATIVE_NAMES[k] === name) || 'sv';
          return <button key={code} type="button" onClick={() => onChangePreference({ ...preference, language: code })}>{name}</button>;
        })}</div>
      </header>
      <BoardPushAndFilterPanel preference={boardPref} language={preference.language} highContrast={preference.highContrast} pushSupport={pushSupport} isPushSubscribed={isPushSubscribed} onSubscribePush={onSubscribePush} onUnsubscribePush={onUnsubscribePush} onChangePreference={(np) => onChangePreference({ ...preference, ...np })} />
      {watchedCards.length > 0 && (
        <section data-section="watched">
          <h2>{dict.myWatchedActivities}</h2>
          {watchedCards.map((inv) => <InviteBoardCard key={inv.id} invite={inv} language={preference.language} isWatched onToggleWatch={handleToggleWatch} onSelectInvite={onSelectInvite} />)}
        </section>
      )}
      {isEmpty ? <p>{dict.emptyBoardMessage}</p> : buckets.map((b) => b.list.length > 0 && (
        <section role="region" key={b.key} data-calendar-bucket={b.key}>
          <h2>{b.header}</h2>
          {b.list.map((inv) => <InviteBoardCard key={inv.id} invite={inv} language={preference.language} isWatched={preference.watchedInviteIds.includes(inv.id)} onToggleWatch={handleToggleWatch} onSelectInvite={onSelectInvite} />)}
        </section>
      ))}
      <footer>Ingen sparning av tredje mans uppgifter eller gatunamn.</footer>
    </main>
  );
};
