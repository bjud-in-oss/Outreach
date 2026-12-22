import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import {
  evaluatePlatformPushSupport,
  parseIosVersion,
  detectInAppBrowser,
  readBrowserPushEnvironment,
  PushSupportStatusSchema,
  NotificationPermissionStateSchema,
  PushEnvironmentSnapshotSchema,
  IosVersionSchema,
  PlatformPushSupportResultSchema,
} from '../utils/platformPushSupport';
import { IosPushGuide } from '../ui/IosPushGuide';

describe('TCK-076B: Platform Push Support & iOS Guide Integration', () => {
  it('should export valid Zod schemas and validate snapshots strictly', () => {
    expect(PushSupportStatusSchema.parse('ready')).toBe('ready');
    expect(NotificationPermissionStateSchema.parse('granted')).toBe('granted');

    const validSnapshot = {
      userAgent: 'Mozilla/5.0',
      maxTouchPoints: 0,
      isStandalone: false,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotificationApi: true,
      notificationPermission: 'default',
    };
    const parsed = PushEnvironmentSnapshotSchema.parse(validSnapshot);
    expect(parsed.userAgent).toBe('Mozilla/5.0');

    const unknownSnapshot = {
      userAgent: 'Mozilla/5.0',
      email: 'test@example.com',
    };
    expect(() => PushEnvironmentSnapshotSchema.parse(unknownSnapshot)).toThrow();
  });

  it('should correctly parse iOS versions and detect in-app browsers', () => {
    const ios164 = parseIosVersion('CPU iPhone OS 16_4 like Mac OS X');
    expect(ios164).not.toBeNull();
    if (ios164) {
      expect(ios164.major).toBe(16);
      expect(ios164.minor).toBe(4);
    }

    const ios163 = parseIosVersion('CPU OS 16_3_1 like Mac OS X');
    expect(ios163).not.toBeNull();
    if (ios163) {
      expect(ios163.major).toBe(16);
      expect(ios163.minor).toBe(3);
    }

    const macOs = parseIosVersion('Macintosh; Intel Mac OS X 10_15_7');
    expect(parseIosVersion(macOs as string)).toBeNull();

    expect(detectInAppBrowser('FBAN/Messenger;FBAV/289.0.0.35.118;')).toBe(true);
    expect(detectInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148; wv')).toBe(true);
    expect(detectInAppBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false);
  });

  it('should evaluate platform push support strictly according to priority rules', () => {
    const inAppSnapshot = {
      userAgent: 'FBAN/Messenger;',
      maxTouchPoints: 0,
      isStandalone: false,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotificationApi: true,
      notificationPermission: 'default',
    };
    const inAppResult = evaluatePlatformPushSupport(inAppSnapshot);
    expect(inAppResult.status).toBe('open_in_system_browser');
    expect(inAppResult.canSubscribeNow).toBe(false);

    const oldIosSnapshot = {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X)',
      maxTouchPoints: 1,
      isStandalone: false,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotificationApi: true,
      notificationPermission: 'default',
    };
    const oldIosResult = evaluatePlatformPushSupport(oldIosSnapshot);
    expect(oldIosResult.status).toBe('unsupported');
    expect(oldIosResult.canSubscribeNow).toBe(false);

    const newIosNotStandaloneSnapshot = {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X)',
      maxTouchPoints: 1,
      isStandalone: false,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotificationApi: true,
      notificationPermission: 'default',
    };
    const newIosResult = evaluatePlatformPushSupport(newIosNotStandaloneSnapshot);
    expect(newIosResult.status).toBe('needs_ios_home_screen');
    expect(newIosResult.canSubscribeNow).toBe(false);

    const deniedSnapshot = {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      maxTouchPoints: 0,
      isStandalone: false,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotificationApi: true,
      notificationPermission: 'denied',
    };
    const deniedResult = evaluatePlatformPushSupport(deniedSnapshot);
    expect(deniedResult.status).toBe('permission_denied');
    expect(deniedResult.canSubscribeNow).toBe(false);

    const unsupportedFeatSnapshot = {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      maxTouchPoints: 0,
      isStandalone: false,
      hasServiceWorker: false,
      hasPushManager: true,
      hasNotificationApi: true,
      notificationPermission: 'default',
    };
    const unsupportedFeatResult = evaluatePlatformPushSupport(unsupportedFeatSnapshot);
    expect(unsupportedFeatResult.status).toBe('unsupported');
    expect(unsupportedFeatResult.canSubscribeNow).toBe(false);

    const readySnapshot = {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      maxTouchPoints: 0,
      isStandalone: false,
      hasServiceWorker: true,
      hasPushManager: true,
      hasNotificationApi: true,
      notificationPermission: 'granted',
    };
    const readyResult = evaluatePlatformPushSupport(readySnapshot);
    expect(readyResult.status).toBe('ready');
    expect(readyResult.canSubscribeNow).toBe(true);
  });

  it('should safely read browser push environment without crashing on empty inputs', () => {
    const emptyEnv = {};
    const envSnapshot = readBrowserPushEnvironment(emptyEnv);
    expect(PushEnvironmentSnapshotSchema.safeParse(envSnapshot).success).toBe(true);
  });

  it('should render IosPushGuide correctly across all states and languages', () => {
    let dismissCount = 0;
    const handleDismiss = () => {
      dismissCount += 1;
    };

    const readySupport = { status: 'ready', canSubscribeNow: true };
    const { container: readyContainer } = render(
      <IosPushGuide support={readySupport as any} language="sv" onDismiss={handleDismiss} />
    );
    expect(readyContainer.innerHTML).toBe('');

    const needsIosSupport = { status: 'needs_ios_home_screen', canSubscribeNow: false };
    render(
      <IosPushGuide support={needsIosSupport as any} language="vi" highContrast={true} onDismiss={handleDismiss} />
    );

    const sectionEl = screen.getByRole('region');
    expect(sectionEl).toBeTruthy();
    expect(sectionEl.getAttribute('data-push-status')).toBe('needs_ios_home_screen');
    expect(sectionEl.getAttribute('data-high-contrast')).toBe('true');

    expect(screen.getByText('Cài đặt trên iPhone / iPad')).toBeTruthy();

    const dismissBtn = screen.getByRole('button');
    expect(dismissBtn).toBeTruthy();
    fireEvent.click(dismissBtn);
    expect(dismissCount).toBe(1);

    const openInSystemSupport = { status: 'open_in_system_browser', canSubscribeNow: false };
    render(<IosPushGuide support={openInSystemSupport as any} language="en" />);
    expect(screen.getByText('Open the page in Safari or your phone\'s standard browser to enable notifications.')).toBeTruthy();
  });
});
