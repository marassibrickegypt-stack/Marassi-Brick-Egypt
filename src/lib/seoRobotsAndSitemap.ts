import type {
  DbProduct,
  DbProject,
  DbSeoRedirect,
  DbSeoSetting,
  DbSiteConfig,
  RobotsValidationResult,
  SitemapValidationReport,
} from '../types/marassi.ts';
import { toProjectSlug } from './seoIntelligence.ts';

export function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDateOnly(val: string | Date | null | undefined): string {
  if (!val) return '';
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

function maxIsoDate(
  ...values: Array<string | Date | null | undefined>
): string {
  let latestMs = 0;
  for (const v of values) {
    if (!v) continue;
    const d = v instanceof Date ? v : new Date(v);
    const t = d.getTime();
    if (!Number.isNaN(t) && t > latestMs) {
      latestMs = t;
    }
  }
  return latestMs > 0 ? new Date(latestMs).toISOString().split('T')[0] : '';
}

function normalizePath(p: string): string {
  const clean = (p || '/').trim();
  if (!clean) return '/';
  const withLeading = clean.startsWith('/') ? clean : `/${clean}`;
  return withLeading.length > 1 ? withLeading.replace(/\/+$/, '') : '/';
}

export interface ParsedRobotsRule {
  type: 'allow' | 'disallow';
  pattern: string;
}

export interface ParsedRobotsGroup {
  agents: string[];
  rules: ParsedRobotsRule[];
  crawlDelaySeconds: number | null;
}

export interface ParsedRobotsTxt {
  groups: ParsedRobotsGroup[];
  sitemaps: string[];
  syntaxIssues: string[];
}

export function parseRobotsTxt(content: string): ParsedRobotsTxt {
  const lines = (content || '').split(/\r?\n/);
  const groups: ParsedRobotsGroup[] = [];
  const sitemaps: string[] = [];
  const syntaxIssues: string[] = [];

  let currentGroup: ParsedRobotsGroup | null = null;
  let lastLineWasAgent = false;

  lines.forEach((rawLine, index) => {
    const noComment = rawLine.replace(/#.*$/, '').trim();
    if (!noComment) return;

    const colonIdx = noComment.indexOf(':');
    if (colonIdx === -1) {
      syntaxIssues.push(`Line ${index + 1}: Missing ":" separator ("${noComment}")`);
      return;
    }

    const key = noComment.slice(0, colonIdx).trim().toLowerCase();
    const val = noComment.slice(colonIdx + 1).trim();

    if (key === 'user-agent') {
      if (!val) {
        syntaxIssues.push(`Line ${index + 1}: Empty User-agent value`);
        return;
      }
      if (!currentGroup || !lastLineWasAgent) {
        currentGroup = { agents: [], rules: [], crawlDelaySeconds: null };
        groups.push(currentGroup);
      }
      currentGroup.agents.push(val.toLowerCase());
      lastLineWasAgent = true;
      return;
    }

    lastLineWasAgent = false;

    if (key === 'sitemap') {
      if (!/^https?:\/\//i.test(val)) {
        syntaxIssues.push(`Line ${index + 1}: Sitemap URL must start with http:// or https://`);
      } else {
        sitemaps.push(val);
      }
      return;
    }

    if (!currentGroup) {
      syntaxIssues.push(`Line ${index + 1}: Directive "${key}" specified before any User-agent`);
      return;
    }

    if (key === 'allow' || key === 'disallow') {
      if (val && !val.startsWith('/')) {
        syntaxIssues.push(
          `Line ${index + 1}: Path pattern "${val}" under ${key} should start with "/"`
        );
      }
      if (val) {
        currentGroup.rules.push({ type: key, pattern: val });
      }
      return;
    }

    if (key === 'crawl-delay') {
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0 || num > 60) {
        syntaxIssues.push(`Line ${index + 1}: Invalid Crawl-delay "${val}" (must be 0–60 seconds)`);
      } else {
        currentGroup.crawlDelaySeconds = num;
      }
      return;
    }

    syntaxIssues.push(`Line ${index + 1}: Unrecognized directive "${key}"`);
  });

  return { groups, sitemaps, syntaxIssues };
}

function robotsPatternMatches(pattern: string, targetPath: string): boolean {
  if (!pattern) return false;
  const endAnchor = pattern.endsWith('$');
  const cleanPattern = endAnchor ? pattern.slice(0, -1) : pattern;
  const escaped = cleanPattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const regex = new RegExp(`^${escaped}${endAnchor ? '$' : ''}`);
  return regex.test(targetPath);
}

export function testUrlAgainstRobots(
  robotsContent: string,
  targetPath: string,
  userAgent = 'MarassiSeoBot'
): { allowed: boolean; matchedRule: string; crawlDelaySeconds: number | null } {
  const parsed = parseRobotsTxt(robotsContent);
  const pathToCheck = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  const uaLower = userAgent.toLowerCase();

  // Select most specific matching User-agent group, fallback to '*'
  const specificGroups = parsed.groups.filter((g) =>
    g.agents.some((a) => a !== '*' && uaLower.includes(a))
  );
  const wildcardGroups = parsed.groups.filter((g) => g.agents.includes('*'));
  const selectedGroups = specificGroups.length > 0 ? specificGroups : wildcardGroups;

  if (selectedGroups.length === 0) {
    return { allowed: true, matchedRule: 'Default Allow (no matching group)', crawlDelaySeconds: null };
  }

  let bestRule: ParsedRobotsRule | null = null;
  let crawlDelay: number | null = null;

  for (const grp of selectedGroups) {
    if (grp.crawlDelaySeconds !== null) {
      crawlDelay = grp.crawlDelaySeconds;
    }
    for (const rule of grp.rules) {
      if (!robotsPatternMatches(rule.pattern, pathToCheck)) continue;
      if (!bestRule) {
        bestRule = rule;
      } else if (rule.pattern.length > bestRule.pattern.length) {
        bestRule = rule;
      } else if (
        rule.pattern.length === bestRule.pattern.length &&
        rule.type === 'allow' &&
        bestRule.type === 'disallow'
      ) {
        bestRule = rule;
      }
    }
  }

  if (!bestRule) {
    return { allowed: true, matchedRule: 'Allowed (no disallow match)', crawlDelaySeconds: crawlDelay };
  }

  return {
    allowed: bestRule.type === 'allow',
    matchedRule: `${bestRule.type === 'allow' ? 'Allow' : 'Disallow'}: ${bestRule.pattern}`,
    crawlDelaySeconds: crawlDelay,
  };
}

export function validateRobotsTxtConfig(
  content: string,
  _origin: string,
  extraTestPaths: string[] = []
): RobotsValidationResult {
  const parsed = parseRobotsTxt(content);
  const errors: string[] = [...parsed.syntaxIssues];
  const warnings: string[] = [];

  if (!content.trim()) {
    errors.push('robots.txt content cannot be empty.');
  }

  const rootCheck = testUrlAgainstRobots(content, '/', 'Googlebot');
  const blocksRoot = !rootCheck.allowed;
  if (blocksRoot) {
    errors.push(
      'Critical: Homepage "/" is blocked for crawlers (e.g. Disallow: / under User-agent: *). This will de-index your entire website.'
    );
  }

  const adminCheck = testUrlAgainstRobots(content, '/admin', 'Googlebot');
  const blocksAdmin = !adminCheck.allowed;
  if (!blocksAdmin) {
    warnings.push('Recommended: Add "Disallow: /admin" to keep administration routes out of crawl budgets.');
  }

  const apiCheck = testUrlAgainstRobots(content, '/api/public/site-data', 'Googlebot');
  const blocksApi = !apiCheck.allowed;
  if (!blocksApi) {
    warnings.push('Recommended: Add "Disallow: /api/" so bots do not crawl internal JSON endpoints.');
  }

  if (parsed.sitemaps.length === 0) {
    warnings.push('No Sitemap directive found. Add "Sitemap: https://yourdomain.com/sitemap.xml".');
  }

  const pathsToTest = Array.from(
    new Set(['/', '/about', '/products/solid-standard', '/admin', '/api/admin/seo', ...extraTestPaths])
  );
  const testResults = pathsToTest.map((p) => {
    const res = testUrlAgainstRobots(content, p, 'Googlebot');
    return { path: p, allowed: res.allowed, matchedRule: res.matchedRule };
  });

  const wildcardGroup = parsed.groups.find((g) => g.agents.includes('*'));
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    sitemaps: parsed.sitemaps,
    crawlDelaySeconds: wildcardGroup?.crawlDelaySeconds ?? null,
    blocksAdmin,
    blocksApi,
    blocksRoot,
    testResults,
  };
}

