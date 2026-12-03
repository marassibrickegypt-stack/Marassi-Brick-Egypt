import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { parseCsvMatrix, parsePositionHistory } from './seoIntelligence.ts';
import type {
  BacklinkLinkStatus,
  BacklinkLinkType,
  BacklinksOverviewPayload,
  CompetitorAnalysisOverviewPayload,
  CompetitorContentAnalysis,
  CompetitorKeywordGapRow,
  CompetitorLandingPageSummary,
  DbSeoBacklink,
  DbSeoCompetitor,
  DbSeoCompetitorKeyword,
  DbSeoKeyword,
  DbSeoRankAlert,
  DbSeoRankAlertRule,
  DbSeoRankSnapshot,
  DbSeoSetting,
  ExternalSeoProviderId,
  ExternalSeoProviderStatus,
  RankMovementCategory,
  RankPositionType,
  RankTrackedKeywordRow,
  RankTrackingOverviewPayload,
  ReferringDomainSummary,
} from '../types/marassi.ts';

// ========================
// Verified Authority / Provider Sources
// ========================
export const VERIFIED_DA_SOURCES = new Set([
  'ahrefs',
  'semrush',
  'dataforseo',
  'moz',
  'ahrefs api',
  'semrush api',
  'dataforseo api',
]);

export function isVerifiedAuthoritySource(source?: string | null): boolean {
  if (!source) return false;
  return VERIFIED_DA_SOURCES.has(source.trim().toLowerCase());
}

export function normalizeDomain(input: string): string {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return '';
  try {
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const parsed = new URL(withProto);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return raw
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .split('?')[0]
      .trim();
  }
}

export function normalizeWebsiteUrl(input: string, fallbackDomain = ''): string {
  const raw = String(input || '').trim();
  if (!raw && fallbackDomain) {
    return `https://${normalizeDomain(fallbackDomain)}`;
  }
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const parsed = new URL(withProto);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Website URL must use http:// or https://');
  }
  return parsed.toString().replace(/\/+$/, '');
}

// ========================
// SSRF-Safe External URL Validation
// ========================
function isPrivateOrReservedIp(ip: string): boolean {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // cloud metadata link-local
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (
      lower === '::' ||
      lower === '::1' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

export async function assertSafeExternalHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid external URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are permitted.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Local or internal hostnames are blocked for security.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Private or link-local IP addresses are blocked.');
    }
    return parsed;
  }
  try {
    const lookupRes = await dns.lookup(hostname, { all: true });
    if (!lookupRes.length || lookupRes.some((r) => isPrivateOrReservedIp(r.address))) {
      throw new Error('Target domain resolves to a restricted private network address.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted private')) {
      throw err;
    }
    throw new Error(`Unable to resolve public DNS for "${hostname}".`);
  }
  return parsed;
}

// ========================
// Live Competitor Content Analyzer
// ========================
export async function analyzeCompetitorPageContent(params: {
  url: string;
  marassiBaseline?: DbSeoSetting | null;
  marassiRoutePath?: string;
}): Promise<CompetitorContentAnalysis> {
  const safeUrl = await assertSafeExternalHttpUrl(params.url);
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  let statusCode = 0;
  let html = '';
  try {
    const response = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'MarassiBrick-SEO-Analyzer/1.0 (+https://marassibrickegypt.com)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
      },
    });
    statusCode = response.status;
    // Validate final redirected URL too
    if (response.url) {
      await assertSafeExternalHttpUrl(response.url);
    }
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('xhtml')) {
      throw new Error(`Target returned non-HTML content-type: ${contentType || 'unknown'}`);
    }
    const buf = await response.arrayBuffer();
    const maxBytes = 2 * 1024 * 1024;
    html = new TextDecoder('utf-8', { fatal: false }).decode(
      buf.byteLength > maxBytes ? buf.slice(0, maxBytes) : buf
    );
  } finally {
    clearTimeout(timeout);
  }

  const ttfbMs = Date.now() - startedAt;
  const $ = cheerio.load(html);

  const title = $('title').first().text().replace(/\s+/g, ' ').trim();
  const metaDescription = (
    $('meta[name="description"]').attr('content') ||
    $('meta[property="og:description"]').attr('content') ||
    ''
  )
    .replace(/\s+/g, ' ')
    .trim();
  const canonicalUrl = ($('link[rel="canonical"]').attr('href') || '').trim();
  const hasViewportMeta = $('meta[name="viewport"]').length > 0;

  const h1Texts = $('h1')
    .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
    .get()
    .filter(Boolean)
    .slice(0, 10);

  const h2Texts = $('h2')
    .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
    .get()
    .filter(Boolean)
    .slice(0, 25);

  const schemaTypes: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).html();
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const collect = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach(collect);
          return;
        }
        const rec = node as Record<string, unknown>;
        if (typeof rec['@type'] === 'string') schemaTypes.push(rec['@type']);
        if (Array.isArray(rec['@type'])) {
          rec['@type'].forEach((t) => {
            if (typeof t === 'string') schemaTypes.push(t);
          });
        }
        if (Array.isArray(rec['@graph'])) collect(rec['@graph']);
      };
      collect(parsed);
    } catch {
      // ignore invalid JSON-LD
    }
  });

  let internalLinksCount = 0;
  let externalLinksCount = 0;
  const host = safeUrl.hostname.replace(/^www\./, '').toLowerCase();
  $('a[href]').each((_, el) => {
    const href = ($(el).attr('href') || '').trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
      return;
    }
    try {
      const resolved = new URL(href, safeUrl.toString());
      const targetHost = resolved.hostname.replace(/^www\./, '').toLowerCase();
      if (targetHost === host) internalLinksCount += 1;
      else externalLinksCount += 1;
    } catch {
      // ignore malformed href
    }
  });

  let imagesTotal = 0;
  let imagesMissingAlt = 0;
  $('img').each((_, el) => {
    imagesTotal += 1;
    const alt = ($(el).attr('alt') || '').trim();
    if (!alt) imagesMissingAlt += 1;
  });

  $('script, style, noscript, svg').remove();
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const wordCount = bodyText ? bodyText.split(' ').filter(Boolean).length : 0;

  let marassiH2Count = 0;
  if (params.marassiBaseline?.h2HeadingsJson) {
    try {
      const parsed = JSON.parse(params.marassiBaseline.h2HeadingsJson);
      if (Array.isArray(parsed)) marassiH2Count = parsed.length;
    } catch {
      marassiH2Count = 0;
    }
  }

  return {
    analyzedUrl: safeUrl.toString(),
    statusCode,
    ttfbMs,
    title,
    titleLength: title.length,
    metaDescription,
    descriptionLength: metaDescription.length,
    canonicalUrl,
    h1Texts,
    h2Texts,
    wordCount,
    internalLinksCount,
    externalLinksCount,
    imagesTotal,
    imagesMissingAlt,
    schemaTypes: Array.from(new Set(schemaTypes)),
    hasViewportMeta,
    comparedMarassiRoute: params.marassiRoutePath || params.marassiBaseline?.routePath || '/',
    marassiTitle: params.marassiBaseline?.metaTitle || '',
    marassiDescriptionLength: params.marassiBaseline?.metaDescription?.length || 0,
    marassiWordCount: undefined,
    marassiH2Count,
    analyzedAt: new Date().toISOString(),
  };
}

// ========================
// Rank Tracking Movement, Period Comparison & Drop Alerts
// ========================
export function normalizePositionType(
  source: string | undefined | null,
  explicitType?: string | null
): RankPositionType {
  if (explicitType === 'gsc_avg' || explicitType === 'external_exact' || explicitType === 'manual') {
    return explicitType;
  }
  const lower = String(source || '').toLowerCase();
  if (lower.includes('search console') || lower.includes('gsc')) return 'gsc_avg';
  if (
    lower.includes('dataforseo') ||
    lower.includes('serpapi') ||
    lower.includes('semrush') ||
    lower.includes('ahrefs')
  ) {
    return 'external_exact';
  }
  return 'manual';
}

