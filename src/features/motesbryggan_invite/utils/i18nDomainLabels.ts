import { z } from 'zod';
import {
  InviteLanguage,
  InviteLanguageSchema,
  InvitePurpose,
  MeetingMode,
  InviteAudience,
  AudienceFilter,
} from '../contracts/inviteSchema';

export const LANGUAGE_NATIVE_NAMES: Record<InviteLanguage, string> = {
  sv: 'Svenska',
  en: 'English',
  es: 'Español',
  sw: 'Kiswahili',
  vi: 'Tiếng Việt',
};

export interface DomainLabels {
  purposes: Record<InvitePurpose, string>;
  meetingModes: Record<MeetingMode, string>;
  audiences: Record<InviteAudience, string>;
  audienceFilters: Record<AudienceFilter, string>;
}

const DOMAIN_LABELS_DATA: Record<InviteLanguage, DomainLabels> = {
  sv: {
    purposes: {
      vara_en_van: 'Vara en vän och samtala',
      fa_naring_av_guds_ord: 'Få näring av Guds ord',
      hjalpa_andra: 'Hjälpa andra i praktiken',
    },
    meetingModes: {
      telefon_5_min: 'Telefon (5 min varsel)',
      video: 'Videosamtal online',
      pa_plats: 'På plats (hemma eller offentligt)',
    },
    audiences: {
      alla: 'Alla välkomna (även familjer & par)',
      kvinnor_eller_par: 'Syster (18+) eller gift par',
      man_eller_par: 'Bror (18+) eller gift par',
    },
    audienceFilters: {
      alla: 'Visa alla',
      kvinnor: 'Systrar / kvinnor & alla',
      man: 'Bröder / män & alla',
    },
  },
  en: {
    purposes: {
      vara_en_van: 'Be a friend and converse',
      fa_naring_av_guds_ord: 'Gain spiritual nourishment from God’s word',
      hjalpa_andra: 'Help others in practical ways',
    },
    meetingModes: {
      telefon_5_min: 'Phone (5 min notice)',
      video: 'Video call online',
      pa_plats: 'In person (at home or public)',
    },
    audiences: {
      alla: 'All welcome (including families & couples)',
      kvinnor_eller_par: 'Sister (18+) or married couple',
      man_eller_par: 'Brother (18+) or married couple',
    },
    audienceFilters: {
      alla: 'View all',
      kvinnor: 'Sisters / women & all',
      man: 'Brothers / men & all',
    },
  },
  es: {
    purposes: {
      vara_en_van: 'Ser un amigo y conversar',
      fa_naring_av_guds_ord: 'Nutrirse de la palabra de Dios',
      hjalpa_andra: 'Ayudar a otros de manera práctica',
    },
    meetingModes: {
      telefon_5_min: 'Teléfono (aviso de 5 min)',
      video: 'Videollamada en línea',
      pa_plats: 'En persona (en casa o público)',
    },
    audiences: {
      alla: 'Todos bienvenidos (incluye familias y parejas)',
      kvinnor_eller_par: 'Hermana (18+) o matrimonio',
      man_eller_par: 'Hermano (18+) o matrimonio',
    },
    audienceFilters: {
      alla: 'Ver todos',
      kvinnor: 'Hermanas / mujeres y todos',
      man: 'Hermanos / hombres y todos',
    },
  },
  sw: {
    purposes: {
      vara_en_van: 'Kuwa rafiki na kuzungumza',
      fa_naring_av_guds_ord: 'Kupata chakula cha kiroho kutoka kwa neno la Mungu',
      hjalpa_andra: 'Kusaidia wengine kwa njia ya matendo',
    },
    meetingModes: {
      telefon_5_min: 'Simu (ilani ya dakika 5)',
      video: 'Hangout ya video mtandaoni',
      pa_plats: 'Ana kwa ana (nyumbani au mahali pa wazi)',
    },
    audiences: {
      alla: 'Wote mnakaribishwa (pamoja na familia & wanandoa)',
      kvinnor_eller_par: 'Dada (18+) au wanandoa',
      man_eller_par: 'Kaka (18+) au wanandoa',
    },
    audienceFilters: {
      alla: 'Onyesha yote',
      kvinnor: 'Dada / wanawake & wote',
      man: 'Kaka / wanaume & wote',
    },
  },
  vi: {
    purposes: {
      vara_en_van: 'Làm bạn và trò chuyện',
      fa_naring_av_guds_ord: 'Nhận sự nuôi dưỡng thiêng liêng từ lời Đức Chúa Trời',
      hjalpa_andra: 'Giúp đỡ người khác trong thực tế',
    },
    meetingModes: {
      telefon_5_min: 'Điện thoại (báo trước 5 phút)',
      video: 'Cuộc gọi video trực tuyến',
      pa_plats: 'Trực tiếp (tại nhà hoặc nơi công cộng)',
    },
    audiences: {
      alla: 'Chào đón tất cả mọi người (kể cả gia đình & các cặp đôi)',
      kvinnor_eller_par: 'Chị em (18+) hoặc cặp vợ chồng',
      man_eller_par: 'Anh em (18+) hoặc cặp vợ chồng',
    },
    audienceFilters: {
      alla: 'Xem tất cả',
      kvinnor: 'Chị em phụ nữ & tất cả',
      man: 'Anh em nam giới & tất cả',
    },
  },
};

export function getLocalizedDomainLabels(langCode: unknown): DomainLabels {
  const parsedLang = InviteLanguageSchema.parse(langCode);
  return DOMAIN_LABELS_DATA[parsedLang];
}
