import {
  CONTACT_DETAILS,
  HERO_IMAGE,
  PRODUCTS,
  PROJECTS,
  QUALITY_STANDARDS,
} from '../data/marassiData';
import type {
  DbProduct,
  DbSiteConfig,
  DbSiteSection,
  ProductCategory,
  ProductItem,
  ProjectItem,
  PublicSiteDataPayload,
  QualityStandard,
} from '../types/marassi';

import {
  OFFICIAL_CATALOG_PRODUCTS,
  parseTechnicalSpecs,
} from '../data/officialCatalog2026';

const OFFICIAL_CATALOG_BY_SLUG = new Map(
  OFFICIAL_CATALOG_PRODUCTS.map((item) => [item.slug, item])
);

function mapCategory(rawCategory: string): ProductCategory {
  const lower = rawCategory.toLowerCase();
  if (lower.includes('hollow') || lower.includes('block')) return 'block';
  if (lower.includes('interlock')) return 'interlock';
  if (lower.includes('curb')) return 'curbstone';
  return 'brick';
}

export function mapDbProductToProductItem(p: DbProduct): ProductItem {
  const unitType =
    p.unitType === 'per_sqm' || p.unitType === 'per_piece'
      ? p.unitType
      : 'per_1000';
  const catalogMatch = OFFICIAL_CATALOG_BY_SLUG.get(p.slug);
  const parsedSpecs = parseTechnicalSpecs(p.technicalSpecs);
  const catalogNumPair = parsedSpecs.pairs.find((item) => item.key === 'catalog no');

  return {
    id: p.slug,
    dbId: p.id,
    category: mapCategory(p.category),
    rawCategory: p.category,
    catalogNumber: catalogNumPair?.value || catalogMatch?.catalogNumber,
    name: { ar: p.nameAr || p.name, en: p.name },
    shortName: {
      ar: catalogMatch?.shortNameAr || p.nameAr || p.name,
      en: catalogMatch?.shortName || p.name,
    },
    dimensionsCm: catalogMatch?.dimensionsCm || p.dimensionsMm.replace(/\s*mm$/i, ' mm'),
    priceLabel: { ar: '', en: '' },
    unitPriceEgp: 0,
    pricePerThousand: 0,
    priceUnit: unitType,
    unitsPerSqm: p.piecesPerSqm,
    unitsPerPallet:
      catalogMatch?.unitsPerPallet ??
      (unitType === 'per_piece' ? 32 : p.piecesPerSqm < 20 ? 120 : 1000),
    weightKg: p.weightKg,
    strengthMpa: p.compressiveStrengthMpa,
    image: p.imageUrl || '/images/catalog/solid-brick-12.jpg',
    description: { ar: p.descriptionAr || p.description, en: p.description },
    applications: { ar: p.applicationsAr || p.applications, en: p.applications },
    technicalSpecs: p.technicalSpecs,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    stockStatus: p.stockStatus,
    isFeatured: p.isFeatured,
    isPublished: p.isPublished,
  };
}

function stripPriceCopy(val: string, fallback: string): string {
  if (!val) return fallback;
  if (/(\bEGP\b|ج\.م|2,150|سعر|تسعير)/i.test(val)) return fallback;
  return val;
}

