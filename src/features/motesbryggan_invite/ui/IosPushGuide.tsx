import React from 'react';
import { PlatformPushSupportResult } from '../utils/platformPushSupport';
import { getInviteUiDictionary, InviteUiDictionary } from '../utils/i18nDictionary';

export interface IosPushGuideProps {
  support: PlatformPushSupportResult;
  language?: string;
  highContrast?: boolean;
  onDismiss?: () => void;
}

export const IosPushGuide: React.FC<IosPushGuideProps> = ({
  support,
  language = 'sv',
  highContrast = false,
  onDismiss,
}) => {
  if (support.status === 'ready') {
    return null;
  }

  let dict: InviteUiDictionary;
  try {
    dict = getInviteUiDictionary(language);
  } catch {
    dict = getInviteUiDictionary('sv');
  }

  return (
    <section
      role="region"
      data-push-status={support.status}
      data-high-contrast={highContrast ? 'true' : 'false'}
    >
      {support.status === 'needs_ios_home_screen' && (
        <div>
          <h2>{dict.iosGuideTitle}</h2>
          <p>{dict.iosGuideIntro}</p>
          <ol>
            {dict.iosGuideSteps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {support.status === 'open_in_system_browser' && (
        <div>
          <h3>{dict.receiveInvitations}</h3>
          <p>{dict.iosGuideInAppBrowserHint}</p>
        </div>
      )}

      {support.status === 'permission_denied' && (
        <div>
          <h3>{dict.receiveInvitations}</h3>
          <p>{dict.iosGuideDeniedHint}</p>
        </div>
      )}

      {support.status === 'unsupported' && (
        <div>
          <h3>{dict.receiveInvitations}</h3>
          <p>{dict.pushNotSupported}</p>
        </div>
      )}

      {onDismiss && (
        <button type="button" onClick={onDismiss}>
          {dict.iosGuideDismiss}
        </button>
      )}
    </section>
  );
};
