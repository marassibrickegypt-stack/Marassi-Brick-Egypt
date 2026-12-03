import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  seoCrawlIssues,
  seoCrawlPages,
  seoCrawlRuns,
} from '../db/schema.ts';
import type { DbSeoCrawlRun } from '../types/marassi.ts';
import {
  CRAWLER_COOLDOWN_MS,
  CRAWLER_HARD_MAX_PAGES,
  CRAWLER_MIN_DELAY_MS,
  analyzeHtmlPage,
  auditAnalyzedCrawlRun,
  fetchOptionalPageSpeedInsights,
  fetchRobotsTxtLive,
  fetchSitemapLive,
  fetchWithRedirectTrace,
  isExcludedAdminOrPrivatePath,
  isSafeExternalUrl,
  type AnalyzedCrawlPage,
  type CrawlQueueItem,
} from './seoCrawler.ts';
import {
  testUrlAgainstRobots,
} from './seoRobotsAndSitemap.ts';

interface CrawlControlSignal {
  pauseRequested: boolean;
  cancelRequested: boolean;
}

const activeSignals = new Map<number, CrawlControlSignal>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function serializeRun(row: typeof seoCrawlRuns.$inferSelect): DbSeoCrawlRun {
  return {
    id: row.id,
    triggeredBy: row.triggeredBy,
    baseUrl: row.baseUrl,
    status: row.status,
    maxPages: row.maxPages,
    crawlDelayMs: row.crawlDelayMs,
    checkExternalLinks: row.checkExternalLinks,
    pagesCrawled: row.pagesCrawled,
    pagesDiscovered: row.pagesDiscovered,
    criticalCount: row.criticalCount,
    highCount: row.highCount,
    mediumCount: row.mediumCount,
    lowCount: row.lowCount,
    robotsRespected: row.robotsRespected,
    sitemapUrlsCount: row.sitemapUrlsCount,
    avgTtfbMs: row.avgTtfbMs,
    avgLoadMs: row.avgLoadMs,
    notes: row.notes,
    startedAt: row.startedAt.toISOString(),
    pausedAt: row.pausedAt ? row.pausedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export class CrawlJobError extends Error {
  statusCode: number;
  cooldownRemainingSec?: number;
  constructor(message: string, statusCode: number, cooldownRemainingSec?: number) {
    super(message);
    this.name = 'CrawlJobError';
    this.statusCode = statusCode;
    this.cooldownRemainingSec = cooldownRemainingSec;
  }
}

export async function startCrawlJob(params: {
  baseOrigin: string;
  triggeredBy: string;
  maxPages?: number;
  crawlDelayMs?: number;
  checkExternalLinks?: boolean;
  includePageSpeedApi?: boolean;
  forceCooldownOverride?: boolean;
}): Promise<DbSeoCrawlRun> {
  const cleanOrigin = params.baseOrigin.replace(/\/+$/, '');
  let parsedBase: URL;
  try {
    parsedBase = new URL(cleanOrigin);
    if (parsedBase.protocol !== 'http:' && parsedBase.protocol !== 'https:') {
      throw new Error('Invalid protocol');
    }
  } catch {
    throw new CrawlJobError('Invalid target base URL for crawl.', 400);
  }

  // Only allow crawling local loopback instance or verified public external origin (not private LAN IPs)
  const host = parsedBase.hostname.toLowerCase();
  if (host !== '127.0.0.1' && host !== 'localhost') {
    const safe = await isSafeExternalUrl(parsedBase.origin);
    if (!safe) {
      throw new CrawlJobError(
        'Target origin resolves to a restricted private or internal network address.',
        400
      );
    }
  }

  const maxPages = Math.max(
    1,
    Math.min(CRAWLER_HARD_MAX_PAGES, Math.round(params.maxPages ?? 50))
  );
  const crawlDelayMs = Math.max(
    CRAWLER_MIN_DELAY_MS,
    Math.min(5000, Math.round(params.crawlDelayMs ?? 300))
  );
  const checkExternalLinks = Boolean(params.checkExternalLinks ?? true);
  const includePageSpeedApi = Boolean(params.includePageSpeedApi ?? true);

  // Prevent overlapping active crawl jobs
  const [runningRow] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.status, 'running'))
    .limit(1);

  if (runningRow) {
    throw new CrawlJobError(
      `A technical crawl (Run #${runningRow.id}) is already running. Pause or stop it first.`,
      409
    );
  }

  // Cooldown guard preventing rapid repeated crawls
  if (!params.forceCooldownOverride) {
    const [latestRow] = await db
      .select()
      .from(seoCrawlRuns)
      .orderBy(desc(seoCrawlRuns.createdAt))
      .limit(1);
    if (latestRow) {
      const elapsed = Date.now() - latestRow.startedAt.getTime();
      if (elapsed < CRAWLER_COOLDOWN_MS && elapsed >= 0) {
        const remainingSec = Math.ceil((CRAWLER_COOLDOWN_MS - elapsed) / 1000);
        throw new CrawlJobError(
          `Crawl cooldown active (${remainingSec}s remaining) to protect server resources. Wait or confirm override.`,
          429,
          remainingSec
        );
      }
    }
  }

  // Fetch /robots.txt and /sitemap.xml first
  const [robotsCheck, sitemapCheck] = await Promise.all([
    fetchRobotsTxtLive(parsedBase.origin),
    fetchSitemapLive(parsedBase.origin),
  ]);

  const robotsDelayInfo = testUrlAgainstRobots(
    robotsCheck.content || '',
    '/',
    'MarassiSeoBot'
  );
  const robotsCrawlDelayMs =
    robotsDelayInfo.crawlDelaySeconds !== null
      ? Math.min(5000, Math.round(robotsDelayInfo.crawlDelaySeconds * 1000))
      : 0;
  const effectiveDelayMs = Math.max(crawlDelayMs, robotsCrawlDelayMs);

  const initialQueue: CrawlQueueItem[] = [];
  const queuedSet = new Set<string>();

  const enqueueSeed = (urlStr: string, depth: number, discoveredFrom: string) => {
    try {
      const u = new URL(urlStr, parsedBase.origin);
      if (u.origin !== parsedBase.origin) return;
      const cleanPath = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : '/';
      if (isExcludedAdminOrPrivatePath(cleanPath)) return;
      if (robotsCheck.statusCode === 200 && robotsCheck.content.trim()) {
        const allowCheck = testUrlAgainstRobots(robotsCheck.content, cleanPath, 'Googlebot');
        if (!allowCheck.allowed) return;
      }
      const normUrl = `${parsedBase.origin}${cleanPath}`;
      if (queuedSet.has(normUrl)) return;
      queuedSet.add(normUrl);
      initialQueue.push({ url: normUrl, path: cleanPath, depth, discoveredFrom });
    } catch {
      // skip malformed seed
    }
  };

  enqueueSeed(`${parsedBase.origin}/`, 0, 'seed');
  enqueueSeed(`${parsedBase.origin}/about`, 0, 'seed');
  for (const sm of sitemapCheck.urls) {
    if (initialQueue.length >= maxPages) break;
    enqueueSeed(sm.loc, 1, 'sitemap.xml');
  }

  const [created] = await db
    .insert(seoCrawlRuns)
    .values({
      triggeredBy: params.triggeredBy,
      baseUrl: parsedBase.origin,
      status: 'running',
      maxPages,
      crawlDelayMs: effectiveDelayMs,
      checkExternalLinks,
      pagesCrawled: 0,
      pagesDiscovered: initialQueue.length,
      robotsRespected: true,
      sitemapUrlsCount: sitemapCheck.urls.length,
      queueJson: JSON.stringify(initialQueue),
      visitedJson: JSON.stringify([]),
      notes:
        robotsCrawlDelayMs > crawlDelayMs
          ? `Respecting robots.txt Crawl-delay (${robotsCrawlDelayMs} ms).`
          : '',
      startedAt: new Date(),
    })
    .returning();

  const signal: CrawlControlSignal = { pauseRequested: false, cancelRequested: false };
  activeSignals.set(created.id, signal);

  void runCrawlLoop(created.id, {
    includePageSpeedApi,
    prefetchedRobots: robotsCheck,
    prefetchedSitemap: sitemapCheck,
  });

  return serializeRun(created);
}