export function buildVerifiedSitemapXml(params: {
  baseUrl: string;
  seo: DbSeoSetting[];
  products: DbProduct[];
  projects: DbProject[];
  redirects?: DbSeoRedirect[];
  config?: DbSiteConfig | null;
}): { xml: string; report: SitemapValidationReport } {
  const baseUrl = params.baseUrl.replace(/\/+$/, '');
  const activeRedirectSources = new Set(
    (params.redirects || [])
      .filter((r) => r.isActive && [301, 302, 410].includes(r.statusCode))
      .map((r) => normalizePath(r.sourcePath))
  );

  const seoByPath = new Map(
    params.seo.map((s) => [normalizePath(s.routePath), s])
  );

  let excludedDraftOrNoindex = 0;
  let excludedUnpublished = 0;
  let excludedRedirects = 0;
  const canonicalWarnings: string[] = [];
  const seenLocs = new Set<string>();

  const urlBlocks: string[] = [];
  const entries: SitemapValidationReport['entries'] = [];

  const checkCanonical = (routePath: string, override?: DbSeoSetting): string | null => {
    const defaultLoc = `${baseUrl}${routePath === '/' ? '/' : routePath}`;
    if (!override?.canonicalUrl?.trim()) return defaultLoc;
    try {
      const parsed = new URL(override.canonicalUrl.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        canonicalWarnings.push(`${routePath}: Invalid canonical protocol "${override.canonicalUrl}"`);
        return defaultLoc;
      }
      const canonPath = normalizePath(parsed.pathname);
      if (canonPath !== routePath) {
        canonicalWarnings.push(
          `${routePath}: Excluded from sitemap because canonical points elsewhere (${override.canonicalUrl}).`
        );
        return null;
      }
      // Check host mismatch only as warning while keeping domain canonical consistent
      const baseHost = new URL(baseUrl).host;
      if (parsed.host !== baseHost) {
        canonicalWarnings.push(
          `${routePath}: Canonical host (${parsed.host}) differs from request host (${baseHost}); using canonical URL.`
        );
      }
      return `${parsed.protocol}//${parsed.host}${canonPath === '/' ? '/' : canonPath}`;
    } catch {
      canonicalWarnings.push(`${routePath}: Malformed canonical URL "${override.canonicalUrl}"`);
      return defaultLoc;
    }
  };

  const addEntry = (opts: {
    loc: string;
    lastmod: string;
    changefreq: string;
    priority: string;
    entityType: string;
    image?: { loc: string; title: string };
  }) => {
    if (seenLocs.has(opts.loc)) return;
    seenLocs.add(opts.loc);
    entries.push({
      loc: opts.loc,
      lastmod: opts.lastmod || '—',
      priority: opts.priority,
      entityType: opts.entityType,
    });

    const lastmodXml = opts.lastmod ? `\n    <lastmod>${escapeXml(opts.lastmod)}</lastmod>` : '';
    const imageXml = opts.image
      ? `\n    <image:image>\n      <image:loc>${escapeXml(opts.image.loc)}</image:loc>\n      <image:title>${escapeXml(opts.image.title)}</image:title>\n    </image:image>`
      : '';

    urlBlocks.push(`  <url>
    <loc>${escapeXml(opts.loc)}</loc>${lastmodXml}
    <changefreq>${opts.changefreq}</changefreq>
    <priority>${opts.priority}</priority>${imageXml}
  </url>`);
  };

  const rootSeo = seoByPath.get('/');
  const fallbackConfigDate = toIsoDateOnly(params.config?.updatedAt) || toIsoDateOnly(rootSeo?.updatedAt);

  // 1. Pages & Articles from seo_settings (excluding products/projects handled with publish status)
  for (const s of params.seo) {
    const clean = normalizePath(s.routePath);
    if (
      clean.includes('#') ||
      clean.startsWith('/admin') ||
      clean.startsWith('/api') ||
      clean.startsWith('/products/') ||
      clean.startsWith('/projects/')
    ) {
      continue;
    }
    if (s.noindex) {
      excludedDraftOrNoindex++;
      continue;
    }
    // Draft-only rows that have never been published are excluded
    if (s.status === 'draft' && !s.publishedAt) {
      excludedDraftOrNoindex++;
      continue;
    }
    if (activeRedirectSources.has(clean)) {
      excludedRedirects++;
      continue;
    }
    const loc = checkCanonical(clean, s);
    if (!loc) continue;

    const lastmod = maxIsoDate(s.publishedAt, s.updatedAt, fallbackConfigDate);
    const priority = clean === '/' ? '1.0' : clean === '/about' ? '0.85' : '0.8';
    addEntry({
      loc,
      lastmod,
      changefreq: clean === '/' ? 'weekly' : 'monthly',
      priority,
      entityType: s.entityType || (clean.startsWith('/articles/') ? 'article' : 'page'),
    });
  }

  // Ensure /about is always included if not explicitly noindexed
  if (!seoByPath.has('/about')) {
    if (activeRedirectSources.has('/about')) {
      excludedRedirects++;
    } else {
      addEntry({
        loc: `${baseUrl}/about`,
        lastmod: fallbackConfigDate,
        changefreq: 'monthly',
        priority: '0.85',
        entityType: 'page',
      });
    }
  }

  // 2. Published Products
  for (const p of params.products) {
    if (!p.isPublished) {
      excludedUnpublished++;
      continue;
    }
    const clean = `/products/${p.slug}`;
    if (activeRedirectSources.has(clean)) {
      excludedRedirects++;
      continue;
    }
    const override = seoByPath.get(clean);
    if (override?.noindex || (override?.status === 'draft' && !override?.publishedAt)) {
      excludedDraftOrNoindex++;
      continue;
    }
    const loc = checkCanonical(clean, override);
    if (!loc) continue;

    const lastmod = maxIsoDate(p.updatedAt, override?.publishedAt, override?.updatedAt);
    const imgRaw = (override?.ogImageUrl || p.imageUrl || '').trim();
    const imgLoc = imgRaw
      ? /^https?:\/\//i.test(imgRaw)
        ? imgRaw
        : `${baseUrl}${imgRaw.startsWith('/') ? '' : '/'}${imgRaw}`
      : '';

    addEntry({
      loc,
      lastmod,
      changefreq: 'weekly',
      priority: '0.75',
      entityType: 'product',
      image: imgLoc
        ? { loc: imgLoc, title: p.nameAr || p.name }
        : undefined,
    });
  }

  // 3. Published Projects (REAL timestamps, NEVER blind today's date)
  for (const pr of params.projects) {
    if (!pr.isPublished) {
      excludedUnpublished++;
      continue;
    }
    const slug = toProjectSlug(pr);
    const clean = `/projects/${slug}`;
    if (activeRedirectSources.has(clean)) {
      excludedRedirects++;
      continue;
    }
    const override = seoByPath.get(clean);
    if (override?.noindex || (override?.status === 'draft' && !override?.publishedAt)) {
      excludedDraftOrNoindex++;
      continue;
    }
    const loc = checkCanonical(clean, override);
    if (!loc) continue;

    const lastmod = maxIsoDate(override?.publishedAt, override?.updatedAt, pr.createdAt);
    const imgRaw = (override?.ogImageUrl || pr.coverImageUrl || '').trim();
    const imgLoc = imgRaw
      ? /^https?:\/\//i.test(imgRaw)
        ? imgRaw
        : `${baseUrl}${imgRaw.startsWith('/') ? '' : '/'}${imgRaw}`
      : '';

    addEntry({
      loc,
      lastmod,
      changefreq: 'monthly',
      priority: '0.7',
      entityType: 'project',
      image: imgLoc
        ? { loc: imgLoc, title: pr.titleAr || pr.title }
        : undefined,
    });
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urlBlocks.join('\n')}
</urlset>`;

  return {
    xml,
    report: {
      valid: entries.length > 0 && xml.includes('<urlset') && xml.includes('</urlset>'),
      totalUrls: entries.length,
      excludedDraftOrNoindex,
      excludedUnpublished,
      excludedRedirects,
      canonicalWarnings,
      entries,
      xmlPreview: xml,
    },
  };
}
