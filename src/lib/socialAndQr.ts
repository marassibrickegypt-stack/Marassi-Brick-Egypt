import { CONTACT_DETAILS } from '../data/marassiData.ts';
import { parseClientLogosFromRaw } from './clientLogos.ts';
import type {
  ChannelConfig,
  CommunicationChannelId,
  CustomSocialChannel,
  DbSiteConfig,
  Language,
  QrSettings,
  SocialAndQrConfig,
} from '../types/marassi.ts';

export interface ChannelMeta {
  id: CommunicationChannelId;
  category: 'direct' | 'location' | 'social';
  labelAr: string;
  labelEn: string;
  placeholder: string;
  brandColor: string;
  defaultVisible: boolean;
}

export const DEFAULT_FACTORY_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Industrial+Area+El+Saff+Giza+Egypt';

export const CHANNEL_META_LIST: ChannelMeta[] = [
  {
    id: 'whatsapp',
    category: 'direct',
    labelAr: 'واتساب الرئيسي',
    labelEn: 'Primary WhatsApp',
    placeholder: '+201006706626 or https://wa.me/201006706626',
    brandColor: '#25D366',
    defaultVisible: true,
  },
  {
    id: 'secondaryWhatsapp',
    category: 'direct',
    labelAr: 'واتساب المبيعات (الثاني)',
    labelEn: 'Secondary WhatsApp',
    placeholder: '+201122000839 or https://wa.me/201122000839',
    brandColor: '#128C7E',
    defaultVisible: true,
  },
  {
    id: 'phone',
    category: 'direct',
    labelAr: 'الهاتف الرئيسي',
    labelEn: 'Primary Phone',
    placeholder: '+20 100 670 6626',
    brandColor: '#E02E3D',
    defaultVisible: true,
  },
  {
    id: 'secondaryPhone',
    category: 'direct',
    labelAr: 'الهاتف الثانوي',
    labelEn: 'Secondary Phone',
    placeholder: '+20 112 200 0839',
    brandColor: '#E02E3D',
    defaultVisible: true,
  },
  {
    id: 'email',
    category: 'direct',
    labelAr: 'البريد الإلكتروني',
    labelEn: 'Corporate Email',
    placeholder: 'marassibrickegypt@gmail.com',
    brandColor: '#EA4335',
    defaultVisible: true,
  },
  {
    id: 'maps',
    category: 'location',
    labelAr: 'موقع المصنع (خرائط جوجل)',
    labelEn: 'Factory Location (Google Maps)',
    placeholder: 'https://maps.app.goo.gl/... or https://maps.google.com/?q=...',
    brandColor: '#34A853',
    defaultVisible: true,
  },
  {
    id: 'companyMaps',
    category: 'location',
    labelAr: 'موقع مقر الشركة / المبيعات (خرائط جوجل)',
    labelEn: 'Company Office (Google Maps)',
    placeholder: 'https://maps.app.goo.gl/... (optional separate office pin)',
    brandColor: '#0F9D58',
    defaultVisible: false,
  },
  {
    id: 'facebook',
    category: 'social',
    labelAr: 'فيسبوك',
    labelEn: 'Facebook',
    placeholder: 'https://www.facebook.com/...',
    brandColor: '#1877F2',
    defaultVisible: true,
  },
  {
    id: 'instagram',
    category: 'social',
    labelAr: 'إنستغرام',
    labelEn: 'Instagram',
    placeholder: 'https://www.instagram.com/marassibrick/',
    brandColor: '#E4405F',
    defaultVisible: true,
  },
  {
    id: 'linkedin',
    category: 'social',
    labelAr: 'لينكدإن',
    labelEn: 'LinkedIn',
    placeholder: 'https://www.linkedin.com/company/...',
    brandColor: '#0A66C2',
    defaultVisible: false,
  },
  {
    id: 'tiktok',
    category: 'social',
    labelAr: 'تيك توك',
    labelEn: 'TikTok',
    placeholder: 'https://www.tiktok.com/@...',
    brandColor: '#111111',
    defaultVisible: false,
  },
  {
    id: 'youtube',
    category: 'social',
    labelAr: 'يوتيوب',
    labelEn: 'YouTube',
    placeholder: 'https://www.youtube.com/@...',
    brandColor: '#FF0000',
    defaultVisible: false,
  },
  {
    id: 'x',
    category: 'social',
    labelAr: 'منصة X (تويتر)',
    labelEn: 'X (Twitter)',
    placeholder: 'https://x.com/...',
    brandColor: '#111111',
    defaultVisible: false,
  },
  {
    id: 'website',
    category: 'social',
    labelAr: 'الموقع الإلكتروني الرسمي',
    labelEn: 'Official Website',
    placeholder: 'https://marassibrickegypt.com',
    brandColor: '#E02E3D',
    defaultVisible: true,
  },
];