export async function pauseCrawlJob(runId: number): Promise<DbSeoCrawlRun> {
  const [row] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.id, runId))
    .limit(1);
  if (!row) throw new CrawlJobError('Crawl run not found.', 404);
  if (row.status !== 'running') {
    throw new CrawlJobError(`Cannot pause crawl run in "${row.status}" state.`, 400);
  }

  const sig = activeSignals.get(runId);
  if (sig) {
    sig.pauseRequested = true;
    // Wait briefly so active page completes cleanly
    await sleep(150);
  } else {
    // Worker not in memory (e.g. server restarted while running) -> mark paused directly
    const [updated] = await db
      .update(seoCrawlRuns)
      .set({ status: 'paused', pausedAt: new Date() })
      .where(eq(seoCrawlRuns.id, runId))
      .returning();
    return serializeRun(updated);
  }

  const [latest] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.id, runId))
    .limit(1);
  return serializeRun(latest);
}

export async function cancelCrawlJob(runId: number): Promise<DbSeoCrawlRun> {
  const [row] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.id, runId))
    .limit(1);
  if (!row) throw new CrawlJobError('Crawl run not found.', 404);
  if (row.status !== 'running' && row.status !== 'paused') {
    throw new CrawlJobError(`Crawl run is already "${row.status}".`, 400);
  }

  const sig = activeSignals.get(runId);
  if (sig) {
    sig.cancelRequested = true;
    await sleep(150);
  } else {
    const [updated] = await db
      .update(seoCrawlRuns)
      .set({
        status: 'cancelled',
        completedAt: new Date(),
        notes: row.notes
          ? `${row.notes} | Cancelled by administrator.`
          : 'Cancelled by administrator.',
      })
      .where(eq(seoCrawlRuns.id, runId))
      .returning();
    return serializeRun(updated);
  }

  const [latest] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.id, runId))
    .limit(1);
  return serializeRun(latest);
}

