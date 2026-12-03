import * as cheerio from 'cheerio';
import dns from 'node:dns/promises';
import net from 'node:net';
import type {
  CrawlIssueSeverity,
  PageCwvTelemetry,
} from '../types/marassi.ts';
import {
  parseRobotsTxt,
  testUrlAgainstRobots,
} from './seoRobotsAndSitemap.ts';

export const CRAWLER_HARD_MAX_PAGES = 100;
export const CRAWLER_MIN_DELAY_MS = 150;
export const CRAWLER_COOLDOWN_MS = 180_000; // 3 minutes cooldown per run guard

const EXCLUDED_PATH_PREFIXES = [
  '/admin',
  '/api/',
  '/api',
  '/login',
  '/auth',
  '/private',
  '/assets/',
  '/src/',
  '/@',
  '/node_modules/',
];

const STATIC_EXT_REGEX =
  /\.(?:jpg|jpeg|png|webp|avif|gif|svg|ico|pdf|css|js|mjs|ts|tsx|json|xml|txt|mp4|webm|woff|woff2|ttf|eot|zip)$/i;

export interface CrawlQueueItem {
  url: string;
  path: string;
  depth: number;
  discoveredFrom: string;
}

export interface RedirectHop {
  url: string;
  statusCode: number;
  location?: string;
}

export interface AnalyzedCrawlPage {
  url: string;
  path: string;
  discoveredFrom: string;
  depth: number;
  statusCode: number;
  redirectChain: RedirectHop[];
  redirectHops: number;
  finalUrl: string;
  contentType: string;
  htmlSizeBytes: number;
  ttfbMs: number;
  loadTimeMs: number;
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  robotsMeta: string;
  xRobotsTag: string;
  h1Count: number;
  h1Texts: string[];
  h2Count: number;
  h2Texts: string[];
  wordCount: number;
  internalLinks: string[];
  externalLinks: string[];
  brokenInternalCount: number;
  brokenExternalCount: number;
  imagesTotal: number;
  imagesMissingAlt: number;
  hasViewportMeta: boolean;
  viewportBlocksZoom: boolean;
  hasSchemaJsonLd: boolean;
  schemaValid: boolean;
  schemaTypes: string[];
  isInSitemap: boolean;
  inlinksCount: number;
  cwv: PageCwvTelemetry;
}

export interface DetectedCrawlIssue {
  affectedUrl: string;
  issueType: string;
  category: string;
  severity: CrawlIssueSeverity;
  title: string;
  description: string;
  suggestedFix: string;
  evidence: Record<string, unknown>;
}

export function isPrivateOrUnsafeIp(ip: string): boolean {
  if (!ip) return true;
  const clean = ip.replace(/^::ffff:/i, '');
  if (clean === '127.0.0.1' || clean === '::1' || clean === '0.0.0.0' || clean === '::') {
    return true;
  }
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    const lower = clean.toLowerCase();
    return (
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower === '::1'
    );
  }
  return true;
}

export async function isSafeExternalUrl(rawUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      return false;
    }
    if (net.isIP(host)) {
      return !isPrivateOrUnsafeIp(host);
    }
    const resolved = await dns.lookup(host, { all: true }).catch(() => []);
    if (!resolved.length) return false;
    return resolved.every((r) => !isPrivateOrUnsafeIp(r.address));
  } catch {
    return false;
  }
}

export function isExcludedAdminOrPrivatePath(pathname: string): boolean {
  const clean = (pathname || '/').toLowerCase();
  if (STATIC_EXT_REGEX.test(clean)) return true;
  return EXCLUDED_PATH_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(prefix)
  );
}

export function normalizeInternalUrl(
  rawHref: string,
  currentPageUrl: string,
  baseOrigin: string
): { url: string; path: string; isInternal: boolean; isHttp: boolean } | null {
  const trimmed = (rawHref || '').trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('data:')
  ) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, currentPageUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    resolved.hash = '';
    const isInternal = resolved.origin === baseOrigin;
    const normPath =
      resolved.pathname.length > 1
        ? resolved.pathname.replace(/\/+$/, '')
        : '/';
    // Strip harmless cache/tracking params on internal routes; preserve query only if meaningful
    const cleanUrl = isInternal
      ? `${baseOrigin}${normPath}`
      : resolved.toString();
    return {
      url: cleanUrl,
      path: normPath,
      isInternal,
      isHttp: true,
    };
  } catch {
    return null;
  }
}