export const CHANNEL_META_MAP: Record<CommunicationChannelId, ChannelMeta> =
  CHANNEL_META_LIST.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<CommunicationChannelId, ChannelMeta>
  );

export const DEFAULT_QR_SETTINGS: QrSettings = {
  enabled: true,
  showAboutQr: true,
  showSocialQrs: false,
  customAboutUrl: '',
  aboutLabelAr: 'امسح الكود للوصول لجميع وسائل التواصل وموقع المصنع',
  aboutLabelEn: 'Scan once for all contacts, socials & Google Maps location',
  sectionTitleAr: 'كود QR الموحد لشركة مراسي',
  sectionTitleEn: 'Unified Company QR Code',
  sectionSubtitleAr:
    'كود واحد شامل يفتح صفحة التواصل الرسمية الخاصة بشركة مراسي بما تشمله من أرقام، واتساب، سوشيال ميديا، وموقع المصنع على خرائط جوجل.',
  sectionSubtitleEn:
    'One single QR code directing clients to Marassi Brick’s unified contact, social media, and Google Maps hub.',
  foregroundColor: '#121212',
};

export function createDefaultChannels(config?: Partial<DbSiteConfig> | null): Record<
  CommunicationChannelId,
  ChannelConfig
> {
  return {
    whatsapp: {
      id: 'whatsapp',
      url: config?.whatsappNumber || CONTACT_DETAILS.whatsappNumber,
      visible: true,
      handle: config?.phoneDisplay || CONTACT_DETAILS.phoneDisplay,
    },
    secondaryWhatsapp: {
      id: 'secondaryWhatsapp',
      url: CONTACT_DETAILS.secondaryPhoneDisplay.replace(/[^\d]/g, '') || '201122000839',
      visible: true,
      handle: CONTACT_DETAILS.secondaryPhoneDisplay,
    },
    phone: {
      id: 'phone',
      url: config?.phoneDisplay || CONTACT_DETAILS.phoneDisplay,
      visible: true,
      handle: config?.phoneDisplay || CONTACT_DETAILS.phoneDisplay,
    },
    secondaryPhone: {
      id: 'secondaryPhone',
      url: CONTACT_DETAILS.secondaryPhoneDisplay,
      visible: true,
      handle: CONTACT_DETAILS.secondaryPhoneDisplay,
    },
    email: {
      id: 'email',
      url: config?.email || CONTACT_DETAILS.email,
      visible: true,
      handle: config?.email || CONTACT_DETAILS.email,
    },
    maps: {
      id: 'maps',
      url: DEFAULT_FACTORY_MAPS_URL,
      visible: true,
      handle: config?.addressAr || 'المنطقة الصناعية، مدينة الصف',
    },
    companyMaps: {
      id: 'companyMaps',
      url: '',
      visible: false,
      handle: '',
    },
    facebook: {
      id: 'facebook',
      url: CONTACT_DETAILS.facebookUrl,
      visible: true,
      handle: 'Marassi Cement Brick',
    },
    instagram: {
      id: 'instagram',
      url: CONTACT_DETAILS.instagramUrl,
      visible: true,
      handle: '@marassibrick',
    },
    linkedin: {
      id: 'linkedin',
      url: '',
      visible: false,
      handle: '',
    },
    tiktok: {
      id: 'tiktok',
      url: '',
      visible: false,
      handle: '',
    },
    youtube: {
      id: 'youtube',
      url: '',
      visible: false,
      handle: '',
    },
    x: {
      id: 'x',
      url: '',
      visible: false,
      handle: '',
    },
    website: {
      id: 'website',
      url: 'https://marassibrickegypt.com',
      visible: true,
      handle: 'marassibrickegypt.com',
    },
  };
}

