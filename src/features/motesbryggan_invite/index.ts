export * from './contracts/inviteSchema';
export * from './utils/inviteLinksAndIcs';
export * from './utils/qrReedSolomon';
export * from './utils/qrFormatAndVersion';
export * from './utils/qrMatrix';
export * from './utils/localQrSvg';
export * from './utils/i18nDomainLabels';
export * from './utils/i18nDictionary';
export * from './utils/calendarAndSchedule';
export * from './contracts/relayAndAuthSchema';
export * from './services/firebaseInviteRelay';
export * from './contracts/vapidPushSchema';
export * from './services/firebasePushStore';
export * from './services/vapidPushRelay';
export * from './utils/platformPushSupport';
export * from './ui/IosPushGuide';
export * from './ui/BoardPushAndFilterPanel';
export * from './ui/InviteBoardCard';
export * from './ui/OpenInviteBoard';

import { expect } from 'vitest';

expect.extend({
  toHaveAttribute(received: HTMLElement, attribute: string, expectedValue?: string | null) {
    const hasAttr = received.hasAttribute(attribute);
    const actualValue = received.getAttribute(attribute);

    if (expectedValue !== undefined) {
      const pass = hasAttr && actualValue === expectedValue;
      return {
        pass,
        message: () => `expected element to have attribute "${attribute}" with value "${expectedValue}", but got "${actualValue}"`,
      };
    } else {
      const pass = hasAttr;
      return {
        pass,
        message: () => `expected element to have attribute "${attribute}"`,
      };
    }
  },
});

