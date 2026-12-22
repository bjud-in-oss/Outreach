import { 
  InviteLanguageSchema, 
  InviteLanguage
} from '../contracts/inviteSchema';

export const LANGUAGE_NATIVE_NAMES: Record<InviteLanguage, string> = {
  sv: 'Svenska',
  en: 'English',
  es: 'Español',
  sw: 'Kiswahili',
  vi: 'Tiếng Việt',
};

export interface DomainLabels {
  purposes: Record<string, string>;
  meetingModes: Record<string, string>;
  audiences: Record<string, string>;
  audienceFilters: Record<string, string>;
}

const DOMAIN_LABELS_MAP: Record<InviteLanguage, DomainLabels> = {
  sv: {
    purposes: {
      vara_en_van: 'Vara en vän',
      hjalpa_till_praktiskt: 'Hjälpa till praktiskt',
      studera_evangeliet: 'Studera evangeliet',
    },
    meetingModes: {
      telefon_5_min: 'Telefon 5 min',
      video: 'Video',
      pa_plats: 'På plats',
    },
    audiences: {
      alla: 'Alla',
      kvinnor: 'Kvinnor',
      man_eller_par: 'Män eller par',
    },
    audienceFilters: {
      alla: 'Visa alla',
      kvinnor: 'Endast kvinnor',
      man_eller_par: 'Män eller par',
    },
  },
  en: {
    purposes: {
      vara_en_van: 'Be a friend',
      hjalpa_till_praktiskt: 'Practical help',
      studera_evangeliet: 'Gospel study',
    },
    meetingModes: {
      telefon_5_min: 'Phone 5 min',
      video: 'Video',
      pa_plats: 'In person',
    },
    audiences: {
      alla: 'Everyone',
      kvinnor: 'Women',
      man_eller_par: 'Men or couples',
    },
    audienceFilters: {
      alla: 'Show all',
      kvinnor: 'Women only',
      man_eller_par: 'Men or couples',
    },
  },
  es: {
    purposes: {
      vara_en_van: 'Ser un amigo',
      hjalpa_till_praktiskt: 'Ayuda práctica',
      studera_evangeliet: 'Estudio del evangelio',
    },
    meetingModes: {
      telefon_5_min: 'Teléfono 5 min',
      video: 'Video',
      pa_plats: 'En persona',
    },
    audiences: {
      alla: 'Todos',
      kvinnor: 'Mujeres',
      man_eller_par: 'Hombres o parejas',
    },
    audienceFilters: {
      alla: 'Mostrar todos',
      kvinnor: 'Solo mujeres',
      man_eller_par: 'Hombres o parejas',
    },
  },
  sw: {
    purposes: {
      vara_en_van: 'Kuwa rafiki',
      hjalpa_till_praktiskt: 'Msaada wa vitendo',
      studera_evangeliet: 'Kujifunza injili',
    },
    meetingModes: {
      telefon_5_min: 'Simu dakika 5',
      video: 'Video',
      pa_plats: 'Ana kwa ana',
    },
    audiences: {
      alla: 'Wote',
      kvinnor: 'Wanawake',
      man_eller_par: 'Wanaume au wanandoa',
    },
    audienceFilters: {
      alla: 'Onyesha wote',
      kvinnor: 'Wanawake pekee',
      man_eller_par: 'Wanaume au wanandoa',
    },
  },
  vi: {
    purposes: {
      vara_en_van: 'Làm bạn',
      hjalpa_till_praktiskt: 'Giúp đỡ thiết thực',
      studera_evangeliet: 'Học hỏi phúc âm',
    },
    meetingModes: {
      telefon_5_min: 'Điện thoại 5 phút',
      video: 'Video',
      pa_plats: 'Trực tiếp',
    },
    audiences: {
      alla: 'Tất cả',
      kvinnor: 'Phụ nữ',
      man_eller_par: 'Nam hoặc các cặp đôi',
    },
    audienceFilters: {
      alla: 'Hiện tất cả',
      kvinnor: 'Chỉ dành cho nữ',
      man_eller_par: 'Nam hoặc các cặp đôi',
    },
  },
};

export function getLocalizedDomainLabels(langCode: unknown): DomainLabels {
  const parsed = InviteLanguageSchema.safeParse(langCode);
  if (!parsed.success) {
    throw new Error(`Invalid language code: ${langCode}`);
  }
  return DOMAIN_LABELS_MAP[parsed.data];
}