export function extractMappedSiteData(payload: PublicSiteDataPayload | null): {
  sectionsBySlide: Record<string, DbSiteSection>;
  products: ProductItem[];
  projects: ProjectItem[];
  licenses: QualityStandard[];
  config: DbSiteConfig | null;
  heroImage: string;
} {
  const sectionsBySlide: Record<string, DbSiteSection> = {};
  for (const s of payload?.sections ?? []) {
    if (s.slideNumber === '01') {
      sectionsBySlide[s.slideNumber] = {
        ...s,
        eyebrowText: stripPriceCopy(s.eyebrowText, 'Your Trusted Building Partner'),
        eyebrowTextAr: stripPriceCopy(s.eyebrowTextAr, 'شريكك الموثوق في البناء'),
      };
    } else if (s.slideNumber === '03') {
      sectionsBySlide[s.slideNumber] = {
        ...s,
        subheadline: stripPriceCopy(
          s.subheadline,
          'Select a main product line to explore dimensions, strength ratings, and specifications'
        ),
        subheadlineAr: stripPriceCopy(
          s.subheadlineAr,
          'اختر خط الإنتاج لاستعراض المقاسات والإجهاد والمواصفات الهندسية الكاملة'
        ),
      };
    } else {
      sectionsBySlide[s.slideNumber] = s;
    }
  }

  const products: ProductItem[] =
    payload && payload.products.length > 0
      ? payload.products.map(mapDbProductToProductItem)
      : PRODUCTS;

  const projects: ProjectItem[] =
    payload && payload.projects.length > 0
      ? payload.projects.map((pr) => {
          let galleryImages: string[] = [];
          try {
            const parsed = JSON.parse(pr.galleryImages || '[]');
            if (Array.isArray(parsed)) {
              galleryImages = parsed.filter((x) => typeof x === 'string');
            }
          } catch {
            galleryImages = [];
          }
          return {
            id: String(pr.id),
            dbId: pr.id,
            title: { ar: pr.titleAr || pr.title, en: pr.title },
            clientName: pr.clientName,
            location: { ar: pr.locationAr || pr.location, en: pr.location },
            year: pr.completionDate,
            areaSqm: pr.areaSqm,
            metricValue: pr.areaSqm > 0 ? pr.areaSqm.toLocaleString() : pr.bricksSupplied,
            metricUnit: { ar: pr.bricksSupplied, en: pr.bricksSupplied },
            productUsed: { ar: pr.clientName, en: pr.clientName },
            summary: { ar: pr.descriptionAr || pr.description, en: pr.description },
            image: pr.coverImageUrl || '/images/interlock-pavers.jpg',
            galleryImages,
            isPublished: pr.isPublished,
          };
        })
      : PROJECTS;

  const licenses: QualityStandard[] =
    payload && payload.licenses.length > 0
      ? payload.licenses.map((lic) => ({
          id: String(lic.id),
          dbId: lic.id,
          code: lic.certificateNumber,
          title: { ar: lic.titleAr || lic.title, en: lic.title },
          metric: lic.metricBadge || lic.issuingAuthority,
          description: {
            ar: lic.descriptionAr || lic.description,
            en: lic.description || lic.issuingAuthority,
          },
          issuingAuthority: lic.issuingAuthority,
          issueDate: lic.issueDate,
          expiryDate: lic.expiryDate,
        }))
      : QUALITY_STANDARDS;

  const heroSlide = sectionsBySlide['01'];
  const heroImage = heroSlide?.mediaUrl || HERO_IMAGE;

  const rawConfig = payload?.config ?? {
    id: 0,
    key: 'main',
    phoneDisplay: CONTACT_DETAILS.phoneDisplay,
    whatsappNumber: CONTACT_DETAILS.whatsappNumber,
    email: CONTACT_DETAILS.email,
    addressEn: CONTACT_DETAILS.address.en,
    addressAr: CONTACT_DETAILS.address.ar,
    yearsExperience: '+10',
    projectsCount: '+99',
    clientsCount: '+99',
    dailyCapacity: '3',
    whyChooseUsEn:
      'Our Vision: To be the leading reference in cement building materials manufacturing in the region|Our Mission: Providing high-quality cement products at competitive prices with excellent service|Our Values: Quality, reliability, commitment, and genuine partnership with our clients',
    whyChooseUsAr:
      'رؤيتنا: أن نكون المرجع الأول في صناعة مواد البناء الإسمنتية في المنطقة|رسالتنا: تقديم منتجات إسمنتية عالية الجودة بأسعار تنافسية مع خدمة متميزة|قيمنا: الجودة، الموثوقية، الالتزام، والشراكة الحقيقية مع عملائنا',
    socialLinksJson: JSON.stringify({
      facebook: CONTACT_DETAILS.facebookUrl,
      instagram: CONTACT_DETAILS.instagramUrl,
      secondaryPhone: CONTACT_DETAILS.secondaryPhoneDisplay,
    }),
    footerTextEn:
      '© Marassi Cement Brick Co. Brick by Brick… Building Trust. All rights reserved.',
    footerTextAr:
      '© شركة مراسي للطوب الإسمنتي. طوبة فوق طوبة… بنبني الثقة. جميع الحقوق محفوظة.',
    logoUrl: '/images/brand-logo.webp',
    defaultLanguage: 'ar',
    defaultSeoTitle: '',
    defaultSeoDescription: '',
    updatedAt: '',
  };

  const normalizedLogo =
    !rawConfig.logoUrl || rawConfig.logoUrl.includes('579221155_822958743939159')
      ? '/images/brand-logo.webp'
      : rawConfig.logoUrl;

  return {
    sectionsBySlide,
    products,
    projects,
    licenses,
    config: {
      ...rawConfig,
      logoUrl: normalizedLogo,
    },
    heroImage,
  };
}
