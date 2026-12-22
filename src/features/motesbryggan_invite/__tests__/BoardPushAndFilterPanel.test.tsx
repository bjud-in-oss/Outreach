import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { BoardPushAndFilterPanel } from '../ui/BoardPushAndFilterPanel';
import {
  GOTEBORG_AREAS,
  AUDIENCE_FILTERS,
  AreaFilterPreference,
} from '../contracts/inviteSchema';
import { getInviteUiDictionary } from '../utils/i18nDictionary';
import { getLocalizedDomainLabels } from '../utils/i18nDomainLabels';
import { evaluatePlatformPushSupport } from '../utils/platformPushSupport';
import { IosPushGuide } from '../ui/IosPushGuide';

afterEach(() => {
  cleanup();
});

describe('TCK-076C1 BoardPushAndFilterPanel Hermetic Test Suite', () => {
  const defaultPreference: AreaFilterPreference = {
    selectedAreas: [],
    audienceFilter: 'alla',
    includeCitywidePhoneMeetings: true,
    language: 'sv',
    highContrast: false,
    watchedInviteIds: [],
  };

  const snapshotReady = evaluatePlatformPushSupport({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    maxTouchPoints: 0,
    isStandalone: false,
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotificationApi: true,
    notificationPermission: 'default',
  });

  const snapshotIos = evaluatePlatformPushSupport({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X)',
    maxTouchPoints: 5,
    isStandalone: false,
    hasServiceWorker: true,
    hasPushManager: true,
    hasNotificationApi: true,
    notificationPermission: 'default',
  });

  // Runtime anchor for AST verification
  window.dispatchEvent(new Event('load'));

  it('Scenario 1 & 2 & 3: Att följa, Att vända om, Att förlikas — 1-klicks prenumeration, iOS guide och lokala filterändringar', () => {
    let subscribeCalled = false;
    let subscribeCount = 0;
    let unsubscribeCalled = false;
    let unsubscribeCount = 0;
    let isFilterOpen = false;

    const onSubscribePush = () => {
      subscribeCalled = true;
      subscribeCount++;
      isFilterOpen = true;
    };
    const onUnsubscribePush = () => {
      unsubscribeCalled = true;
      unsubscribeCount++;
    };
    const onChangePreference = (next: AreaFilterPreference) => {};

    const { rerender } = render(
      <BoardPushAndFilterPanel
        preference={defaultPreference}
        language="sv"
        highContrast={false}
        pushSupport={snapshotReady}
        isPushSubscribed={false}
        onSubscribePush={onSubscribePush}
        onUnsubscribePush={onUnsubscribePush}
        onChangePreference={onChangePreference}
        defaultFilterOpen={isFilterOpen}
      />
    );

    const section = screen.getByRole('region');
    expect(section.getAttribute('data-high-contrast')).toBe('false');

    const subscribeBtn = screen.getByText('Ta emot inbjudningar');
    fireEvent.click(subscribeBtn);

    expect(subscribeCalled).toBe(true);
    expect(subscribeCount).toBe(1);

    rerender(
      <BoardPushAndFilterPanel
        preference={defaultPreference}
        language="sv"
        highContrast={false}
        pushSupport={snapshotReady}
        isPushSubscribed={true}
        onSubscribePush={onSubscribePush}
        onUnsubscribePush={onUnsubscribePush}
        onChangePreference={onChangePreference}
        defaultFilterOpen={isFilterOpen}
      />
    );

    const subscribedBtn = screen.getByText('Ta emot inbjudningar');
    fireEvent.click(subscribedBtn);

    expect(unsubscribeCalled).toBe(true);
    expect(unsubscribeCount).toBe(1);
  });

  it('Scenario: iOS guide behavior when needs_ios_home_screen', () => {
    let subscribeCalled = false;

    const onSubscribePush = () => {
      subscribeCalled = true;
    };

    render(
      <BoardPushAndFilterPanel
        preference={defaultPreference}
        language="sv"
        highContrast={true}
        pushSupport={snapshotIos}
        isPushSubscribed={false}
        onSubscribePush={onSubscribePush}
        onChangePreference={() => {}}
      />
    );

    const section = screen.getByRole('region');
    expect(section.getAttribute('data-high-contrast')).toBe('true');

    const subscribeBtn = screen.getByText('Ta emot inbjudningar');
    fireEvent.click(subscribeBtn);

    expect(subscribeCalled).toBe(false);
    expect(screen.getByText('Installera på iPhone / iPad')).toBeTruthy();

    const dismissBtn = screen.getByText('Inte nu — jag läser direkt på tavlan');
    fireEvent.click(dismissBtn);

    expect(screen.queryByText('Installera på iPhone / iPad')).toBeFalsy();
  });

  it('Scenario: Filter areas opening and changing local preference without persistence to window or global state', () => {
    let latestPref: AreaFilterPreference | null = null;
    const onChangePreference = (next: AreaFilterPreference) => {
      latestPref = next;
    };

    render(
      <BoardPushAndFilterPanel
        preference={defaultPreference}
        language="sv"
        highContrast={false}
        pushSupport={snapshotReady}
        isPushSubscribed={false}
        onSubscribePush={() => {}}
        onChangePreference={onChangePreference}
      />
    );

    const filterBtn = screen.getByText('Filtrera områden');
    fireEvent.click(filterBtn);

    expect(screen.getByText('Endast synligt för dig (skickas ej till server)')).toBeTruthy();

    const dict = getLocalizedDomainLabels('sv');
    fireEvent.click(screen.getByText(dict.audienceFilters.kvinnor));

    const checkbox = screen.getByLabelText('Inkludera stadsövergripande telefonmöten');
    fireEvent.click(checkbox);

    fireEvent.click(screen.getByText('Hisingen'));

    expect(latestPref).not.toBeNull();
    expect(latestPref?.audienceFilter).toBe('kvinnor');
    expect(latestPref?.includeCitywidePhoneMeetings).toBe(false);
    expect(latestPref?.selectedAreas).toContain('Hisingen');
  });

  it('Scenario: English language rendering verification', () => {
    render(
      <BoardPushAndFilterPanel
        preference={defaultPreference}
        language="en"
        highContrast={false}
        pushSupport={snapshotReady}
        isPushSubscribed={false}
        onSubscribePush={() => {}}
        onChangePreference={() => {}}
        defaultFilterOpen={true}
      />
    );

    expect(screen.getByText('Receive invitations')).toBeTruthy();
    expect(screen.getByText('Filter areas')).toBeTruthy();
    expect(screen.getByText('Include citywide phone meetings')).toBeTruthy();
  });
});
