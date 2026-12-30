import type { Request } from 'express';
import { resolveProductSlug } from '../data/officialCatalog2026.ts';
import {
  extractOnPagePayloadFromRow,
  parseBreadcrumbs,
  parseH2List,
  parseHreflangList,
  parseInternalLinks,
  toProjectSlug,
} from './seoIntelligence.ts';
import type {
  DbSeoSetting,
  SeoBreadcrumbItem,
  SeoHreflangItem,
  SeoInternalLink,
  SeoOnPagePayload,
  TagVerificationReport,
  TrackingMode,
} from '../types/marassi.ts';

export interface ResolvedSeoMeta {
  routePath: string;
  entityType: 'page' | 'product' | 'project' | 'article';
  title: string;
  description: string;
  keywordsContent: string;
  canonicalUrl: string;
  ogType: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  ogImageAlt: string;
  ogUrl: string;
  ogLocale: string;
  twitterCard: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImageUrl: string;
  robotsContent: string;
  ga4MeasurementId: string;
  gtmContainerId: string;
  trackingMode: TrackingMode;
  schemaJsonLd: string;
  hreflangTags: SeoHreflangItem[];
  breadcrumbs: SeoBreadcrumbItem[];
  h1Heading: string;
  h2Headings: string[];
  internalLinks: SeoInternalLink[];
  directoryLinks?: SeoInternalLink[];
  isPreviewDraft?: boolean;
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getBaseOrigin(req: Request, rootCanonical?: string): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  if (rootCanonical && /^https?:\/\//i.test(rootCanonical)) {
    try {
      const parsed = new URL(rootCanonical);
      return `${parsed.protocol}//${parsed.host}`;
    } catch {
      // fall through
    }
  }
  const host = req.get('host');
  if (host) {
    return `${req.protocol}://${host}`;
  }
  return 'https://marassibrickegypt.com';
}