export function classifyRankMovement(
  previousPosition: number | null,
  currentPosition: number | null
): {
  delta: number | null;
  movementCategory: RankMovementCategory;
  enteredTop10: boolean;
  exitedTop10: boolean;
} {
  const cur = currentPosition && currentPosition > 0 ? currentPosition : null;
  const prev = previousPosition && previousPosition > 0 ? previousPosition : null;

  if (cur === null && prev === null) {
    return {
      delta: null,
      movementCategory: 'unchanged',
      enteredTop10: false,
      exitedTop10: false,
    };
  }
  if (cur !== null && prev === null) {
    const enteredTop10 = cur <= 10;
    return {
      delta: null,
      movementCategory: enteredTop10 ? 'entered_top10' : 'new_ranked',
      enteredTop10,
      exitedTop10: false,
    };
  }
  if (cur === null && prev !== null) {
    const exitedTop10 = prev <= 10;
    return {
      delta: -prev,
      movementCategory: exitedTop10 ? 'exited_top10' : 'declined',
      enteredTop10: false,
      exitedTop10,
    };
  }

  // Both present and > 0: lower rank number is BETTER, so delta = prev - cur (positive = improved)
  const delta = Number(((prev as number) - (cur as number)).toFixed(1));
  const enteredTop10 = (prev as number) > 10 && (cur as number) <= 10;
  const exitedTop10 = (prev as number) <= 10 && (cur as number) > 10;

  let movementCategory: RankMovementCategory = 'unchanged';
  if (enteredTop10) movementCategory = 'entered_top10';
  else if (exitedTop10) movementCategory = 'exited_top10';
  else if (delta > 0.05) movementCategory = 'improved';
  else if (delta < -0.05) movementCategory = 'declined';

  return { delta, movementCategory, enteredTop10, exitedTop10 };
}

export function evaluateRankDropAlerts(params: {
  keywordId: number | null;
  keyword: string;
  oldPosition: number | null;
  newPosition: number | null;
  positionType: RankPositionType;
  language: string;
  country: string;
  city: string;
  rule: DbSeoRankAlertRule;
}): Array<{
  keywordId: number | null;
  keyword: string;
  alertType: 'dropped' | 'exited_top10' | 'entered_top10' | 'lost_ranking';
  severity: 'critical' | 'warning' | 'info';
  oldPosition: number;
  newPosition: number;
  delta: number;
  positionType: RankPositionType;
  language: string;
  country: string;
  city: string;
}> {
  if (!params.rule.enabled) return [];
  const oldPos = params.oldPosition && params.oldPosition > 0 ? params.oldPosition : 0;
  const newPos = params.newPosition && params.newPosition > 0 ? params.newPosition : 0;
  if (oldPos <= 0) {
    if (newPos > 0 && newPos <= 10) {
      return [
        {
          keywordId: params.keywordId,
          keyword: params.keyword,
          alertType: 'entered_top10',
          severity: 'info',
          oldPosition: 0,
          newPosition: newPos,
          delta: 100 - newPos,
          positionType: params.positionType,
          language: params.language,
          country: params.country,
          city: params.city,
        },
      ];
    }
    return [];
  }

  const alerts: Array<{
    keywordId: number | null;
    keyword: string;
    alertType: 'dropped' | 'exited_top10' | 'entered_top10' | 'lost_ranking';
    severity: 'critical' | 'warning' | 'info';
    oldPosition: number;
    newPosition: number;
    delta: number;
    positionType: RankPositionType;
    language: string;
    country: string;
    city: string;
  }> = [];

  if (newPos === 0 && params.rule.alertOnOutOfIndex) {
    alerts.push({
      keywordId: params.keywordId,
      keyword: params.keyword,
      alertType: 'lost_ranking',
      severity: 'critical',
      oldPosition: oldPos,
      newPosition: 0,
      delta: -oldPos,
      positionType: params.positionType,
      language: params.language,
      country: params.country,
      city: params.city,
    });
    return alerts;
  }

  if (oldPos <= 10 && newPos > 10 && params.rule.alertOnTop10Exit) {
    alerts.push({
      keywordId: params.keywordId,
      keyword: params.keyword,
      alertType: 'exited_top10',
      severity: 'critical',
      oldPosition: oldPos,
      newPosition: newPos,
      delta: Number((oldPos - newPos).toFixed(1)),
      positionType: params.positionType,
      language: params.language,
      country: params.country,
      city: params.city,
    });
  } else if (newPos > oldPos && newPos - oldPos >= params.rule.dropThreshold) {
    alerts.push({
      keywordId: params.keywordId,
      keyword: params.keyword,
      alertType: 'dropped',
      severity: newPos - oldPos >= params.rule.dropThreshold * 2 ? 'critical' : 'warning',
      oldPosition: oldPos,
      newPosition: newPos,
      delta: Number((oldPos - newPos).toFixed(1)),
      positionType: params.positionType,
      language: params.language,
      country: params.country,
      city: params.city,
    });
  } else if (oldPos > 10 && newPos > 0 && newPos <= 10) {
    alerts.push({
      keywordId: params.keywordId,
      keyword: params.keyword,
      alertType: 'entered_top10',
      severity: 'info',
      oldPosition: oldPos,
      newPosition: newPos,
      delta: Number((oldPos - newPos).toFixed(1)),
      positionType: params.positionType,
      language: params.language,
      country: params.country,
      city: params.city,
    });
  }

  return alerts;
}

