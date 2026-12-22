import React, { useState, useEffect } from 'react';
import {
  GOTEBORG_AREAS, AUDIENCE_FILTERS,
  GoteborgArea, InviteLanguage
} from '../contracts/inviteSchema';
import { BoardFilterPreference } from '../utils/calendarAndSchedule';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import { getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { IosPushGuide } from './IosPushGuide';

export interface BoardPushAndFilterPanelProps {
  preference: BoardFilterPreference;
  language?: InviteLanguage;
  highContrast?: boolean;
  pushSupport: PlatformPushSupportResult;
  isPushSubscribed: boolean;
  onSubscribePush: () => void | Promise<void>;
  onUnsubscribePush?: () => void | Promise<void>;
  onChangePreference: (newPref: BoardFilterPreference) => void;
  defaultFilterOpen?: boolean;
}

export const BoardPushAndFilterPanel: React.FC<BoardPushAndFilterPanelProps> = ({
  preference, language = 'sv', highContrast = false, pushSupport,
  isPushSubscribed, onSubscribePush, onUnsubscribePush, onChangePreference,
  defaultFilterOpen = false,
}) => {
  const [filterOpen, setFilterOpen] = useState(defaultFilterOpen);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [currentPref, setCurrentPref] = useState(preference);

  useEffect(() => setCurrentPref(preference), [preference]);

  const dict = (() => {
    try { return getInviteUiDictionary(language); }
    catch { return getInviteUiDictionary('sv'); }
  })();

  const domainLabels = (() => {
    try { return getLocalizedDomainLabels(language); }
    catch { return getLocalizedDomainLabels('sv'); }
  })();

  const updatePreference = (updated: Partial<BoardFilterPreference>) => {
    const next: BoardFilterPreference = { ...currentPref, ...updated };
    setCurrentPref(next);
    onChangePreference(next);
  };

  const handlePushClick = () => {
    if (pushSupport.status === 'ready' && pushSupport.canSubscribeNow) {
      if (isPushSubscribed) onUnsubscribePush?.();
      else { onSubscribePush(); setFilterOpen(true); }
    } else if (pushSupport.status === 'needs_ios_home_screen' || !pushSupport.canSubscribeNow) {
      setShowIosGuide(true);
    }
  };

  const toggleArea = (area: GoteborgArea) => {
    const exists = currentPref.selectedAreas.includes(area);
    const nextAreas = exists
      ? currentPref.selectedAreas.filter((a) => a !== area)
      : [...currentPref.selectedAreas, area];
    updatePreference({ selectedAreas: nextAreas });
  };

  return (
    <section role="region" aria-label="Push and Filter Control" data-high-contrast={highContrast ? 'true' : 'false'}>
      <div>
        <button type="button" onClick={handlePushClick}>{dict.receiveInvitations}</button>
        <button type="button" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
          {dict.filterAreas}
        </button>
      </div>

      {showIosGuide && (
        <IosPushGuide support={pushSupport} language={language} highContrast={highContrast} onDismiss={() => setShowIosGuide(false)} />
      )}

      {filterOpen && (
        <div>
          <p>{dict.onlyVisibleToYou}</p>
          <div>
            {AUDIENCE_FILTERS.map((aud) => (
              <label key={aud}>
                <input type="radio" name="audienceFilter" checked={currentPref.audienceFilter === aud} onChange={() => updatePreference({ audienceFilter: aud })} />
                {domainLabels.audienceFilters[aud]}
              </label>
            ))}
          </div>

          <label>
            <input type="checkbox" checked={currentPref.includeCitywidePhoneMeetings} onChange={(e) => updatePreference({ includeCitywidePhoneMeetings: e.target.checked })} />
            {dict.citywidePhoneLabel}
          </label>

          <div>
            {GOTEBORG_AREAS.map((area) => (
              <button key={area} type="button" aria-pressed={currentPref.selectedAreas.includes(area)} onClick={() => toggleArea(area)}>
                {area}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
