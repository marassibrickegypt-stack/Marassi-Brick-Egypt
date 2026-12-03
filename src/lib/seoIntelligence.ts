import type {
  DbProduct,
  DbProject,
  DbSeoKeyword,
  DbSeoSetting,
  KeywordCannibalizationIssue,
  KeywordPositionHistoryPoint,
  SeoBreadcrumbItem,
  SeoEntityCatalogItem,
  SeoHreflangItem,
  SeoInternalLink,
  SeoOnPageAlert,
  SeoOnPagePayload,
  SeoRevisionEntry,
} from '../types/marassi';

export const VERIFIED_METRIC_SOURCES = new Set([
  'Google Search Console',
  'Google Keyword Planner',
  'Semrush',
  'Ahrefs',
  'Verified Tool',
]);

export function isVerifiedMetricSource(source?: string | null): boolean {
  if (!source) return false;
  return VERIFIED_METRIC_SOURCES.has(source.trim());
}

export function slugifyText(input: string, fallback = 'item'): string {
  const cleaned = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

export function toProjectSlug(project: Pick<DbProject, 'id' | 'title'>): string {
  const base = String(project.title || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `project-${project.id}`;
}

export function normalizeRoutePathSimple(input: string): string {
  const trimmed = String(input || '').trim();
  if (!trimmed) return '/';
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (withSlash.length > 1) {
    return withSlash.replace(/\/+$/, '');
  }
  return '/';
}

export function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function parseH2List(raw: string | null | undefined): string[] {
  const arr = parseJsonArray<unknown>(raw);
  return arr
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object' && 'text' in item) {
        return String((item as { text: unknown }).text || '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

export function parseInternalLinks(raw: string | null | undefined): SeoInternalLink[] {
  return parseJsonArray<Record<string, unknown>>(raw)
    .map((item) => ({
      anchor: String(item?.anchor || '').trim(),
      url: String(item?.url || item?.href || '').trim(),
    }))
    .filter((l) => l.anchor && l.url);
}

export function parseBreadcrumbs(raw: string | null | undefined): SeoBreadcrumbItem[] {
  return parseJsonArray<Record<string, unknown>>(raw)
    .map((item) => ({
      name: String(item?.name || '').trim(),
      url: String(item?.url || '').trim(),
    }))
    .filter((b) => b.name && b.url);
}

export function parseHreflangList(raw: string | null | undefined): SeoHreflangItem[] {
  return parseJsonArray<Record<string, unknown>>(raw)
    .map((item) => ({
      lang: String(item?.lang || '').trim(),
      url: String(item?.url || '').trim(),
    }))
    .filter((h) => h.lang && h.url);
}

export function parsePositionHistory(
  raw: string | null | undefined
): KeywordPositionHistoryPoint[] {
  return parseJsonArray<Record<string, unknown>>(raw)
    .map((item) => ({
      date: String(item?.date || '').trim(),
      position: Number(item?.position || 0),
      clicks: item?.clicks !== undefined ? Number(item.clicks) : undefined,
      impressions: item?.impressions !== undefined ? Number(item.impressions) : undefined,
      source: String(item?.source || 'Verified').trim(),
    }))
    .filter((p) => Boolean(p.date) && p.position > 0);
}

export function parseRevisionHistory(raw: string | null | undefined): SeoRevisionEntry[] {
  return parseJsonArray<SeoRevisionEntry>(raw).filter(
    (r) => r && typeof r.version === 'number' && r.snapshot
  );
}

export function extractOnPagePayloadFromRow(
  row: Partial<DbSeoSetting>
): SeoOnPagePayload {
  return {
    metaTitle: String(row.metaTitle || ''),
    metaDescription: String(row.metaDescription || ''),
    focusKeywords: String(row.focusKeywords || ''),
    secondaryKeywords: String(row.secondaryKeywords || ''),
    entityType:
      (row.entityType as SeoOnPagePayload['entityType']) ||
      inferEntityTypeFromRoute(row.routePath || '/'),
    entitySlug:
      String(row.entitySlug || '') || inferSlugFromRoute(row.routePath || '/'),
    canonicalUrl: String(row.canonicalUrl || ''),
    noindex: Boolean(row.noindex),
    ogTitle: String(row.ogTitle || ''),
    ogDescription: String(row.ogDescription || ''),
    ogType: String(row.ogType || (row.routePath?.startsWith('/products/') ? 'product' : 'website')),
    ogImageUrl: String(row.ogImageUrl || ''),
    twitterCard: String(row.twitterCard || 'summary_large_image'),
    twitterTitle: String(row.twitterTitle || ''),
    twitterDescription: String(row.twitterDescription || ''),
    twitterImageUrl: String(row.twitterImageUrl || ''),
    schemaJsonLd: String(row.schemaJsonLd || ''),
    imageAltText: String(row.imageAltText || ''),
    h1Heading: String(row.h1Heading || ''),
    h2HeadingsJson: String(row.h2HeadingsJson || '[]'),
    internalLinksJson: String(row.internalLinksJson || '[]'),
    breadcrumbsJson: String(row.breadcrumbsJson || '[]'),
    hreflangJson: String(row.hreflangJson || '[]'),
    ga4MeasurementId: String(row.ga4MeasurementId || ''),
    gscPropertyUrl: String(row.gscPropertyUrl || ''),
    robotsTxt: String(row.robotsTxt || ''),
  };
}

export function inferEntityTypeFromRoute(
  routePath: string
): 'page' | 'product' | 'project' | 'article' {
  const clean = normalizeRoutePathSimple(routePath);
  if (clean.startsWith('/products/')) return 'product';
  if (clean.startsWith('/projects/')) return 'project';
  if (clean.startsWith('/articles/')) return 'article';
  return 'page';
}

export function inferSlugFromRoute(routePath: string): string {
  const clean = normalizeRoutePathSimple(routePath);
  if (clean === '/') return 'home';
  const parts = clean.split('/').filter(Boolean);
  return parts[parts.length - 1] || 'home';
}

export function isValidCanonicalUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function buildEntityCatalog(params: {
  settings: DbSeoSetting[];
  products: DbProduct[];
  projects: DbProject[];
}): SeoEntityCatalogItem[] {
  const byRoute = new Map(
    params.settings.map((s) => [normalizeRoutePathSimple(s.routePath), s])
  );
  const catalog: SeoEntityCatalogItem[] = [];
  const seenRoutes = new Set<string>();

  const pushItem = (item: SeoEntityCatalogItem) => {
    const norm = normalizeRoutePathSimple(item.routePath);
    if (seenRoutes.has(norm)) return;
    seenRoutes.add(norm);
    catalog.push({ ...item, routePath: norm });
  };

  // Core Website Pages
  for (const core of [
    { routePath: '/', entitySlug: 'home', label: 'Home Page (/)' },
    { routePath: '/about', entitySlug: 'about', label: 'About & Links Hub (/about)' },
  ]) {
    const match = byRoute.get(core.routePath);
    pushItem({
      routePath: core.routePath,
      entityType: 'page',
      entitySlug: core.entitySlug,
      label: core.label,
      hasSeoRecord: Boolean(match),
      seoId: match?.id,
    });
  }

  // Products
  for (const p of params.products) {
    const routePath = `/products/${p.slug}`;
    const match = byRoute.get(routePath);
    pushItem({
      routePath,
      entityType: 'product',
      entitySlug: p.slug,
      label: `${p.nameAr} (${p.slug})`,
      hasSeoRecord: Boolean(match),
      seoId: match?.id,
    });
  }

  // Projects
  for (const proj of params.projects) {
    const slug = toProjectSlug(proj);
    const routePath = `/projects/${slug}`;
    const match = byRoute.get(routePath);
    pushItem({
      routePath,
      entityType: 'project',
      entitySlug: slug,
      label: `${proj.titleAr} (${slug})`,
      hasSeoRecord: Boolean(match),
      seoId: match?.id,
    });
  }

  // Remaining seo_settings rows (Articles, custom pages, anchor sections)
  for (const s of params.settings) {
    const norm = normalizeRoutePathSimple(s.routePath);
    if (seenRoutes.has(norm)) continue;
    const entityType =
      (s.entityType as SeoEntityCatalogItem['entityType']) ||
      inferEntityTypeFromRoute(norm);
    pushItem({
      routePath: norm,
      entityType,
      entitySlug: s.entitySlug || inferSlugFromRoute(norm),
      label: `${s.metaTitle ? s.metaTitle.slice(0, 42) : norm} (${norm})`,
      hasSeoRecord: true,
      seoId: s.id,
    });
  }

  return catalog;
}

export function evaluateOnPageAlerts(
  settings: DbSeoSetting[],
  options?: { useDraftIfPresent?: boolean }
): SeoOnPageAlert[] {
  const alerts: SeoOnPageAlert[] = [];
  const activeRoutes = settings.filter((s) => !s.routePath.includes('#'));

  const titleBuckets = new Map<string, DbSeoSetting[]>();
  const descBuckets = new Map<string, DbSeoSetting[]>();

  const getEffective = (s: DbSeoSetting): SeoOnPagePayload => {
    if (options?.useDraftIfPresent && s.draftPayloadJson) {
      try {
        const draft = JSON.parse(s.draftPayloadJson) as Partial<SeoOnPagePayload>;
        return { ...extractOnPagePayloadFromRow(s), ...draft };
      } catch {
        // fall through
      }
    }
    return extractOnPagePayloadFromRow(s);
  };

  for (const s of activeRoutes) {
    const eff = getEffective(s);
    const normTitle = eff.metaTitle.trim().toLowerCase();
    const normDesc = eff.metaDescription.trim().toLowerCase();

    if (!normTitle) {
      alerts.push({
        id: `missing-title-${s.id}`,
        seoId: s.id,
        routePath: s.routePath,
        type: 'Missing Title',
        severity: 'error',
        message: `Route "${s.routePath}" is missing a Meta Title.`,
      });
    } else {
      const list = titleBuckets.get(normTitle) || [];
      list.push(s);
      titleBuckets.set(normTitle, list);
    }

    if (!normDesc) {
      alerts.push({
        id: `missing-desc-${s.id}`,
        seoId: s.id,
        routePath: s.routePath,
        type: 'Missing Description',
        severity: 'error',
        message: `Route "${s.routePath}" is missing a Meta Description.`,
      });
    } else {
      const list = descBuckets.get(normDesc) || [];
      list.push(s);
      descBuckets.set(normDesc, list);
    }

    if (!eff.h1Heading.trim()) {
      alerts.push({
        id: `missing-h1-${s.id}`,
        seoId: s.id,
        routePath: s.routePath,
        type: 'Missing H1',
        severity: 'warning',
        message: `Route "${s.routePath}" has no dedicated SEO H1 heading configured.`,
      });
    }

    if (!isValidCanonicalUrl(eff.canonicalUrl)) {
      alerts.push({
        id: `invalid-canonical-${s.id}`,
        seoId: s.id,
        routePath: s.routePath,
        type: 'Invalid Canonical',
        severity: 'error',
        message: `Route "${s.routePath}" has a missing or invalid Canonical URL (must start with https://).`,
      });
    }

    if (!eff.imageAltText.trim()) {
      alerts.push({
        id: `missing-alt-${s.id}`,
        seoId: s.id,
        routePath: s.routePath,
        type: 'Missing Alt Text',
        severity: 'warning',
        message: `Route "${s.routePath}" is missing primary Image Alt Text.`,
      });
    }

    let validSchema = false;
    if (eff.schemaJsonLd.trim()) {
      try {
        const parsed = JSON.parse(eff.schemaJsonLd);
        validSchema = Boolean(parsed && (parsed['@context'] || parsed['@type'] || parsed['@graph']));
      } catch {
        validSchema = false;
      }
    }
    if (!validSchema) {
      alerts.push({
        id: `missing-schema-${s.id}`,
        seoId: s.id,
        routePath: s.routePath,
        type: 'Missing Schema',
        severity: 'warning',
        message: `Route "${s.routePath}" has missing or invalid Schema.org JSON-LD.`,
      });
    }
  }

  titleBuckets.forEach((rows) => {
    if (rows.length > 1) {
      const paths = rows.map((r) => r.routePath).join(', ');
      for (const r of rows) {
        alerts.push({
          id: `dup-title-${r.id}`,
          seoId: r.id,
          routePath: r.routePath,
          type: 'Duplicate Title',
          severity: 'error',
          message: `Duplicate Meta Title shared across: ${paths}.`,
        });
      }
    }
  });

  descBuckets.forEach((rows) => {
    if (rows.length > 1) {
      const paths = rows.map((r) => r.routePath).join(', ');
      for (const r of rows) {
        alerts.push({
          id: `dup-desc-${r.id}`,
          seoId: r.id,
          routePath: r.routePath,
          type: 'Duplicate Description',
          severity: 'error',
          message: `Duplicate Meta Description shared across: ${paths}.`,
        });
      }
    }
  });

  return alerts;
}

function normalizeArabicEnglishTerm(text: string): string {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\w\u0600-\u06FF\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectKeywordCannibalization(
  keywords: DbSeoKeyword[],
  settings: DbSeoSetting[]
): KeywordCannibalizationIssue[] {
  type Entry = {
    routePath: string;
    source: 'keyword' | 'focus';
    isPrimary?: boolean;
    keywordText: string;
    normalizedKey: string;
  };

  const entries: Entry[] = [];

  for (const kw of keywords) {
    const norm = normalizeArabicEnglishTerm(kw.keyword);
    if (!norm) continue;
    entries.push({
      routePath: normalizeRoutePathSimple(kw.targetRoute),
      source: 'keyword',
      isPrimary: Boolean(kw.isPrimary),
      keywordText: kw.keyword.trim(),
      normalizedKey: norm,
    });

    const secList = String(kw.secondaryKeywords || '')
      .split(/[,،]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const sec of secList) {
      const secNorm = normalizeArabicEnglishTerm(sec);
      if (secNorm && secNorm.length >= 4) {
        entries.push({
          routePath: normalizeRoutePathSimple(kw.targetRoute),
          source: 'keyword',
          isPrimary: false,
          keywordText: sec,
          normalizedKey: secNorm,
        });
      }
    }
  }

  for (const s of settings) {
    if (s.routePath.includes('#')) continue;
    const allFocus = [s.focusKeywords, s.secondaryKeywords || '']
      .join(',')
      .split(/[,،]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    for (const fk of allFocus) {
      const norm = normalizeArabicEnglishTerm(fk);
      if (norm && norm.length >= 4) {
        entries.push({
          routePath: normalizeRoutePathSimple(s.routePath),
          source: 'focus',
          isPrimary: true,
          keywordText: fk,
          normalizedKey: norm,
        });
      }
    }
  }

  const byNormalized = new Map<string, Entry[]>();
  for (const entry of entries) {
    const bucket = byNormalized.get(entry.normalizedKey) || [];
    bucket.push(entry);
    byNormalized.set(entry.normalizedKey, bucket);
  }

  const issues: KeywordCannibalizationIssue[] = [];
  const seenKeys = new Set<string>();

  byNormalized.forEach((group, normKey) => {
    const distinctRoutes = new Map<string, Entry>();
    for (const item of group) {
      if (!distinctRoutes.has(item.routePath)) {
        distinctRoutes.set(item.routePath, item);
      }
    }
    if (distinctRoutes.size > 1) {
      seenKeys.add(normKey);
      const routesArr = Array.from(distinctRoutes.values());
      const hasMultipleKeywords = routesArr.filter((r) => r.source === 'keyword').length > 1;
      issues.push({
        id: `cannib-exact-${normKey}`,
        keyword: routesArr[0].keywordText,
        normalizedKey: normKey,
        severity: hasMultipleKeywords ? 'high' : 'medium',
        routes: routesArr.map((r) => ({
          routePath: r.routePath,
          source: r.source,
          isPrimary: r.isPrimary,
          keywordText: r.keywordText,
        })),
        recommendation: `Consolidate "${routesArr[0].keywordText}" onto a single primary canonical URL, or differentiate search intent between ${routesArr.map((r) => r.routePath).join(' and ')}.`,
      });
    }
  });

  // Also detect primary tracked keywords across different pages with high token overlap
  const primaryTracked = keywords.filter((k) => Boolean(k.isPrimary));
  for (let i = 0; i < primaryTracked.length; i++) {
    for (let j = i + 1; j < primaryTracked.length; j++) {
      const a = primaryTracked[i];
      const b = primaryTracked[j];
      const routeA = normalizeRoutePathSimple(a.targetRoute);
      const routeB = normalizeRoutePathSimple(b.targetRoute);
      if (routeA === routeB) continue;

      const normA = normalizeArabicEnglishTerm(a.keyword);
      const normB = normalizeArabicEnglishTerm(b.keyword);
      if (!normA || !normB || normA === normB) continue;

      const tokensA = new Set(normA.split(' ').filter((t) => t.length > 2));
      const tokensB = new Set(normB.split(' ').filter((t) => t.length > 2));
      if (tokensA.size < 2 || tokensB.size < 2) continue;

      let shared = 0;
      tokensA.forEach((t) => {
        if (tokensB.has(t)) shared += 1;
      });
      const jaccard = shared / (tokensA.size + tokensB.size - shared);
      const pairKey = [normA, normB].sort().join('||');
      if (jaccard >= 0.65 && !seenKeys.has(pairKey)) {
        seenKeys.add(pairKey);
        issues.push({
          id: `cannib-overlap-${a.id}-${b.id}`,
          keyword: `${a.keyword} ↔ ${b.keyword}`,
          normalizedKey: pairKey,
          severity: 'medium',
          routes: [
            {
              routePath: routeA,
              source: 'keyword',
              isPrimary: true,
              keywordText: a.keyword,
            },
            {
              routePath: routeB,
              source: 'keyword',
              isPrimary: true,
              keywordText: b.keyword,
            },
          ],
          recommendation: `Primary keywords "${a.keyword}" and "${b.keyword}" overlap heavily (${Math.round(jaccard * 100)}% token similarity). Ensure distinct intent or merge onto one page.`,
        });
      }
    }
  }

  return issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'high' ? -1 : 1));
}

export function parseCsvMatrix(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

export interface ParsedKeywordCsvRow {
  keyword: string;
  language: 'ar' | 'en';
  country: string;
  city: string;
  searchIntent: string;
  keywordCluster: string;
  isPrimary: boolean;
  secondaryKeywords: string;
  targetRoute: string;
  monthlyVolume: number;
  keywordDifficulty: number | null;
  currentRank: number;
  impressions: number;
  clicks: number;
  ctr: number;
  dataSource: string;
}

export function parseKeywordsCsv(csvText: string): {
  rows: ParsedKeywordCsvRow[];
  skippedCount: number;
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) return { rows: [], skippedCount: 0 };

  const rawHeaders = matrix[0].map((h) => h.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, ''));
  const hasHeader = rawHeaders.some((h) =>
    ['keyword', 'query', 'الكلمة', 'الكلمةالمفتاحية', 'term'].includes(h)
  );
  const startIdx = hasHeader ? 1 : 0;

  const findCol = (aliases: string[], fallbackIdx: number) => {
    if (!hasHeader) return fallbackIdx;
    const idx = rawHeaders.findIndex((h) => aliases.includes(h));
    return idx;
  };

  const idxKeyword = findCol(['keyword', 'query', 'term', 'الكلمة', 'الكلمةالمفتاحية'], 0);
  const idxLang = findCol(['language', 'lang', 'اللغة'], 1);
  const idxCountry = findCol(['country', 'الدولة'], 2);
  const idxCity = findCol(['city', 'المدينة'], 3);
  const idxIntent = findCol(['searchintent', 'intent', 'نيةالبحث'], 4);
  const idxCluster = findCol(['keywordcluster', 'cluster', 'category', 'التصنيف', 'المجموعة'], 5);
  const idxPrimary = findCol(['primarykeyword', 'isprimary', 'primary', 'كلمةاساسية'], 6);
  const idxSecondary = findCol(['secondarykeywords', 'secondary', 'كلماتثانوية'], 7);
  const idxVolume = findCol(['searchvolume', 'monthlyvolume', 'volume', 'حجمالبحث'], -1);
  const idxDiff = findCol(['keyworddifficulty', 'difficulty', 'kd', 'الصعوبة'], -1);
  const idxPos = findCol(['currentposition', 'position', 'currentrank', 'rank', 'الترتيب'], 8);
  const idxImpr = findCol(['impressions', 'الظهور'], -1);
  const idxClicks = findCol(['clicks', 'النقرات'], -1);
  const idxCtr = findCol(['ctr', 'نسبةالنقر'], -1);
  const idxRoute = findCol(['targeturl', 'targetroute', 'url', 'route', 'الرابطالمستهدف'], 9);
  const idxSource = findCol(['datasource', 'source', 'المصدر'], 10);

  const readCell = (cells: string[], idx: number): string =>
    idx >= 0 && idx < cells.length ? (cells[idx] || '').trim() : '';

  const rows: ParsedKeywordCsvRow[] = [];
  let skippedCount = 0;

  for (let i = startIdx; i < matrix.length; i++) {
    const cells = matrix[i];
    const kw = readCell(cells, idxKeyword);
    if (!kw) {
      skippedCount += 1;
      continue;
    }
    const isArabic = /[\u0600-\u06FF]/.test(kw);
    const rawLang = readCell(cells, idxLang).toLowerCase();
    const language: 'ar' | 'en' =
      rawLang === 'en' ? 'en' : rawLang === 'ar' ? 'ar' : isArabic ? 'ar' : 'en';

    const rawSource = readCell(cells, idxSource) || 'CSV Import';
    const verifiedSource = isVerifiedMetricSource(rawSource);

    // Strictly do NOT invent Volume or Difficulty unless explicitly provided in CSV from a numeric field
    const rawVolStr = readCell(cells, idxVolume);
    const parsedVol = rawVolStr && /^\d+$/.test(rawVolStr) ? Number(rawVolStr) : 0;
    const monthlyVolume = verifiedSource || rawSource === 'Google Search Console' ? parsedVol : parsedVol;

    const rawDiffStr = readCell(cells, idxDiff);
    const parsedDiff =
      rawDiffStr && /^\d+$/.test(rawDiffStr)
        ? Math.min(100, Math.max(0, Number(rawDiffStr)))
        : null;

    const rawPrimary = readCell(cells, idxPrimary).toLowerCase();
    const isPrimary = ['true', '1', 'yes', 'primary', 'نعم'].includes(rawPrimary);

    const posNum = Number(readCell(cells, idxPos));
    const currentRank = Number.isFinite(posNum) && posNum > 0 ? Math.round(posNum) : 0;

    const imprNum = Number(readCell(cells, idxImpr));
    const clicksNum = Number(readCell(cells, idxClicks));
    const ctrNum = Number(readCell(cells, idxCtr).replace('%', ''));

    rows.push({
      keyword: kw,
      language,
      country: readCell(cells, idxCountry) || 'EG',
      city: readCell(cells, idxCity),
      searchIntent: readCell(cells, idxIntent) || 'Commercial',
      keywordCluster: readCell(cells, idxCluster) || 'Core Brand & Manufacturing',
      isPrimary,
      secondaryKeywords: readCell(cells, idxSecondary),
      targetRoute: normalizeRoutePathSimple(readCell(cells, idxRoute) || '/'),
      monthlyVolume: verifiedSource ? monthlyVolume : 0,
      keywordDifficulty: verifiedSource ? parsedDiff : null,
      currentRank,
      impressions: Number.isFinite(imprNum) && imprNum >= 0 ? Math.round(imprNum) : 0,
      clicks: Number.isFinite(clicksNum) && clicksNum >= 0 ? Math.round(clicksNum) : 0,
      ctr: Number.isFinite(ctrNum) && ctrNum >= 0 ? Number(ctrNum.toFixed(2)) : 0,
      dataSource: rawSource,
    });
  }

  return { rows, skippedCount };
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildKeywordsCsvExport(keywords: DbSeoKeyword[]): string {
  const headers = [
    'Keyword',
    'Language',
    'Country',
    'City',
    'Search Intent',
    'Keyword Cluster',
    'Primary Keyword',
    'Secondary Keywords',
    'Search Volume',
    'Keyword Difficulty',
    'Current Position',
    'Impressions',
    'Clicks',
    'CTR',
    'Target URL',
    'Data Source',
    'Last Updated',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const kw of keywords) {
    const source = kw.dataSource || 'Manual';
    const verified = isVerifiedMetricSource(source);
    const vol = verified && kw.monthlyVolume > 0 ? kw.monthlyVolume : '';
    const kd = verified && kw.keywordDifficulty !== null && kw.keywordDifficulty !== undefined
      ? kw.keywordDifficulty
      : '';
    lines.push(
      [
        kw.keyword,
        kw.language || (/[\u0600-\u06FF]/.test(kw.keyword) ? 'ar' : 'en'),
        kw.country || 'EG',
        kw.city || '',
        kw.searchIntent,
        kw.keywordCluster || 'Core Brand & Manufacturing',
        kw.isPrimary ? 'Yes' : 'No',
        kw.secondaryKeywords || '',
        vol,
        kd,
        kw.currentRank > 0 ? kw.currentRank : '',
        kw.impressions ?? 0,
        kw.clicks ?? 0,
        kw.ctr ?? 0,
        kw.targetRoute,
        source,
        kw.updatedAt || kw.createdAt || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}