export function computeRankTrackingOverview(params: {
  keywords: DbSeoKeyword[];
  snapshots: DbSeoRankSnapshot[];
  alerts: DbSeoRankAlert[];
  alertRule: DbSeoRankAlertRule;
  externalProviders: ExternalSeoProviderStatus[];
  filters?: {
    language?: string;
    country?: string;
    city?: string;
    cluster?: string;
    positionType?: string;
    periodDays?: number;
    search?: string;
  };
}): RankTrackingOverviewPayload {
  const periodDays = Math.max(1, Math.min(365, Number(params.filters?.periodDays || 28)));
  const now = new Date();
  const currentStart = new Date(now.getTime() - periodDays * 86400_000)
    .toISOString()
    .slice(0, 10);
  const previousStart = new Date(now.getTime() - periodDays * 2 * 86400_000)
    .toISOString()
    .slice(0, 10);
  const todayStr = now.toISOString().slice(0, 10);

  // Facets collected across all keywords
  const langSet = new Set<string>();
  const countrySet = new Set<string>();
  const citySet = new Set<string>();
  const clusterSet = new Set<string>();
  for (const k of params.keywords) {
    if (k.language) langSet.add(k.language);
    if (k.country) countrySet.add(k.country.toUpperCase());
    if (k.city) citySet.add(k.city);
    if (k.keywordCluster) clusterSet.add(k.keywordCluster);
  }
  for (const s of params.snapshots) {
    if (s.country) countrySet.add(s.country.toUpperCase());
    if (s.city) citySet.add(s.city);
  }

  const langFilter = (params.filters?.language || '').trim().toLowerCase();
  const countryFilter = (params.filters?.country || '').trim().toUpperCase();
  const cityFilter = (params.filters?.city || '').trim().toLowerCase();
  const clusterFilter = (params.filters?.cluster || '').trim().toLowerCase();
  const typeFilter = (params.filters?.positionType || '').trim();
  const searchFilter = (params.filters?.search || '').trim().toLowerCase();

  // Group snapshots by keywordId or lower keyword
  const snapshotsByKwKey = new Map<string, DbSeoRankSnapshot[]>();
  for (const snap of params.snapshots) {
    const key = snap.keywordId ? `id:${snap.keywordId}` : `kw:${snap.keyword.trim().toLowerCase()}`;
    const list = snapshotsByKwKey.get(key) || [];
    list.push(snap);
    snapshotsByKwKey.set(key, list);
  }

  const rows: RankTrackedKeywordRow[] = [];

  for (const kw of params.keywords) {
    const kwLang = kw.language || (/[\u0600-\u06FF]/.test(kw.keyword) ? 'ar' : 'en');
    const kwCountry = kw.country || 'EG';
    const kwCity = kw.city || '';
    const kwCluster = kw.keywordCluster || 'Core Brand & Manufacturing';

    const kwSnaps = [
      ...(snapshotsByKwKey.get(`id:${kw.id}`) || []),
      ...(snapshotsByKwKey.get(`kw:${kw.keyword.trim().toLowerCase()}`) || []),
    ];
    // Dedupe snapshots by id
    const seenSnapIds = new Set<number>();
    const dedupedSnaps = kwSnaps
      .filter((s) => {
        if (seenSnapIds.has(s.id)) return false;
        seenSnapIds.add(s.id);
        return true;
      })
      .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate) || a.id - b.id);

    if (langFilter && langFilter !== 'all' && kwLang.toLowerCase() !== langFilter) continue;
    if (
      countryFilter &&
      countryFilter !== 'ALL' &&
      kwCountry.toUpperCase() !== countryFilter &&
      !dedupedSnaps.some((s) => (s.country || '').toUpperCase() === countryFilter)
    ) {
      continue;
    }
    if (
      cityFilter &&
      cityFilter !== 'all' &&
      kwCity.toLowerCase() !== cityFilter &&
      !dedupedSnaps.some((s) => (s.city || '').toLowerCase() === cityFilter)
    ) {
      continue;
    }
    if (
      clusterFilter &&
      clusterFilter !== 'all' &&
      kwCluster.toLowerCase() !== clusterFilter
    ) {
      continue;
    }
    if (
      searchFilter &&
      !kw.keyword.toLowerCase().includes(searchFilter) &&
      !kw.targetRoute.toLowerCase().includes(searchFilter)
    ) {
      continue;
    }

    const cityScopedSnaps =
      cityFilter && cityFilter !== 'all'
        ? dedupedSnaps.filter((s) => (s.city || '').toLowerCase() === cityFilter)
        : dedupedSnaps;

    // Combine with positionHistoryJson points if snapshots table has none for older dates
    const inlineHistory =
      cityFilter && cityFilter !== 'all' && kwCity.toLowerCase() !== cityFilter
        ? []
        : parsePositionHistory(kw.positionHistoryJson).map((pt) => ({
            date: pt.date,
            position: pt.position,
            positionType: normalizePositionType(pt.source),
            provider: pt.source || kw.dataSource || 'Manual',
            previousPosition: null as number | null,
            clicks: Number(pt.clicks ?? kw.clicks ?? 0),
            impressions: Number(pt.impressions ?? kw.impressions ?? 0),
            ctr: Number(kw.ctr ?? 0),
          }));

    const combinedHistoryMap = new Map<
      string,
      {
        date: string;
        position: number;
        positionType: RankPositionType;
        provider: string;
        previousPosition: number | null;
        clicks: number;
        impressions: number;
        ctr: number;
      }
    >();

    for (const h of inlineHistory) {
      combinedHistoryMap.set(`${h.date}|${h.positionType}`, h);
    }
    for (const s of cityScopedSnaps) {
      const pType = normalizePositionType(s.provider, s.positionType);
      combinedHistoryMap.set(`${s.recordedDate}|${pType}`, {
        date: s.recordedDate,
        position: s.rankPosition,
        positionType: pType,
        provider: s.provider,
        previousPosition: s.previousPosition,
        clicks: s.clicks,
        impressions: s.impressions,
        ctr: s.ctr,
      });
    }

    const allPoints = Array.from(combinedHistoryMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const filteredPoints =
      typeFilter && typeFilter !== 'all'
        ? allPoints.filter((p) => p.positionType === typeFilter)
        : allPoints;

    const latestSnap = filteredPoints[filteredPoints.length - 1];
    const basePosType = normalizePositionType(kw.dataSource);
    if (typeFilter && typeFilter !== 'all' && !latestSnap && basePosType !== typeFilter) {
      continue;
    }

    // Period comparison: compare latest in current period vs latest in previous period (or second-to-last point / previousRank)
    const inCurrentWindow = filteredPoints.filter((p) => p.date >= currentStart);
    const inPreviousWindow = filteredPoints.filter(
      (p) => p.date >= previousStart && p.date < currentStart
    );

    const currentPoint =
      inCurrentWindow[inCurrentWindow.length - 1] || latestSnap || null;
    const prevPoint =
      inPreviousWindow[inPreviousWindow.length - 1] ||
      (filteredPoints.length >= 2 ? filteredPoints[filteredPoints.length - 2] : null);

    const currentPosition = currentPoint
      ? currentPoint.position
      : kw.currentRank > 0
        ? kw.currentRank
        : null;

    const previousPosition: number | null = prevPoint
      ? prevPoint.position
      : currentPoint?.previousPosition !== null && currentPoint?.previousPosition !== undefined
        ? currentPoint.previousPosition
        : (kw.previousRank ?? 0) > 0
          ? (kw.previousRank as number)
          : null;

    const positionType = currentPoint ? currentPoint.positionType : basePosType;
    const provider = currentPoint ? currentPoint.provider : kw.dataSource || 'Manual';

    const { delta, movementCategory, enteredTop10, exitedTop10 } = classifyRankMovement(
      previousPosition,
      currentPosition
    );

    rows.push({
      keywordId: kw.id,
      keyword: kw.keyword,
      language: kwLang,
      country: kwCountry,
      city: kwCity,
      keywordCluster: kwCluster,
      isPrimary: Boolean(kw.isPrimary),
      targetRoute: kw.targetRoute,
      positionType,
      provider,
      currentPosition,
      previousPosition,
      delta,
      movementCategory,
      enteredTop10,
      exitedTop10,
      clicks: currentPoint?.clicks ?? kw.clicks ?? 0,
      impressions: currentPoint?.impressions ?? kw.impressions ?? 0,
      ctr: currentPoint?.ctr ?? kw.ctr ?? 0,
      lastUpdated:
        (currentPoint?.date ? `${currentPoint.date}T00:00:00.000Z` : '') ||
        String(kw.lastSyncedAt || kw.updatedAt || kw.createdAt || ''),
      history: filteredPoints.map((p) => ({
        date: p.date,
        position: p.position,
        positionType: p.positionType,
        provider: p.provider,
      })),
    });
  }

  // Sort ranked keywords first by best rank, then unranked
  rows.sort((a, b) => {
    const posA = a.currentPosition && a.currentPosition > 0 ? a.currentPosition : 9999;
    const posB = b.currentPosition && b.currentPosition > 0 ? b.currentPosition : 9999;
    if (posA !== posB) return posA - posB;
    return b.impressions - a.impressions;
  });

  const improved = rows.filter(
    (r) => r.movementCategory === 'improved' || r.enteredTop10
  );
  const declined = rows.filter(
    (r) => r.movementCategory === 'declined' || r.exitedTop10
  );
  const enteredTop10 = rows.filter((r) => r.enteredTop10);
  const exitedTop10 = rows.filter((r) => r.exitedTop10);

  const rankedRows = rows.filter((r) => r.currentPosition && r.currentPosition > 0);
  const top10Count = rankedRows.filter((r) => (r.currentPosition as number) <= 10).length;

  const gscRanked = rankedRows.filter((r) => r.positionType === 'gsc_avg');
  const exactRanked = rankedRows.filter((r) => r.positionType === 'external_exact');

  const avgGscPosition =
    gscRanked.length > 0
      ? Number(
          (
            gscRanked.reduce((sum, r) => sum + (r.currentPosition || 0), 0) /
            gscRanked.length
          ).toFixed(1)
        )
      : null;

  const avgExactPosition =
    exactRanked.length > 0
      ? Number(
          (
            exactRanked.reduce((sum, r) => sum + (r.currentPosition || 0), 0) /
            exactRanked.length
          ).toFixed(1)
        )
      : null;

  // Build daily history series across filtered rows
  const byDate = new Map<
    string,
    { gsc: number[]; exact: number[]; top10Keywords: Set<number> }
  >();
  for (const r of rows) {
    for (const h of r.history) {
      if (h.position <= 0) continue;
      const bucket = byDate.get(h.date) || {
        gsc: [],
        exact: [],
        top10Keywords: new Set<number>(),
      };
      if (h.positionType === 'external_exact') bucket.exact.push(h.position);
      else bucket.gsc.push(h.position);
      if (h.position <= 10) bucket.top10Keywords.add(r.keywordId);
      byDate.set(h.date, bucket);
    }
  }

  const historySeries = Array.from(byDate.entries())
    .sort(([d1], [d2]) => d1.localeCompare(d2))
    .slice(-60)
    .map(([date, bucket]) => ({
      date,
      avgGscPosition:
        bucket.gsc.length > 0
          ? Number(
              (bucket.gsc.reduce((a, b) => a + b, 0) / bucket.gsc.length).toFixed(1)
            )
          : null,
      avgExactPosition:
        bucket.exact.length > 0
          ? Number(
              (bucket.exact.reduce((a, b) => a + b, 0) / bucket.exact.length).toFixed(1)
            )
          : null,
      top10Count: bucket.top10Keywords.size,
    }));

  const openAlertsCount = params.alerts.filter((a) => a.status === 'open').length;

  return {
    summary: {
      totalTracked: rows.length,
      rankedCount: rankedRows.length,
      top10Count,
      improvedCount: improved.length,
      declinedCount: declined.length,
      enteredTop10Count: enteredTop10.length,
      exitedTop10Count: exitedTop10.length,
      avgGscPosition,
      avgExactPosition,
      openAlertsCount,
    },
    periodComparison: {
      currentLabel: `${currentStart} → ${todayStr}`,
      previousLabel: `${previousStart} → ${currentStart}`,
      periodDays,
    },
    rows,
    improved,
    declined,
    enteredTop10,
    exitedTop10,
    historySeries,
    alertRule: params.alertRule,
    alerts: params.alerts,
    externalProviders: params.externalProviders,
    facets: {
      languages: Array.from(langSet).sort(),
      countries: Array.from(countrySet).sort(),
      cities: Array.from(citySet).sort(),
      clusters: Array.from(clusterSet).sort(),
    },
  };
}

