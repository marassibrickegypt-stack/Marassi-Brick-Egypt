import type {
  ClientBannerSpeed,
  ClientLogoItem,
  ClientLogosBannerConfig,
  ClientLogoToneHint,
  DbSiteConfig,
} from '../types/marassi.ts';

export const DEFAULT_CLIENT_LOGOS: ClientLogoItem[] = [
  { id: 'horizon-egypt', nameEn: 'Horizon Egypt', nameAr: 'هورايزون إيجيبت', imageUrl: '/images/clients/horizon-egypt.png', visible: true, order: 1, toneHint: 'adaptive-dark' },
  { id: 'palm-hills', nameEn: 'Palm Hills Developments', nameAr: 'بالم هيلز للتطوير العقاري', imageUrl: '/images/clients/palm-hills.png', visible: true, order: 2, toneHint: 'adaptive-dark' },
  { id: 'hassan-allam', nameEn: 'Hassan Allam Construction', nameAr: 'حسن علام للإنشاءات', imageUrl: '/images/clients/hassan-allam.png', visible: true, order: 3, toneHint: 'adaptive-dark' },
  { id: 'orascom', nameEn: 'Orascom Construction', nameAr: 'أوراسكوم للإنشاءات', imageUrl: '/images/clients/orascom.png', visible: true, order: 4, toneHint: 'original' },
  { id: 'tmg', nameEn: 'Talaat Moustafa Group (TMG)', nameAr: 'مجموعة طلعت مصطفى', imageUrl: '/images/clients/tmg.png', visible: true, order: 5, toneHint: 'original' },
  { id: 'alkarma', nameEn: 'AlKarma Developments', nameAr: 'الكرمة للتطوير العقاري', imageUrl: '/images/clients/alkarma.png', visible: true, order: 6, toneHint: 'adaptive-dark' },
  { id: 'cnbm-sinoma', nameEn: 'CNBM Sinoma Engineering', nameAr: 'سينوما سي بي إم للهندسة', imageUrl: '/images/clients/cnbm-sinoma.png', visible: true, order: 7, toneHint: 'adaptive-dark' },
  { id: 'dorra-group', nameEn: 'Dorra Group', nameAr: 'مجموعة درة', imageUrl: '/images/clients/dorra-group.png', visible: true, order: 8, toneHint: 'adaptive-dark' },
  { id: 'genedy-construction', nameEn: 'Genedy Construction', nameAr: 'جنيدي للإنشاءات', imageUrl: '/images/clients/genedy-construction.png', visible: true, order: 9, toneHint: 'original' },
  { id: 'taj-misr', nameEn: 'Taj Misr Developments', nameAr: 'تاج مصر للتطوير العقاري', imageUrl: '/images/clients/taj-misr.png', visible: true, order: 10, toneHint: 'adaptive-dark' },
  { id: 'redcon', nameEn: 'REDCON Construction', nameAr: 'ريدكون للإنشاءات', imageUrl: '/images/clients/redcon.png', visible: true, order: 11, toneHint: 'adaptive-dark' },
  { id: 'gates', nameEn: 'Gates Developments', nameAr: 'جيتس للتطوير العقاري', imageUrl: '/images/clients/gates.png', visible: true, order: 12, toneHint: 'adaptive-dark' },
  { id: 'pre-group', nameEn: 'PRE Group', nameAr: 'مجموعة PRE العقارية', imageUrl: '/images/clients/pre-group.png', visible: true, order: 13, toneHint: 'dark-box' },
  { id: 'dcud', nameEn: 'Delta Capital Urban Development (DCUD)', nameAr: 'دلتا كابيتال للتنمية العمرانية', imageUrl: '/images/clients/dcud.png', visible: true, order: 14, toneHint: 'dark-box' },
  { id: 'alrabat', nameEn: 'Alrabat Properties', nameAr: 'الرباط العقارية', imageUrl: '/images/clients/alrabat.png', visible: true, order: 15, toneHint: 'dark-box' },
  { id: 'b-con', nameEn: 'B.CON', nameAr: 'بي كون للإنشاءات', imageUrl: '/images/clients/b-con.png', visible: true, order: 16, toneHint: 'adaptive-dark' },
  { id: 'power-builder', nameEn: 'Power Builder Construction', nameAr: 'باور بيلدر للمقاولات', imageUrl: '/images/clients/power-builder.png', visible: true, order: 17, toneHint: 'adaptive-dark' },
  { id: 'elbatal', nameEn: 'ElBatal Developments', nameAr: 'البطل للتطوير العقاري', imageUrl: '/images/clients/elbatal.png', visible: true, order: 18, toneHint: 'adaptive-dark' },
  { id: 'atric', nameEn: 'ATRIC Developments', nameAr: 'أتريك للتطوير العقاري', imageUrl: '/images/clients/atric.png', visible: true, order: 19, toneHint: 'adaptive-dark' },
  { id: 'maadi-engineering', nameEn: 'Maadi Engineering & Construction', nameAr: 'المعادي للهندسة والإنشاءات', imageUrl: '/images/clients/maadi-engineering.png', visible: true, order: 20, toneHint: 'adaptive-dark' },
  { id: 'darko', nameEn: 'Darko Constructions', nameAr: 'داركو للإنشاءات', imageUrl: '/images/clients/darko.png', visible: true, order: 21, toneHint: 'adaptive-dark' },
  { id: 'marakez', nameEn: 'MARAKEZ', nameAr: 'مراكز للتطوير العقاري', imageUrl: '/images/clients/marakez.png', visible: true, order: 22, toneHint: 'adaptive-dark' },
  { id: 'almada', nameEn: 'Almada Construction', nameAr: 'مجموعة المدى للإنشاءات', imageUrl: '/images/clients/almada.png', visible: true, order: 23, toneHint: 'adaptive-dark' },
  { id: 'hesham-darwish', nameEn: 'Hesham Darwish Construction', nameAr: 'هشام درويش للمقاولات', imageUrl: '/images/clients/hesham-darwish.png', visible: true, order: 24, toneHint: 'adaptive-dark' },
  { id: 'upwyde', nameEn: 'Upwyde Developments', nameAr: 'أب وايد للتطوير العقاري', imageUrl: '/images/clients/upwyde.png', visible: true, order: 25, toneHint: 'adaptive-dark' },
  { id: 'mig', nameEn: 'MIG Engineering & Contracting', nameAr: 'مجموعة مايفيا الهندسية MIG', imageUrl: '/images/clients/mig.png', visible: true, order: 26, toneHint: 'adaptive-dark' },
  { id: 'mecca-contracting', nameEn: 'Mecca General Contracting', nameAr: 'مكة للمقاولات والتجارة', imageUrl: '/images/clients/mecca-contracting.png', visible: true, order: 27, toneHint: 'adaptive-dark' },
  { id: 'zidak', nameEn: 'ZIDAK', nameAr: 'زيداك للإنشاءات', imageUrl: '/images/clients/zidak.png', visible: true, order: 28, toneHint: 'adaptive-dark' },
  { id: 'archnova', nameEn: 'ARCH NOVA', nameAr: 'آرك نوفا', imageUrl: '/images/clients/archnova.png', visible: true, order: 29, toneHint: 'adaptive-dark' },
  { id: 'rc-group', nameEn: 'RC Group', nameAr: 'مجموعة RC', imageUrl: '/images/clients/rc-group.png', visible: true, order: 30, toneHint: 'original' },
  { id: 'value-developments', nameEn: 'Value Developments', nameAr: 'فاليو للتطوير العقاري', imageUrl: '/images/clients/value-developments.png', visible: true, order: 31, toneHint: 'adaptive-dark' },
];

