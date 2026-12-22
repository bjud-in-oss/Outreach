import {
  InvitePurpose,
  InviteAudience,
  MeetingMode,
  AudienceFilter,
  InviteLanguage,
  InviteLanguageSchema,
  GoteborgArea,
} from '../contracts/inviteSchema';

export const LANGUAGE_NATIVE_NAMES: Record<InviteLanguage, string> = {
  sv: 'Svenska',
  en: 'English',
  es: 'Español',
  sw: 'Kiswahili',
  vi: 'Tiếng Việt',
};

const AREA_MAP: Record<InviteLanguage, Record<GoteborgArea, string>> = {
  sv: {
    'Tjörn & Stenungsund': 'Tjörn & Stenungsund',
    Kungälv: 'Kungälv',
    'Gråbo & Olofstorp': 'Gråbo & Olofstorp',
    'Angered & Hjällbo': 'Angered & Hjällbo',
    'Kortedala Norra': 'Kortedala Norra',
    'Bergsjön & Gärdsås': 'Bergsjön & Gärdsås',
    'Kortedala & Bellevue': 'Kortedala & Bellevue',
    'Utby & Utbynäs': 'Utby & Utbynäs',
    Hisingen: 'Hisingen',
    'Sävedalen / Partille Norra': 'Sävedalen / Partille Norra',
    'Furulund / Partille Södra': 'Furulund / Partille Södra',
    'Kålltorp / Olskroken & Bagaregården': 'Kålltorp / Olskroken & Bagaregården',
    'Landvetter & Härryda': 'Landvetter & Härryda',
  },
  en: {
    'Tjörn & Stenungsund': 'Tjörn & Stenungsund',
    Kungälv: 'Kungälv',
    'Gråbo & Olofstorp': 'Gråbo & Olofstorp',
    'Angered & Hjällbo': 'Angered & Hjällbo',
    'Kortedala Norra': 'Kortedala Norra',
    'Bergsjön & Gärdsås': 'Bergsjön & Gärdsås',
    'Kortedala & Bellevue': 'Kortedala & Bellevue',
    'Utby & Utbynäs': 'Utby & Utbynäs',
    Hisingen: 'Hisingen',
    'Sävedalen / Partille Norra': 'Sävedalen / Partille Norra',
    'Furulund / Partille Södra': 'Furulund / Partille Södra',
    'Kålltorp / Olskroken & Bagaregården': 'Kålltorp / Olskroken & Bagaregården',
    'Landvetter & Härryda': 'Landvetter & Härryda',
  },
  es: {
    'Tjörn & Stenungsund': 'Tjörn & Stenungsund',
    Kungälv: 'Kungälv',
    'Gråbo & Olofstorp': 'Gråbo & Olofstorp',
    'Angered & Hjällbo': 'Angered & Hjällbo',
    'Kortedala Norra': 'Kortedala Norra',
    'Bergsjön & Gärdsås': 'Bergsjön & Gärdsås',
    'Kortedala & Bellevue': 'Kortedala & Bellevue',
    'Utby & Utbynäs': 'Utby & Utbynäs',
    Hisingen: 'Hisingen',
    'Sävedalen / Partille Norra': 'Sävedalen / Partille Norra',
    'Furulund / Partille Södra': 'Furulund / Partille Södra',
    'Kålltorp / Olskroken & Bagaregården': 'Kålltorp / Olskroken & Bagaregården',
    'Landvetter & Härryda': 'Landvetter & Härryda',
  },
  sw: {
    'Tjörn & Stenungsund': 'Tjörn & Stenungsund',
    Kungälv: 'Kungälv',
    'Gråbo & Olofstorp': 'Gråbo & Olofstorp',
    'Angered & Hjällbo': 'Angered & Hjällbo',
    'Kortedala Norra': 'Kortedala Norra',
    'Bergsjön & Gärdsås': 'Bergsjön & Gärdsås',
    'Kortedala & Bellevue': 'Kortedala & Bellevue',
    'Utby & Utbynäs': 'Utby & Utbynäs',
    Hisingen: 'Hisingen',
    'Sävedalen / Partille Norra': 'Sävedalen / Partille Norra',
    'Furulund / Partille Södra': 'Furulund / Partille Södra',
    'Kålltorp / Olskroken & Bagaregården': 'Kålltorp / Olskroken & Bagaregården',
    'Landvetter & Härryda': 'Landvetter & Härryda',
  },
  vi: {
    'Tjörn & Stenungsund': 'Tjörn & Stenungsund',
    Kungälv: 'Kungälv',
    'Gråbo & Olofstorp': 'Gråbo & Olofstorp',
    'Angered & Hjällbo': 'Angered & Hjällbo',
    'Kortedala Norra': 'Kortedala Norra',
    'Bergsjön & Gärdsås': 'Bergsjön & Gärdsås',
    'Kortedala & Bellevue': 'Kortedala & Bellevue',
    'Utby & Utbynäs': 'Utby & Utbynäs',
    Hisingen: 'Hisingen',
    'Sävedalen / Partille Norra': 'Sävedalen / Partille Norra',
    'Furulund / Partille Södra': 'Furulund / Partille Södra',
    'Kålltorp / Olskroken & Bagaregården': 'Kålltorp / Olskroken & Bagaregården',
    'Landvetter & Härryda': 'Landvetter & Härryda',
  },
};