// ========================
// Competitor Keyword Gap, Landing Pages & Comparison Matrix
// ========================
function normalizeKeywordKey(kw: string): string {
  return String(kw || '')
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

export function buildCompetitorAnalysisOverview(params: {
  competitors: DbSeoCompetitor[];
  competitorKeywords: DbSeoCompetitorKeyword[];
  marassiKeywords: DbSeoKeyword[];
  backlinks: DbSeoBacklink[];
  externalProviders: ExternalSeoProviderStatus[];
  selectedCompetitorId?: number | null;
}): CompetitorAnalysisOverviewPayload {
  const activeCompetitorIds = new Set(
    params.selectedCompetitorId
      ? [params.selectedCompetitorId]
      : params.competitors.map((c) => c.id)
  );
  const compById = new Map(params.competitors.map((c) => [c.id, c]));

  const marassiByKey = new Map<string, DbSeoKeyword>();
  for (const mk of params.marassiKeywords) {
    const key = normalizeKeywordKey(mk.keyword);
    if (!key) continue;
    const prev = marassiByKey.get(key);
    if (!prev || (mk.currentRank > 0 && (prev.currentRank === 0 || mk.currentRank < prev.currentRank))) {
      marassiByKey.set(key, mk);
    }
  }

  const gapBuckets = new Map<
    string,
    {
      keyword: string;
      language: string;
      country: string;
      marassiPosition: number | null;
      marassiRoute: string | null;
      competitorPositions: CompetitorKeywordGapRow['competitorPositions'];
      searchVolume: number | null;
    }
  >();

  // Populate Marassi keywords first
  for (const [key, mk] of marassiByKey.entries()) {
    gapBuckets.set(key, {
      keyword: mk.keyword,
      language: mk.language || (/[\u0600-\u06FF]/.test(mk.keyword) ? 'ar' : 'en'),
      country: mk.country || 'EG',
      marassiPosition: mk.currentRank > 0 ? mk.currentRank : null,
      marassiRoute: mk.targetRoute,
      competitorPositions: [],
      searchVolume: mk.monthlyVolume > 0 ? mk.monthlyVolume : null,
    });
  }

  // Merge competitor keywords
  const filteredCompKeywords = params.competitorKeywords.filter((ck) =>
    activeCompetitorIds.has(ck.competitorId)
  );
  for (const ck of filteredCompKeywords) {
    const comp = compById.get(ck.competitorId);
    if (!comp) continue;
    const key = normalizeKeywordKey(ck.keyword);
    if (!key) continue;
    const existing = gapBuckets.get(key) || {
      keyword: ck.keyword,
      language: ck.language || (/[\u0600-\u06FF]/.test(ck.keyword) ? 'ar' : 'en'),
      country: ck.country || comp.country || 'EG',
      marassiPosition: null,
      marassiRoute: null,
      competitorPositions: [],
      searchVolume: ck.searchVolume ?? null,
    };

    const alreadyHasComp = existing.competitorPositions.find(
      (cp) => cp.competitorId === comp.id
    );
    if (!alreadyHasComp) {
      existing.competitorPositions.push({
        competitorId: comp.id,
        domain: comp.domain,
        companyName: comp.companyName,
        position: ck.position,
        competitorUrl: ck.competitorUrl,
        searchVolume: ck.searchVolume ?? null,
        dataSource: ck.dataSource,
      });
    } else if (ck.position < alreadyHasComp.position) {
      alreadyHasComp.position = ck.position;
      alreadyHasComp.competitorUrl = ck.competitorUrl || alreadyHasComp.competitorUrl;
    }

    if (existing.searchVolume === null && ck.searchVolume !== null && ck.searchVolume > 0) {
      existing.searchVolume = ck.searchVolume;
    }

    gapBuckets.set(key, existing);
  }

  const gapRows: CompetitorKeywordGapRow[] = [];
  for (const b of gapBuckets.values()) {
    const hasMarassi = b.marassiPosition !== null && b.marassiPosition > 0;
    const hasComp = b.competitorPositions.length > 0;
    // Include row if it has competitor observations OR (if user selected a competitor) show missing/shared/unique
    if (!hasComp && !hasMarassi) continue;
    const gapType: CompetitorKeywordGapRow['gapType'] =
      hasMarassi && hasComp
        ? 'shared'
        : hasComp && !hasMarassi
          ? 'missing'
          : 'marassi_unique';

    const bestCompetitorPosition = hasComp
      ? Math.min(...b.competitorPositions.map((c) => c.position))
      : null;

    gapRows.push({
      keyword: b.keyword,
      language: b.language,
      country: b.country,
      gapType,
      marassiPosition: b.marassiPosition,
      marassiRoute: b.marassiRoute,
      competitorPositions: b.competitorPositions.sort((a, c) => a.position - c.position),
      bestCompetitorPosition,
      searchVolume: b.searchVolume,
    });
  }

  gapRows.sort((a, b) => {
    const rankOrder = { missing: 0, shared: 1, marassi_unique: 2 };
    if (rankOrder[a.gapType] !== rankOrder[b.gapType]) {
      return rankOrder[a.gapType] - rankOrder[b.gapType];
    }
    return (a.bestCompetitorPosition ?? 999) - (b.bestCompetitorPosition ?? 999);
  });

  const sharedKeywords = gapRows.filter((r) => r.gapType === 'shared');
  const missingKeywords = gapRows.filter((r) => r.gapType === 'missing');

  // Landing Pages summary from competitor keywords
  const lpMap = new Map<
    string,
    {
      competitorId: number;
      domain: string;
      companyName: string;
      url: string;
      positions: number[];
      keywords: string[];
      dataSource: string;
    }
  >();

  for (const ck of filteredCompKeywords) {
    const comp = compById.get(ck.competitorId);
    if (!comp) continue;
    const cleanUrl = (ck.competitorUrl || comp.website).trim();
    if (!cleanUrl) continue;
    const key = `${comp.id}|${cleanUrl}`;
    const entry = lpMap.get(key) || {
      competitorId: comp.id,
      domain: comp.domain,
      companyName: comp.companyName,
      url: cleanUrl,
      positions: [],
      keywords: [],
      dataSource: ck.dataSource,
    };
    entry.positions.push(ck.position);
    if (!entry.keywords.includes(ck.keyword)) {
      entry.keywords.push(ck.keyword);
    }
    lpMap.set(key, entry);
  }

  const landingPages: CompetitorLandingPageSummary[] = Array.from(lpMap.values())
    .map((e) => ({
      competitorId: e.competitorId,
      domain: e.domain,
      companyName: e.companyName,
      url: e.url,
      keywordsCount: e.keywords.length,
      bestPosition: Math.min(...e.positions),
      avgPosition: Number(
        (e.positions.reduce((a, b) => a + b, 0) / e.positions.length).toFixed(1)
      ),
      topKeywords: e.keywords.slice(0, 6),
      dataSource: e.dataSource,
    }))
    .sort((a, b) => b.keywordsCount - a.keywordsCount || a.bestPosition - b.bestPosition);

  // Build Backlink + Visibility comparison matrix
  const marassiBacklinks = params.backlinks.filter((b) => b.competitorId === null);
  const marassiRefDomains = new Set(
    marassiBacklinks.map((b) => b.referringDomain.toLowerCase())
  );
  const marassiRanked = params.marassiKeywords.filter((k) => k.currentRank > 0);
  const marassiDaList = marassiBacklinks
    .map((b) => b.domainAuthority)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d));

  const comparisonMatrix: CompetitorAnalysisOverviewPayload['comparisonMatrix'] = [
    {
      entity: 'Marassi Brick (marassibrickegypt.com)',
      isMarassi: true,
      competitorId: null,
      country: 'EG',
      trackingStatus: 'active',
      trackedKeywordsCount: marassiRanked.length,
      sharedWithMarassiCount: marassiRanked.length,
      missingFromMarassiCount: 0,
      providerOrganicKeywords: marassiRanked.length || null,
      providerOrganicTraffic: null,
      providerVisibilityScore: null,
      referringDomainsCount: marassiRefDomains.size,
      backlinksCount: marassiBacklinks.length,
      domainRating:
        marassiDaList.length > 0
          ? Math.round(marassiDaList.reduce((a, b) => a + b, 0) / marassiDaList.length)
          : null,
      hasProviderMetrics: marassiDaList.length > 0,
    },
  ];

  for (const comp of params.competitors) {
    const compKws = params.competitorKeywords.filter((ck) => ck.competitorId === comp.id);
    const compBacklinks = params.backlinks.filter((b) => b.competitorId === comp.id);
    const compRefDomains = new Set(
      compBacklinks.map((b) => b.referringDomain.toLowerCase())
    );
    const sharedCount = compKws.filter((ck) =>
      marassiByKey.has(normalizeKeywordKey(ck.keyword))
    ).length;
    const missingCount = compKws.length - sharedCount;
    const pm = comp.providerMetrics || {};
    const hasProviderMetrics = Boolean(
      pm.organicKeywordsCount !== undefined && pm.organicKeywordsCount !== null
    ) ||
      Boolean(pm.estimatedOrganicTraffic !== undefined && pm.estimatedOrganicTraffic !== null) ||
      Boolean(pm.backlinksCount !== undefined && pm.backlinksCount !== null) ||
      Boolean(pm.domainRating !== undefined && pm.domainRating !== null);

    comparisonMatrix.push({
      entity: `${comp.companyName} (${comp.domain})`,
      isMarassi: false,
      competitorId: comp.id,
      country: comp.country,
      trackingStatus: comp.trackingStatus,
      trackedKeywordsCount: compKws.length,
      sharedWithMarassiCount: sharedCount,
      missingFromMarassiCount: missingCount,
      providerOrganicKeywords: pm.organicKeywordsCount ?? null,
      providerOrganicTraffic: pm.estimatedOrganicTraffic ?? null,
      providerVisibilityScore: pm.visibilityScore ?? null,
      referringDomainsCount: pm.referringDomainsCount ?? compRefDomains.size,
      backlinksCount: pm.backlinksCount ?? compBacklinks.length,
      domainRating: pm.domainRating ?? null,
      hasProviderMetrics,
    });
  }

  return {
    competitors: params.competitors,
    gapRows,
    sharedKeywords,
    missingKeywords,
    landingPages,
    comparisonMatrix,
    externalProviders: params.externalProviders,
  };
}

