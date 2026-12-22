import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import {
  InviteCard,
} from '../contracts/inviteSchema';
import {
  QUICK_REPLY_TEMPLATES_SV,
  PUSH_WATCH_SMS_LINE,
} from '../utils/inviteLinksAndIcs';
import {
  PlatformPushSupportResult,
} from '../utils/platformPushSupport';
import {
  getInviteDetailDictionary,
  buildInviteIcsDownloadPayload,
} from '../utils/inviteDetailDictionary';
import { InviteReplyPanel } from '../ui/InviteReplyPanel';

describe('TCK-077A1 Femspråkig detaljordbok och svarspanel', () => {
  afterEach(() => {
    cleanup();
  });

  describe('inviteDetailDictionary & ICS payload generator', () => {
    test('exports expected functions, validates languages, and builds ICS payload', () => {
      const svDict = getInviteDetailDictionary('sv');
      expect(svDict).toBeDefined();
      expect(svDict.replyToHostHeading).toBe('Svara direkt till arrangören');
      expect(svDict.openSmsApp).toBe('Öppna SMS-appen');
      expect(svDict.callHost).toBe('Ring');
      expect(svDict.downloadIcs).toBe('Lägg till i min kalender (.ics)');
      expect(svDict.pushWatchCheckboxLabel).toBe('Få automatisk notis om tid eller plats ändras');
      expect(svDict.desktopQrToggle).toBe('Fortsätt i mobilen med QR-kod');
      expect(svDict.homeVisitPrivacyNotice).toBe('Hembesök eller middagsbjudning med vänner? Dela bara stadsdel här — exakt adress utbyts privat via SMS.');
      expect(svDict.expiredHeading).toBe('Denna inbjudan är avslutad');
      expect(svDict.quickReplies).toEqual(QUICK_REPLY_TEMPLATES_SV);

      expect(() => getInviteDetailDictionary('en')).not.toThrow();
      expect(() => getInviteDetailDictionary('es')).not.toThrow();
      expect(() => getInviteDetailDictionary('sw')).not.toThrow();
      expect(() => getInviteDetailDictionary('vi')).not.toThrow();
      expect(() => getInviteDetailDictionary('fr' as any)).toThrow();

      const baseNowMs = 1_797_850_800_000;
      const activeInvite: InviteCard = {
        id: 'inv-detalj-1',
        purpose: 'vara_en_van',
        meetingMode: 'telefon_5_min',
        audience: 'alla',
        area: 'Hisingen',
        greeting: 'Välkomna',
        startsAtMs: 1_797_874_200_000,
        expiresAtMs: 1_797_877_800_000,
        hostLabel: 'Värd',
        hostPhone: '+46701234567',
        consentNoThirdPartyOrStreetAddress: true,
        status: 'aktiv',
      };

      const payload = buildInviteIcsDownloadPayload(activeInvite, baseNowMs);
      expect(payload.filename).toBe('motesbryggan-inv-detalj-1.ics');
      expect(payload.mimeType).toBe('text/calendar;charset=utf-8');
      expect(payload.content).toContain('BEGIN:VCALENDAR');
      expect(payload.content).toContain('UID:inv-detalj-1@motesbryggan.se');
      expect(payload.content).toContain('SUMMARY:Vara en vän');
      expect(payload.content).not.toContain('ATTENDEE');

      const expiredInvite: InviteCard = {
        ...activeInvite,
        expiresAtMs: 1_797_847_200_000,
      };
      expect(() => buildInviteIcsDownloadPayload(expiredInvite, baseNowMs)).toThrow();
    });
  });

  describe('InviteReplyPanel component interaction', () => {
    const baseInvite: InviteCard = {
      id: 'inv-test-01',
      purpose: 'vara_en_van',
      meetingMode: 'telefon_5_min',
      audience: 'alla',
      area: 'Hisingen',
      greeting: 'Hej välkomna',
      startsAtMs: 1_797_874_200_000,
      expiresAtMs: 1_797_877_800_000,
      hostLabel: 'Maria',
      hostPhone: '+46701234567',
      consentNoThirdPartyOrStreetAddress: true,
      status: 'aktiv',
    };

    const readyAndroidPushSupport: PlatformPushSupportResult = {
      status: 'ready',
      canSubscribeNow: true,
      detectedPlatform: 'android',
      iosVersion: null,
    };

    const needyIosPushSupport: PlatformPushSupportResult = {
      status: 'needs_ios_home_screen',
      canSubscribeNow: false,
      detectedPlatform: 'ios',
      iosVersion: { major: 16, minor: 4 },
    };

    test('renders 5 quick reply buttons, editable textarea, and functional links when push is ready', () => {
      let lastToggledValue: boolean | null = null;
      let downloadPayload: any = null;

      const handleToggle = (nextVal: boolean) => {
        lastToggledValue = nextVal;
      };
      const handleDownload = (payload: any) => {
        downloadPayload = payload;
      };

      render(
        <InviteReplyPanel
          invite={baseInvite}
          language="sv"
          highContrast={false}
          pushSupport={readyAndroidPushSupport}
          isPushWatchActive={true}
          onTogglePushWatch={handleToggle}
          baseNowMs={1_797_850_800_000}
          onDownloadIcs={handleDownload}
        />
      );

      const allButtons = screen.getAllByRole('button');
      const quickReplyButtons = allButtons.filter((b) =>
        QUICK_REPLY_TEMPLATES_SV.some((tpl) => b.textContent?.includes(tpl.substring(0, 15)))
      );
      expect(quickReplyButtons.length).toBe(5);

      const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
      expect(textarea.value).toBe(QUICK_REPLY_TEMPLATES_SV[0]);

      const smsLink = screen.getByRole('link', { name: /Öppna SMS-appen/i }) as HTMLAnchorElement;
      expect(smsLink.href).toBeDefined();
      const decodedSmsBody = decodeURIComponent(smsLink.href.split('body=')[1] || '');
      expect(decodedSmsBody).toContain(PUSH_WATCH_SMS_LINE);

      const telLink = screen.getByRole('link', { name: /Ring/i }) as HTMLAnchorElement;
      expect(telLink.href).toBe('tel:+46701234567');

      fireEvent.click(quickReplyButtons[1]);
      expect(textarea.value).toBe(QUICK_REPLY_TEMPLATES_SV[1]);
      const updatedSmsLink = screen.getByRole('link', { name: /Öppna SMS-appen/i }) as HTMLAnchorElement;
      const updatedSmsBody = decodeURIComponent(updatedSmsLink.href.split('body=')[1] || '');
      expect(updatedSmsBody).toContain(QUICK_REPLY_TEMPLATES_SV[1]);

      fireEvent.change(textarea, { target: { value: 'Manuell ändring' } });
      expect(textarea.value).toBe('Manuell ändring');
      const manualSmsLink = screen.getByRole('link', { name: /Öppna SMS-appen/i }) as HTMLAnchorElement;
      const manualSmsBody = decodeURIComponent(manualSmsLink.href.split('body=')[1] || '');
      expect(manualSmsBody).toContain('Manuell ändring');

      const checkbox = screen.getByLabelText(/Få automatisk notis om tid eller plats ändras/i) as HTMLInputElement;
      expect(checkbox.checked).toBe(true);
      fireEvent.click(checkbox);
      expect(lastToggledValue).toBe(false);

      const downloadBtn = screen.getByRole('button', { name: /Lägg till i min kalender/i });
      fireEvent.click(downloadBtn);
      expect(downloadPayload).toBeDefined();
      expect(downloadPayload.filename).toBe('motesbryggan-inv-test-01.ics');
    });

    test('disables push checkbox, excludes push watch line from SMS href, and shows calm help text when push support is false', () => {
      render(
        <InviteReplyPanel
          invite={baseInvite}
          language="sv"
          highContrast={false}
          pushSupport={needyIosPushSupport}
          isPushWatchActive={true}
        />
      );

      const checkbox = screen.getByLabelText(/Få automatisk notis om tid eller plats ändras/i) as HTMLInputElement;
      expect(checkbox.disabled).toBe(true);
      expect(checkbox.checked).toBe(false);

      const smsLink = screen.getByRole('link', { name: /Öppna SMS-appen/i }) as HTMLAnchorElement;
      const decodedSmsBody = decodeURIComponent(smsLink.href.split('&body=')[1] || '');
      expect(decodedSmsBody).not.toContain(PUSH_WATCH_SMS_LINE);

      const telLink = screen.getByRole('link', { name: /Ring/i }) as HTMLAnchorElement;
      expect(telLink.href).toBe('tel:+46701234567');
    });

    test('renders local SVG QR code correctly on high contrast toggle', () => {
      render(
        <InviteReplyPanel
          invite={baseInvite}
          language="sv"
          highContrast={true}
          pushSupport={readyAndroidPushSupport}
          isPushWatchActive={false}
        />
      );

      const qrToggleBtn = screen.getByRole('button', { name: /Fortsätt i mobilen med QR-kod/i });
      fireEvent.click(qrToggleBtn);

      const qrSvg = screen.getByRole('img', { hidden: false });
      expect(qrSvg.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg');

      const outerHtml = qrSvg.outerHTML;
      expect(outerHtml).toContain('fill="#000000"');
      expect(outerHtml).toContain('fill="#FFFFFF"');
    });
  });
});