export function parseSocialAndQrConfig(
  config?: Partial<DbSiteConfig> | null
): SocialAndQrConfig {
  const defaults = createDefaultChannels(config);
  let raw: Record<string, unknown> = {};
  if (config?.socialLinksJson) {
    try {
      const parsed = JSON.parse(config.socialLinksJson);
      if (parsed && typeof parsed === 'object') {
        raw = parsed as Record<string, unknown>;
      }
    } catch {
      raw = {};
    }
  }

  const rawChannels =
    raw.channels && typeof raw.channels === 'object'
      ? (raw.channels as Record<string, Partial<ChannelConfig>>)
      : {};

  const mergedChannels = { ...defaults };

  for (const meta of CHANNEL_META_LIST) {
    const id = meta.id;
    const savedCh = rawChannels[id];
    const base = mergedChannels[id];

    let legacyUrl = base.url;
    if (id === 'facebook' && typeof raw.facebook === 'string') {
      legacyUrl = raw.facebook;
    } else if (id === 'instagram' && typeof raw.instagram === 'string') {
      legacyUrl = raw.instagram;
    } else if (id === 'linkedin' && typeof raw.linkedin === 'string') {
      legacyUrl = raw.linkedin;
    } else if (id === 'secondaryPhone' && typeof raw.secondaryPhone === 'string') {
      legacyUrl = raw.secondaryPhone;
    } else if (id === 'secondaryWhatsapp' && typeof raw.secondaryWhatsapp === 'string') {
      legacyUrl = raw.secondaryWhatsapp;
    } else if (id === 'whatsapp' && typeof config?.whatsappNumber === 'string' && config.whatsappNumber) {
      legacyUrl = config.whatsappNumber;
    } else if (id === 'phone' && typeof config?.phoneDisplay === 'string' && config.phoneDisplay) {
      legacyUrl = config.phoneDisplay;
    } else if (id === 'email' && typeof config?.email === 'string' && config.email) {
      legacyUrl = config.email;
    }

    const resolvedUrl =
      typeof savedCh?.url === 'string'
        ? savedCh.url || (id === 'phone' || id === 'whatsapp' || id === 'email' || id === 'maps' ? legacyUrl : '')
        : legacyUrl;

    const hasSavedChannelEntry = Boolean(savedCh);
    const defaultVisibleForLegacy = hasSavedChannelEntry
      ? Boolean(savedCh?.visible)
      : id === 'linkedin'
        ? Boolean(legacyUrl && legacyUrl.trim())
        : meta.defaultVisible;

    mergedChannels[id] = {
      id,
      url: resolvedUrl,
      visible:
        typeof savedCh?.visible === 'boolean'
          ? savedCh.visible
          : defaultVisibleForLegacy,
      handle:
        typeof savedCh?.handle === 'string' && savedCh.handle.trim()
          ? savedCh.handle
          : base.handle,
    };
  }

  const rawQr =
    raw.qr && typeof raw.qr === 'object'
      ? (raw.qr as Partial<QrSettings>)
      : {};

  const qr: QrSettings = {
    enabled: typeof rawQr.enabled === 'boolean' ? rawQr.enabled : DEFAULT_QR_SETTINGS.enabled,
    showAboutQr:
      typeof rawQr.showAboutQr === 'boolean'
        ? rawQr.showAboutQr
        : DEFAULT_QR_SETTINGS.showAboutQr,
    showSocialQrs: false,
    customAboutUrl:
      typeof rawQr.customAboutUrl === 'string' ? rawQr.customAboutUrl : '',
    aboutLabelAr:
      typeof rawQr.aboutLabelAr === 'string' && rawQr.aboutLabelAr.trim()
        ? rawQr.aboutLabelAr
        : DEFAULT_QR_SETTINGS.aboutLabelAr,
    aboutLabelEn:
      typeof rawQr.aboutLabelEn === 'string' && rawQr.aboutLabelEn.trim()
        ? rawQr.aboutLabelEn
        : DEFAULT_QR_SETTINGS.aboutLabelEn,
    sectionTitleAr:
      typeof rawQr.sectionTitleAr === 'string' && rawQr.sectionTitleAr.trim()
        ? rawQr.sectionTitleAr
        : DEFAULT_QR_SETTINGS.sectionTitleAr,
    sectionTitleEn:
      typeof rawQr.sectionTitleEn === 'string' && rawQr.sectionTitleEn.trim()
        ? rawQr.sectionTitleEn
        : DEFAULT_QR_SETTINGS.sectionTitleEn,
    sectionSubtitleAr:
      typeof rawQr.sectionSubtitleAr === 'string' && rawQr.sectionSubtitleAr.trim()
        ? rawQr.sectionSubtitleAr
        : DEFAULT_QR_SETTINGS.sectionSubtitleAr,
    sectionSubtitleEn:
      typeof rawQr.sectionSubtitleEn === 'string' && rawQr.sectionSubtitleEn.trim()
        ? rawQr.sectionSubtitleEn
        : DEFAULT_QR_SETTINGS.sectionSubtitleEn,
    foregroundColor:
      typeof rawQr.foregroundColor === 'string' &&
      /^#[0-9a-f]{3,8}$/i.test(rawQr.foregroundColor.trim())
        ? rawQr.foregroundColor.trim()
        : DEFAULT_QR_SETTINGS.foregroundColor,
  };

  const customChannels: CustomSocialChannel[] = Array.isArray(raw.customChannels)
    ? raw.customChannels
        .filter((item): item is CustomSocialChannel => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id ? item.id : `custom-${idx}`,
          nameAr: typeof item.nameAr === 'string' ? item.nameAr : '',
          nameEn: typeof item.nameEn === 'string' ? item.nameEn : '',
          url: typeof item.url === 'string' ? item.url : '',
          handle: typeof item.handle === 'string' ? item.handle : '',
          visible: typeof item.visible === 'boolean' ? item.visible : true,
        }))
    : [];

  const clientLogosBanner = parseClientLogosFromRaw(raw.clientLogosBanner);

  return {
    facebook: mergedChannels.facebook.url,
    instagram: mergedChannels.instagram.url,
    linkedin: mergedChannels.linkedin.url,
    secondaryPhone: mergedChannels.secondaryPhone.url,
    secondaryWhatsapp: mergedChannels.secondaryWhatsapp.url,
    channels: mergedChannels,
    customChannels,
    qr,
    clientLogosBanner,
  };
}