// ========================
// Backlinks Manager Summary & Referring Domains
// ========================
export function buildBacklinksOverview(params: {
  backlinks: DbSeoBacklink[];
  externalProviders: ExternalSeoProviderStatus[];
}): BacklinksOverviewPayload {
  const domainMap = new Map<
    string,
    {
      referringDomain: string;
      backlinksCount: number;
      dofollowCount: number;
      nofollowCount: number;
      activeCount: number;
      lostOrBrokenCount: number;
      daValues: number[];
      firstSeen: string;
      lastSeen: string;
      anchors: Set<string>;
      dataSource: string;
    }
  >();

  let dofollowCount = 0;
  let nofollowCount = 0;
  let activeCount = 0;
  let lostCount = 0;
  let brokenCount = 0;
  const verifiedDas: number[] = [];

  for (const bl of params.backlinks) {
    if (bl.linkType === 'dofollow') dofollowCount += 1;
    else nofollowCount += 1;

    if (bl.linkStatus === 'active') activeCount += 1;
    else if (bl.linkStatus === 'lost') lostCount += 1;
    else if (bl.linkStatus === 'broken') brokenCount += 1;

    if (typeof bl.domainAuthority === 'number' && Number.isFinite(bl.domainAuthority)) {
      verifiedDas.push(bl.domainAuthority);
    }

    const dom = bl.referringDomain.toLowerCase();
    const bucket = domainMap.get(dom) || {
      referringDomain: dom,
      backlinksCount: 0,
      dofollowCount: 0,
      nofollowCount: 0,
      activeCount: 0,
      lostOrBrokenCount: 0,
      daValues: [],
      firstSeen: bl.firstSeen || '',
      lastSeen: bl.lastSeen || '',
      anchors: new Set<string>(),
      dataSource: bl.dataSource,
    };

    bucket.backlinksCount += 1;
    if (bl.linkType === 'dofollow') bucket.dofollowCount += 1;
    else bucket.nofollowCount += 1;
    if (bl.linkStatus === 'active') bucket.activeCount += 1;
    if (bl.linkStatus === 'lost' || bl.linkStatus === 'broken') bucket.lostOrBrokenCount += 1;
    if (typeof bl.domainAuthority === 'number' && Number.isFinite(bl.domainAuthority)) {
      bucket.daValues.push(bl.domainAuthority);
    }
    if (bl.firstSeen && (!bucket.firstSeen || bl.firstSeen < bucket.firstSeen)) {
      bucket.firstSeen = bl.firstSeen;
    }
    if (bl.lastSeen && (!bucket.lastSeen || bl.lastSeen > bucket.lastSeen)) {
      bucket.lastSeen = bl.lastSeen;
    }
    if (bl.anchorText.trim()) bucket.anchors.add(bl.anchorText.trim());
    domainMap.set(dom, bucket);
  }

  const referringDomains: ReferringDomainSummary[] = Array.from(domainMap.values())
    .map((d) => ({
      referringDomain: d.referringDomain,
      backlinksCount: d.backlinksCount,
      dofollowCount: d.dofollowCount,
      nofollowCount: d.nofollowCount,
      activeCount: d.activeCount,
      lostOrBrokenCount: d.lostOrBrokenCount,
      domainAuthority:
        d.daValues.length > 0
          ? Math.round(d.daValues.reduce((a, b) => a + b, 0) / d.daValues.length)
          : null,
      firstSeen: d.firstSeen,
      lastSeen: d.lastSeen,
      topAnchors: Array.from(d.anchors).slice(0, 5),
      dataSource: d.dataSource,
    }))
    .sort((a, b) => b.backlinksCount - a.backlinksCount);

  return {
    summary: {
      totalBacklinks: params.backlinks.length,
      referringDomainsCount: referringDomains.length,
      dofollowCount,
      nofollowCount,
      activeCount,
      lostCount,
      brokenCount,
      avgDomainAuthority:
        verifiedDas.length > 0
          ? Math.round(verifiedDas.reduce((a, b) => a + b, 0) / verifiedDas.length)
          : null,
      verifiedDaCount: verifiedDas.length,
    },
    backlinks: params.backlinks,
    referringDomains,
    externalProviders: params.externalProviders,
  };
}