export async function fetchWithRedirectTrace(
  targetUrl: string,
  options?: { method?: 'GET' | 'HEAD'; timeoutMs?: number; maxHops?: number }
): Promise<{
  statusCode: number;
  finalUrl: string;
  redirectChain: RedirectHop[];
  headers: Headers;
  body: string;
  ttfbMs: number;
  loadTimeMs: number;
  error?: string;
}> {
  const maxHops = options?.maxHops ?? 8;
  const timeoutMs = options?.timeoutMs ?? 10000;
  const method = options?.method ?? 'GET';
  let currentUrl = targetUrl;
  const chain: RedirectHop[] = [];
  const seenHops = new Set<string>();
  const overallStart = performance.now();
  let ttfbMs = 0;

  for (let hop = 0; hop <= maxHops; hop++) {
    if (seenHops.has(currentUrl)) {
      return {
        statusCode: 0,
        finalUrl: currentUrl,
        redirectChain: chain,
        headers: new Headers(),
        body: '',
        ttfbMs: Math.round(ttfbMs),
        loadTimeMs: Math.round(performance.now() - overallStart),
        error: 'Redirect loop detected',
      };
    }
    seenHops.add(currentUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const hopStart = performance.now();
      const res = await fetch(currentUrl, {
        method,
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'MarassiSeoBot/1.0 (+https://marassibrickegypt.com)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      if (hop === 0) {
        ttfbMs = performance.now() - hopStart;
      }

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        chain.push({ url: currentUrl, statusCode: res.status, location: loc || '' });
        if (!loc) {
          clearTimeout(timer);
          return {
            statusCode: res.status,
            finalUrl: currentUrl,
            redirectChain: chain,
            headers: res.headers,
            body: '',
            ttfbMs: Math.round(ttfbMs),
            loadTimeMs: Math.round(performance.now() - overallStart),
          };
        }
        const nextUrl = new URL(loc, currentUrl).toString();
        // Verify redirect target stays safe for same-origin or external
        const parsedCurrent = new URL(currentUrl);
        const parsedNext = new URL(nextUrl);
        if (parsedCurrent.origin !== parsedNext.origin) {
          const safe = await isSafeExternalUrl(nextUrl);
          if (!safe) {
            clearTimeout(timer);
            return {
              statusCode: res.status,
              finalUrl: nextUrl,
              redirectChain: chain,
              headers: res.headers,
              body: '',
              ttfbMs: Math.round(ttfbMs),
              loadTimeMs: Math.round(performance.now() - overallStart),
              error: 'Blocked unsafe external redirect target',
            };
          }
        }
        currentUrl = nextUrl;
        clearTimeout(timer);
        continue;
      }

      const body = method === 'HEAD' ? '' : await res.text();
      clearTimeout(timer);
      return {
        statusCode: res.status,
        finalUrl: currentUrl,
        redirectChain: chain,
        headers: res.headers,
        body,
        ttfbMs: Math.round(ttfbMs),
        loadTimeMs: Math.round(performance.now() - overallStart),
      };
    } catch (err: unknown) {
      clearTimeout(timer);
      return {
        statusCode: 0,
        finalUrl: currentUrl,
        redirectChain: chain,
        headers: new Headers(),
        body: '',
        ttfbMs: Math.round(ttfbMs),
        loadTimeMs: Math.round(performance.now() - overallStart),
        error: err instanceof Error ? err.message : 'Network request failed',
      };
    }
  }

  return {
    statusCode: 0,
    finalUrl: currentUrl,
    redirectChain: chain,
    headers: new Headers(),
    body: '',
    ttfbMs: Math.round(ttfbMs),
    loadTimeMs: Math.round(performance.now() - overallStart),
    error: `Exceeded maximum redirect hops (${maxHops})`,
  };
}

export async function fetchRobotsTxtLive(baseOrigin: string): Promise<{
  statusCode: number;
  content: string;
  error?: string;
}> {
  const res = await fetchWithRedirectTrace(`${baseOrigin}/robots.txt`, {
    timeoutMs: 6000,
  });
  return {
    statusCode: res.statusCode,
    content: res.body || '',
    error: res.error,
  };
}

export async function fetchSitemapLive(baseOrigin: string): Promise<{
  statusCode: number;
  xml: string;
  urls: Array<{ loc: string; lastmod: string }>;
  error?: string;
}> {
  const res = await fetchWithRedirectTrace(`${baseOrigin}/sitemap.xml`, {
    timeoutMs: 8000,
  });
  const urls: Array<{ loc: string; lastmod: string }> = [];
  if (res.statusCode === 200 && res.body) {
    const $ = cheerio.load(res.body, { xmlMode: true });
    $('url').each((_, el) => {
      const loc = $(el).find('loc').first().text().trim();
      const lastmod = $(el).find('lastmod').first().text().trim();
      if (loc) {
        urls.push({ loc, lastmod });
      }
    });
  }
  return {
    statusCode: res.statusCode,
    xml: res.body || '',
    urls,
    error: res.error,
  };
}

