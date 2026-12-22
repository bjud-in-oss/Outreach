import { InviteLanguage, InviteLanguageSchema } from '../contracts/inviteSchema';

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

const DICTIONARIES: Record<InviteLanguage, InviteUiDictionary> = {
  sv: {
    appTitle: 'Mötesbryggan',
    scriptureQuote: 'När ni är i era medmänniskors tjänst är ni helt enkelt i er Guds tjänst.',
    scriptureRef: 'Mosiah 2:17',
    today: 'Idag',
    tomorrow: 'Imorgon',
    upcomingDays: 'Kommande dagar',
    myWatchedActivities: 'Mina bevakade aktiviteter',
    receiveInvitations: 'Ta emot inbjudningar',
    filterAreas: 'Filtrera områden',
    citywidePhoneLabel: 'Inkludera stadsövergripande telefonmöten',
    onlyVisibleToYou: 'Endast synligt för dig (skickas ej till server)',
    highContrastLabel: 'Högkontrastläge för maximal läsbarhet',
    emptyBoardMessage: 'Inga inbjudningar matchar dina val just nu.',
    privacyPromise: 'Ingen sparning av tredje mans uppgifter eller gatunamn.',
    watchOnMyScreen: 'Bevaka på min skärm',
    watchingOnMyScreen: 'Bevakar på min skärm',
    iosGuideTitle: 'Installera på iPhone / iPad',
    iosGuideIntro: 'För att få notiser när nya inbjudningar publiceras, installera Mötesbryggan som en webbapp direkt på din hemskärm.',
    iosGuideSteps: [
      'Klicka på Dela-knappen i Safari (fyrkant med pil uppåt).',
      'Scrolla ner och välj "Lägg till på hemskärmen".',
      'Öppna appen från din hemskärm och anslut aviseringarna igen!',
    ],
    iosGuideInAppBrowserHint: 'Öppna sidan i Safari eller telefonens vanliga webbläsare för att slå på notiser.',
    iosGuideDeniedHint: 'Aviseringar blockerade i webbläsaren. Ändra i dina enhetsinställningar för att tillåta notiser.',
    iosGuideDismiss: 'Inte nu — jag läser direkt på tavlan',
    pushNotSupported: 'Push-aviseringar stöds ej i denna webbläsare eller iOS-version.',
    pDayNotice: 'Måndag eftermiddag är missionärernas förberedelsedag (P-day). Vi har öppet för undervisning från kl. 18.00.',
    curfewNotice: 'Kvällens undervisning avslutas senast kl. 21.30 för missionärernas hemkomst. Inga nya möten sent på kvällen.',
  },
  en: {
    appTitle: 'Mötesbryggan',
    scriptureQuote: 'When ye are in the service of your fellow beings ye are only in the service of your God.',
    scriptureRef: 'Mosiah 2:17',
    today: 'Today',
    tomorrow: 'Tomorrow',
    upcomingDays: 'Upcoming days',
    myWatchedActivities: 'My watched activities',
    receiveInvitations: 'Receive invitations',
    filterAreas: 'Filter areas',
    citywidePhoneLabel: 'Include citywide phone meetings',
    onlyVisibleToYou: 'Visible only to you (not sent to server)',
    highContrastLabel: 'High contrast mode for maximum readability',
    emptyBoardMessage: 'No invitations match your selections right now.',
    privacyPromise: 'No saving of third-party details or street addresses.',
    watchOnMyScreen: 'Watch on my screen',
    watchingOnMyScreen: 'Watching on my screen',
    iosGuideTitle: 'Install on iPhone / iPad',
    iosGuideIntro: 'To receive notifications when new invitations are published, install Mötesbryggan as a web app directly on your home screen.',
    iosGuideSteps: [
      'Tap the Share button in Safari (square with upward arrow).',
      'Scroll down and select "Add to Home Screen".',
      'Open the app from your home screen and connect notifications again!',
    ],
    iosGuideInAppBrowserHint: 'Open the page in Safari or your phone\'s standard browser to enable notifications.',
    iosGuideDeniedHint: 'Notifications blocked in browser. Change your device settings to allow notifications.',
    iosGuideDismiss: 'Not now — I will read directly on the board',
    pushNotSupported: 'Push notifications are not supported in this browser or iOS version.',
    pDayNotice: 'Monday afternoon is the missionaries\' preparation day (P-day). We are open for teaching starting at 6:00 PM.',
    curfewNotice: 'Evening teaching concludes by 9:30 PM for missionaries\' return home. No new meetings late at night.',
  },
  es: {
    appTitle: 'Mötesbryggan',
    scriptureQuote: 'Cuando os halláis al servicio de vuestros semejantes, solo estáis al servicio de vuestro Dios.',
    scriptureRef: 'Mosíah 2:17',
    today: 'Hoy',
    tomorrow: 'Mañana',
    upcomingDays: 'Próximos días',
    myWatchedActivities: 'Mis actividades vigiladas',
    receiveInvitations: 'Recibir invitaciones',
    filterAreas: 'Filtrar áreas',
    citywidePhoneLabel: 'Incluir reuniones telefónicas de toda la ciudad',
    onlyVisibleToYou: 'Visible solo para ti (no se envía al servidor)',
    highContrastLabel: 'Modo de alto contraste para máxima legibilidad',
    emptyBoardMessage: 'Ninguna invitación coincide con tus selecciones en este momento.',
    privacyPromise: 'Sin almacenamiento de datos de terceros ni direcciones de calles.',
    watchOnMyScreen: 'Vigilar en mi pantalla',
    watchingOnMyScreen: 'Vigilando en mi pantalla',
    iosGuideTitle: 'Instalar en iPhone / iPad',
    iosGuideIntro: 'Para recibir notificaciones cuando se publiquen nuevas invitaciones, instala Mötesbryggan como una aplicación web directamente en tu pantalla de inicio.',
    iosGuideSteps: [
      'Toca el botón Compartir en Safari (cuadrado con flecha hacia arriba).',
      'Desplázate hacia abajo y selecciona "Agregar a la pantalla de inicio".',
      '¡Abre la aplicación desde tu pantalla de inicio y conecta las notificaciones de nuevo!',
    ],
    iosGuideInAppBrowserHint: 'Abre la página en Safari o en el navegador estándar de tu teléfono para activar las notificaciones.',
    iosGuideDeniedHint: 'Notificaciones bloqueadas en el navegador. Cambia la configuración de tu dispositivo para permitir notificaciones.',
    iosGuideDismiss: 'Ahora no — leeré directamente en el tablero',
    pushNotSupported: 'Las notificaciones push no son compatibles con este navegador o versión de iOS.',
    pDayNotice: 'La tarde del lunes es el día de preparación de los misioneros (P-day). Estamos abiertos a la enseñanza a partir de las 18:00.',
    curfewNotice: 'La enseñanza nocturna concluye a más tardar a las 21:30 para el regreso a casa de los misioneros. No hay reuniones nuevas tarde en la noche.',
  },
  sw: {
    appTitle: 'Mötesbryggan',
    scriptureQuote: 'Mkiwa katika utumishi wa wanadamu wenzenu ninyi huwa katika utumishi wa Mungu wenu tu.',
    scriptureRef: 'Mosia 2:17',
    today: 'Leo',
    tomorrow: 'Kesho',
    upcomingDays: 'Siku zijazo',
    myWatchedActivities: 'Shughuli zangu zinazofuatiliwa',
    receiveInvitations: 'Kupokea mialiko',
    filterAreas: 'Kuchuja maeneo',
    citywidePhoneLabel: 'Jumuisha mikutano ya simu ya jiji zima',
    onlyVisibleToYou: 'Inaonekana kwako pekee (haitumwi kwa seva)',
    highContrastLabel: 'Hali ya utofauti wa juu ili kusomeka vyema zaidi',
    emptyBoardMessage: 'Hakuna mialiko inayolingana na chaguzi zako kwa sasa.',
    privacyPromise: 'Hakuna kuhifadhi maelezo ya watu wengine au anwani za mitaani.',
    watchOnMyScreen: 'Fuatilia kwenye skrini yangu',
    watchingOnMyScreen: 'Inafuatilia kwenye skrini yangu',
    iosGuideTitle: 'Sakinisha kwenye iPhone / iPad',
    iosGuideIntro: 'Ili kupokea arifa wakati mialiko mipya inapochapishwa, sakinisha Mötesbryggan kama programu ya wavuti moja kwa moja kwenye skrini yako ya nyumbani.',
    iosGuideSteps: [
      'Gonga kitufe cha Kushiriki kwenye Safari (mraba na mshale unaoelekeza juu).',
      'Sogeza chini na uchague "Ongeza kwenye Skrini ya Nyumbani".',
      'Fungua programu kutoka kwenye skrini yako ya nyumbani na uunganishe arifa tena!',
    ],
    iosGuideInAppBrowserHint: 'Fungua ukurasa katika Safari au kivinjari cha kawaida cha simu yako ili kuwasha arifa.',
    iosGuideDeniedHint: 'Arifa zimezuiwa kwenye kivinjari. Badilisha mipangilio ya kifaa chako ili kuruhusu arifa.',
    iosGuideDismiss: 'Si sasa — nitasoma moja kwa moja kwenye ubao',
    pushNotSupported: 'Arifa za kushinikiza hazioani na kivinjari hiki au toleo la iOS.',
    pDayNotice: 'Mchana wa Jumatatu ni siku ya matayarisho ya wamisionari (P-day). Tuko wazi kwa mafundisho kuanzia saa 12:00 jioni.',
    curfewNotice: 'Mafundisho ya jioni yataisha kufikia saa 3:30 usiku kwa ajili ya kurudi nyumbani kwa wamisionari. Hakuna mikutano mipya usiku sana.',
  },
  vi: {
    appTitle: 'Mötesbryggan',
    scriptureQuote: 'Khi các người đang ở trong sự phục vụ cho đồng loại của mình thì các người chỉ đang ở trong sự phục vụ cho Thượng Đế của mình mà thôi.',
    scriptureRef: 'Mô Si A 2:17',
    today: 'Hôm nay',
    tomorrow: 'Ngày mai',
    upcomingDays: 'Các ngày sắp tới',
    myWatchedActivities: 'Hoạt động tôi đang theo dõi',
    receiveInvitations: 'Nhận lời mời',
    filterAreas: 'Lọc khu vực',
    citywidePhoneLabel: 'Bao gồm các cuộc họp điện thoại toàn thành phố',
    onlyVisibleToYou: 'Chỉ bạn mới thấy (không gửi lên máy chủ)',
    highContrastLabel: 'Chế độ tương phản cao để dễ đọc tối đa',
    emptyBoardMessage: 'Không có lời mời nào khớp với lựa chọn của bạn lúc này.',
    privacyPromise: 'Không lưu thông tin của bên thứ ba hoặc địa chỉ đường phố.',
    watchOnMyScreen: 'Theo dõi trên màn hình của tôi',
    watchingOnMyScreen: 'Đang theo dõi trên màn hình của tôi',
    iosGuideTitle: 'Cài đặt trên iPhone / iPad',
    iosGuideIntro: 'Để nhận thông báo khi có lời mời mới được đăng, hãy cài đặt Mötesbryggan dưới dạng ứng dụng web trực tiếp trên màn hình chính của bạn.',
    iosGuideSteps: [
      'Chạm vào nút Chia sẻ trong Safari (hình vuông có mũi tên hướng lên).',
      'Cuộn xuống và chọn "Thêm vào Màn hình chính".',
      'Mở ứng dụng từ màn hình chính của bạn và kết nối lại thông báo!',
    ],
    iosGuideInAppBrowserHint: 'Mở trang trong Safari hoặc trình duyệt thông thường trên điện thoại của bạn để bật thông báo.',
    iosGuideDeniedHint: 'Thông báo bị chặn trong trình duyệt. Hãy thay đổi cài đặt thiết bị của bạn để cho phép thông báo.',
    iosGuideDismiss: 'Để sau — tôi sẽ đọc trực tiếp trên bảng',
    pushNotSupported: 'Thông báo đẩy không được hỗ trợ trên trình duyệt này hoặc phiên bản iOS này.',
    pDayNotice: 'Chiều thứ Hai là ngày chuẩn bị của các giáo sĩ (P-day). Chúng tôi mở cửa giảng dạy bắt đầu từ 6 giờ tối.',
    curfewNotice: 'Việc giảng dạy buổi tối kết thúc muộn nhất vào lúc 9:30 tối để các giáo sĩ trở về nhà. Không có cuộc họp mới vào đêm muộn.',
  },
};

export function getInviteUiDictionary(langCode: string): InviteUiDictionary {
  const parseResult = InviteLanguageSchema.safeParse(langCode);
  if (!parseResult.success) {
    throw new Error(`Invalid or unsupported language code: ${langCode}`);
  }
  const lang = parseResult.data;
  return DICTIONARIES[lang];
}
