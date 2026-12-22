import { InviteCard, InviteLanguage, InviteLanguageSchema } from '../contracts/inviteSchema';
import { buildInviteIcs, QUICK_REPLY_TEMPLATES_SV } from './inviteLinksAndIcs';

export interface InviteDetailDictionary {
  quickReplies: readonly [string, string, string, string, string];
  replyToHostHeading: string;
  openSmsApp: string;
  callHost: string;
  downloadIcs: string;
  pushWatchCheckboxLabel: string;
  desktopQrToggle: string;
  homeVisitPrivacyNotice: string;
  expiredHeading: string;
}

const DETAIL_DICTIONARIES: Record<InviteLanguage, InviteDetailDictionary> = {
  sv: {
    quickReplies: QUICK_REPLY_TEMPLATES_SV,
    replyToHostHeading: 'Svara direkt till arrangören',
    openSmsApp: 'Öppna SMS-appen',
    callHost: 'Ring',
    downloadIcs: 'Lägg till i min kalender (.ics)',
    pushWatchCheckboxLabel: 'Få automatisk notis om tid eller plats ändras',
    desktopQrToggle: 'Fortsätt i mobilen med QR-kod',
    homeVisitPrivacyNotice: 'Hembesök eller middagsbjudning med vänner? Dela bara stadsdel här — exakt adress utbyts privat via SMS.',
    expiredHeading: 'Denna inbjudan är avslutad',
  },
  en: {
    quickReplies: [
      'I can join via phone — call when you are ready!',
      'Hi! I would love to come!',
      'I would love to participate, see you there!',
      'I am coming and bringing a friend!',
      'See you on site at the stated time!',
    ],
    replyToHostHeading: 'Reply directly to the host',
    openSmsApp: 'Open SMS app',
    callHost: 'Call',
    downloadIcs: 'Add to my calendar (.ics)',
    pushWatchCheckboxLabel: 'Get automatic notification if time or place changes',
    desktopQrToggle: 'Continue on mobile with QR code',
    homeVisitPrivacyNotice: 'Home visit or dinner party with friends? Share only district here — exact address is exchanged privately via SMS.',
    expiredHeading: 'This invitation is ended',
  },
  es: {
    quickReplies: [
      '¡Puedo participar por teléfono, llamen cuando estén listos!',
      '¡Hola! Me encantaría asistir.',
      'Me gustaría participar, ¡nos vemos allí!',
      '¡Iré y traeré a un amigo conmigo!',
      '¡Nos vemos en el lugar a la hora indicada!',
    ],
    replyToHostHeading: 'Responder directamente al organizador',
    openSmsApp: 'Abrir aplicación de SMS',
    callHost: 'Llamar',
    downloadIcs: 'Añadir a mi calendario (.ics)',
    pushWatchCheckboxLabel: 'Recibir notificación automática si cambia la hora o el lugar',
    desktopQrToggle: 'Continuar en el móvil con código QR',
    homeVisitPrivacyNotice: '¿Visita domiciliaria o cena con amigos? Comparte solo el distrito aquí; la dirección exacta se intercambia por privado vía SMS.',
    expiredHeading: 'Esta invitación ha finalizado',
  },
  sw: {
    quickReplies: [
      'Naweza kushiriki kupitia simu — piga simu mkianza!',
      'Habari! Nitafurahi sana kuja!',
      'Ningependa kushiriki, tutaonana huko!',
      'Nitakuja na kuleta rafiki yangu!',
      'Tutaonana huko kwenye eneo kwa wakati uliotajwa!',
    ],
    replyToHostHeading: 'Jibu moja kwa moja kwa mratibu',
    openSmsApp: 'Fungua programu ya SMS',
    callHost: 'Piga simu',
    downloadIcs: 'Ongeza kwenye kalenda yangu (.ics)',
    pushWatchCheckboxLabel: 'Pata arifa otomatiki ikiwa wakati au mahali vitabadilika',
    desktopQrToggle: 'Endelea kwenye simu ukitumia msimbo wa QR',
    homeVisitPrivacyNotice: 'Ziara ya nyumbani au sherehe ya chakula cha jioni na marafiki? Shiriki eneo tu hapa — anwani kamili inabadilishana kwa faragha kupitia SMS.',
    expiredHeading: 'Mwaliko huu umekwisha',
  },
  vi: {
    quickReplies: [
      'Tôi có thể tham gia qua điện thoại — hãy gọi khi các bạn sẵn sàng!',
      'Xin chào! Tôi rất vui lòng đến tham dự.',
      'Tôi rất muốn tham gia, hẹn gặp ở đó!',
      'Tôi sẽ đến và dẫn theo một người bạn!',
      'Hẹn gặp tại địa điểm vào thời gian đã định!',
    ],
    replyToHostHeading: 'Trả lời trực tiếp cho người mời',
    openSmsApp: 'Mở ứng dụng SMS',
    callHost: 'Gọi điện',
    downloadIcs: 'Thêm vào lịch của tôi (.ics)',
    pushWatchCheckboxLabel: 'Nhận thông báo tự động nếu thời gian hoặc địa điểm thay đổi',
    desktopQrToggle: 'Tiếp tục trên điện thoại bằng mã QR',
    homeVisitPrivacyNotice: 'Thăm nhà hoặc ăn tối cùng bạn bè? Chỉ chia sẻ khu vực ở đây — địa chỉ chính xác sẽ được trao đổi riêng qua SMS.',
    expiredHeading: 'Lời mời này đã kết thúc',
  },
};

export function getInviteDetailDictionary(langCode?: string): InviteDetailDictionary {
  const code = langCode ?? 'sv';
  try {
    const parseResult = InviteLanguageSchema.safeParse(code);
    if (!parseResult.success) {
      throw new Error(`Invalid or unsupported language code: ${code}`);
    }
    const lang = parseResult.data;
    const dict = DETAIL_DICTIONARIES[lang];
    return dict;
  } catch (err: unknown) {
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('Unknown error in getInviteDetailDictionary');
  }
}

export interface IcsDownloadPayload {
  filename: string;
  content: string;
  mimeType: 'text/calendar;charset=utf-8';
}

export function buildInviteIcsDownloadPayload(
  invite: InviteCard,
  nowMs?: number
): IcsDownloadPayload {
  try {
    const timestamp = nowMs ?? Date.now();
    const content = buildInviteIcs(invite, timestamp);
    const filename = `motesbryggan-${invite.id}.ics`;
    return {
      filename,
      content,
      mimeType: 'text/calendar;charset=utf-8',
    };
  } catch (err: unknown) {
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('Unknown error in buildInviteIcsDownloadPayload');
  }
}