// ========================
// CSV Parsers & Exporters
// ========================
function escapeCsv(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildRankTrackingCsv(rows: RankTrackedKeywordRow[]): string {
  const headers = [
    'Keyword',
    'Language',
    'Country',
    'City',
    'Cluster',
    'Target URL',
    'Position Source Type',
    'Provider',
    'Current Position',
    'Previous Position',
    'Delta',
    'Movement',
    'Entered Top 10',
    'Exited Top 10',
    'Clicks',
    'Impressions',
    'CTR (%)',
    'Last Updated',
  ];
  const lines = [headers.map(escapeCsv).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.keyword,
        r.language,
        r.country,
        r.city,
        r.keywordCluster,
        r.targetRoute,
        r.positionType === 'gsc_avg'
          ? 'GSC Historical Avg Position'
          : r.positionType === 'external_exact'
            ? 'Exact Location SERP Rank'
            : 'Manual Verified Position',
        r.provider,
        r.currentPosition ?? '',
        r.previousPosition ?? '',
        r.delta ?? '',
        r.movementCategory,
        r.enteredTop10 ? 'Yes' : 'No',
        r.exitedTop10 ? 'Yes' : 'No',
        r.clicks,
        r.impressions,
        r.ctr,
        r.lastUpdated,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildCompetitorGapCsv(rows: CompetitorKeywordGapRow[]): string {
  const headers = [
    'Keyword',
    'Language',
    'Country',
    'Gap Type',
    'Marassi Position',
    'Marassi Target URL',
    'Best Competitor Position',
    'Competitor Breakdown',
    'Verified Search Volume',
  ];
  const lines = [headers.map(escapeCsv).join(',')];
  for (const r of rows) {
    const breakdown = r.competitorPositions
      .map((cp) => `${cp.domain}: #${cp.position} (${cp.competitorUrl || '-'})`)
      .join(' | ');
    lines.push(
      [
        r.keyword,
        r.language,
        r.country,
        r.gapType,
        r.marassiPosition ?? '',
        r.marassiRoute ?? '',
        r.bestCompetitorPosition ?? '',
        breakdown,
        r.searchVolume ?? '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildBacklinksCsv(backlinks: DbSeoBacklink[]): string {
  const headers = [
    'Referring Domain',
    'Backlink URL',
    'Anchor Text',
    'Target URL',
    'Link Type',
    'First Seen',
    'Last Seen',
    'Link Status',
    'Referring Domain Authority',
    'Data Source',
    'Notes',
  ];
  const lines = [headers.map(escapeCsv).join(',')];
  for (const bl of backlinks) {
    const verified = isVerifiedAuthoritySource(bl.dataSource);
    lines.push(
      [
        bl.referringDomain,
        bl.backlinkUrl,
        bl.anchorText,
        bl.targetUrl,
        bl.linkType,
        bl.firstSeen,
        bl.lastSeen,
        bl.linkStatus,
        verified && bl.domainAuthority !== null ? bl.domainAuthority : '',
        bl.dataSource,
        bl.notes,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function parseCompetitorKeywordsCsv(csvText: string): {
  rows: Array<{
    keyword: string;
    language: string;
    country: string;
    position: number;
    searchVolume: number | null;
    keywordDifficulty: number | null;
    competitorUrl: string;
    estimatedTraffic: number | null;
    dataSource: string;
  }>;
  skippedCount: number;
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) return { rows: [], skippedCount: 0 };

  const headers = matrix[0].map((h) => h.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, ''));
  const hasHeader = headers.some((h) =>
    ['keyword', 'query', 'term', 'الكلمة'].includes(h)
  );
  const startIdx = hasHeader ? 1 : 0;
  const col = (aliases: string[], fallback: number) =>
    hasHeader ? headers.findIndex((h) => aliases.includes(h)) : fallback;

  const idxKw = col(['keyword', 'query', 'term', 'الكلمة'], 0);
  const idxPos = col(['position', 'rank', 'currentposition', 'الترتيب'], 1);
  const idxUrl = col(['url', 'competitorurl', 'landingpage', 'page', 'الرابط'], 2);
  const idxVol = col(['searchvolume', 'volume', 'monthlyvolume', 'حجمالبحث'], -1);
  const idxKd = col(['difficulty', 'keyworddifficulty', 'kd'], -1);
  const idxTraffic = col(['traffic', 'estimatedtraffic'], -1);
  const idxLang = col(['language', 'lang'], -1);
  const idxCountry = col(['country', 'database'], -1);
  const idxSource = col(['datasource', 'source'], -1);

  const cell = (r: string[], i: number) => (i >= 0 && i < r.length ? r[i].trim() : '');
  const rows: Array<{
    keyword: string;
    language: string;
    country: string;
    position: number;
    searchVolume: number | null;
    keywordDifficulty: number | null;
    competitorUrl: string;
    estimatedTraffic: number | null;
    dataSource: string;
  }> = [];
  let skippedCount = 0;

  for (let i = startIdx; i < matrix.length; i++) {
    const line = matrix[i];
    const keyword = cell(line, idxKw);
    const pos = Math.round(Number(cell(line, idxPos)));
    if (!keyword || !Number.isFinite(pos) || pos <= 0) {
      skippedCount += 1;
      continue;
    }
    const source = cell(line, idxSource) || 'CSV Import';
    const verified = isVerifiedAuthoritySource(source);
    const volRaw = Number(cell(line, idxVol));
    const kdRaw = Number(cell(line, idxKd));
    const trRaw = Number(cell(line, idxTraffic));

    rows.push({
      keyword,
      language:
        cell(line, idxLang).toLowerCase() === 'en'
          ? 'en'
          : /[\u0600-\u06FF]/.test(keyword)
            ? 'ar'
            : 'en',
      country: (cell(line, idxCountry) || 'EG').toUpperCase(),
      position: Math.min(1000, pos),
      searchVolume:
        verified && Number.isFinite(volRaw) && volRaw >= 0 ? Math.round(volRaw) : null,
      keywordDifficulty:
        verified && Number.isFinite(kdRaw) && kdRaw >= 0
          ? Math.min(100, Math.round(kdRaw))
          : null,
      competitorUrl: cell(line, idxUrl),
      estimatedTraffic:
        verified && Number.isFinite(trRaw) && trRaw >= 0 ? Math.round(trRaw) : null,
      dataSource: source,
    });
  }

  return { rows, skippedCount };
}

export function parseBacklinksCsv(csvText: string): {
  rows: Array<{
    referringDomain: string;
    backlinkUrl: string;
    anchorText: string;
    targetUrl: string;
    linkType: BacklinkLinkType;
    firstSeen: string;
    lastSeen: string;
    linkStatus: BacklinkLinkStatus;
    domainAuthority: number | null;
    dataSource: string;
    notes: string;
  }>;
  skippedCount: number;
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) return { rows: [], skippedCount: 0 };

  const headers = matrix[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ''));
  const hasHeader = headers.some((h) =>
    ['backlinkurl', 'sourceurl', 'referringpageurl', 'url', 'referringdomain'].includes(h)
  );
  const startIdx = hasHeader ? 1 : 0;
  const col = (aliases: string[], fallback: number) =>
    hasHeader ? headers.findIndex((h) => aliases.includes(h)) : fallback;

  const idxRefDom = col(['referringdomain', 'domain', 'sourcehost'], 0);
  const idxBacklinkUrl = col(['backlinkurl', 'sourceurl', 'referringpageurl', 'url'], 1);
  const idxAnchor = col(['anchor', 'anchortext', 'text'], 2);
  const idxTarget = col(['targeturl', 'target', 'destinationurl'], 3);
  const idxType = col(['linktype', 'type', 'rel'], 4);
  const idxFirst = col(['firstseen', 'discovered'], 5);
  const idxLast = col(['lastseen', 'lastchecked'], 6);
  const idxStatus = col(['linkstatus', 'status'], 7);
  const idxDa = col(['referringdomainauthority', 'domainauthority', 'domainrating', 'dr', 'da', 'authorityscore'], 8);
  const idxSource = col(['datasource', 'source', 'provider'], 9);
  const idxNotes = col(['notes'], -1);

  const cell = (r: string[], i: number) => (i >= 0 && i < r.length ? r[i].trim() : '');
  const rows: Array<{
    referringDomain: string;
    backlinkUrl: string;
    anchorText: string;
    targetUrl: string;
    linkType: BacklinkLinkType;
    firstSeen: string;
    lastSeen: string;
    linkStatus: BacklinkLinkStatus;
    domainAuthority: number | null;
    dataSource: string;
    notes: string;
  }> = [];
  let skippedCount = 0;

  for (let i = startIdx; i < matrix.length; i++) {
    const line = matrix[i];
    const backlinkUrl = cell(line, idxBacklinkUrl);
    const referringDomain =
      normalizeDomain(cell(line, idxRefDom)) || normalizeDomain(backlinkUrl);
    const targetUrl = cell(line, idxTarget) || '/';
    if (!referringDomain || !backlinkUrl) {
      skippedCount += 1;
      continue;
    }

    const rawType = cell(line, idxType).toLowerCase();
    const linkType: BacklinkLinkType =
      rawType === 'nofollow'
        ? 'nofollow'
        : rawType === 'sponsored'
          ? 'sponsored'
          : rawType === 'ugc'
            ? 'ugc'
            : 'dofollow';

    const rawStatus = cell(line, idxStatus).toLowerCase();
    const linkStatus: BacklinkLinkStatus =
      rawStatus === 'lost'
        ? 'lost'
        : rawStatus === 'broken'
          ? 'broken'
          : rawStatus === 'pending'
            ? 'pending'
            : 'active';

    const dataSource = cell(line, idxSource) || 'CSV Import';
    const verified = isVerifiedAuthoritySource(dataSource);
    const daNum = Number(cell(line, idxDa));
    const domainAuthority =
      verified && Number.isFinite(daNum) && daNum >= 0 && daNum <= 100
        ? Math.round(daNum)
        : null;

    rows.push({
      referringDomain,
      backlinkUrl,
      anchorText: cell(line, idxAnchor),
      targetUrl,
      linkType,
      firstSeen: cell(line, idxFirst) || new Date().toISOString().slice(0, 10),
      lastSeen: cell(line, idxLast) || new Date().toISOString().slice(0, 10),
      linkStatus,
      domainAuthority,
      dataSource,
      notes: cell(line, idxNotes),
    });
  }

  return { rows, skippedCount };
}

// ========================
// External SEO Data Providers (Real Live HTTP Adapters — Zero Mock Data)
// ========================
export const EXTERNAL_PROVIDER_META: Array<{
  provider: ExternalSeoProviderId;
  label: string;
  supportsRankTracking: boolean;
  supportsCompetitors: boolean;
  supportsBacklinks: boolean;
}> = [
  {
    provider: 'dataforseo',
    label: 'DataForSEO (Exact Location SERP & Backlinks)',
    supportsRankTracking: true,
    supportsCompetitors: true,
    supportsBacklinks: true,
  },
  {
    provider: 'serpapi',
    label: 'SerpApi (Localized Daily SERP Rank Tracker)',
    supportsRankTracking: true,
    supportsCompetitors: false,
    supportsBacklinks: false,
  },
  {
    provider: 'semrush',
    label: 'Semrush API (Competitor Keywords, Visibility & Backlinks)',
    supportsRankTracking: true,
    supportsCompetitors: true,
    supportsBacklinks: true,
  },
  {
    provider: 'ahrefs',
    label: 'Ahrefs API v3 (Referring Domains, DR & Keyword Gap)',
    supportsRankTracking: false,
    supportsCompetitors: true,
    supportsBacklinks: true,
  },
];

export async function fetchLocalizedSerpRankFromProvider(params: {
  provider: ExternalSeoProviderId;
  apiKey: string;
  accountLogin?: string;
  keyword: string;
  targetDomain: string;
  countryCode: string;
  city: string;
  language: 'ar' | 'en';
}): Promise<{ position: number; foundUrl: string; providerLabel: string }> {
  const domainClean = normalizeDomain(params.targetDomain || 'marassibrickegypt.com');
  const gl = (params.countryCode || 'eg').toLowerCase();
  const hl = params.language === 'ar' ? 'ar' : 'en';

  if (params.provider === 'serpapi') {
    const url = new URL('https://serpapi.com/search.json');
    url.searchParams.set('engine', 'google');
    url.searchParams.set('q', params.keyword);
    url.searchParams.set('gl', gl);
    url.searchParams.set('hl', hl);
    url.searchParams.set('num', '100');
    if (params.city.trim()) {
      url.searchParams.set('location', `${params.city.trim()}, Egypt`);
    }
    url.searchParams.set('api_key', params.apiKey);

    const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(15000) });
    const body = (await resp.json().catch(() => ({}))) as {
      error?: string;
      organic_results?: Array<{ position?: number; link?: string }>;
    };
    if (!resp.ok || body.error) {
      throw new Error(body.error || `SerpApi returned HTTP ${resp.status}`);
    }
    const results = Array.isArray(body.organic_results) ? body.organic_results : [];
    const hit = results.find((r) => normalizeDomain(r.link || '') === domainClean);
    return {
      position: hit?.position ? Number(hit.position) : 0,
      foundUrl: hit?.link || '',
      providerLabel: 'SerpApi',
    };
  }

  if (params.provider === 'dataforseo') {
    // Expect either "login:password" in apiKey OR accountLogin + apiKey
    const authString = params.apiKey.includes(':')
      ? params.apiKey
      : `${params.accountLogin || ''}:${params.apiKey}`;
    const basic = Buffer.from(authString).toString('base64');
    const locationName = params.city.trim()
      ? `${params.city.trim()},Egypt`
      : 'Egypt';

    const resp = await fetch(
      'https://api.dataforseo.com/v3/serp/google/organic/live/advanced',
      {
        method: 'POST',
        signal: AbortSignal.timeout(18000),
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          {
            keyword: params.keyword,
            location_name: locationName,
            language_code: hl,
            depth: 100,
          },
        ]),
      }
    );
    const body = (await resp.json().catch(() => ({}))) as {
      status_code?: number;
      status_message?: string;
      tasks?: Array<{
        status_code?: number;
        status_message?: string;
        result?: Array<{
          items?: Array<{ type?: string; rank_group?: number; url?: string; domain?: string }>;
        }>;
      }>;
    };
    if (!resp.ok || (body.status_code && body.status_code >= 40000)) {
      throw new Error(body.status_message || `DataForSEO HTTP ${resp.status}`);
    }
    const task = body.tasks?.[0];
    if (task?.status_code && task.status_code >= 40000) {
      throw new Error(task.status_message || 'DataForSEO SERP task failed.');
    }
    const items = task?.result?.[0]?.items || [];
    const hit = items.find(
      (i) =>
        i.type === 'organic' &&
        (normalizeDomain(i.domain || '') === domainClean ||
          normalizeDomain(i.url || '') === domainClean)
    );
    return {
      position: hit?.rank_group ? Number(hit.rank_group) : 0,
      foundUrl: hit?.url || '',
      providerLabel: 'DataForSEO',
    };
  }

  throw new Error(
    `Provider "${params.provider}" does not support direct real-time SERP rank lookup; use SerpApi or DataForSEO.`
  );
}

export async function fetchCompetitorDomainFromProvider(params: {
  provider: ExternalSeoProviderId;
  apiKey: string;
  domain: string;
  countryCode: string;
}): Promise<{
  keywords: Array<{
    keyword: string;
    position: number;
    searchVolume: number | null;
    keywordDifficulty: number | null;
    competitorUrl: string;
    estimatedTraffic: number | null;
    dataSource: string;
  }>;
  metrics: {
    organicKeywordsCount: number | null;
    estimatedOrganicTraffic: number | null;
    domainRating: number | null;
    dataSource: string;
    syncedAt: string;
  };
}> {
  const domain = normalizeDomain(params.domain);
  const dbRegion = (params.countryCode || 'eg').toLowerCase();

  if (params.provider === 'semrush') {
    const url = new URL('https://api.semrush.com/');
    url.searchParams.set('type', 'domain_organic');
    url.searchParams.set('key', params.apiKey);
    url.searchParams.set('domain', domain);
    url.searchParams.set('database', dbRegion);
    url.searchParams.set('display_limit', '50');
    url.searchParams.set('export_columns', 'Ph,Po,Nq,Kd,Ur,Tr');

    const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(15000) });
    const text = await resp.text();
    if (!resp.ok || text.startsWith('ERROR')) {
      throw new Error(text.slice(0, 220) || `Semrush API error (${resp.status})`);
    }
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const keywords: Array<{
      keyword: string;
      position: number;
      searchVolume: number | null;
      keywordDifficulty: number | null;
      competitorUrl: string;
      estimatedTraffic: number | null;
      dataSource: string;
    }> = [];
    let totalTraffic = 0;

    for (let i = 1; i < lines.length; i++) {
      const [ph, po, nq, kd, ur, tr] = lines[i].split(';');
      const pos = Number(po);
      if (!ph || !Number.isFinite(pos) || pos <= 0) continue;
      const trNum = Number(tr);
      if (Number.isFinite(trNum)) totalTraffic += trNum;
      keywords.push({
        keyword: ph.trim(),
        position: Math.round(pos),
        searchVolume: Number.isFinite(Number(nq)) ? Math.round(Number(nq)) : null,
        keywordDifficulty: Number.isFinite(Number(kd)) ? Math.round(Number(kd)) : null,
        competitorUrl: (ur || '').trim(),
        estimatedTraffic: Number.isFinite(trNum) ? Math.round(trNum) : null,
        dataSource: 'Semrush',
      });
    }

    return {
      keywords,
      metrics: {
        organicKeywordsCount: keywords.length,
        estimatedOrganicTraffic: Math.round(totalTraffic),
        domainRating: null,
        dataSource: 'Semrush',
        syncedAt: new Date().toISOString(),
      },
    };
  }

  if (params.provider === 'ahrefs') {
    const url = new URL('https://api.ahrefs.com/v3/site-explorer/organic-keywords');
    url.searchParams.set('target', domain);
    url.searchParams.set('country', dbRegion);
    url.searchParams.set('date', new Date().toISOString().slice(0, 10));
    url.searchParams.set('limit', '50');
    url.searchParams.set('select', 'keyword,best_position,volume,keyword_difficulty,best_position_url,sum_traffic');

    const resp = await fetch(url.toString(), {
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${params.apiKey}`, Accept: 'application/json' },
    });
    const body = (await resp.json().catch(() => ({}))) as {
      error?: string;
      keywords?: Array<{
        keyword?: string;
        best_position?: number;
        volume?: number;
        keyword_difficulty?: number;
        best_position_url?: string;
        sum_traffic?: number;
      }>;
    };
    if (!resp.ok || body.error) {
      throw new Error(body.error || `Ahrefs API returned HTTP ${resp.status}`);
    }
    const items = Array.isArray(body.keywords) ? body.keywords : [];
    const keywords = items
      .filter((k) => k.keyword && k.best_position)
      .map((k) => ({
        keyword: String(k.keyword),
        position: Math.round(Number(k.best_position)),
        searchVolume: k.volume !== undefined ? Math.round(Number(k.volume)) : null,
        keywordDifficulty:
          k.keyword_difficulty !== undefined ? Math.round(Number(k.keyword_difficulty)) : null,
        competitorUrl: String(k.best_position_url || ''),
        estimatedTraffic:
          k.sum_traffic !== undefined ? Math.round(Number(k.sum_traffic)) : null,
        dataSource: 'Ahrefs',
      }));

    return {
      keywords,
      metrics: {
        organicKeywordsCount: keywords.length,
        estimatedOrganicTraffic: keywords.reduce(
          (acc, k) => acc + (k.estimatedTraffic || 0),
          0
        ),
        domainRating: null,
        dataSource: 'Ahrefs',
        syncedAt: new Date().toISOString(),
      },
    };
  }

  throw new Error(
    `Connect Semrush or Ahrefs API to sync competitor keyword gaps automatically.`
  );
}

export async function fetchBacklinksFromProvider(params: {
  provider: ExternalSeoProviderId;
  apiKey: string;
  accountLogin?: string;
  targetDomain: string;
}): Promise<
  Array<{
    referringDomain: string;
    backlinkUrl: string;
    anchorText: string;
    targetUrl: string;
    linkType: BacklinkLinkType;
    firstSeen: string;
    lastSeen: string;
    linkStatus: BacklinkLinkStatus;
    domainAuthority: number | null;
    dataSource: string;
  }>
> {
  const domain = normalizeDomain(params.targetDomain);

  if (params.provider === 'ahrefs') {
    const url = new URL('https://api.ahrefs.com/v3/site-explorer/all-backlinks');
    url.searchParams.set('target', domain);
    url.searchParams.set('limit', '100');
    url.searchParams.set(
      'select',
      'url_from,url_to,anchor,domain_rating_source,is_nofollow,is_sponsored,is_ugc,first_seen,last_visited'
    );

    const resp = await fetch(url.toString(), {
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${params.apiKey}`, Accept: 'application/json' },
    });
    const body = (await resp.json().catch(() => ({}))) as {
      error?: string;
      backlinks?: Array<{
        url_from?: string;
        url_to?: string;
        anchor?: string;
        domain_rating_source?: number;
        is_nofollow?: boolean;
        is_sponsored?: boolean;
        is_ugc?: boolean;
        first_seen?: string;
        last_visited?: string;
      }>;
    };
    if (!resp.ok || body.error) {
      throw new Error(body.error || `Ahrefs API returned HTTP ${resp.status}`);
    }
    const items = Array.isArray(body.backlinks) ? body.backlinks : [];
    return items
      .filter((b) => b.url_from)
      .map((b) => ({
        referringDomain: normalizeDomain(b.url_from || ''),
        backlinkUrl: String(b.url_from),
        anchorText: String(b.anchor || ''),
        targetUrl: String(b.url_to || '/'),
        linkType: b.is_sponsored
          ? 'sponsored'
          : b.is_ugc
            ? 'ugc'
            : b.is_nofollow
              ? 'nofollow'
              : 'dofollow',
        firstSeen: String(b.first_seen || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
        lastSeen: String(b.last_visited || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
        linkStatus: 'active',
        domainAuthority:
          typeof b.domain_rating_source === 'number'
            ? Math.round(b.domain_rating_source)
            : null,
        dataSource: 'Ahrefs',
      }));
  }

  if (params.provider === 'semrush') {
    const url = new URL('https://api.semrush.com/analytics/v1/');
    url.searchParams.set('type', 'backlinks');
    url.searchParams.set('key', params.apiKey);
    url.searchParams.set('target', domain);
    url.searchParams.set('target_type', 'root_domain');
    url.searchParams.set('display_limit', '100');
    url.searchParams.set(
      'export_columns',
      'page_ascore,source_url,target_url,anchor,nofollow,sponsored,ugc,first_seen,last_seen'
    );
    const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(15000) });
    const text = await resp.text();
    if (!resp.ok || text.startsWith('ERROR')) {
      throw new Error(text.slice(0, 220) || `Semrush Backlinks API error (${resp.status})`);
    }
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const out: Array<{
      referringDomain: string;
      backlinkUrl: string;
      anchorText: string;
      targetUrl: string;
      linkType: BacklinkLinkType;
      firstSeen: string;
      lastSeen: string;
      linkStatus: BacklinkLinkStatus;
      domainAuthority: number | null;
      dataSource: string;
    }> = [];
    for (let i = 1; i < lines.length; i++) {
      const [ascore, srcUrl, tgtUrl, anchor, nf, sp, ugc, first, last] = lines[i].split(';');
      if (!srcUrl) continue;
      out.push({
        referringDomain: normalizeDomain(srcUrl),
        backlinkUrl: srcUrl.trim(),
        anchorText: (anchor || '').trim(),
        targetUrl: (tgtUrl || '/').trim(),
        linkType:
          sp === '1' ? 'sponsored' : ugc === '1' ? 'ugc' : nf === '1' ? 'nofollow' : 'dofollow',
        firstSeen: (first || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
        lastSeen: (last || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
        linkStatus: 'active',
        domainAuthority: Number.isFinite(Number(ascore)) ? Math.round(Number(ascore)) : null,
        dataSource: 'Semrush',
      });
    }
    return out;
  }

  throw new Error(
    `Provider "${params.provider}" backlink sync requires Ahrefs or Semrush API credentials.`
  );
}