export function toAbsoluteAssetUrl(urlOrPath: string, origin: string): string {
  const clean = (urlOrPath || '').trim();
  if (!clean) return `${origin}/images/hero-brick-factory.jpg`;
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${origin}${clean.startsWith('/') ? '' : '/'}${clean}`;
}

export function isValidGa4Id(id: string): boolean {
  return /^G-[A-Z0-9]{4,20}$/i.test(id.trim());
}

export function isValidGtmId(id: string): boolean {
  return /^GTM-[A-Z0-9]{4,20}$/i.test(id.trim());
}

function buildFallbackHreflang(canonicalUrl: string): SeoHreflangItem[] {
  const clean = (canonicalUrl || '').trim();
  if (!clean) return [];
  return [
    { lang: 'ar-EG', url: clean },
    { lang: 'en', url: clean },
    { lang: 'x-default', url: clean },
  ];
}

function combineKeywords(focus?: string, secondary?: string): string {
  return [focus || '', secondary || '']
    .join(',')
    .split(/[,،]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
}

function mergeSchemaWithBreadcrumbs(
  baseSchemaRaw: string,
  breadcrumbs: SeoBreadcrumbItem[],
  origin: string
): string {
  const trimmedBase = (baseSchemaRaw || '').trim();
  if (breadcrumbs.length === 0) return trimmedBase;

  const breadcrumbSchema = {
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map((b, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: b.name,
      item: toAbsoluteAssetUrl(b.url, origin),
    })),
  };

  if (!trimmedBase) {
    return JSON.stringify(
      {
        '@context': 'https://schema.org',
        ...breadcrumbSchema,
      },
      null,
      2
    );
  }

  try {
    const parsed = JSON.parse(trimmedBase) as Record<string, unknown>;
    if (Array.isArray(parsed['@graph'])) {
      const hasBc = parsed['@graph'].some(
        (node) =>
          node &&
          typeof node === 'object' &&
          (node as Record<string, unknown>)['@type'] === 'BreadcrumbList'
      );
      if (hasBc) return trimmedBase;
      return JSON.stringify(
        {
          ...parsed,
          '@graph': [...parsed['@graph'], breadcrumbSchema],
        },
        null,
        2
      );
    }
    if (parsed['@type'] === 'BreadcrumbList') {
      return trimmedBase;
    }
    const baseWithoutContext = { ...parsed };
    delete baseWithoutContext['@context'];
    return JSON.stringify(
      {
        '@context': parsed['@context'] || 'https://schema.org',
        '@graph': [baseWithoutContext, breadcrumbSchema],
      },
      null,
      2
    );
  } catch {
    return trimmedBase;
  }
}

function applyDraftOverlayIfRequested(
  row: DbSeoSetting,
  useDraftOverlay?: boolean
): SeoOnPagePayload {
  const base = extractOnPagePayloadFromRow(row);
  if (!useDraftOverlay || !row.draftPayloadJson) return base;
  try {
    const parsed = JSON.parse(row.draftPayloadJson) as Partial<SeoOnPagePayload>;
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

function buildDirectoryLinks(siteData: {
  seo: DbSeoSetting[];
  products: Array<{ slug: string; name: string; nameAr: string }>;
  projects?: Array<{ id: number; title: string; titleAr: string }>;
}): SeoInternalLink[] {
  const links: SeoInternalLink[] = [
    { anchor: 'الرئيسية — شركة مراسي', url: '/' },
    { anchor: 'من نحن والتواصل', url: '/about' },
  ];
  const seen = new Set(['/', '/about']);

  for (const p of siteData.products.slice(0, 20)) {
    const url = `/products/${encodeURIComponent(p.slug)}`;
    if (!seen.has(url)) {
      seen.add(url);
      links.push({ anchor: p.nameAr || p.name, url });
    }
  }
  for (const pr of (siteData.projects || []).slice(0, 15)) {
    const url = `/projects/${encodeURIComponent(toProjectSlug(pr))}`;
    if (!seen.has(url)) {
      seen.add(url);
      links.push({ anchor: pr.titleAr || pr.title, url });
    }
  }
  for (const s of siteData.seo) {
    if (s.noindex || (s.status === 'draft' && !s.publishedAt)) continue;
    const clean = (s.routePath || '/').trim();
    if (!clean || clean.includes('#') || clean.startsWith('/admin') || clean.startsWith('/api')) {
      continue;
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      links.push({ anchor: s.metaTitle || clean, url: clean });
    }
  }
  return links;
}

export function isKnownPublicRoute(
  reqPath: string,
  siteData: {
    seo: DbSeoSetting[];
    products: Array<{ slug: string }>;
    projects?: Array<{ id: number; title: string; titleAr: string }>;
  }
): boolean {
  const clean = (reqPath || '/').replace(/\/+$/, '') || '/';
  if (
    clean === '/' ||
    clean === '/about' ||
    clean === '/links' ||
    clean === '/connect' ||
    clean.startsWith('/admin')
  ) {
    return true;
  }
  // If DB isn't seeded/connected at all, avoid false 404s on SPA showcase routes
  if (siteData.seo.length === 0 && siteData.products.length === 0) {
    return true;
  }
  if (clean.startsWith('/products/')) {
    const rawSlug = decodeURIComponent(clean.slice('/products/'.length));
    const slug = resolveProductSlug(rawSlug);
    return (
      siteData.products.some((p) => p.slug === slug || p.slug === rawSlug) ||
      siteData.seo.some((s) => s.routePath === `/products/${slug}` || s.routePath === clean)
    );
  }
  if (clean.startsWith('/projects/')) {
    const slug = decodeURIComponent(clean.slice('/projects/'.length));
    return (
      (siteData.projects || []).some((pr) => toProjectSlug(pr) === slug) ||
      siteData.seo.some((s) => s.routePath === `/projects/${slug}` || s.routePath === clean)
    );
  }
  return siteData.seo.some((s) => s.routePath === clean);
}

export function resolveSeoForRequest(
  req: Request,
  siteData: {
    seo: DbSeoSetting[];
    products: Array<{
      slug: string;
      name: string;
      nameAr: string;
      category: string;
      dimensionsMm: string;
      compressiveStrengthMpa: number;
      weightKg: number;
      imageUrl: string;
      description: string;
      descriptionAr: string;
      seoTitle: string;
      seoDescription: string;
      stockStatus: string;
    }>;
    projects?: Array<{
      id: number;
      title: string;
      titleAr: string;
      location: string;
      locationAr: string;
      coverImageUrl: string;
      description: string;
      descriptionAr: string;
      completionDate: string;
    }>;
    config: {
      defaultLanguage?: string;
      defaultSeoTitle?: string;
      defaultSeoDescription?: string;
      email?: string;
      phoneDisplay?: string;
    } | null;
  },
  options?: {
    overrideRoutePath?: string;
    useDraftOverlay?: boolean;
    trackingConfig?: {
      ga4MeasurementId?: string;
      gtmContainerId?: string;
      trackingMode?: TrackingMode;
    };
  }
): ResolvedSeoMeta {
  const rawPath =
    (options?.overrideRoutePath || req.path || '/').replace(/\/+$/, '') || '/';
  const rootSeo = siteData.seo.find((s) => s.routePath === '/') ?? siteData.seo[0];
  const origin = getBaseOrigin(req, rootSeo?.canonicalUrl);
  const rawGa4 = (
    options?.trackingConfig?.ga4MeasurementId ||
    rootSeo?.ga4MeasurementId ||
    'G-L7QY655X25'
  ).trim();
  const ga4MeasurementId = isValidGa4Id(rawGa4) ? rawGa4.toUpperCase() : 'G-L7QY655X25';
  const rawGtm = (options?.trackingConfig?.gtmContainerId || '').trim();
  const gtmContainerId = isValidGtmId(rawGtm) ? rawGtm.toUpperCase() : '';
  let trackingMode: TrackingMode = options?.trackingConfig?.trackingMode || 'ga4_only';
  if (!gtmContainerId && trackingMode === 'gtm_only') {
    trackingMode = 'ga4_only';
  }
  const ogLocale = siteData.config?.defaultLanguage === 'en' ? 'en_US' : 'ar_EG';
  const directoryLinks = buildDirectoryLinks(siteData);

  // /admin routes must always be noindex
  if (rawPath.startsWith('/admin')) {
    return {
      routePath: rawPath,
      entityType: 'page',
      title: 'Marassi Brick | Admin Command Center',
      description: 'Protected executive management portal for Marassi Brick Egypt.',
      keywordsContent: '',
      canonicalUrl: `${origin}/admin`,
      ogType: 'website',
      ogTitle: 'Marassi Brick | Admin Command Center',
      ogDescription: 'Protected executive management portal for Marassi Brick Egypt.',
      ogImageUrl: `${origin}/images/hero-brick-factory.jpg`,
      ogImageAlt: 'Marassi Brick Factory',
      ogUrl: `${origin}/admin`,
      ogLocale: 'en_US',
      twitterCard: 'summary_large_image',
      twitterTitle: 'Marassi Brick | Admin Command Center',
      twitterDescription: 'Protected executive management portal for Marassi Brick Egypt.',
      twitterImageUrl: `${origin}/images/hero-brick-factory.jpg`,
      robotsContent: 'noindex, nofollow',
      ga4MeasurementId,
      gtmContainerId,
      trackingMode,
      schemaJsonLd: '',
      hreflangTags: [],
      breadcrumbs: [],
      h1Heading: '',
      h2Headings: [],
      internalLinks: [],
    };
  }

  // /about, /links, /connect -> canonicalized to /about
  if (rawPath === '/about' || rawPath === '/links' || rawPath === '/connect') {
    const aboutRow = siteData.seo.find((s) => s.routePath === '/about');
    const eff = aboutRow ? applyDraftOverlayIfRequested(aboutRow, options?.useDraftOverlay) : null;
    const title =
      eff?.metaTitle?.trim() ||
      'من نحن وروابط التواصل والموقع | شركة مراسي للطوب الإسمنتي الآلي';
    const description =
      eff?.metaDescription?.trim() ||
      'تعرف على شركة مراسي للطوب الإسمنتي الآلي بالمنطقة الصناعية بمدينة الصف، وتواصل مباشرة عبر الواتساب والهاتف وخرائط جوجل.';
    const canonicalUrl = eff?.canonicalUrl?.trim() || `${origin}/about`;
    const ogImageUrl = toAbsoluteAssetUrl(
      eff?.ogImageUrl || '/images/about-curing-plant.jpg',
      origin
    );
    const twitterImageUrl = toAbsoluteAssetUrl(
      eff?.twitterImageUrl || eff?.ogImageUrl || '/images/about-curing-plant.jpg',
      origin
    );
    const breadcrumbs = parseBreadcrumbs(eff?.breadcrumbsJson);
    const effectiveBreadcrumbs =
      breadcrumbs.length > 0
        ? breadcrumbs
        : [
            { name: 'الرئيسية', url: `${origin}/` },
            { name: 'من نحن والتواصل', url: canonicalUrl },
          ];
    const schemaJsonLd = mergeSchemaWithBreadcrumbs(
      eff?.schemaJsonLd?.trim() || rootSeo?.schemaJsonLd?.trim() || '',
      effectiveBreadcrumbs,
      origin
    );

    return {
      routePath: '/about',
      entityType: 'page',
      title,
      description,
      keywordsContent: combineKeywords(eff?.focusKeywords, eff?.secondaryKeywords),
      canonicalUrl,
      ogType: eff?.ogType || 'website',
      ogTitle: eff?.ogTitle?.trim() || title,
      ogDescription: eff?.ogDescription?.trim() || description,
      ogImageUrl,
      ogImageAlt:
        eff?.imageAltText?.trim() ||
        'مصنع مراسي للطوب الإسمنتي الآلي - المنطقة الصناعية بمدينة الصف',
      ogUrl: canonicalUrl,
      ogLocale,
      twitterCard: eff?.twitterCard || 'summary_large_image',
      twitterTitle: eff?.twitterTitle?.trim() || eff?.ogTitle?.trim() || title,
      twitterDescription:
        eff?.twitterDescription?.trim() || eff?.ogDescription?.trim() || description,
      twitterImageUrl,
      robotsContent: eff?.noindex ? 'noindex, nofollow' : 'index, follow',
      ga4MeasurementId,
      gtmContainerId,
      trackingMode,
      schemaJsonLd,
      hreflangTags: parseHreflangList(eff?.hreflangJson),
      breadcrumbs: effectiveBreadcrumbs,
      h1Heading:
        eff?.h1Heading?.trim() || 'جميع وسائل التواصل، السوشيال ميديا، وموقع المصنع',
      h2Headings: parseH2List(eff?.h2HeadingsJson),
      internalLinks: parseInternalLinks(eff?.internalLinksJson),
      isPreviewDraft: Boolean(options?.useDraftOverlay && aboutRow?.draftPayloadJson),
    };
  }

  // /products/:slug
  if (rawPath.startsWith('/products/')) {
    const rawSlug = decodeURIComponent(rawPath.slice('/products/'.length));
    const slug = resolveProductSlug(rawSlug);
    const product = siteData.products.find((p) => p.slug === slug || p.slug === rawSlug);
    const productRow = siteData.seo.find(
      (s) => s.routePath === `/products/${slug}` || s.routePath === rawPath
    );
    const eff = productRow
      ? applyDraftOverlayIfRequested(productRow, options?.useDraftOverlay)
      : null;

    if (product || eff) {
      const title =
        eff?.metaTitle?.trim() ||
        product?.seoTitle?.trim() ||
        `${product?.nameAr || product?.name || slug} | شركة مراسي للطوب الإسمنتي`;
      const description =
        eff?.metaDescription?.trim() ||
        product?.seoDescription?.trim() ||
        product?.descriptionAr ||
        product?.description ||
        '';
      const canonicalUrl =
        eff?.canonicalUrl?.trim() ||
        `${origin}/products/${encodeURIComponent(product?.slug || slug)}`;
      const ogImageUrl = toAbsoluteAssetUrl(
        eff?.ogImageUrl || product?.imageUrl || '/images/solid-cement-bricks.jpg',
        origin
      );
      const twitterImageUrl = toAbsoluteAssetUrl(
        eff?.twitterImageUrl || eff?.ogImageUrl || product?.imageUrl || '/images/solid-cement-bricks.jpg',
        origin
      );
      const breadcrumbs = parseBreadcrumbs(eff?.breadcrumbsJson);
      const effectiveBreadcrumbs =
        breadcrumbs.length > 0
          ? breadcrumbs
          : [
              { name: 'الرئيسية', url: `${origin}/` },
              { name: product?.nameAr || product?.name || slug, url: canonicalUrl },
            ];

      let baseSchema = eff?.schemaJsonLd?.trim() || '';
      if (!baseSchema && product) {
        baseSchema = JSON.stringify(
          {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: `${product.nameAr} — ${product.name}`,
            description,
            image: ogImageUrl,
            category: product.category,
            sku: product.slug,
            brand: { '@type': 'Brand', name: 'Marassi Brick' },
            additionalProperty: [
              { '@type': 'PropertyValue', name: 'Dimensions', value: product.dimensionsMm },
              {
                '@type': 'PropertyValue',
                name: 'Compressive Strength',
                value: `${product.compressiveStrengthMpa} MPa`,
              },
              { '@type': 'PropertyValue', name: 'Weight', value: `${product.weightKg} kg` },
            ],
            url: canonicalUrl,
          },
          null,
          2
        );
      }
      const schemaJsonLd = mergeSchemaWithBreadcrumbs(
        baseSchema,
        effectiveBreadcrumbs,
        origin
      );

      return {
        routePath: `/products/${product?.slug || slug}`,
        entityType: 'product',
        title,
        description,
        keywordsContent: combineKeywords(eff?.focusKeywords, eff?.secondaryKeywords),
        canonicalUrl,
        ogType: eff?.ogType || 'product',
        ogTitle: eff?.ogTitle?.trim() || title,
        ogDescription: eff?.ogDescription?.trim() || description,
        ogImageUrl,
        ogImageAlt: eff?.imageAltText?.trim() || product?.nameAr || product?.name || title,
        ogUrl: canonicalUrl,
        ogLocale,
        twitterCard: eff?.twitterCard || 'summary_large_image',
        twitterTitle: eff?.twitterTitle?.trim() || eff?.ogTitle?.trim() || title,
        twitterDescription:
          eff?.twitterDescription?.trim() || eff?.ogDescription?.trim() || description,
        twitterImageUrl,
        robotsContent: eff?.noindex ? 'noindex, nofollow' : 'index, follow',
        ga4MeasurementId,
        gtmContainerId,
        trackingMode,
        schemaJsonLd,
        hreflangTags: (() => {
          const parsed = parseHreflangList(eff?.hreflangJson);
          return parsed.length > 0 ? parsed : buildFallbackHreflang(canonicalUrl);
        })(),
        breadcrumbs: effectiveBreadcrumbs,
        h1Heading: eff?.h1Heading?.trim() || product?.nameAr || product?.name || title,
        h2Headings: parseH2List(eff?.h2HeadingsJson),
        internalLinks: parseInternalLinks(eff?.internalLinksJson),
        isPreviewDraft: Boolean(options?.useDraftOverlay && productRow?.draftPayloadJson),
      };
    }
  }

  // /projects/:slug
  if (rawPath.startsWith('/projects/')) {
    const slug = decodeURIComponent(rawPath.slice('/projects/'.length));
    const proj = siteData.projects?.find((p) => toProjectSlug(p) === slug);
    const projRow = siteData.seo.find(
      (s) => s.routePath === `/projects/${slug}` || s.routePath === rawPath
    );
    const eff = projRow
      ? applyDraftOverlayIfRequested(projRow, options?.useDraftOverlay)
      : null;

    if (proj || eff) {
      const title =
        eff?.metaTitle?.trim() ||
        `${proj?.titleAr || proj?.title || slug} | مشاريع مراسي للطوب الإسمنتي`;
      const description =
        eff?.metaDescription?.trim() ||
        proj?.descriptionAr ||
        proj?.description ||
        '';
      const canonicalUrl =
        eff?.canonicalUrl?.trim() || `${origin}/projects/${encodeURIComponent(slug)}`;
      const ogImageUrl = toAbsoluteAssetUrl(
        eff?.ogImageUrl || proj?.coverImageUrl || '/images/interlock-pavers.jpg',
        origin
      );
      const twitterImageUrl = toAbsoluteAssetUrl(
        eff?.twitterImageUrl || eff?.ogImageUrl || proj?.coverImageUrl || '/images/interlock-pavers.jpg',
        origin
      );
      const breadcrumbs = parseBreadcrumbs(eff?.breadcrumbsJson);
      const effectiveBreadcrumbs =
        breadcrumbs.length > 0
          ? breadcrumbs
          : [
              { name: 'الرئيسية', url: `${origin}/` },
              { name: proj?.titleAr || proj?.title || slug, url: canonicalUrl },
            ];
      const schemaJsonLd = mergeSchemaWithBreadcrumbs(
        eff?.schemaJsonLd?.trim() || '',
        effectiveBreadcrumbs,
        origin
      );

      return {
        routePath: `/projects/${slug}`,
        entityType: 'project',
        title,
        description,
        keywordsContent: combineKeywords(eff?.focusKeywords, eff?.secondaryKeywords),
        canonicalUrl,
        ogType: eff?.ogType || 'article',
        ogTitle: eff?.ogTitle?.trim() || title,
        ogDescription: eff?.ogDescription?.trim() || description,
        ogImageUrl,
        ogImageAlt: eff?.imageAltText?.trim() || proj?.titleAr || proj?.title || title,
        ogUrl: canonicalUrl,
        ogLocale,
        twitterCard: eff?.twitterCard || 'summary_large_image',
        twitterTitle: eff?.twitterTitle?.trim() || eff?.ogTitle?.trim() || title,
        twitterDescription:
          eff?.twitterDescription?.trim() || eff?.ogDescription?.trim() || description,
        twitterImageUrl,
        robotsContent: eff?.noindex ? 'noindex, nofollow' : 'index, follow',
        ga4MeasurementId,
        gtmContainerId,
        trackingMode,
        schemaJsonLd,
        hreflangTags: (() => {
          const parsed = parseHreflangList(eff?.hreflangJson);
          return parsed.length > 0 ? parsed : buildFallbackHreflang(canonicalUrl);
        })(),
        breadcrumbs: effectiveBreadcrumbs,
        h1Heading: eff?.h1Heading?.trim() || proj?.titleAr || proj?.title || title,
        h2Headings: parseH2List(eff?.h2HeadingsJson),
        internalLinks: parseInternalLinks(eff?.internalLinksJson),
        isPreviewDraft: Boolean(options?.useDraftOverlay && projRow?.draftPayloadJson),
      };
    }
  }

  // Exact match (Pages, Articles /articles/:slug, custom routes) or Home '/'
  const exactRow = siteData.seo.find((s) => s.routePath === rawPath) ?? rootSeo;
  const eff = exactRow
    ? applyDraftOverlayIfRequested(exactRow, options?.useDraftOverlay)
    : null;

  const title =
    eff?.metaTitle?.trim() ||
    siteData.config?.defaultSeoTitle?.trim() ||
    'مراسي | طوب إسمنتي آلي عالي الجودة — Marassi Brick';
  const description =
    eff?.metaDescription?.trim() ||
    siteData.config?.defaultSeoDescription?.trim() ||
    'شركة مراسي للطوب الإسمنتي الآلي - شريكك الموثوق في البناء.';
  const canonicalUrl =
    eff?.canonicalUrl?.trim() || `${origin}${rawPath === '/' ? '/' : rawPath}`;
  const ogImageUrl = toAbsoluteAssetUrl(
    eff?.ogImageUrl || '/images/hero-brick-factory.jpg',
    origin
  );
  const twitterImageUrl = toAbsoluteAssetUrl(
    eff?.twitterImageUrl || eff?.ogImageUrl || '/images/hero-brick-factory.jpg',
    origin
  );
  const breadcrumbs = parseBreadcrumbs(eff?.breadcrumbsJson);
  const schemaJsonLd = mergeSchemaWithBreadcrumbs(
    eff?.schemaJsonLd?.trim() || '',
    breadcrumbs,
    origin
  );

  return {
    routePath: exactRow?.routePath || rawPath,
    entityType:
      (eff?.entityType as ResolvedSeoMeta['entityType']) ||
      (rawPath.startsWith('/articles/') ? 'article' : 'page'),
    title,
    description,
    keywordsContent: combineKeywords(eff?.focusKeywords, eff?.secondaryKeywords),
    canonicalUrl,
    ogType: eff?.ogType || (rawPath.startsWith('/articles/') ? 'article' : 'website'),
    ogTitle: eff?.ogTitle?.trim() || title,
    ogDescription: eff?.ogDescription?.trim() || description,
    ogImageUrl,
    ogImageAlt: eff?.imageAltText?.trim() || title,
    ogUrl: canonicalUrl,
    ogLocale,
    twitterCard: eff?.twitterCard || 'summary_large_image',
    twitterTitle: eff?.twitterTitle?.trim() || eff?.ogTitle?.trim() || title,
    twitterDescription:
      eff?.twitterDescription?.trim() || eff?.ogDescription?.trim() || description,
    twitterImageUrl,
    robotsContent: eff?.noindex ? 'noindex, nofollow' : 'index, follow',
    ga4MeasurementId,
    gtmContainerId,
    trackingMode,
    schemaJsonLd,
    hreflangTags: (() => {
      const parsed = parseHreflangList(eff?.hreflangJson);
      return parsed.length > 0 ? parsed : buildFallbackHreflang(canonicalUrl);
    })(),
    breadcrumbs,
    h1Heading: eff?.h1Heading?.trim() || '',
    h2Headings: parseH2List(eff?.h2HeadingsJson),
    internalLinks: parseInternalLinks(eff?.internalLinksJson),
    directoryLinks,
    isPreviewDraft: Boolean(options?.useDraftOverlay && exactRow?.draftPayloadJson),
  };
}

function replaceMetaContent(
  html: string,
  attr: 'name' | 'property',
  key: string,
  value: string
): string {
  const safeVal = escapeHtmlAttr(value);
  const regex = new RegExp(`<meta\\s+[^>]*${attr}=["']${key}["'][^>]*>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${safeVal}" />`;
  if (regex.test(html)) {
    return html.replace(regex, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

export function injectSeoIntoHtml(rawHtml: string, seo: ResolvedSeoMeta): string {
  let html = rawHtml;

  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlText(seo.title)}</title>`
  );

  html = replaceMetaContent(html, 'name', 'description', seo.description);
  if (seo.keywordsContent) {
    html = replaceMetaContent(html, 'name', 'keywords', seo.keywordsContent);
  }
  html = replaceMetaContent(html, 'name', 'robots', seo.robotsContent);
  html = replaceMetaContent(html, 'property', 'og:type', seo.ogType);
  html = replaceMetaContent(html, 'property', 'og:title', seo.ogTitle);
  html = replaceMetaContent(html, 'property', 'og:description', seo.ogDescription);
  html = replaceMetaContent(html, 'property', 'og:url', seo.ogUrl);
  html = replaceMetaContent(html, 'property', 'og:image', seo.ogImageUrl);
  html = replaceMetaContent(html, 'property', 'og:image:alt', seo.ogImageAlt);
  html = replaceMetaContent(html, 'property', 'og:locale', seo.ogLocale);
  html = replaceMetaContent(html, 'name', 'twitter:card', seo.twitterCard);
  html = replaceMetaContent(html, 'name', 'twitter:title', seo.twitterTitle);
  html = replaceMetaContent(html, 'name', 'twitter:description', seo.twitterDescription);
  html = replaceMetaContent(html, 'name', 'twitter:image', seo.twitterImageUrl);
  html = replaceMetaContent(html, 'name', 'twitter:image:alt', seo.ogImageAlt);

  const canonicalTag = `<link rel="canonical" href="${escapeHtmlAttr(seo.canonicalUrl)}" />`;
  if (/<link\s+[^>]*rel=["']canonical["'][^>]*>/i.test(html)) {
    html = html.replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>/i, canonicalTag);
  } else {
    html = html.replace('</head>', `    ${canonicalTag}\n  </head>`);
  }

  // Strip previous dynamic hreflang alternates & inject current ones
  html = html.replace(
    /\s*<link\s+[^>]*rel=["']alternate["'][^>]*hreflang=["'][^"']*["'][^>]*>\s*/gi,
    '\n'
  );
  if (seo.hreflangTags.length > 0) {
    const hreflangMarkup = seo.hreflangTags
      .map(
        (h) =>
          `    <link rel="alternate" hreflang="${escapeHtmlAttr(h.lang)}" href="${escapeHtmlAttr(h.url)}" />`
      )
      .join('\n');
    html = html.replace('</head>', `${hreflangMarkup}\n  </head>`);
  }

  // Clean GA4 vs GTM Tag Governance (strictly non-duplicated, never mixed)
  html = html
    .replace(
      /\s*<!-- MARASSI_GTM_HEAD_START -->[\s\S]*?<!-- MARASSI_GTM_HEAD_END -->\s*/gi,
      '\n'
    )
    .replace(
      /\s*<!-- MARASSI_GTM_BODY_START -->[\s\S]*?<!-- MARASSI_GTM_BODY_END -->\s*/gi,
      '\n'
    )
    .replace(
      /\s*<!-- MARASSI_TRACKING_META_START -->[\s\S]*?<!-- MARASSI_TRACKING_META_END -->\s*/gi,
      '\n'
    );

  const isAdminPath = seo.routePath.startsWith('/admin');
  const activeGa4 = isValidGa4Id(seo.ga4MeasurementId)
    ? escapeHtmlAttr(seo.ga4MeasurementId.trim().toUpperCase())
    : '';
  const activeGtm = isValidGtmId(seo.gtmContainerId)
    ? escapeHtmlAttr(seo.gtmContainerId.trim().toUpperCase())
    : '';

  const shouldRenderDirectGa4 =
    !isAdminPath &&
    Boolean(activeGa4) &&
    (seo.trackingMode === 'ga4_only' ||
      seo.trackingMode === 'ga4_and_gtm' ||
      !activeGtm);
  const shouldRenderGtm =
    !isAdminPath &&
    Boolean(activeGtm) &&
    (seo.trackingMode === 'gtm_only' || seo.trackingMode === 'ga4_and_gtm');

  if (!shouldRenderDirectGa4) {
    html = html.replace(
      /\s*<!-- MARASSI_GA4_HEAD_START -->[\s\S]*?<!-- MARASSI_GA4_HEAD_END -->\s*/gi,
      '\n'
    );
  } else if (activeGa4) {
    const ga4Block = `    <!-- MARASSI_GA4_HEAD_START -->
    <!-- Google Analytics 4 (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=${activeGa4}"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', '${activeGa4}');
    </script>
    <!-- MARASSI_GA4_HEAD_END -->`;
    if (
      /<!-- MARASSI_GA4_HEAD_START -->[\s\S]*?<!-- MARASSI_GA4_HEAD_END -->/i.test(
        html
      )
    ) {
      html = html.replace(
        /<!-- MARASSI_GA4_HEAD_START -->[\s\S]*?<!-- MARASSI_GA4_HEAD_END -->/i,
        ga4Block
      );
    } else {
      html = html.replace('</head>', `${ga4Block}\n  </head>`);
    }
  }

  if (shouldRenderGtm && activeGtm) {
    const gtmHeadBlock = `    <!-- MARASSI_GTM_HEAD_START -->
    <!-- Google Tag Manager -->
    <script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
    new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
    j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
    'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
    })(window,document,'script','dataLayer','${activeGtm}');</script>
    <!-- End Google Tag Manager -->
    <!-- MARASSI_GTM_HEAD_END -->`;
    html = html.replace('</head>', `${gtmHeadBlock}\n  </head>`);

    const gtmBodyBlock = `\n    <!-- MARASSI_GTM_BODY_START -->
    <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${activeGtm}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
    <!-- MARASSI_GTM_BODY_END -->`;
    html = html.replace(/<body([^>]*)>/i, `<body$1>${gtmBodyBlock}`);
  }

  if (!isAdminPath) {
    const trackingMeta = `    <!-- MARASSI_TRACKING_META_START -->
    <script>window.__MARASSI_TRACKING__=${JSON.stringify({
      mode: seo.trackingMode,
      ga4Id: shouldRenderDirectGa4 ? activeGa4 : '',
      gtmId: shouldRenderGtm ? activeGtm : '',
    })};</script>
    <!-- MARASSI_TRACKING_META_END -->`;
    html = html.replace('</head>', `${trackingMeta}\n  </head>`);
  }

  // Inject JSON-LD safely without raw script close breakouts
  if (seo.schemaJsonLd) {
    const safeJsonLd = seo.schemaJsonLd.replace(/<\/script/gi, '<\\/script');
    const ldTag = `<script id="marassi-jsonld" type="application/ld+json">\n${safeJsonLd}\n    </script>`;
    if (/<script[^>]*id=["']marassi-jsonld["'][^>]*>[\s\S]*?<\/script>/i.test(html)) {
      html = html.replace(
        /<script[^>]*id=["']marassi-jsonld["'][^>]*>[\s\S]*?<\/script>/i,
        ldTag
      );
    } else {
      html = html.replace('</head>', `    ${ldTag}\n  </head>`);
    }
  }

  // Semantic SSR crawler content inside <div id="root"> (seamlessly replaced on React mount)
  if (!seo.routePath.startsWith('/admin')) {
    const h1Markup = seo.h1Heading
      ? `<h1>${escapeHtmlText(seo.h1Heading)}</h1>`
      : `<h1>${escapeHtmlText(seo.title)}</h1>`;
    const h2Markup = seo.h2Headings
      .map((h2) => `<h2>${escapeHtmlText(h2)}</h2>`)
      .join('\n        ');
    const imgMarkup = seo.ogImageUrl
      ? `<img src="${escapeHtmlAttr(seo.ogImageUrl)}" alt="${escapeHtmlAttr(seo.ogImageAlt)}" width="1200" height="630" />`
      : '';
    const breadcrumbsMarkup =
      seo.breadcrumbs.length > 0
        ? `<nav aria-label="Breadcrumb">${seo.breadcrumbs
            .map((b) => `<a href="${escapeHtmlAttr(b.url)}">${escapeHtmlText(b.name)}</a>`)
            .join(' / ')}</nav>`
        : '';
    const internalLinksMarkup =
      seo.internalLinks.length > 0
        ? `<nav aria-label="Related Links">${seo.internalLinks
            .map((l) => `<a href="${escapeHtmlAttr(l.url)}">${escapeHtmlText(l.anchor)}</a>`)
            .join(' · ')}</nav>`
        : '';
    const directoryLinksMarkup =
      seo.directoryLinks && seo.directoryLinks.length > 0
        ? `<nav aria-label="Site Directory">${seo.directoryLinks
            .map((l) => `<a href="${escapeHtmlAttr(l.url)}">${escapeHtmlText(l.anchor)}</a>`)
            .join(' · ')}</nav>`
        : '';

    const ssrBody = `<main data-ssr-seo="true" style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;">
        ${breadcrumbsMarkup}
        ${h1Markup}
        <p>${escapeHtmlText(seo.description)}</p>
        ${h2Markup}
        ${imgMarkup}
        ${internalLinksMarkup}
        ${directoryLinksMarkup}
      </main>`;

    html = html.replace(
      /<div id="root"><\/div>/i,
      `<div id="root">${ssrBody}</div>`
    );
  }

  return html;
}

export function verifyHtmlTrackingTags(
  html: string,
  expected: {
    checkedUrl: string;
    trackingMode: TrackingMode;
    ga4MeasurementId: string;
    gtmContainerId: string;
  }
): TagVerificationReport {
  const gtagScriptMatches = Array.from(
    html.matchAll(/googletagmanager\.com\/gtag\/js\?id=([A-Z0-9-]+)/gi)
  );
  const gtagConfigMatches = Array.from(
    html.matchAll(/gtag\(\s*['"]config['"]\s*,\s*['"]([A-Z0-9-]+)['"]\s*\)/gi)
  );
  const gtmHeadMatches = Array.from(
    html.matchAll(/GTM-[A-Z0-9]+/gi)
  );
  const gtmNoscriptMatches = Array.from(
    html.matchAll(/googletagmanager\.com\/ns\.html\?id=(GTM-[A-Z0-9]+)/gi)
  );

  const detectedGa4Ids = Array.from(
    new Set([
      ...gtagScriptMatches.map((m) => m[1].toUpperCase()),
      ...gtagConfigMatches.map((m) => m[1].toUpperCase()),
    ])
  );
  const detectedGtmIds = Array.from(
    new Set([
      ...gtmHeadMatches.map((m) => m[0].toUpperCase()),
      ...gtmNoscriptMatches.map((m) => m[1].toUpperCase()),
    ])
  );

  const hasIdMismatch =
    detectedGa4Ids.some((id) => !isValidGa4Id(id)) ||
    detectedGtmIds.some((id) => !isValidGtmId(id)) ||
    (Boolean(expected.ga4MeasurementId) && !isValidGa4Id(expected.ga4MeasurementId)) ||
    (Boolean(expected.gtmContainerId) && !isValidGtmId(expected.gtmContainerId));

  const gtagScriptCount = gtagScriptMatches.length;
  const gtagConfigCount = gtagConfigMatches.length;
  const gtmScriptCount = (html.match(/googletagmanager\.com\/gtm\.js/gi) || []).length;
  const gtmNoscriptCount = gtmNoscriptMatches.length;

  const hasDuplicateGtag = gtagScriptCount > 1 || gtagConfigCount > 1;
  const hasDuplicateGtm = gtmScriptCount > 1 || gtmNoscriptCount > 1;

  const warnings: string[] = [];
  if (hasDuplicateGtag) {
    warnings.push('Duplicate GA4 gtag.js script or gtag("config") detected in rendered HTML.');
  }
  if (hasDuplicateGtm) {
    warnings.push('Duplicate Google Tag Manager snippet or noscript iframe detected.');
  }
  if (hasIdMismatch) {
    warnings.push('Measurement ID (G-...) and GTM Container ID (GTM-...) prefix mismatch detected.');
  }
  if (expected.trackingMode === 'gtm_only' && gtagScriptCount > 0) {
    warnings.push('Direct gtag.js script should not remain active when tracking mode is GTM Only.');
  }
  if (expected.trackingMode === 'gtm_only' && gtmScriptCount === 0 && expected.gtmContainerId) {
    warnings.push('GTM Only mode selected, but GTM script was not detected in rendered HTML.');
  }

  return {
    checkedUrl: expected.checkedUrl,
    trackingMode: expected.trackingMode,
    ga4MeasurementId: expected.ga4MeasurementId,
    gtmContainerId: expected.gtmContainerId,
    gtagScriptCount,
    gtagConfigCount,
    gtmScriptCount,
    gtmNoscriptCount,
    hasDuplicateGtag,
    hasDuplicateGtm,
    hasIdMismatch,
    detectedGa4Ids,
    detectedGtmIds,
    warnings,
    valid: warnings.length === 0,
  };
}