export function serializeSocialAndQrConfig(state: SocialAndQrConfig): string {
  const payload: SocialAndQrConfig = {
    facebook: state.channels.facebook.url,
    instagram: state.channels.instagram.url,
    linkedin: state.channels.linkedin.url,
    secondaryPhone: state.channels.secondaryPhone.url,
    secondaryWhatsapp: state.channels.secondaryWhatsapp.url,
    channels: state.channels,
    customChannels: state.customChannels,
    qr: {
      ...state.qr,
      showSocialQrs: false,
    },
    ...(state.clientLogosBanner ? { clientLogosBanner: state.clientLogosBanner } : {}),
  };
  return JSON.stringify(payload);
}

export function stripBidiControlChars(value: string): string {
  return value.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}

export function normalizeExternalUrl(rawUrl: string): string {
  const trimmed = stripBidiControlChars(rawUrl).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function resolveChannelHref(
  id: CommunicationChannelId,
  rawValue: string,
  language: Language = 'ar',
  withWhatsappMessage = false
): string {
  const val = stripBidiControlChars(rawValue).trim();
  if (!val) return '';

  if (id === 'whatsapp' || id === 'secondaryWhatsapp') {
    if (/^https?:\/\//i.test(val)) return val;
    const digits = val.replace(/[^\d]/g, '');
    if (!digits) return '';
    if (!withWhatsappMessage) return `https://wa.me/${digits}`;
    const msg = encodeURIComponent(
      language === 'ar'
        ? 'مرحباً، أود الاستفسار عن منتجات شركة مراسي للطوب الإسمنتي'
        : 'Hello, I would like to inquire about Marassi Cement Brick products'
    );
    return `https://wa.me/${digits}?text=${msg}`;
  }

  if (id === 'phone' || id === 'secondaryPhone') {
    const cleanTel = val.replace(/[^\d+]/g, '');
    return cleanTel ? `tel:${cleanTel}` : '';
  }

  if (id === 'email') {
    return val.startsWith('mailto:') ? val : `mailto:${val}`;
  }

  return normalizeExternalUrl(val);
}

export function getAboutPageUrl(qr: QrSettings): string {
  const custom = stripBidiControlChars(qr.customAboutUrl || '').trim();
  if (custom) {
    const normalized = normalizeExternalUrl(custom);
    if (normalized.startsWith('/') && typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}${normalized}`;
    }
    return normalized;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/about`;
  }
  return 'https://marassibrickegypt.com/about';
}