export const DEFAULT_CLIENT_LOGOS_BANNER: ClientLogosBannerConfig = {
  enabled: true,
  titleAr: 'شركاء النجاح وعملاؤنا',
  titleEn: 'Trusted Clients & Developers',
  subtitleAr: 'نعتز بثقة كبرى شركات التطوير العقاري والمقاولات في مشروعاتها الكبرى بمصر',
  subtitleEn: 'Trusted by Egypt’s leading real estate developers and general contractors',
  speed: 'medium',
  logos: DEFAULT_CLIENT_LOGOS,
};

function normalizeToneHint(val: unknown): ClientLogoToneHint {
  if (val === 'dark-box' || val === 'original' || val === 'adaptive-dark') {
    return val;
  }
  return 'adaptive-dark';
}

function normalizeSpeed(val: unknown): ClientBannerSpeed {
  if (val === 'slow' || val === 'fast' || val === 'medium') {
    return val;
  }
  return 'medium';
}

export function parseClientLogosFromRaw(
  rawSection: unknown
): ClientLogosBannerConfig {
  if (!rawSection || typeof rawSection !== 'object') {
    return {
      ...DEFAULT_CLIENT_LOGOS_BANNER,
      logos: DEFAULT_CLIENT_LOGOS.map((item) => ({ ...item })),
    };
  }

  const obj = rawSection as Record<string, unknown>;
  const hasLogosArray = Array.isArray(obj.logos);

  const normalizedLogos: ClientLogoItem[] = hasLogosArray
    ? (obj.logos as unknown[])
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : `client-logo-${idx + 1}`,
          nameAr: typeof item.nameAr === 'string' ? item.nameAr : '',
          nameEn: typeof item.nameEn === 'string' ? item.nameEn : '',
          imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '',
          websiteUrl:
            typeof item.websiteUrl === 'string' && item.websiteUrl.trim()
              ? item.websiteUrl.trim()
              : '',
          visible: typeof item.visible === 'boolean' ? item.visible : true,
          order:
            typeof item.order === 'number' && Number.isFinite(item.order)
              ? item.order
              : idx + 1,
          toneHint: normalizeToneHint(item.toneHint),
        }))
        .filter((item) => item.imageUrl !== '')
        .sort((a, b) => a.order - b.order)
        .map((item, idx) => ({ ...item, order: idx + 1 }))
    : DEFAULT_CLIENT_LOGOS.map((item) => ({ ...item }));

  return {
    enabled:
      typeof obj.enabled === 'boolean'
        ? obj.enabled
        : DEFAULT_CLIENT_LOGOS_BANNER.enabled,
    titleAr:
      typeof obj.titleAr === 'string' && obj.titleAr.trim()
        ? obj.titleAr.trim()
        : DEFAULT_CLIENT_LOGOS_BANNER.titleAr,
    titleEn:
      typeof obj.titleEn === 'string' && obj.titleEn.trim()
        ? obj.titleEn.trim()
        : DEFAULT_CLIENT_LOGOS_BANNER.titleEn,
    subtitleAr:
      typeof obj.subtitleAr === 'string' && obj.subtitleAr.trim()
        ? obj.subtitleAr.trim()
        : DEFAULT_CLIENT_LOGOS_BANNER.subtitleAr,
    subtitleEn:
      typeof obj.subtitleEn === 'string' && obj.subtitleEn.trim()
        ? obj.subtitleEn.trim()
        : DEFAULT_CLIENT_LOGOS_BANNER.subtitleEn,
    speed: normalizeSpeed(obj.speed),
    logos: normalizedLogos,
  };
}

export function parseClientLogosBannerConfig(
  config?: Partial<DbSiteConfig> | null
): ClientLogosBannerConfig {
  if (!config?.socialLinksJson) {
    return parseClientLogosFromRaw(undefined);
  }
  try {
    const parsed = JSON.parse(config.socialLinksJson);
    if (parsed && typeof parsed === 'object') {
      return parseClientLogosFromRaw(
        (parsed as Record<string, unknown>).clientLogosBanner
      );
    }
  } catch {
    // Fallback gracefully to default 31 logos
  }
  return parseClientLogosFromRaw(undefined);
}