export async function resumeCrawlJob(
  runId: number,
  options?: { includePageSpeedApi?: boolean }
): Promise<DbSeoCrawlRun> {
  const [runningOther] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.status, 'running'))
    .limit(1);
  if (runningOther && runningOther.id !== runId) {
    throw new CrawlJobError(
      `Another crawl (Run #${runningOther.id}) is currently running.`,
      409
    );
  }

  const [row] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.id, runId))
    .limit(1);
  if (!row) throw new CrawlJobError('Crawl run not found.', 404);
  if (row.status !== 'paused') {
    throw new CrawlJobError('Only paused crawl runs can be resumed.', 400);
  }

  const [updated] = await db
    .update(seoCrawlRuns)
    .set({ status: 'running', pausedAt: null })
    .where(eq(seoCrawlRuns.id, runId))
    .returning();

  const sig: CrawlControlSignal = { pauseRequested: false, cancelRequested: false };
  activeSignals.set(runId, sig);

  void runCrawlLoop(runId, {
    includePageSpeedApi: Boolean(options?.includePageSpeedApi ?? true),
  });

  return serializeRun(updated);
}

async function runCrawlLoop(
  runId: number,
  options: {
    includePageSpeedApi: boolean;
    prefetchedRobots?: { statusCode: number; content: string; error?: string };
    prefetchedSitemap?: {
      statusCode: number;
      xml: string;
      urls: Array<{ loc: string; lastmod: string }>;
      error?: string;
    };
  }
) {
  const signal = activeSignals.get(runId) ?? {
    pauseRequested: false,
    cancelRequested: false,
  };
  activeSignals.set(runId, signal);

  try {
    const [runRow] = await db
      .select()
      .from(seoCrawlRuns)
      .where(eq(seoCrawlRuns.id, runId))
      .limit(1);
    if (!runRow) return;

    const baseOrigin = runRow.baseUrl.replace(/\/+$/, '');
    const robotsCheck =
      options.prefetchedRobots ?? (await fetchRobotsTxtLive(baseOrigin));
    const sitemapCheck =
      options.prefetchedSitemap ?? (await fetchSitemapLive(baseOrigin));

    const sitemapPathSet = new Set(
      sitemapCheck.urls.map((u) => {
        try {
          const p = new URL(u.loc).pathname;
          return p.length > 1 ? p.replace(/\/+$/, '') : '/';
        } catch {
          return '';
        }
      })
    );

    let queue: CrawlQueueItem[] = [];
    let visitedArr: string[] = [];
    try {
      queue = JSON.parse(runRow.queueJson || '[]') as CrawlQueueItem[];
    } catch {
      queue = [];
    }
    try {
      visitedArr = JSON.parse(runRow.visitedJson || '[]') as string[];
    } catch {
      visitedArr = [];
    }

    const visitedSet = new Set<string>(visitedArr);
    const queuedSet = new Set<string>(queue.map((q) => q.url));

    // Reconstruct already crawled pages if resuming from pause
    const existingPageRows = await db
      .select()
      .from(seoCrawlPages)
      .where(eq(seoCrawlPages.crawlRunId, runId));

    const analyzedPages: AnalyzedCrawlPage[] = existingPageRows.map((p) => {
      let redirectChain = [];
      let h1Texts: string[] = [];
      let h2Texts: string[] = [];
      let schemaTypes: string[] = [];
      let internalLinks: string[] = [];
      let externalLinks: string[] = [];
      let viewportBlocksZoom = false;
      let cwv = {
        ttfbMs: p.ttfbMs,
        loadTimeMs: p.loadTimeMs,
        htmlSizeKb: Number((p.htmlSizeBytes / 1024).toFixed(1)),
        renderBlockingScripts: 0,
        renderBlockingStylesheets: 0,
        heroPreloadPresent: false,
        imagesMissingDimensions: 0,
        compressionEncoding: 'none',
        cacheControl: '',
      };
      try {
        redirectChain = JSON.parse(p.redirectChainJson || '[]');
      } catch {
        // ignore
      }
      try {
        h1Texts = JSON.parse(p.h1TextsJson || '[]');
      } catch {
        // ignore
      }
      try {
        h2Texts = JSON.parse(p.h2TextsJson || '[]');
      } catch {
        // ignore
      }
      try {
        schemaTypes = JSON.parse(p.schemaTypesJson || '[]');
      } catch {
        // ignore
      }
      try {
        const parsedCwv = JSON.parse(p.cwvJson || '{}') as Record<string, unknown>;
        if (Array.isArray(parsedCwv.internalLinks)) {
          internalLinks = parsedCwv.internalLinks.map(String);
        }
        if (Array.isArray(parsedCwv.externalLinks)) {
          externalLinks = parsedCwv.externalLinks.map(String);
        }
        viewportBlocksZoom = Boolean(parsedCwv.viewportBlocksZoom);
        cwv = { ...cwv, ...parsedCwv };
      } catch {
        // ignore
      }
      return {
        url: p.url,
        path: p.path,
        discoveredFrom: p.discoveredFrom,
        depth: p.depth,
        statusCode: p.statusCode,
        redirectChain,
        redirectHops: p.redirectHops,
        finalUrl: p.finalUrl,
        contentType: p.contentType,
        htmlSizeBytes: p.htmlSizeBytes,
        ttfbMs: p.ttfbMs,
        loadTimeMs: p.loadTimeMs,
        metaTitle: p.metaTitle,
        metaDescription: p.metaDescription,
        canonicalUrl: p.canonicalUrl,
        robotsMeta: p.robotsMeta,
        xRobotsTag: p.xRobotsTag,
        h1Count: p.h1Count,
        h1Texts,
        h2Count: p.h2Count,
        h2Texts,
        wordCount: p.wordCount,
        internalLinks,
        externalLinks,
        brokenInternalCount: p.brokenInternalCount,
        brokenExternalCount: p.brokenExternalCount,
        imagesTotal: p.imagesTotal,
        imagesMissingAlt: p.imagesMissingAlt,
        hasViewportMeta: p.hasViewportMeta,
        viewportBlocksZoom,
        hasSchemaJsonLd: p.hasSchemaJsonLd,
        schemaValid: p.schemaValid,
        schemaTypes,
        isInSitemap: p.isInSitemap,
        inlinksCount: p.inlinksCount,
        cwv,
      };
    });

    const internalLinkStatuses = new Map<string, { statusCode: number; error?: string }>();
    for (const p of analyzedPages) {
      internalLinkStatuses.set(p.url, { statusCode: p.statusCode });
    }

    while (queue.length > 0 && visitedSet.size < runRow.maxPages) {
      if (signal.cancelRequested) {
        await db
          .update(seoCrawlRuns)
          .set({
            status: 'cancelled',
            pagesCrawled: analyzedPages.length,
            pagesDiscovered: visitedSet.size + queue.length,
            queueJson: JSON.stringify(queue),
            visitedJson: JSON.stringify(Array.from(visitedSet)),
            completedAt: new Date(),
            notes: 'Crawl stopped by administrator.',
          })
          .where(eq(seoCrawlRuns.id, runId));
        return;
      }

      if (signal.pauseRequested) {
        await db
          .update(seoCrawlRuns)
          .set({
            status: 'paused',
            pagesCrawled: analyzedPages.length,
            pagesDiscovered: visitedSet.size + queue.length,
            queueJson: JSON.stringify(queue),
            visitedJson: JSON.stringify(Array.from(visitedSet)),
            pausedAt: new Date(),
          })
          .where(eq(seoCrawlRuns.id, runId));
        return;
      }

      const item = queue.shift()!;
      queuedSet.delete(item.url);

      if (visitedSet.has(item.url) || isExcludedAdminOrPrivatePath(item.path)) {
        continue;
      }

      if (robotsCheck.statusCode === 200 && robotsCheck.content.trim()) {
        const allowCheck = testUrlAgainstRobots(
          robotsCheck.content,
          item.path,
          'Googlebot'
        );
        if (!allowCheck.allowed) {
          continue;
        }
      }

      visitedSet.add(item.url);

      const res = await fetchWithRedirectTrace(item.url, { timeoutMs: 12000 });
      internalLinkStatuses.set(item.url, {
        statusCode: res.statusCode,
        error: res.error,
      });

      const analyzed = analyzeHtmlPage({
        url: item.url,
        path: item.path,
        discoveredFrom: item.discoveredFrom,
        depth: item.depth,
        baseOrigin,
        statusCode: res.statusCode,
        redirectChain: res.redirectChain,
        finalUrl: res.finalUrl,
        headers: res.headers,
        body: res.body,
        ttfbMs: res.ttfbMs,
        loadTimeMs: res.loadTimeMs,
        isInSitemap: sitemapPathSet.has(item.path),
      });

      // Optionally enrich homepage with real Google PSI telemetry when public HTTPS
      if (options.includePageSpeedApi && analyzed.path === '/' && analyzed.statusCode === 200) {
        const psi = await fetchOptionalPageSpeedInsights(analyzed.url);
        if (psi) {
          analyzed.cwv = { ...analyzed.cwv, ...psi };
        }
      }

      analyzedPages.push(analyzed);

      // Enqueue newly discovered internal links within maxPages budget
      if (analyzed.statusCode >= 200 && analyzed.statusCode < 300) {
        for (const linkUrl of analyzed.internalLinks) {
          try {
            const parsed = new URL(linkUrl);
            const cleanPath =
              parsed.pathname.length > 1
                ? parsed.pathname.replace(/\/+$/, '')
                : '/';
            if (isExcludedAdminOrPrivatePath(cleanPath)) continue;
            if (visitedSet.has(linkUrl) || queuedSet.has(linkUrl)) continue;
            if (visitedSet.size + queue.length >= runRow.maxPages) break;

            if (robotsCheck.statusCode === 200 && robotsCheck.content.trim()) {
              const allowCheck = testUrlAgainstRobots(
                robotsCheck.content,
                cleanPath,
                'Googlebot'
              );
              if (!allowCheck.allowed) continue;
            }

            queuedSet.add(linkUrl);
            queue.push({
              url: linkUrl,
              path: cleanPath,
              depth: item.depth + 1,
              discoveredFrom: item.path,
            });
          } catch {
            // ignore bad URL
          }
        }
      }

      // Persist crawled page immediately so progress and pause/resume remain consistent
      await db.insert(seoCrawlPages).values({
        crawlRunId: runId,
        url: analyzed.url,
        path: analyzed.path,
        discoveredFrom: analyzed.discoveredFrom,
        depth: analyzed.depth,
        statusCode: analyzed.statusCode,
        redirectChainJson: JSON.stringify(analyzed.redirectChain),
        redirectHops: analyzed.redirectHops,
        finalUrl: analyzed.finalUrl,
        contentType: analyzed.contentType,
        htmlSizeBytes: analyzed.htmlSizeBytes,
        ttfbMs: analyzed.ttfbMs,
        loadTimeMs: analyzed.loadTimeMs,
        metaTitle: analyzed.metaTitle,
        metaDescription: analyzed.metaDescription,
        canonicalUrl: analyzed.canonicalUrl,
        robotsMeta: analyzed.robotsMeta,
        xRobotsTag: analyzed.xRobotsTag,
        h1Count: analyzed.h1Count,
        h1TextsJson: JSON.stringify(analyzed.h1Texts),
        h2Count: analyzed.h2Count,
        h2TextsJson: JSON.stringify(analyzed.h2Texts),
        wordCount: analyzed.wordCount,
        internalLinksCount: analyzed.internalLinks.length,
        externalLinksCount: analyzed.externalLinks.length,
        brokenInternalCount: 0,
        brokenExternalCount: 0,
        imagesTotal: analyzed.imagesTotal,
        imagesMissingAlt: analyzed.imagesMissingAlt,
        hasViewportMeta: analyzed.hasViewportMeta,
        hasSchemaJsonLd: analyzed.hasSchemaJsonLd,
        schemaValid: analyzed.schemaValid,
        schemaTypesJson: JSON.stringify(analyzed.schemaTypes),
        isInSitemap: analyzed.isInSitemap,
        inlinksCount: 0,
        cwvJson: JSON.stringify({
          ...analyzed.cwv,
          viewportBlocksZoom: analyzed.viewportBlocksZoom,
          internalLinks: analyzed.internalLinks,
          externalLinks: analyzed.externalLinks,
        }),
      });

      await db
        .update(seoCrawlRuns)
        .set({
          pagesCrawled: analyzedPages.length,
          pagesDiscovered: visitedSet.size + queue.length,
          queueJson: JSON.stringify(queue),
          visitedJson: JSON.stringify(Array.from(visitedSet)),
        })
        .where(eq(seoCrawlRuns.id, runId));

      if (queue.length > 0 && runRow.crawlDelayMs > 0) {
        await sleep(runRow.crawlDelayMs);
      }
    }

    // Check internal inlinks graph + any un-crawled discovered internal links (up to 60)
    const internalInlinksCount = new Map<string, number>();
    const unCrawledInternalTargets = new Set<string>();
    const externalTargets = new Set<string>();

    for (const p of analyzedPages) {
      for (const target of p.internalLinks) {
        if (target !== p.url) {
          internalInlinksCount.set(target, (internalInlinksCount.get(target) || 0) + 1);
        }
        if (!internalLinkStatuses.has(target)) {
          unCrawledInternalTargets.add(target);
        }
      }
      if (runRow.checkExternalLinks) {
        for (const ext of p.externalLinks) {
          externalTargets.add(ext);
        }
      }
    }

    for (const target of Array.from(unCrawledInternalTargets).slice(0, 60)) {
      if (signal.cancelRequested) break;
      const checkRes = await fetchWithRedirectTrace(target, {
        method: 'GET',
        timeoutMs: 6000,
      });
      internalLinkStatuses.set(target, {
        statusCode: checkRes.statusCode,
        error: checkRes.error,
      });
    }

    const externalLinkStatuses = new Map<string, { statusCode: number; error?: string }>();
    if (runRow.checkExternalLinks) {
      for (const extUrl of Array.from(externalTargets).slice(0, 35)) {
        if (signal.cancelRequested) break;
        const safe = await isSafeExternalUrl(extUrl);
        if (!safe) {
          externalLinkStatuses.set(extUrl, {
            statusCode: 0,
            error: 'Blocked unsafe/private IP external target',
          });
          continue;
        }
        const extRes = await fetchWithRedirectTrace(extUrl, {
          method: 'HEAD',
          timeoutMs: 6000,
        });
        // Retry with GET if server rejects HEAD with 405
        if (extRes.statusCode === 405) {
          const retry = await fetchWithRedirectTrace(extUrl, {
            method: 'GET',
            timeoutMs: 6000,
          });
          externalLinkStatuses.set(extUrl, {
            statusCode: retry.statusCode,
            error: retry.error,
          });
        } else {
          externalLinkStatuses.set(extUrl, {
            statusCode: extRes.statusCode,
            error: extRes.error,
          });
        }
      }
    }

    // Run full 22-category audit on real crawled telemetry & DOM graph
    const detectedIssues = auditAnalyzedCrawlRun({
      baseOrigin,
      pages: analyzedPages,
      robotsCheck,
      sitemapCheck,
      internalLinkStatuses,
      externalLinkStatuses,
      internalInlinksCount,
    });

    // Update page graph counts in PostgreSQL
    const dbPageRows = await db
      .select()
      .from(seoCrawlPages)
      .where(eq(seoCrawlPages.crawlRunId, runId));

    const analyzedByUrl = new Map(analyzedPages.map((p) => [p.url, p]));
    for (const dbPage of dbPageRows) {
      const a = analyzedByUrl.get(dbPage.url);
      if (!a) continue;
      await db
        .update(seoCrawlPages)
        .set({
          inlinksCount: a.inlinksCount,
          brokenInternalCount: a.brokenInternalCount,
          brokenExternalCount: a.brokenExternalCount,
        })
        .where(eq(seoCrawlPages.id, dbPage.id));
    }

    // Store detected issues
    await db.delete(seoCrawlIssues).where(eq(seoCrawlIssues.crawlRunId, runId));
    if (detectedIssues.length > 0) {
      await db.insert(seoCrawlIssues).values(
        detectedIssues.map((iss) => ({
          crawlRunId: runId,
          affectedUrl: iss.affectedUrl,
          issueType: iss.issueType,
          category: iss.category,
          severity: iss.severity,
          title: iss.title,
          description: iss.description,
          suggestedFix: iss.suggestedFix,
          evidenceJson: JSON.stringify(iss.evidence),
          fixStatus: 'open',
        }))
      );
    }

    const criticalCount = detectedIssues.filter((i) => i.severity === 'critical').length;
    const highCount = detectedIssues.filter((i) => i.severity === 'high').length;
    const mediumCount = detectedIssues.filter((i) => i.severity === 'medium').length;
    const lowCount = detectedIssues.filter((i) => i.severity === 'low').length;

    const avgTtfbMs =
      analyzedPages.length > 0
        ? Math.round(
            analyzedPages.reduce((acc, p) => acc + p.ttfbMs, 0) / analyzedPages.length
          )
        : 0;
    const avgLoadMs =
      analyzedPages.length > 0
        ? Math.round(
            analyzedPages.reduce((acc, p) => acc + p.loadTimeMs, 0) / analyzedPages.length
          )
        : 0;

    await db
      .update(seoCrawlRuns)
      .set({
        status: 'completed',
        pagesCrawled: analyzedPages.length,
        pagesDiscovered: visitedSet.size + queue.length,
        criticalCount,
        highCount,
        mediumCount,
        lowCount,
        avgTtfbMs,
        avgLoadMs,
        queueJson: '[]',
        visitedJson: JSON.stringify(Array.from(visitedSet)),
        completedAt: new Date(),
      })
      .where(eq(seoCrawlRuns.id, runId));
  } catch (err: unknown) {
    console.error(`Crawl Run #${runId} failed:`, err);
    await db
      .update(seoCrawlRuns)
      .set({
        status: 'failed',
        notes: err instanceof Error ? err.message : 'Unexpected crawler execution error.',
        completedAt: new Date(),
      })
      .where(eq(seoCrawlRuns.id, runId))
      .catch(() => {});
  } finally {
    activeSignals.delete(runId);
  }
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCrawlReportCsv(payload: {
  run: DbSeoCrawlRun;
  pages: Array<{
    path: string;
    url: string;
    statusCode: number;
    redirectHops: number;
    ttfbMs: number;
    loadTimeMs: number;
    htmlSizeBytes: number;
    metaTitle: string;
    metaDescription: string;
    h1Count: number;
    h2Count: number;
    imagesMissingAlt: number;
    inlinksCount: number;
    brokenInternalCount: number;
    brokenExternalCount: number;
    isInSitemap: boolean;
    schemaValid: boolean;
    hasViewportMeta: boolean;
  }>;
  issues: Array<{
    id: number;
    severity: string;
    category: string;
    issueType: string;
    affectedUrl: string;
    title: string;
    description: string;
    suggestedFix: string;
    fixStatus: string;
    fixedBy: string;
    fixedAt?: string | Date | null;
  }>;
}): string {
  const lines: string[] = [];

  lines.push('MARASSI BRICK TECHNICAL SEO CRAWL REPORT');
  lines.push(
    [
      'Run ID',
      'Status',
      'Base URL',
      'Triggered By',
      'Started At',
      'Completed At',
      'Pages Crawled',
      'Critical',
      'High',
      'Medium',
      'Low',
      'Avg TTFB (ms)',
      'Avg Load (ms)',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push(
    [
      payload.run.id,
      payload.run.status,
      payload.run.baseUrl,
      payload.run.triggeredBy,
      payload.run.startedAt,
      payload.run.completedAt || '',
      payload.run.pagesCrawled,
      payload.run.criticalCount,
      payload.run.highCount,
      payload.run.mediumCount,
      payload.run.lowCount,
      payload.run.avgTtfbMs,
      payload.run.avgLoadMs,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  lines.push('');
  lines.push('DETECTED ISSUES');
  lines.push(
    [
      'Issue ID',
      'Priority',
      'Category',
      'Issue Type',
      'Affected Page',
      'Title',
      'Explanation',
      'Suggested Fix',
      'Fix Status',
      'Fixed By',
      'Fixed At',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  for (const iss of payload.issues) {
    lines.push(
      [
        iss.id,
        iss.severity,
        iss.category,
        iss.issueType,
        iss.affectedUrl,
        iss.title,
        iss.description,
        iss.suggestedFix,
        iss.fixStatus,
        iss.fixedBy,
        iss.fixedAt || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push('CRAWLED PAGES');
  lines.push(
    [
      'Path',
      'Status Code',
      'Redirect Hops',
      'TTFB (ms)',
      'Load (ms)',
      'HTML KB',
      'Meta Title',
      'Meta Description',
      'H1',
      'H2',
      'Missing Alt',
      'Inlinks',
      'Broken Internal',
      'Broken External',
      'In Sitemap',
      'Valid Schema',
      'Mobile Viewport',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  for (const p of payload.pages) {
    lines.push(
      [
        p.path,
        p.statusCode,
        p.redirectHops,
        p.ttfbMs,
        p.loadTimeMs,
        (p.htmlSizeBytes / 1024).toFixed(1),
        p.metaTitle,
        p.metaDescription,
        p.h1Count,
        p.h2Count,
        p.imagesMissingAlt,
        p.inlinksCount,
        p.brokenInternalCount,
        p.brokenExternalCount,
        p.isInSitemap ? 'Yes' : 'No',
        p.schemaValid ? 'Yes' : 'No',
        p.hasViewportMeta ? 'Yes' : 'No',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