const DOMAIN_LABELS: Record<InviteLanguage, {
  purposes: Record<InvitePurpose, string>;
  meetingModes: Record<MeetingMode, string>;
  audiences: Record<InviteAudience, string>;
  audienceFilters: Record<AudienceFilter, string>;
  areas: Record<GoteborgArea, string>;
}> = {
  sv: {
    purposes: {
      vara_en_van: 'Vara en vän',
      fa_naring_av_guds_ord: 'Få näring av Guds ord',
      hjalpa_andra: 'Hjälpa andra',
    },
    meetingModes: {
      telefon_5_min: 'Telefon (5 min varsel)',
      video: 'Video',
      pa_plats: 'På plats',
    },
    audiences: {
      alla: 'Alla välkomna (även familj / par)',
      kvinnor_eller_par: 'Syster (18+) eller gift par',
      man_eller_par: 'Bror (18+) eller gift par',
    },
    audienceFilters: {
      alla: 'Visa alla',
      kvinnor: 'Systrar / kvinnor & alla',
      man: 'Bröder / män & alla',
    },
    areas: AREA_MAP.sv,
  },
  en: {
    purposes: {
      vara_en_van: 'Be a friend',
      fa_naring_av_guds_ord: 'Feast on the word of God',
      hjalpa_andra: 'Help others',
    },
    meetingModes: {
      telefon_5_min: 'Phone (5 min notice)',
      video: 'Video',
      pa_plats: 'In person',
    },
    audiences: {
      alla: 'All welcome (families / couples)',
      kvinnor_eller_par: 'Sister (18+) or married couple',
      man_eller_par: 'Brother (18+) or married couple',
    },
    audienceFilters: {
      alla: 'Show all',
      kvinnor: 'Sisters / women & all',
      man: 'Brothers / men & all',
    },
    areas: AREA_MAP.en,
  },
  es: {
    purposes: {
      vara_en_van: 'Ser un amigo',
      fa_naring_av_guds_ord: 'Deleitarse en la palabra de Dios',
      hjalpa_andra: 'Ayudar a otros',
    },
    meetingModes: {
      telefon_5_min: 'Teléfono (aviso 5 min)',
      video: 'Video',
      pa_plats: 'En persona',
    },
    audiences: {
      alla: 'Todos bienvenidos (familias / parejas)',
      kvinnor_eller_par: 'Hermana (18+) o pareja casada',
      man_eller_par: 'Hermano (18+) o pareja casada',
    },
    audienceFilters: {
      alla: 'Mostrar todos',
      kvinnor: 'Hermanas / mujeres y todos',
      man: 'Hermanos / hombres y todos',
    },
    areas: AREA_MAP.es,
  },
  sw: {
    purposes: {
      vara_en_van: 'Kuwa rafiki',
      fa_naring_av_guds_ord: 'Kula karamu ya neno la Mungu',
      hjalpa_andra: 'Kusaidia wengine',
    },
    meetingModes: {
      telefon_5_min: 'Simu (Ilani ya dakika 5)',
      video: 'Video',
      pa_plats: 'Ana kwa ana',
    },
    audiences: {
      alla: 'Karibuni wote (familia / wanandoa)',
      kvinnor_eller_par: 'Dada (18+) au wanandoa',
      man_eller_par: 'Kaka (18+) au wanandoa',
    },
    audienceFilters: {
      alla: 'Oonyesha wote',
      kvinnor: 'Dada / wanawake na wote',
      man: 'Kaka / wanaume na wote',
    },
    areas: AREA_MAP.sw,
  },
  vi: {
    purposes: {
      vara_en_van: 'Làm bạn',
      fa_naring_av_guds_ord: 'Thưởng thức lời của Đức Chúa Trời',
      hjalpa_andra: 'Giúp đỡ người khác',
    },
    meetingModes: {
      telefon_5_min: 'Điện thoại (báo trước 5 phút)',
      video: 'Video',
      pa_plats: 'Trực tiếp',
    },
    audiences: {
      alla: 'Chào đón tất cả (gia đình / cặp đôi)',
      kvinnor_eller_par: 'Chị em (18+) hoặc cặp đôi',
      man_eller_par: 'Anh em (18+) hoặc cặp đôi',
    },
    audienceFilters: {
      alla: 'Hiện tất cả',
      kvinnor: 'Chị em / phụ nữ & tất cả',
      man: 'Anh em / nam giới & tất cả',
    },
    areas: AREA_MAP.vi,
  },
};

export interface LocalizedDomainLabels {
  purposes: Record<InvitePurpose, string>;
  meetingModes: Record<MeetingMode, string>;
  audiences: Record<InviteAudience, string>;
  audienceFilters: Record<AudienceFilter, string>;
  areas: Record<GoteborgArea, string>;
}

export function getLocalizedDomainLabels(langCode: string): LocalizedDomainLabels {
  const parseResult = InviteLanguageSchema.safeParse(langCode);
  if (!parseResult.success) {
    throw new Error(`Invalid or unsupported language code: ${langCode}`);
  }
  const lang = parseResult.data;
  return DOMAIN_LABELS[lang];
}