export async function fetchOptionalPageSpeedInsights(
  publicUrl: string
): Promise<Partial<PageCwvTelemetry> | null> {
  // Only query PSI on public https URLs (skip 127.0.0.1 / localhost since Google PSI cannot reach local loopbacks)
  try {
    const parsed = new URL(publicUrl);
    if (
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.protocol !== 'https:'
    ) {
      return null;
    }
    const apiKey = process.env.PAGESPEED_API_KEY?.trim();
    const qs = new URLSearchParams({
      url: publicUrl,
      strategy: 'mobile',
      category: 'performance',
    });
    if (apiKey) qs.set('key', apiKey);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(
      `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${qs.toString()}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      lighthouseResult?: {
        categories?: { performance?: { score?: number } };
        audits?: Record<string, { numericValue?: number }>;
      };
    };
    const audits = data.lighthouseResult?.audits || {};
    const perfScore = data.lighthouseResult?.categories?.performance?.score;
    return {
      psiSource: 'Google PageSpeed Insights (Mobile)',
      psiPerformanceScore:
        typeof perfScore === 'number' ? Math.round(perfScore * 100) : null,
      psiLcpMs:
        typeof audits['largest-contentful-paint']?.numericValue === 'number'
          ? Math.round(audits['largest-contentful-paint'].numericValue)
          : null,
      psiCls:
        typeof audits['cumulative-layout-shift']?.numericValue === 'number'
          ? Number(audits['cumulative-layout-shift'].numericValue.toFixed(3))
          : null,
      psiFcpMs:
        typeof audits['first-contentful-paint']?.numericValue === 'number'
          ? Math.round(audits['first-contentful-paint'].numericValue)
          : null,
      psiInpMs:
        typeof audits['interaction-to-next-paint']?.numericValue === 'number'
          ? Math.round(audits['interaction-to-next-paint'].numericValue)
          : null,
    };
  } catch {
    return null;
  }
}

export function analyzeHtmlPage(params: {
  url: string;
  path: string;
  discoveredFrom: string;
  depth: number;
  baseOrigin: string;
  statusCode: number;
  redirectChain: RedirectHop[];
  finalUrl: string;
  headers: Headers;
  body: string;
  ttfbMs: number;
  loadTimeMs: number;
  isInSitemap: boolean;
}): AnalyzedCrawlPage {
  const htmlBytes = Buffer.byteLength(params.body || '', 'utf8');
  const contentType = params.headers.get('content-type') || '';
  const xRobotsTag = params.headers.get('x-robots-tag') || '';
  const compressionEncoding = params.headers.get('content-encoding') || 'none';
  const cacheControl = params.headers.get('cache-control') || '';

  const $ = cheerio.load(params.body || '');

  const metaTitle = $('title').first().text().trim();
  const metaDescription = (
    $('meta[name="description"]').attr('content') || ''
  ).trim();
  const canonicalUrl = (
    $('link[rel="canonical"]').attr('href') || ''
  ).trim();
  const robotsMeta = (
    $('meta[name="robots"]').attr('content') || ''
  ).trim();

  const viewportAttr = (
    $('meta[name="viewport"]').attr('content') || ''
  ).trim();
  const hasViewportMeta = Boolean(viewportAttr);
  const viewportBlocksZoom =
    /user-scalable\s*=\s*no|user-scalable\s*=\s*0/i.test(viewportAttr) ||
    /maximum-scale\s*=\s*1(\.0)?(?:\s|,|$)/i.test(viewportAttr);

  const h1Texts: string[] = [];
  $('h1').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (t) h1Texts.push(t);
  });

  const h2Texts: string[] = [];
  $('h2').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (t) h2Texts.push(t);
  });

  // Images inspection (check alt text and explicit width/height for CLS)
  let imagesTotal = 0;
  let imagesMissingAlt = 0;
  let imagesMissingDimensions = 0;
  $('img').each((_, el) => {
    imagesTotal++;
    const alt = $(el).attr('alt');
    const role = ($(el).attr('role') || '').toLowerCase();
    if (role !== 'presentation' && (alt === undefined || alt.trim() === '')) {
      imagesMissingAlt++;
    }
    const w = $(el).attr('width');
    const h = $(el).attr('height');
    if (!w || !h) {
      imagesMissingDimensions++;
    }
  });

  // Links extraction
  const internalSet = new Set<string>();
  const externalSet = new Set<string>();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    const norm = normalizeInternalUrl(href, params.finalUrl || params.url, params.baseOrigin);
    if (!norm) return;
    if (norm.isInternal) {
      if (!isExcludedAdminOrPrivatePath(norm.path)) {
        internalSet.add(norm.url);
      }
    } else {
      externalSet.add(norm.url);
    }
  });

  // Structured Data JSON-LD inspection
  let hasSchemaJsonLd = false;
  let schemaValid = false;
  const schemaTypes: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html()?.trim() || '';
    if (!raw) return;
    hasSchemaJsonLd = true;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        schemaValid = true;
        if (typeof parsed['@type'] === 'string') {
          schemaTypes.push(parsed['@type']);
        } else if (Array.isArray(parsed['@graph'])) {
          for (const g of parsed['@graph']) {
            if (g && typeof g === 'object' && typeof (g as Record<string, unknown>)['@type'] === 'string') {
              schemaTypes.push((g as Record<string, unknown>)['@type'] as string);
            }
          }
        }
      }
    } catch {
      schemaValid = false;
    }
  });

  // Render-blocking & preload CWV signals measured from real HTML
  let renderBlockingScripts = 0;
  $('head script[src]').each((_, el) => {
    const hasAsync = $(el).attr('async') !== undefined;
    const hasDefer = $(el).attr('defer') !== undefined;
    const type = ($(el).attr('type') || '').toLowerCase();
    if (!hasAsync && !hasDefer && type !== 'module') {
      renderBlockingScripts++;
    }
  });
  let renderBlockingStylesheets = 0;
  $('head link[rel="stylesheet"]').each((_, el) => {
    const media = ($(el).attr('media') || '').toLowerCase();
    if (media !== 'print') renderBlockingStylesheets++;
  });
  const heroPreloadPresent = $('head link[rel="preload"][as="image"]').length > 0;

  const textWords = $('body')
    .text()
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean).length;

  return {
    url: params.url,
    path: params.path,
    discoveredFrom: params.discoveredFrom,
    depth: params.depth,
    statusCode: params.statusCode,
    redirectChain: params.redirectChain,
    redirectHops: params.redirectChain.length,
    finalUrl: params.finalUrl,
    contentType,
    htmlSizeBytes: htmlBytes,
    ttfbMs: params.ttfbMs,
    loadTimeMs: params.loadTimeMs,
    metaTitle,
    metaDescription,
    canonicalUrl,
    robotsMeta,
    xRobotsTag,
    h1Count: h1Texts.length,
    h1Texts,
    h2Count: h2Texts.length,
    h2Texts,
    wordCount: textWords,
    internalLinks: Array.from(internalSet),
    externalLinks: Array.from(externalSet),
    brokenInternalCount: 0,
    brokenExternalCount: 0,
    imagesTotal,
    imagesMissingAlt,
    hasViewportMeta,
    viewportBlocksZoom,
    hasSchemaJsonLd,
    schemaValid,
    schemaTypes,
    isInSitemap: params.isInSitemap,
    inlinksCount: 0,
    cwv: {
      ttfbMs: params.ttfbMs,
      loadTimeMs: params.loadTimeMs,
      htmlSizeKb: Number((htmlBytes / 1024).toFixed(1)),
      renderBlockingScripts,
      renderBlockingStylesheets,
      heroPreloadPresent,
      imagesMissingDimensions,
      compressionEncoding,
      cacheControl,
    },
  };
}

export function auditAnalyzedCrawlRun(params: {
  baseOrigin: string;
  pages: AnalyzedCrawlPage[];
  robotsCheck: { statusCode: number; content: string; error?: string };
  sitemapCheck: { statusCode: number; xml: string; urls: Array<{ loc: string; lastmod: string }>; error?: string };
  internalLinkStatuses: Map<string, { statusCode: number; error?: string }>;
  externalLinkStatuses: Map<string, { statusCode: number; error?: string }>;
  internalInlinksCount: Map<string, number>;
}): DetectedCrawlIssue[] {
  const issues: DetectedCrawlIssue[] = [];
  const baseUrlObj = new URL(params.baseOrigin);

  // 13. Robots.txt Live Audit
  if (params.robotsCheck.statusCode !== 200 || !params.robotsCheck.content.trim()) {
    issues.push({
      affectedUrl: `${params.baseOrigin}/robots.txt`,
      issueType: 'Robots.txt Missing or Unreachable',
      category: 'Robots.txt',
      severity: 'critical',
      title: 'robots.txt returned non-200 status or empty body',
      description: `GET /robots.txt returned HTTP ${params.robotsCheck.statusCode}${params.robotsCheck.error ? ` (${params.robotsCheck.error})` : ''}.`,
      suggestedFix: 'Configure and save a valid robots.txt in the Robots & Crawl Governance panel.',
      evidence: { statusCode: params.robotsCheck.statusCode },
    });
  } else {
    const parsedRobots = parseRobotsTxt(params.robotsCheck.content);
    const rootTest = testUrlAgainstRobots(params.robotsCheck.content, '/', 'Googlebot');
    if (!rootTest.allowed) {
      issues.push({
        affectedUrl: `${params.baseOrigin}/robots.txt`,
        issueType: 'Robots.txt Blocking Root',
        category: 'Robots.txt',
        severity: 'critical',
        title: 'robots.txt blocks search engines from crawling homepage (/)',
        description: `Rule "${rootTest.matchedRule}" blocks crawling of the root site.`,
        suggestedFix: 'Remove "Disallow: /" under User-agent: * and allow public routes.',
        evidence: { matchedRule: rootTest.matchedRule },
      });
    }
    if (parsedRobots.sitemaps.length === 0) {
      issues.push({
        affectedUrl: `${params.baseOrigin}/robots.txt`,
        issueType: 'Robots.txt Missing Sitemap',
        category: 'Robots.txt',
        severity: 'medium',
        title: 'robots.txt is missing Sitemap directive',
        description: 'No Sitemap: https://... directive was found in live /robots.txt.',
        suggestedFix: `Add "Sitemap: ${params.baseOrigin}/sitemap.xml" to robots.txt.`,
        evidence: {},
      });
    }
    const adminTest = testUrlAgainstRobots(params.robotsCheck.content, '/admin', 'Googlebot');
    if (adminTest.allowed) {
      issues.push({
        affectedUrl: `${params.baseOrigin}/robots.txt`,
        issueType: 'Robots.txt Exposing Admin Path',
        category: 'Robots.txt',
        severity: 'medium',
        title: 'robots.txt does not explicitly disallow /admin',
        description: 'Crawlers are not instructed to skip /admin.',
        suggestedFix: 'Add "Disallow: /admin" and "Disallow: /api/" under User-agent: *.',
        evidence: {},
      });
    }
  }

  // 14. XML Sitemap Live Audit
  if (params.sitemapCheck.statusCode !== 200 || !params.sitemapCheck.xml.includes('<urlset')) {
    issues.push({
      affectedUrl: `${params.baseOrigin}/sitemap.xml`,
      issueType: 'XML Sitemap Invalid or Unreachable',
      category: 'XML Sitemap',
      severity: 'critical',
      title: 'XML Sitemap is unreachable or invalid XML',
      description: `GET /sitemap.xml returned HTTP ${params.sitemapCheck.statusCode}.`,
      suggestedFix: 'Verify /sitemap.xml handler and confirm database connectivity.',
      evidence: { statusCode: params.sitemapCheck.statusCode },
    });
  } else if (params.sitemapCheck.urls.length === 0) {
    issues.push({
      affectedUrl: `${params.baseOrigin}/sitemap.xml`,
      issueType: 'XML Sitemap Empty',
      category: 'XML Sitemap',
      severity: 'high',
      title: 'XML Sitemap contains zero <url> entries',
      description: 'Live /sitemap.xml returned valid XML structure but zero URLs.',
      suggestedFix: 'Publish at least core pages/products so sitemap lists indexable URLs.',
      evidence: {},
    });
  } else {
    const distinctLastmods = new Set(
      params.sitemapCheck.urls.map((u) => u.lastmod).filter(Boolean)
    );
    const missingLastmod = params.sitemapCheck.urls.filter((u) => !u.lastmod).length;
    if (missingLastmod > 0) {
      issues.push({
        affectedUrl: `${params.baseOrigin}/sitemap.xml`,
        issueType: 'Sitemap Missing Lastmod',
        category: 'XML Sitemap',
        severity: 'low',
        title: `${missingLastmod} sitemap URL(s) have no <lastmod> timestamp`,
        description: 'Adding accurate lastmod timestamps helps search engines prioritize recrawls.',
        suggestedFix: 'Ensure products, projects, and SEO pages carry updated timestamps.',
        evidence: { missingLastmod, distinctLastmods: Array.from(distinctLastmods) },
      });
    }
  }

  // Track titles & descriptions across crawled 200 indexable pages for checks #9 & #10
  const titleMap = new Map<string, string[]>();
  const descMap = new Map<string, string[]>();
  const sitemapPathSet = new Set(
    params.sitemapCheck.urls.map((u) => {
      try {
        const p = new URL(u.loc).pathname;
        return p.length > 1 ? p.replace(/\/+$/, '') : '/';
      } catch {
        return '';
      }
    })
  );

  for (const page of params.pages) {
    // Update inlinksCount from crawled link graph
    const inlinks = params.internalInlinksCount.get(page.url) ?? 0;
    page.inlinksCount = inlinks;

    // 1 & 2 & 3. HTTP Status Codes, 404, 5xx
    if (page.statusCode === 0 || page.statusCode >= 500) {
      issues.push({
        affectedUrl: page.url,
        issueType: '5xx Server Error / Network Failure',
        category: '5xx Errors',
        severity: 'critical',
        title: `Server error HTTP ${page.statusCode || 'ERR'} on ${page.path}`,
        description: `Crawling ${page.url} returned status ${page.statusCode || 'network timeout'}.`,
        suggestedFix: 'Inspect server logs and verify route/database error handling.',
        evidence: { statusCode: page.statusCode, discoveredFrom: page.discoveredFrom },
      });
      continue;
    }

    if (page.statusCode === 404 || page.statusCode === 410) {
      issues.push({
        affectedUrl: page.url,
        issueType: `${page.statusCode} Not Found`,
        category: '404 Pages',
        severity: 'critical',
        title: `Broken destination HTTP ${page.statusCode} on ${page.path}`,
        description: `Discovered from ${page.discoveredFrom || 'seed'}, ${page.path} returned ${page.statusCode}.`,
        suggestedFix: 'Fix the internal link or configure a 301 redirect in Redirects Manager.',
        evidence: { statusCode: page.statusCode, discoveredFrom: page.discoveredFrom },
      });
      continue;
    }

    // 4. Redirect Chains
    if (page.redirectHops > 1) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Redirect Chain',
        category: 'Redirect Chains',
        severity: 'high',
        title: `Multi-hop redirect chain (${page.redirectHops} hops) on ${page.path}`,
        description: `URL redirected ${page.redirectHops} times before reaching ${page.finalUrl}.`,
        suggestedFix: 'Point links and redirects directly to the final canonical destination URL.',
        evidence: { chain: page.redirectChain },
      });
    } else if (page.redirectHops === 1) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Redirected URL Linked Internally',
        category: 'HTTP Status Codes',
        severity: 'medium',
        title: `Linked URL ${page.path} triggers redirect to ${page.finalUrl}`,
        description: 'Internal links or sitemap URLs should point directly to the 200 canonical URL.',
        suggestedFix: 'Update internal links to reference the final URL directly.',
        evidence: { chain: page.redirectChain },
      });
    }

    if (page.statusCode < 200 || page.statusCode >= 300) {
      issues.push({
        affectedUrl: page.url,
        issueType: `HTTP ${page.statusCode}`,
        category: 'HTTP Status Codes',
        severity: 'high',
        title: `Unexpected HTTP status ${page.statusCode} on ${page.path}`,
        description: `Expected HTTP 200 OK but received ${page.statusCode}.`,
        suggestedFix: 'Verify route availability and redirect rules.',
        evidence: { statusCode: page.statusCode },
      });
      continue;
    }

    const isNoindex =
      /noindex/i.test(page.robotsMeta) || /noindex/i.test(page.xRobotsTag);

    // 12. Noindex Issues
    if (isNoindex && page.isInSitemap) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Noindex Page in Sitemap',
        category: 'Noindex Issues',
        severity: 'critical',
        title: `Page ${page.path} is in XML Sitemap but marked noindex`,
        description: `Robots directive (${page.robotsMeta || page.xRobotsTag}) conflicts with sitemap inclusion.`,
        suggestedFix: 'Either remove noindex in On-Page SEO Studio or exclude this route from sitemap.xml.',
        evidence: { robotsMeta: page.robotsMeta, xRobotsTag: page.xRobotsTag },
      });
    } else if (isNoindex && !page.path.startsWith('/admin')) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Published Page Marked Noindex',
        category: 'Noindex Issues',
        severity: 'high',
        title: `Public route ${page.path} is blocked from indexing (noindex)`,
        description: `Meta robots or X-Robots-Tag contains noindex on ${page.path}.`,
        suggestedFix: 'If this page should rank in Google, uncheck noindex and republish in On-Page SEO Studio.',
        evidence: { robotsMeta: page.robotsMeta, xRobotsTag: page.xRobotsTag },
      });
    }

    // 5. Broken Internal Links on this page
    const brokenInternals: Array<{ url: string; statusCode: number; error?: string }> = [];
    for (const target of page.internalLinks) {
      const st = params.internalLinkStatuses.get(target);
      if (st && (st.statusCode === 0 || st.statusCode >= 400)) {
        brokenInternals.push({ url: target, statusCode: st.statusCode, error: st.error });
      }
    }
    page.brokenInternalCount = brokenInternals.length;
    if (brokenInternals.length > 0) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Broken Internal Links',
        category: 'Broken Internal Links',
        severity: 'critical',
        title: `${brokenInternals.length} broken internal link(s) found on ${page.path}`,
        description: `Links pointing to ${brokenInternals.map((b) => `${b.url} (${b.statusCode})`).slice(0, 3).join(', ')} returned error status.`,
        suggestedFix: 'Update broken <a href> targets in Internal Links or create 301 redirects.',
        evidence: { brokenInternals },
      });
    }

    // 6. Broken External Links on this page
    const brokenExternals: Array<{ url: string; statusCode: number; error?: string }> = [];
    for (const target of page.externalLinks) {
      const st = params.externalLinkStatuses.get(target);
      if (st && (st.statusCode === 0 || st.statusCode >= 400)) {
        brokenExternals.push({ url: target, statusCode: st.statusCode, error: st.error });
      }
    }
    page.brokenExternalCount = brokenExternals.length;
    if (brokenExternals.length > 0) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Broken External Links',
        category: 'Broken External Links',
        severity: 'medium',
        title: `${brokenExternals.length} unreachable or broken external link(s) on ${page.path}`,
        description: `External URLs returned errors: ${brokenExternals.map((b) => `${b.url} (${b.statusCode || b.error})`).slice(0, 3).join(', ')}.`,
        suggestedFix: 'Verify the external URLs or remove outdated outbound references.',
        evidence: { brokenExternals },
      });
    }

    // 7. Missing / Suboptimal Meta Titles
    if (!page.metaTitle) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Missing Meta Title',
        category: 'Missing Meta Titles',
        severity: 'critical',
        title: `Missing <title> tag on ${page.path}`,
        description: 'No <title> element was found in the rendered HTML response.',
        suggestedFix: 'Add a unique 30–65 character Meta Title in On-Page SEO Studio and Publish.',
        evidence: {},
      });
    } else {
      const normTitle = page.metaTitle.trim().toLowerCase();
      const arr = titleMap.get(normTitle) || [];
      arr.push(page.url);
      titleMap.set(normTitle, arr);
      if (page.metaTitle.length < 20 || page.metaTitle.length > 65) {
        issues.push({
          affectedUrl: page.url,
          issueType: 'Meta Title Length',
          category: 'Missing Meta Titles',
          severity: 'low',
          title: `Meta Title length (${page.metaTitle.length} chars) outside 20–65 ideal range`,
          description: `Title "${page.metaTitle}" may truncate or under-describe in Google SERPs.`,
          suggestedFix: 'Refine Meta Title to 30–65 characters.',
          evidence: { length: page.metaTitle.length, title: page.metaTitle },
        });
      }
    }

    // 8. Missing / Suboptimal Meta Descriptions
    if (!page.metaDescription) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Missing Meta Description',
        category: 'Missing Meta Descriptions',
        severity: 'high',
        title: `Missing meta description on ${page.path}`,
        description: 'No <meta name="description"> tag was present on this crawled page.',
        suggestedFix: 'Write a 120–160 character description in On-Page SEO Studio and Publish.',
        evidence: {},
      });
    } else {
      const normDesc = page.metaDescription.trim().toLowerCase();
      const arr = descMap.get(normDesc) || [];
      arr.push(page.url);
      descMap.set(normDesc, arr);
      if (page.metaDescription.length < 60 || page.metaDescription.length > 165) {
        issues.push({
          affectedUrl: page.url,
          issueType: 'Meta Description Length',
          category: 'Missing Meta Descriptions',
          severity: 'low',
          title: `Meta Description (${page.metaDescription.length} chars) outside 60–165 range`,
          description: 'Search snippets perform best between 120 and 160 characters.',
          suggestedFix: 'Adjust Meta Description length in On-Page SEO Studio.',
          evidence: { length: page.metaDescription.length },
        });
      }
    }

    // 11. Canonical Errors
    if (!page.canonicalUrl) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Missing Canonical Tag',
        category: 'Canonical Errors',
        severity: 'high',
        title: `Missing <link rel="canonical"> on ${page.path}`,
        description: 'No canonical URL tag was found in <head>.',
        suggestedFix: 'Set an absolute https:// canonical URL matching the preferred domain.',
        evidence: {},
      });
    } else {
      try {
        const canonParsed = new URL(page.canonicalUrl);
        if (canonParsed.protocol !== 'https:' && canonParsed.protocol !== 'http:') {
          throw new Error('Invalid protocol');
        }
        const canonPath =
          canonParsed.pathname.length > 1
            ? canonParsed.pathname.replace(/\/+$/, '')
            : '/';
        if (canonPath !== page.path) {
          issues.push({
            affectedUrl: page.url,
            issueType: 'Canonical Points to Different Path',
            category: 'Canonical Errors',
            severity: 'medium',
            title: `Canonical URL points to ${canonPath} instead of ${page.path}`,
            description: `Canonical (${page.canonicalUrl}) differs from crawled path (${page.path}).`,
            suggestedFix: 'Verify whether this page should self-canonicalize or be excluded from sitemap.',
            evidence: { canonicalUrl: page.canonicalUrl, path: page.path },
          });
        } else if (
          baseUrlObj.hostname !== '127.0.0.1' &&
          baseUrlObj.hostname !== 'localhost' &&
          canonParsed.host !== baseUrlObj.host
        ) {
          issues.push({
            affectedUrl: page.url,
            issueType: 'Canonical Host Mismatch',
            category: 'Canonical Errors',
            severity: 'medium',
            title: `Canonical host (${canonParsed.host}) differs from crawled host (${baseUrlObj.host})`,
            description: `Self-referencing canonical uses ${canonParsed.host}. Ensure APP_URL matches production domain.`,
            suggestedFix: 'Confirm canonical domain consistency across all pages and sitemap.xml.',
            evidence: { canonicalHost: canonParsed.host, crawledHost: baseUrlObj.host },
          });
        }
      } catch {
        issues.push({
          affectedUrl: page.url,
          issueType: 'Invalid Canonical URL',
          category: 'Canonical Errors',
          severity: 'high',
          title: `Malformed canonical URL "${page.canonicalUrl}" on ${page.path}`,
          description: 'Canonical URL must be an absolute https:// URL.',
          suggestedFix: 'Fix the Canonical URL field in On-Page SEO Studio.',
          evidence: { canonicalUrl: page.canonicalUrl },
        });
      }
    }

    // 14b. Crawl-to-Sitemap Cross Check
    if (!isNoindex && !sitemapPathSet.has(page.path) && page.path !== '/') {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Indexable Page Missing from Sitemap',
        category: 'XML Sitemap',
        severity: 'medium',
        title: `Indexable page ${page.path} is not listed in /sitemap.xml`,
        description: 'This crawled HTTP 200 page is indexable but absent from the XML Sitemap.',
        suggestedFix: 'Ensure this route is published in seo_settings or products/projects catalog.',
        evidence: { path: page.path },
      });
    }

    // 15. H1/H2 Structure
    if (page.h1Count === 0) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Missing H1 Heading',
        category: 'H1/H2 Structure',
        severity: 'high',
        title: `Missing <h1> heading on ${page.path}`,
        description: 'No <h1> element was detected in the rendered HTML document.',
        suggestedFix: 'Configure a clear primary H1 heading in On-Page SEO Studio.',
        evidence: {},
      });
    } else if (page.h1Count > 1) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Multiple H1 Headings',
        category: 'H1/H2 Structure',
        severity: 'medium',
        title: `${page.h1Count} <h1> headings found on ${page.path}`,
        description: 'Each page should maintain one semantic <h1> headline followed by <h2> sections.',
        suggestedFix: 'Convert secondary headings to <h2> tags.',
        evidence: { h1Texts: page.h1Texts },
      });
    }
    if (page.h2Count === 0) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Missing H2 Subheadings',
        category: 'H1/H2 Structure',
        severity: 'low',
        title: `No <h2> subheadings found on ${page.path}`,
        description: 'Adding structured H2 headings improves topical scannability for search engines.',
        suggestedFix: 'Add 2–4 topical H2 headings in On-Page SEO Studio.',
        evidence: {},
      });
    }

    // 16. Image Alt Text
    if (page.imagesMissingAlt > 0) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Missing Image Alt Text',
        category: 'Image Alt Text',
        severity: 'medium',
        title: `${page.imagesMissingAlt} image(s) missing descriptive alt text on ${page.path}`,
        description: `${page.imagesMissingAlt} of ${page.imagesTotal} <img> elements lack non-empty alt attributes.`,
        suggestedFix: 'Set descriptive Arabic/English Image Alt Text in On-Page SEO Studio.',
        evidence: { imagesTotal: page.imagesTotal, imagesMissingAlt: page.imagesMissingAlt },
      });
    }

    // 17. Orphan Pages (indexable non-root page with 0 internal inbound links from crawled pages)
    if (page.path !== '/' && !isNoindex && inlinks === 0) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Orphan Page',
        category: 'Orphan Pages',
        severity: 'high',
        title: `Orphan page detected: ${page.path} has 0 internal inbound links`,
        description: 'This page was not linked to by any other crawled page via HTML <a href>.',
        suggestedFix: 'Add internal navigation or contextual links from the homepage or related pages.',
        evidence: { inlinksCount: inlinks },
      });
    }

    // 18. Internal Linking
    if (page.internalLinks.length < 2) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Weak Internal Linking',
        category: 'Internal Linking',
        severity: 'medium',
        title: `Low internal link count (${page.internalLinks.length}) on ${page.path}`,
        description: 'Pages with fewer than 2 outgoing internal links pass minimal PageRank.',
        suggestedFix: 'Add 2–4 contextual Internal Links in On-Page SEO Studio.',
        evidence: { internalLinksCount: page.internalLinks.length },
      });
    }

    // 19. Structured Data
    if (!page.hasSchemaJsonLd) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Missing Schema.org JSON-LD',
        category: 'Structured Data',
        severity: 'medium',
        title: `No JSON-LD structured data found on ${page.path}`,
        description: 'Rich results (Product, Organization, Article, BreadcrumbList) require valid JSON-LD.',
        suggestedFix: 'Add or auto-generate valid Schema.org JSON-LD in On-Page SEO Studio.',
        evidence: {},
      });
    } else if (!page.schemaValid) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Invalid JSON-LD Syntax',
        category: 'Structured Data',
        severity: 'critical',
        title: `Malformed JSON-LD structured data on ${page.path}`,
        description: 'A <script type="application/ld+json"> block failed JSON.parse validation.',
        suggestedFix: 'Validate and fix the JSON-LD syntax in On-Page SEO Studio.',
        evidence: {},
      });
    }

    // 20. Mobile SEO
    if (!page.hasViewportMeta) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Missing Mobile Viewport Meta',
        category: 'Mobile SEO',
        severity: 'critical',
        title: `Missing <meta name="viewport"> on ${page.path}`,
        description: 'Mobile-first indexing requires responsive viewport configuration.',
        suggestedFix: 'Ensure <meta name="viewport" content="width=device-width, initial-scale=1.0"> is present.',
        evidence: {},
      });
    } else if (page.viewportBlocksZoom) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Viewport Disables Pinch Zoom',
        category: 'Mobile SEO',
        severity: 'medium',
        title: `Viewport blocks user zoom on ${page.path}`,
        description: 'user-scalable=no or maximum-scale=1 hurts mobile accessibility & Lighthouse Mobile SEO.',
        suggestedFix: 'Remove user-scalable=no and maximum-scale=1 from viewport meta.',
        evidence: {},
      });
    }

    // 21. Core Web Vitals (Real HTML & Server Telemetry + optional PSI)
    if (page.cwv.imagesMissingDimensions > 0) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'CLS Risk — Images Missing Width/Height',
        category: 'Core Web Vitals',
        severity: 'medium',
        title: `${page.cwv.imagesMissingDimensions} image(s) lack width/height attributes on ${page.path}`,
        description: 'Images without explicit width and height cause Cumulative Layout Shift (CLS).',
        suggestedFix: 'Add explicit width and height attributes on rendered <img> tags.',
        evidence: { imagesMissingDimensions: page.cwv.imagesMissingDimensions },
      });
    }
    if (page.cwv.renderBlockingScripts > 0) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Render-Blocking Scripts in Head',
        category: 'Core Web Vitals',
        severity: 'medium',
        title: `${page.cwv.renderBlockingScripts} render-blocking <script> in <head> on ${page.path}`,
        description: 'Synchronous scripts in <head> delay First Contentful Paint (FCP) and LCP.',
        suggestedFix: 'Add defer, async, or type="module" to non-critical head scripts.',
        evidence: { renderBlockingScripts: page.cwv.renderBlockingScripts },
      });
    }
    if (page.path === '/' && !page.cwv.heroPreloadPresent) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'LCP Hero Preload Missing',
        category: 'Core Web Vitals',
        severity: 'low',
        title: 'Hero image preload hint missing on homepage',
        description: 'Preloading the primary LCP hero image speeds up Largest Contentful Paint.',
        suggestedFix: 'Keep <link rel="preload" as="image" fetchpriority="high"> in index.html.',
        evidence: {},
      });
    }

    // 22. Page Speed (Real Measured TTFB & Payload)
    if (page.ttfbMs > 600) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Slow Server TTFB',
        category: 'Page Speed',
        severity: page.ttfbMs > 1200 ? 'high' : 'medium',
        title: `Slow TTFB (${page.ttfbMs} ms) measured on ${page.path}`,
        description: `Measured Time To First Byte was ${page.ttfbMs} ms (target < 600 ms).`,
        suggestedFix: 'Cache public site-data queries in memory/Redis and optimize DB roundtrips.',
        evidence: { ttfbMs: page.ttfbMs, loadTimeMs: page.loadTimeMs },
      });
    }
    if (page.htmlSizeBytes > 250_000) {
      issues.push({
        affectedUrl: page.url,
        issueType: 'Heavy HTML Document Size',
        category: 'Page Speed',
        severity: 'low',
        title: `HTML payload is ${page.cwv.htmlSizeKb} KB on ${page.path}`,
        description: 'Oversized HTML responses increase download and parse time on mobile connections.',
        suggestedFix: 'Ensure compression middleware is active and avoid inline base64 blobs in HTML.',
        evidence: { htmlSizeBytes: page.htmlSizeBytes },
      });
    }
  }

  // 9. Cross-page Duplicate Titles
  for (const [, urls] of titleMap.entries()) {
    if (urls.length > 1) {
      for (const u of urls) {
        issues.push({
          affectedUrl: u,
          issueType: 'Duplicate Meta Title',
          category: 'Duplicate Titles',
          severity: 'high',
          title: `Duplicate <title> shared across ${urls.length} pages`,
          description: `Same Meta Title appears on: ${urls.join(', ')}.`,
          suggestedFix: 'Assign a unique, keyword-targeted Meta Title to each route in On-Page SEO Studio.',
          evidence: { duplicateUrls: urls },
        });
      }
    }
  }

  // 10. Cross-page Duplicate Descriptions
  for (const [, urls] of descMap.entries()) {
    if (urls.length > 1) {
      for (const u of urls) {
        issues.push({
          affectedUrl: u,
          issueType: 'Duplicate Meta Description',
          category: 'Duplicate Descriptions',
          severity: 'medium',
          title: `Duplicate meta description shared across ${urls.length} pages`,
          description: `Same Meta Description appears on: ${urls.join(', ')}.`,
          suggestedFix: 'Write distinct, page-specific Meta Descriptions for each route.',
          evidence: { duplicateUrls: urls },
        });
      }
    }
  }

  return issues;
}
