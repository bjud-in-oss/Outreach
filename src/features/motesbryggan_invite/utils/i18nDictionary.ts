import { InviteLanguageSchema, InviteLanguage } from '../contracts/inviteSchema';

export interface InviteUiDictionary {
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
  iosGuideSteps: [string, string, string];
  iosGuideInAppBrowserHint: string;
  iosGuideDeniedHint: string;
  iosGuideDismiss: string;
  pushNotSupported: string;
  pDayNotice: string;
  curfewNotice: string;
}

const DICTIONARY_MAP: Record<InviteLanguage, InviteUiDictionary> = {
  sv: {
    appTitle: 'Mötesbryggan',
    scriptureQuote: '"När ni är i era medmänniskors tjänst är ni helt enkelt i er Guds tjänst."',
    scriptureRef: 'Mosiah 2:17',
    today: 'Idag',
    tomorrow: 'Imorgon',
    upcomingDays: 'Kommande dagar',
    myWatchedActivities: 'Mina bevakade aktiviteter',
    receiveInvitations: 'Ta emot inbjudningar',
    filterAreas: 'Filtrera områden',
    citywidePhoneLabel: 'Stadsövergripande telefonmöten (5 min)',
    onlyVisibleToYou: 'Syns bara för dig (lokal lagring)',
    highContrastLabel: 'Högre kontrast / Textläge',
    emptyBoardMessage: 'Inga aktiva inbjudningar just nu. Välkommen att skapa en ny mötesinbjudan!',
    privacyPromise: 'Sekretesslöfte: Inga personuppgifter eller telefonnummer sparas permanent i databaser.',
    watchOnMyScreen: 'Bevaka på min skärm',
    watchingOnMyScreen: 'Bevakar på min skärm',
    iosGuideTitle: 'Installera på iPhone / iPad',
    iosGuideIntro: 'För att ta emot notiser om nya inbjudningar behöver du lägga till mötesbryggan som en webbapp på hemskärmen:',
    iosGuideSteps: [
      'Klicka på Dela-knappen i Safari (fyrkant med pil uppåt).',
      'Scrolla ner och välj "Lägg till på hemskärmen".',
      'Öppna appen från din hemskärm och anslut aviseringarna igen!'
    ],
    iosGuideInAppBrowserHint: 'Öppna sidan i Safari eller telefonens vanliga webbläsare för att slå på notiser.',
    iosGuideDeniedHint: 'Aviseringar blockerade. Ändra behörighet i iPhone-inställningar under Integritet & säkerhet.',
    iosGuideDismiss: 'Inte nu — jag läser direkt på tavlan',
    pushNotSupported: 'Push-notiser stöds ej i denna webbläsare eller miljö.',
    pDayNotice: 'Måndag är förberedelsedag (P-day). Möten planeras från 18:00 till 21:00.',
    curfewNotice: 'Missionärernas schema: kvällsmöten avslutas senast 21:30 (vid pågående undervisning).',
  },
  en: {
    appTitle: 'The Meeting Bridge',
    scriptureQuote: '"When ye are in the service of your fellow beings ye are only in the service of your God."',
    scriptureRef: 'Mosiah 2:17',
    today: 'Today',
    tomorrow: 'Tomorrow',
    upcomingDays: 'Upcoming days',
    myWatchedActivities: 'My watched activities',
    receiveInvitations: 'Receive invitations',
    filterAreas: 'Filter areas',
    citywidePhoneLabel: 'Citywide phone meetings (5 min)',
    onlyVisibleToYou: 'Visible only to you (local storage)',
    highContrastLabel: 'High contrast / Text mode',
    emptyBoardMessage: 'No active invitations right now. Welcome to create a new meeting invite!',
    privacyPromise: 'Privacy promise: No personal data or phone numbers are permanently stored in databases.',
    watchOnMyScreen: 'Watch on my screen',
    watchingOnMyScreen: 'Watching on my screen',
    iosGuideTitle: 'Install on iPhone / iPad',
    iosGuideIntro: 'To receive notifications about new invitations, you need to add the meeting bridge as a web app on your home screen:',
    iosGuideSteps: [
      'Tap the Share button in Safari (square with upward arrow).',
      'Scroll down and select "Add to Home Screen".',
      'Open the app from your home screen and connect notifications again!'
    ],
    iosGuideInAppBrowserHint: 'Open the page in Safari or your phone\'s regular browser to enable notifications.',
    iosGuideDeniedHint: 'Notifications blocked. Change permissions in iPhone Settings under Privacy & Security.',
    iosGuideDismiss: 'Not now — I read directly on the board',
    pushNotSupported: 'Push notifications are not supported in this browser or environment.',
    pDayNotice: 'Monday is preparation day (P-day). Meetings are scheduled from 18:00 to 21:00.',
    curfewNotice: 'Missionary schedule: evening meetings end no later than 21:30 (during active teaching).',
  },
  es: {
    appTitle: 'El Puente de Reuniones',
    scriptureQuote: '"Cuando os halláis al servicio de vuestros semejantes, solo estáis al servicio de vuestro Dios."',
    scriptureRef: 'Mosiah 2:17',
    today: 'Hoy',
    tomorrow: 'Mañana',
    upcomingDays: 'Próximos días',
    myWatchedActivities: 'Mis actividades observadas',
    receiveInvitations: 'Recibir invitaciones',
    filterAreas: 'Filtrar áreas',
    citywidePhoneLabel: 'Reuniones telefónicas municipales (5 min)',
    onlyVisibleToYou: 'Visible solo para ti (almacenamiento local)',
    highContrastLabel: 'Alto contraste / Modo texto',
    emptyBoardMessage: 'No hay invitaciones activas en este momento. ¡Bienvenido a crear una nueva invitación de reunión!',
    privacyPromise: 'Promesa de privacidad: Ningún dato personal o número de teléfono se almacena permanentemente en bases de datos.',
    watchOnMyScreen: 'Observar en mi pantalla',
    watchingOnMyScreen: 'Observando en mi pantalla',
    iosGuideTitle: 'Instalar en iPhone / iPad',
    iosGuideIntro: 'Para recibir notificaciones sobre nuevas invitaciones, debes agregar el puente de reuniones como una aplicación web en tu pantalla de inicio:',
    iosGuideSteps: [
      'Toca el botón Compartir en Safari (cuadrado con flecha hacia arriba).',
      'Desplázate hacia abajo y selecciona "Agregar a la pantalla de inicio".',
      '¡Abre la aplicación desde tu pantalla de inicio y conecta las notificaciones de nuevo!'
    ],
    iosGuideInAppBrowserHint: 'Abre la página en Safari o en el navegador habitual de tu teléfono para activar las notificaciones.',
    iosGuideDeniedHint: 'Notificaciones bloqueadas. Cambia los permisos en la Configuración del iPhone en Privacidad y seguridad.',
    iosGuideDismiss: 'Ahora no — leo directamente en el tablero',
    pushNotSupported: 'Las notificaciones push no son compatibles con este navegador o entorno.',
    pDayNotice: 'El lunes es día de preparación (P-day). Las reuniones se programan de 18:00 a 21:00.',
    curfewNotice: 'Horario misional: las reuniones vespertinas terminan a más tardar a las 21:30 (durante la enseñanza activa).',
  },
  sw: {
    appTitle: 'Daraja la Mikutano',
    scriptureQuote: '"Mkiwa katika huduma ya wanadamu wenzenu ninyi mmmo katika huduma ya Mungu wenu."',
    scriptureRef: 'Mosiah 2:17',
    today: 'Leo',
    tomorrow: 'Kesho',
    upcomingDays: 'Siku zijazo',
    myWatchedActivities: 'Shughuli zangu zinazofuatiliwa',
    receiveInvitations: 'Pokea mialiko',
    filterAreas: 'Chuja maeneo',
    citywidePhoneLabel: 'Mikutano ya simu ya jiji zima (dakika 5)',
    onlyVisibleToYou: 'Inaonekana kwako pekee (hifadhi ya ndani)',
    highContrastLabel: 'Tofauti kubwa / Hali ya maandishi',
    emptyBoardMessage: 'Hakuna mialiko amilifu sasa hivi. Karibu kuunda mwaliko mpya wa mkutano!',
    privacyPromise: 'Ahadi ya faragha: Hakuna data ya kibinafsi au namba za simu zinazohifadhiwa kabisa kwenye hifadhidata.',
    watchOnMyScreen: 'Fuatilia kwenye skrini yangu',
    watchingOnMyScreen: 'Inafuatilia kwenye skrini yangu',
    iosGuideTitle: 'Sakinisha kwenye iPhone / iPad',
    iosGuideIntro: 'Ili kupokea arifa kuhusu mialiko mipya, unahitaji kuongeza daraja la mikutano kama programu ya wavuti kwenye skrini yako ya nyumbani:',
    iosGuideSteps: [
      'Gonga kitufe cha Kushiriki kwenye Safari (mraba wenye mshale unaoelekeza juu).',
      'Tembeza chini na uchague "Ongeza kwenye Skrini ya Nyumbani".',
      'Fungua programu kutoka kwenye skrini yako ya nyumbani na uunganishe arifa tena!'
    ],
    iosGuideInAppBrowserHint: 'Fungua ukurasa kwenye Safari au kivinjari cha kawaida cha simu yako ili kuwasha arifa.',
    iosGuideDeniedHint: 'Arifa zimezuiwa. Badilisha ruhusa katika Mipangilio ya iPhone chini ya Faragha na Usalama.',
    iosGuideDismiss: 'Sio sasa — nasoma moja kwa moja kwenye ubao',
    pushNotSupported: 'Arifa za kushinikiza hazitumiki katika kivinjari hiki au mazingira haya.',
    pDayNotice: 'Jumatatu ni siku ya maandalizi (P-day). Mikutano inapangwa kutoka saa 12 jioni hadi saa 3 usiku.',
    curfewNotice: 'Ratiba ya wamisionari: mikutano ya jioni humalizika kabla au saa 3:30 usiku (wakati wa kufundisha).',
  },
  vi: {
    appTitle: 'Nhịp Cầu Gặp Gỡ',
    scriptureQuote: '"Khi các người phục vụ đồng loại của mình, thì các người chỉ phục vụ Thượng Đế của mình mà thôi."',
    scriptureRef: 'Mosiah 2:17',
    today: 'Hôm nay',
    tomorrow: 'Ngày mai',
    upcomingDays: 'Các ngày sắp tới',
    myWatchedActivities: 'Các hoạt động tôi theo dõi',
    receiveInvitations: 'Nhận lời mời',
    filterAreas: 'Lọc khu vực',
    citywidePhoneLabel: 'Cuộc họp điện thoại toàn thành phố (5 phút)',
    onlyVisibleToYou: 'Chỉ bạn mới thấy (lưu trữ cục bộ)',
    highContrastLabel: 'Độ tương phản cao / Chế độ văn bản',
    emptyBoardMessage: 'Không có lời mời hoạt động nào vào lúc này. Chào mừng bạn tạo lời mời họp mới!',
    privacyPromise: 'Cam kết bảo mật: Không có thông tin cá nhân hoặc số điện thoại nào được lưu trữ vĩnh viễn trong cơ sở dữ liệu.',
    watchOnMyScreen: 'Theo dõi trên màn hình của tôi',
    watchingOnMyScreen: 'Đang theo dõi trên màn hình của tôi',
    iosGuideTitle: 'Cài đặt trên iPhone / iPad',
    iosGuideIntro: 'Để nhận thông báo về các lời mời mới, bạn cần thêm nhịp cầu gặp gỡ dưới dạng ứng dụng web trên màn hình chính của mình:',
    iosGuideSteps: [
      'Nhấn vào nút Chia sẻ trong Safari (hình vuông có mũi tên hướng lên).',
      'Cuộn xuống và chọn "Thêm vào Màn hình Chính".',
      'Mở ứng dụng từ màn hình chính của bạn và kết nối lại các thông báo!'
    ],
    iosGuideInAppBrowserHint: 'Mở trang trong Safari hoặc trình duyệt thông thường trên điện thoại của bạn để bật thông báo.',
    iosGuideDeniedHint: 'Thông báo đã bị chặn. Thay đổi quyền trong Cài đặt iPhone mục Quyền riêng tư & Bảo mật.',
    iosGuideDismiss: 'Bây giờ thì không — tôi đọc trực tiếp trên bảng',
    pushNotSupported: 'Thông báo đẩy không được hỗ trợ trong trình duyệt hoặc môi trường này.',
    pDayNotice: 'Thứ Hai là ngày chuẩn bị (P-day). Các cuộc họp được lên lịch từ 6 giờ chiều đến 9 giờ tối.',
    curfewNotice: 'Lịch trình truyền giáo: các cuộc họp buổi tối kết thúc muộn nhất là 9 giờ 30 tối (trong khi đang giảng dạy).',
  },
};

export function getInviteUiDictionary(langCode: unknown): InviteUiDictionary {
  const parsed = InviteLanguageSchema.safeParse(langCode);
  if (!parsed.success) {
    throw new Error(`Invalid language code: ${langCode}`);
  }
  return DICTIONARY_MAP[parsed.data];
}
