import { InviteLanguageSchema, InviteLanguage } from '../contracts/inviteSchema';

export type IOSGuideSteps = [string, string, string];

export interface UiDictionary {
  appTitle: string;
  scriptureQuote: string;
  scriptureRef: string;
  today: string;
  tomorrow: string;
  upcomingDays: string;
  myWatchedActivities: string;
  receiveInvitations: string;
  filterAreas: string;
  citywidePhoneLabel: string;
  onlyVisibleToYou: string;
  highContrastLabel: string;
  emptyBoardMessage: string;
  privacyPromise: string;
  watchOnMyScreen: string;
  watchingOnMyScreen: string;
  iosGuideTitle: string;
  iosGuideIntro: string;
  iosGuideSteps: IOSGuideSteps;
  iosGuideInAppHint: string;
  iosGuideDeniedHint: string;
  iosGuideDismiss: string;
  pushNotSupported: string;
  pDayNotice: string;
  curfewNotice: string;
}

const DICTIONARY_DATA: Record<InviteLanguage, UiDictionary> = {
  sv: {
    appTitle: 'Mötesbryggan Göteborg',
    scriptureQuote: 'När ni är i era medmänniskors tjänst är ni ju helt och hållet i er Guds tjänst.',
    scriptureRef: 'Mosiah 2:17',
    today: 'Idag',
    tomorrow: 'Imorgon',
    upcomingDays: 'Kommande dagar',
    myWatchedActivities: 'Mina bevakade aktiviteter',
    receiveInvitations: 'Ta emot inbjudningar',
    filterAreas: 'Filtrera områden',
    citywidePhoneLabel: 'Inkludera stadsövergripande telefonmöten',
    onlyVisibleToYou: 'Endast synligt för dig (skickas ej)',
    highContrastLabel: 'Aktivera högkontrastläge',
    emptyBoardMessage: 'Inga inbjudningar matchar dina filter just nu.',
    privacyPromise: 'Ingen registrering, inga tredjepartscookies, inga gatuadresser.',
    watchOnMyScreen: 'Bevaka på min skärm',
    watchingOnMyScreen: 'Bevakas på din skärm',
    iosGuideTitle: 'Aktivera påminnelser på iPhone',
    iosGuideIntro: 'Få diskreta notiser inför möten utan att uppge personuppgifter.',
    iosGuideSteps: [
      'Tryck på Dela-knappen i Safari (längst ner i mitten).',
      'Skrolla ner och välj "Lägg till på hemskärmen".',
      'Tryck på Lägg uppe till höger för att öppna som app.',
    ],
    iosGuideInAppHint: 'Du kör redan i webbapp-läge!',
    iosGuideDeniedHint: 'Notisbehörighet blockerats. Tillåt i enhetens inställningar.',
    iosGuideDismiss: 'Inte nu — jag läser direkt på tavlan',
    pushNotSupported: 'Webbpush stöds ej i denna webbläsare / iOS-version.',
    pDayNotice: 'Måndag är förberedelsedag (P-day). Missionärer har ledigt dagtid före 18:00.',
    curfewNotice: 'Missionärer har hemgångstid (curfew) kl. 21:00 (senast 21:30 vid undervisning).',
  },
  en: {
    appTitle: 'Meeting Bridge Gothenburg',
    scriptureQuote: 'When ye are in the service of your fellow beings ye are only in the service of your God.',
    scriptureRef: 'Mosiah 2:17',
    today: 'Today',
    tomorrow: 'Tomorrow',
    upcomingDays: 'Upcoming days',
    myWatchedActivities: 'My watched activities',
    receiveInvitations: 'Receive invitations',
    filterAreas: 'Filter areas',
    citywidePhoneLabel: 'Include citywide phone meetings',
    onlyVisibleToYou: 'Visible only to you (not transmitted)',
    highContrastLabel: 'Enable high contrast mode',
    emptyBoardMessage: 'No invitations match your filters right now.',
    privacyPromise: 'No registration, no third-party cookies, no street addresses.',
    watchOnMyScreen: 'Watch on my screen',
    watchingOnMyScreen: 'Watched on your screen',
    iosGuideTitle: 'Enable reminders on iPhone',
    iosGuideIntro: 'Get discreet notifications before meetings without sharing personal data.',
    iosGuideSteps: [
      'Tap the Share button in Safari (bottom center).',
      'Scroll down and tap "Add to Home Screen".',
      'Tap Add in the top right to open as an app.',
    ],
    iosGuideInAppHint: 'You are already running in web app mode!',
    iosGuideDeniedHint: 'Notification permission blocked. Allow in device settings.',
    iosGuideDismiss: 'Not now — I will check the board directly',
    pushNotSupported: 'Web push not supported in this browser / iOS version.',
    pDayNotice: 'Monday is Preparation Day (P-day). Missionaries are off duty during daytime before 6 PM.',
    curfewNotice: 'Missionaries have a 9 PM curfew (latest 9:30 PM if teaching).',
  },
  es: {
    appTitle: 'Puente de Encuentros Gotemburgo',
    scriptureQuote: 'Cuando os halláis al servicio de vuestros semejantes, solo estáis al servicio de vuestro Dios.',
    scriptureRef: 'Mosiah 2:17',
    today: 'Hoy',
    tomorrow: 'Mañana',
    upcomingDays: 'Próximos días',
    myWatchedActivities: 'Mis actividades vigiladas',
    receiveInvitations: 'Recibir invitaciones',
    filterAreas: 'Filtrar áreas',
    citywidePhoneLabel: 'Incluir reuniones telefónicas de toda la ciudad',
    onlyVisibleToYou: 'Visible solo para ti (no se transmite)',
    highContrastLabel: 'Activar modo de alto contraste',
    emptyBoardMessage: 'No hay invitaciones que coincidan con tus filtros actualmente.',
    privacyPromise: 'Sin registro, sin cookies de terceros, sin direcciones postales.',
    watchOnMyScreen: 'Vigilar en mi pantalla',
    watchingOnMyScreen: 'Vigilado en tu pantalla',
    iosGuideTitle: 'Activar recordatorios en iPhone',
    iosGuideIntro: 'Recibe notificaciones discretas antes de las reuniones sin datos personales.',
    iosGuideSteps: [
      'Toca el botón Compartir en Safari (abajo en el centro).',
      'Desplázate hacia abajo y selecciona "Añadir a la pantalla de inicio".',
      'Toca Añadir arriba a la derecha para abrir como aplicación.',
    ],
    iosGuideInAppHint: '¡Ya estás ejecutando en modo web app!',
    iosGuideDeniedHint: 'Permiso de notificaciones bloqueado. Permitir en ajustes.',
    iosGuideDismiss: 'Ahora no — leeré directamente en el tablero',
    pushNotSupported: 'Notificaciones web no compatibles en este navegador / iOS.',
    pDayNotice: 'El lunes es día de preparación (P-day). Los misioneros están libres antes de las 18:00.',
    curfewNotice: 'Los misioneros tienen toque de queda a las 21:00 (máximo 21:30 si enseñan).',
  },
  sw: {
    appTitle: 'Daraja la Mikutano Gothenburg',
    scriptureQuote: 'Wakati ninyi mm katika utumishi wa wanadamu wenzenu ninyi mm katika utumishi wa Mungu wenu tu.',
    scriptureRef: 'Mosiah 2:17',
    today: 'Leo',
    tomorrow: 'Kesho',
    upcomingDays: 'Siku zijazo',
    myWatchedActivities: 'Shughuli zangu zinazofuatiliwa',
    receiveInvitations: 'Pokea mialiko',
    filterAreas: 'Chuja maeneo',
    citywidePhoneLabel: 'Jumuisha mikutano ya simu ya jiji zima',
    onlyVisibleToYou: 'Inaonekana kwako tu (haitumwi)',
    highContrastLabel: 'Washa hali ya mwonekano wa juu',
    emptyBoardMessage: 'Hakuna mialiko inayolingana na vichujio vyako sasa.',
    privacyPromise: 'Hakuna usajili, hakuna kuki za wahusika wengine, hakuna anwani za mitaani.',
    watchOnMyScreen: 'Fuatilia kwenye skrini yangu',
    watchingOnMyScreen: 'Inafuatiliwa kwenye skrini yako',
    iosGuideTitle: 'Washa ukumbusho kwenye iPhone',
    iosGuideIntro: 'Pata arifa tulivu kabla ya mikutano bila kutoa taarifa za kibinafsi.',
    iosGuideSteps: [
      'Gusa kitufe cha Kushiriki kwenye Safari (chini katikati).',
      'Sogeza chini na uchague "Ongeza kwenye Skrini ya Nyumbani".',
      'Gusa Ongeza juu kulia ili kufungua kama programu.',
    ],
    iosGuideInAppHint: 'Unatumia tayari katika hali ya programu ya wavuti!',
    iosGuideDeniedHint: 'Ruhusa ya arifa imefungwa. Ruhusu katika mipangilio ya kifaa.',
    iosGuideDismiss: 'Si sasa — nitasoma moja kwa moja kwenye ubao',
    pushNotSupported: 'Arifa za wavuti haziungwi mkono katika kivinjari hiki / iOS.',
    pDayNotice: 'Jumatatu ni siku ya maandalizi (P-day). Wamisionari wako huru mchana kabla ya saa 12 jioni.',
    curfewNotice: 'Wamisionari wana muda wa kurejea nyumbani saa 3 usiku (mwisho saa 3:30 usiku wakifundisha).',
  },
  vi: {
    appTitle: 'Nhịp Cầu Gặp Gỡ Gothenburg',
    scriptureQuote: 'Khi các người phục vụ đồng loại của mình, thì các người chỉ phục vụ Thượng Đế của mình mà thôi.',
    scriptureRef: 'Mosiah 2:17',
    today: 'Hôm nay',
    tomorrow: 'Ngày mai',
    upcomingDays: 'Các ngày tới',
    myWatchedActivities: 'Các hoạt động tôi theo dõi',
    receiveInvitations: 'Nhận thư mời',
    filterAreas: 'Lọc khu vực',
    citywidePhoneLabel: 'Bao gồm các cuộc họp điện thoại toàn thành phố',
    onlyVisibleToYou: 'Chỉ hiển thị với bạn (không truyền đi)',
    highContrastLabel: 'Bật chế độ độ tương phản cao',
    emptyBoardMessage: 'Không có lời mời nào khớp với bộ lọc của bạn lúc này.',
    privacyPromise: 'Không đăng ký, không cookie bên thứ ba, không địa chỉ nhà riêng.',
    watchOnMyScreen: 'Theo dõi trên màn hình của tôi',
    watchingOnMyScreen: 'Đang theo dõi trên màn hình của bạn',
    iosGuideTitle: 'Bật nhắc nhở trên iPhone',
    iosGuideIntro: 'Nhận thông báo kín đáo trước giờ họp mà không cần chia sẻ dữ liệu cá nhân.',
    iosGuideSteps: [
      'Nhấn nút Chia sẻ trong Safari (ở giữa phía dưới).',
      'Cuộn xuống và chọn "Thêm vào Màn hình Chính".',
      'Nhấn Thêm ở góc trên bên phải để mở dưới dạng ứng dụng.',
    ],
    iosGuideInAppHint: 'Bạn đã đang chạy ở chế độ ứng dụng web!',
    iosGuideDeniedHint: 'Quyền thông báo bị chặn. Cho phép trong cài đặt thiết bị.',
    iosGuideDismiss: 'Để sau — tôi sẽ đọc trực tiếp trên bảng tin',
    pushNotSupported: 'Thông báo web không được hỗ trợ trên trình duyệt / iOS này.',
    pDayNotice: 'Thứ Hai là ngày chuẩn bị (P-day). Các vị truyền giáo được nghỉ ban ngày trước 6 giờ tối.',
    curfewNotice: 'Các vị truyền giáo có giờ giới nghiêm lúc 9 giờ tối (muộn nhất 9 giờ 30 tối nếu đang giảng dạy).',
  },
};

export function getInviteUiDictionary(langCode: unknown): UiDictionary {
  const parsedLang = InviteLanguageSchema.parse(langCode);
  return DICTIONARY_DATA[parsedLang];
}
