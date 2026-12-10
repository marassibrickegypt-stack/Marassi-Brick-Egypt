import dotenv from 'dotenv';
dotenv.config();

import compression from 'compression';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  bulkImportSeoKeywords,
  bulkUpdateProductPrices,
  checkDbHealth,
  createCustomerManual,
  createDeliveryRate,
  createLead,
  createLicense,
  createMediaAsset,
  createProduct,
  createProject,
  createSeoKeyword,
  createSeoRedirect,
  createSeoSetting,
  deleteDeliveryRate,
  deleteLead,
  deleteLicense,
  deleteMediaAsset,
  deleteProduct,
  deleteProject,
  deleteSeoKeyword,
  deleteSeoRedirect,
  deleteSeoSetting,
  getActivityLogs,
  getActiveRedirectByPath,
  getAdminOverview,
  getAdminProducts,
  getAdminProjects,
  getAnalyticsSummary,
  getCrawlRunExportPayload,
  getCustomers,
  getDeliveryRates,
  getKeywordCannibalizationReport,
  getLeadById,
  getLeads,
  getMediaAssets,
  getMediaBinaryById,
  getPublicSiteData,
  getRobotsWorkspace,
  getSeoAuditHistory,
  getSeoCrawlRunDetails,
  getSeoData,
  getSeoRedirects,
  getSeoSettingById,
  getSeoSyncSnapshots,
  getSiteConfigRecord,
  getSitemapDataset,
  incrementRedirectHit,
  isDbUnavailableError,
  listSeoCrawlRuns,
  logActivity,
  publishSeoSetting,
  recordAnalyticsEvent,
  restoreRobotsTxtVersion,
  rollbackSeoSetting,
  runSeoAudit,
  saveRobotsTxtSafe,
  saveSeoDraft,
  saveSeoSyncSnapshot,
  syncKeywordsFromGsc,
  updateCrawlIssueFixStatus,
  updateCustomerRecord,
  updateDeliveryRate,
  updateLead,
  updateLicense,
  updateProduct,
  updateProject,
  updateSeoKeyword,
  updateSeoRedirect,
  updateSeoSetting,
  updateSiteConfig,
  updateSiteSection,
} from './src/db/repository.ts';
import {
  escapeHtmlText,
  injectSeoIntoHtml,
  isKnownPublicRoute,
  resolveSeoForRequest,
  verifyHtmlTrackingTags,
} from './src/lib/seoEngine.ts';
import {
  appendSeoIntegrationLog,
  clearSeoIntegrationLogs,
  getActiveTrackingTagConfig,
  getAllSeoIntegrations,
  getDecryptedProviderSecret,
  listPageSpeedRuns,
  listSeoIntegrationLogs,
  savePageSpeedRun,
  upsertSeoIntegration,
} from './src/db/seoIntegrationsRepo.ts';
import {
  GoogleIntegrationError,
  invalidateSeoIntegrationCache,
  isStrictGa4Id,
  isStrictGtmId,
  runLivePageSpeedAudit,
  verifyGoogleAccessToken,
} from './src/lib/seoIntegrationsCore.ts';
import {
  buildKeywordsCsvExport,
  parseKeywordsCsv,
} from './src/lib/seoIntelligence.ts';
import {
  buildVerifiedSitemapXml,
  validateRobotsTxtConfig,
} from './src/lib/seoRobotsAndSitemap.ts';
import {
  CrawlJobError,
  buildCrawlReportCsv,
  cancelCrawlJob,
  pauseCrawlJob,
  resumeCrawlJob,
  startCrawlJob,
} from './src/lib/seoCrawlManager.ts';
import {
  fetchGa4Properties,
  fetchGa4Report,
  fetchGscReport,
  fetchGscSites,
  generateSeoAiDraft,
  inspectGscUrl,
  submitGscSitemap,
} from './src/lib/seoGoogleApi.ts';
import {
  analyzeCompetitorPageContent,
  buildBacklinksCsv,
  buildBacklinksOverview,
  buildCompetitorAnalysisOverview,
  buildCompetitorGapCsv,
  buildRankTrackingCsv,
  computeRankTrackingOverview,
  fetchBacklinksFromProvider,
  fetchCompetitorDomainFromProvider,
  fetchLocalizedSerpRankFromProvider,
  parseBacklinksCsv,
  parseCompetitorKeywordsCsv,
} from './src/lib/seoRankAndCompetitorCore.ts';
import {
  bulkUpsertBacklinks,
  createBacklink,
  createCompetitor,
  deleteBacklink,
  deleteCompetitor,
  getDecryptedExternalProviderKey,
  getExternalProvidersStatus,
  getRankAlertRule,
  listBacklinks,
  listCompetitorsAndKeywords,
  listRankAlerts,
  listRankSnapshots,
  listSeoSettingsResilient,
  listTrackedKeywordsResilient,
  markExternalProviderSyncResult,
  recordRankSnapshotsBatch,
  saveExternalProviderCredentials,
  updateBacklink,
  updateCompetitor,
  updateRankAlertRule,
  updateRankAlertStatus,
  upsertCompetitorKeywords,
} from './src/db/seoRankAndCompetitorRepo.ts';
import type {
  ExternalSeoProviderId,
  RankPositionType,
} from './src/types/marassi.ts';
import type {
  Ga4MetricsSnapshot,
  GscMetricsSnapshot,
  TrackingMode,
} from './src/types/marassi.ts';
import { runSeedForce } from './src/db/seed.ts';
import {
  createOrInviteUser,
  deleteUserById,
  getAllUsers,
  getAssignableTeam,
  updateUserAccess,
} from './src/db/users.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  GeminiAssistantError,
  runMarassiAssistantChat,
  type AssistantHistoryMessage,
} from './src/lib/geminiAssistant.ts';
import {
  buildGeminiPageContext,
  GeminiSeoAssistantError,
  generateGeminiSeoRecommendation,
} from './src/lib/seoGeminiAssistant.ts';
import {
  applyGeminiToSeoRoute,
  createSeoAiItem,
  deleteSeoAiItem,
  listSeoAiItems,
  updateSeoAiItem,
} from './src/db/seoGeminiAssistantRepo.ts';
import {
  CHANNEL_META_LIST,
  normalizeExternalUrl,
  parseSocialAndQrConfig,
  serializeSocialAndQrConfig,
  stripBidiControlChars,
} from './src/lib/socialAndQr.ts';
import type {
  CrawlIssueFixStatus,
  GeminiSeoToolMode,
  SocialAndQrConfig,
} from './src/types/marassi.ts';

function toSiteConfigInput(row: Awaited<ReturnType<typeof getSiteConfigRecord>>) {
  if (!row) return null;
  return {
    ...row,
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt || ''),
  };
}

function summarizeQrSocialDiff(
  before: SocialAndQrConfig,
  after: SocialAndQrConfig
): string[] {
  const changes: string[] = [];

  if (before.qr.customAboutUrl !== after.qr.customAboutUrl) {
    changes.push(
      `QR URL → ${after.qr.customAboutUrl || '(Auto: current domain /about)'}`
    );
  }
  const beforeQrVis = Boolean(before.qr.enabled && before.qr.showAboutQr);
  const afterQrVis = Boolean(after.qr.enabled && after.qr.showAboutQr);
  if (beforeQrVis !== afterQrVis) {
    changes.push(`QR Card: ${afterQrVis ? 'Visible' : 'Hidden'}`);
  }
  if (before.qr.foregroundColor !== after.qr.foregroundColor) {
    changes.push(`QR Color → ${after.qr.foregroundColor}`);
  }
  if (
    before.qr.sectionTitleEn !== after.qr.sectionTitleEn ||
    before.qr.sectionTitleAr !== after.qr.sectionTitleAr
  ) {
    changes.push('QR Section Title updated');
  }
  if (
    before.qr.aboutLabelEn !== after.qr.aboutLabelEn ||
    before.qr.aboutLabelAr !== after.qr.aboutLabelAr
  ) {
    changes.push('QR Caption updated');
  }

  for (const meta of CHANNEL_META_LIST) {
    const prevCh = before.channels[meta.id];
    const nextCh = after.channels[meta.id];
    if (!prevCh || !nextCh) continue;

    if (prevCh.visible !== nextCh.visible) {
      changes.push(`${meta.labelEn}: ${nextCh.visible ? 'Visible' : 'Hidden'}`);
    }
    if ((prevCh.url || '').trim() !== (nextCh.url || '').trim()) {
      changes.push(
        `${meta.labelEn} → ${(nextCh.url || '').trim() || '(cleared)'}`
      );
    }
    if ((prevCh.handle || '').trim() !== (nextCh.handle || '').trim()) {
      changes.push(`${meta.labelEn} handle updated`);
    }
  }

  const prevCustom = JSON.stringify(before.customChannels || []);
  const nextCustom = JSON.stringify(after.customChannels || []);
  if (prevCustom !== nextCustom) {
    changes.push(`Custom Social Links (${after.customChannels.length} items)`);
  }

  return changes;
}

function parsePositiveIntParam(val: unknown): number | null {
  if (typeof val !== 'string' && typeof val !== 'number') return null;
  const raw = String(val).trim();
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  name: string;
}) {
  const buckets = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim();
    const clientKey = forwarded || req.ip || 'local';
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const prev = buckets.get(clientKey) || [];
    const recent = prev.filter((ts) => ts > cutoff);
    if (recent.length >= options.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `Rate limit exceeded for ${options.name}. Please retry in ${retryAfterSec}s.`,
        code: 'RATE_LIMITED',
        retryAfterSec,
      });
    }
    recent.push(now);
    buckets.set(clientKey, recent);
    if (buckets.size > 5000) {
      for (const [key, list] of buckets.entries()) {
        if (!list.some((ts) => ts > cutoff)) buckets.delete(key);
      }
    }
    return next();
  };
}

const publicAnalyticsLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 120,
  name: 'analytics telemetry',
});
const publicLeadsLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  name: 'quote lead submissions',
});
const publicAssistantLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  name: 'public AI assistant',
});
const adminSeoHeavyLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  name: 'heavy SEO operations',
});

let cachedFirebaseProjectId: string | null = null;
async function resolveFirebaseProjectId(): Promise<string> {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    const raw = await fs.readFile(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf-8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed?.projectId?.trim()) {
      cachedFirebaseProjectId = parsed.projectId.trim();
      return cachedFirebaseProjectId;
    }
  } catch {
    // fallback to env if config unavailable
  }
  cachedFirebaseProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    '';
  return cachedFirebaseProjectId;
}

// ===== Public site URL: single source of truth =====
// Set SITE_URL to the real domain once it exists (one value). Until then the site is
// served from a temporary host and must stay out of search results.
const CONFIGURED_SITE_URL = (process.env.SITE_URL || process.env.APP_URL || '')
  .trim()
  .replace(/\/+$/, '');
if (CONFIGURED_SITE_URL && !process.env.APP_URL) {
  // Keep every existing APP_URL consumer (SSR canonical, robots, sitemap) on the same value.
  process.env.APP_URL = CONFIGURED_SITE_URL;
}

function resolveSiteBaseUrl(req: express.Request): string {
  if (/^https?:\/\//i.test(CONFIGURED_SITE_URL)) return CONFIGURED_SITE_URL;
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || req.get('host') || '';
  if (!host) return '';
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = isLocal ? forwardedProto || req.protocol || 'http' : 'https';
  return `${proto}://${host}`;
}

function isConfiguredCanonicalHost(req: express.Request): boolean {
  if (!/^https?:\/\//i.test(CONFIGURED_SITE_URL)) return false;
  try {
    return new URL(resolveSiteBaseUrl(req)).host === new URL(CONFIGURED_SITE_URL).host;
  } catch {
    return false;
  }
}

const app = express();
app.set('trust proxy', true);
// No real domain configured yet: every host we serve from is a temporary copy, so keep
// it out of Google until SITE_URL points at the real domain.
app.use((req, res, next) => {
  if (!isConfiguredCanonicalHost(req)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});
app.use((_req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
app.use(compression({ threshold: 512 }));
app.use(express.json({ limit: '6mb' }));
app.use(express.text({ type: 'text/plain', limit: '256kb' }));

// Dynamic SEO Redirects Engine (301 / 302 / 410) for public GET traffic
app.use(async (req, res, next) => {
  if (req.method !== 'GET') return next();
  const p = req.path || '/';
  if (
    p === '/' ||
    p.startsWith('/api') ||
    p.startsWith('/admin') ||
    p.startsWith('/assets/') ||
    p.startsWith('/images/') ||
    p.startsWith('/videos/') ||
    p.startsWith('/src/') ||
    p.startsWith('/@') ||
    p.startsWith('/node_modules/') ||
    p === '/robots.txt' ||
    p === '/sitemap.xml' ||
    p === '/tracker.js'
  ) {
    return next();
  }
  try {
    const rule = await getActiveRedirectByPath(p);
    if (!rule) return next();
    void incrementRedirectHit(rule.id);
    if (rule.statusCode === 410) {
      return res.status(410).send('410 Gone — This resource has been permanently removed.');
    }
    const target = (rule.targetUrl || '').trim();
    if (target.startsWith('/') || /^https?:\/\//i.test(target)) {
      return res.redirect(rule.statusCode === 302 ? 302 : 301, target);
    }
  } catch {
    // non-fatal fall through
  }
  return next();
});

function detectBrowser(ua: string): string {
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  return 'Other';
}

function detectDevice(ua: string): string {
  if (/Mobi|Android|iPhone/i.test(ua)) return 'Mobile';
  if (/iPad|Tablet/i.test(ua)) return 'Tablet';
  return 'Desktop';
}

function sendRouteError(
  res: express.Response,
  error: unknown,
  fallbackMessage: string,
  defaultStatus = 500
) {
  if (isDbUnavailableError(error)) {
    return res.status(503).json({
      error: 'Database storage is temporarily unavailable. Read-only baseline view is active.',
    });
  }
  const msg = error instanceof Error ? error.message : fallbackMessage;
  return res.status(defaultStatus).json({ error: msg });
}

// Health check
app.get('/api/health', async (_req, res) => {
  const dbOk = await checkDbHealth();
  res.json({ status: 'ok', database: dbOk ? 'connected' : 'unavailable' });
});

// Binary Media Serving from PostgreSQL
app.get('/api/media/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).send('Invalid media ID');
    }
    const asset = await getMediaBinaryById(id);
    if (!asset) {
      return res.status(404).send('Media not found');
    }
    if (!asset.dataBase64 && asset.url && !asset.url.startsWith('/api/media/')) {
      return res.redirect(asset.url);
    }
    const cleanB64 = asset.dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    res.setHeader('Content-Type', asset.mimeType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(buffer);
  } catch (error) {
    console.error('Media serve error:', error);
    return res.status(500).send('Failed to serve media');
  }
});

// Lightweight First-Party Telemetry SDK Snippet (/tracker.js)
app.get('/tracker.js', (_req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(`(function(){
  if (typeof window === 'undefined') return;
  var sid = sessionStorage.getItem('mb_sid');
  if (!sid) {
    sid = 'mb_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem('mb_sid', sid);
  }
  window.MarassiTracker = {
    track: function(eventType, payload) {
      var body = Object.assign({
        sessionId: sid,
        visitorHash: sid,
        eventType: eventType || 'page_view',
        slideIndex: 1,
        durationMs: 0,
        referrer: document.referrer ? new URL(document.referrer).hostname : 'Direct'
      }, payload || {});
      var json = JSON.stringify(body);
      if (navigator.sendBeacon && eventType === 'slide_view') {
        var blob = new Blob([json], { type: 'application/json' });
        navigator.sendBeacon('/api/public/analytics', blob);
      } else {
        fetch('/api/public/analytics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: json,
          keepalive: true
        }).catch(function(){});
      }
    }
  };
})();`);
});

// Dynamic /robots.txt from PostgreSQL
app.get('/robots.txt', async (req, res) => {
  const baseUrl = resolveSiteBaseUrl(req);
  const safeDefault = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml`;
  try {
    const workspace = await getRobotsWorkspace(baseUrl);
    const stored = (workspace.liveContent || '').trim();
    // Always advertise the sitemap of the site's own base URL, whatever the stored copy says.
    const raw = stored
      ? /^Sitemap:/im.test(stored)
        ? stored.replace(/^Sitemap:.*$/gim, `Sitemap: ${baseUrl}/sitemap.xml`)
        : `${stored}\nSitemap: ${baseUrl}/sitemap.xml`
      : '';
    const validation = validateRobotsTxtConfig(raw, baseUrl);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(raw && !validation.blocksRoot ? raw : safeDefault);
  } catch {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(safeDefault);
  }
});

// Dynamic Verified /sitemap.xml from PostgreSQL (real timestamps, excludes noindex/drafts/unpublished/redirects)
app.get('/sitemap.xml', async (req, res) => {
  const baseUrl = resolveSiteBaseUrl(req);
  try {
    const dataset = await getSitemapDataset();
    const { xml } = buildVerifiedSitemapXml({
      baseUrl,
      seo: dataset.seo,
      products: dataset.products,
      projects: dataset.projects,
      redirects: dataset.redirects,
      config: dataset.config,
    });
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  } catch (error) {
    console.error('Sitemap generation failed, returning baseline sitemap:', error);
    const fallbackXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${escapeHtmlText(`${baseUrl}/`)}</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${escapeHtmlText(`${baseUrl}/about`)}</loc>
    <changefreq>monthly</changefreq>
    <priority>0.85</priority>
  </url>
</urlset>`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(fallbackXml);
  }
});

// ========================
// PUBLIC API ROUTES
// ========================
app.get('/api/public/site-data', async (_req, res) => {
  try {
    const data = await getPublicSiteData();
    const publicSafeProducts = data.products.map((p) => ({
      ...p,
      pricePerUnit: 0,
      pricePerThousand: 0,
    }));
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({
      ...data,
      products: publicSafeProducts,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load site data';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/public/analytics', publicAnalyticsLimiter, async (req, res) => {
  try {
    const ua = req.headers['user-agent'] || '';
    let rawBody: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      try {
        const parsed = JSON.parse(req.body);
        if (parsed && typeof parsed === 'object') {
          rawBody = parsed as Record<string, unknown>;
        }
      } catch {
        rawBody = {};
      }
    } else if (req.body && typeof req.body === 'object') {
      rawBody = req.body as Record<string, unknown>;
    }

    const {
      sessionId,
      visitorHash,
      eventType,
      slideIndex,
      productId,
      deviceType,
      browser,
      country,
      city,
      referrer,
      durationMs,
    } = rawBody;

    if (!sessionId || !eventType) {
      return res.status(400).json({ error: 'Missing sessionId or eventType' });
    }

    const parsedSlide = Number(slideIndex);
    const cleanSlideIndex = Number.isFinite(parsedSlide)
      ? Math.max(1, Math.min(20, Math.round(parsedSlide)))
      : 1;

    const parsedProductId = Number(productId);
    const cleanProductId =
      Number.isInteger(parsedProductId) && parsedProductId > 0 && parsedProductId <= 2147483647
        ? parsedProductId
        : null;

    const parsedDuration = Number(durationMs);
    const cleanDurationMs = Number.isFinite(parsedDuration)
      ? Math.max(0, Math.min(3600000, Math.round(parsedDuration)))
      : 0;

    const saved = await recordAnalyticsEvent({
      sessionId: String(sessionId).slice(0, 120),
      visitorHash: String(visitorHash || sessionId).slice(0, 120),
      eventType: String(eventType).slice(0, 40),
      slideIndex: cleanSlideIndex,
      productId: cleanProductId,
      deviceType: String(deviceType || detectDevice(ua)).slice(0, 40),
      browser: String(browser || detectBrowser(ua)).slice(0, 40),
      country: String(country || 'Egypt').slice(0, 80),
      city: String(city || 'Alexandria / North Coast').slice(0, 80),
      referrer: String(referrer || 'Direct').slice(0, 160),
      durationMs: cleanDurationMs,
    });
    const recorded = Boolean(saved && saved.id !== null);
    res.status(recorded ? 201 : 202).json({
      ok: true,
      id: saved?.id ?? null,
      recorded,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to record telemetry';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/public/leads', publicLeadsLimiter, async (req, res) => {
  try {
    const {
      customerName,
      companyName,
      phoneOrEmail,
      email,
      projectLocation,
      projectType,
      selectedProductId,
      calculatedAreaSqm,
      estimatedQuantity,
      estimatedTotalPrice,
      notes,
      sessionId,
    } = req.body ?? {};

    if (!customerName || !phoneOrEmail) {
      return res
        .status(400)
        .json({ error: 'Customer name and contact info are required.' });
    }

    const lead = await createLead({
      customerName: String(customerName).trim(),
      companyName: companyName ? String(companyName).trim() : '',
      phoneOrEmail: String(phoneOrEmail).trim(),
      email: email ? String(email).trim() : '',
      projectLocation: projectLocation ? String(projectLocation).trim() : '',
      projectType: projectType ? String(projectType) : 'Commercial / Residential',
      selectedProductId: selectedProductId ? Number(selectedProductId) : null,
      calculatedAreaSqm: Number(calculatedAreaSqm) || 0,
      estimatedQuantity: Number(estimatedQuantity) || 0,
      estimatedTotalPrice: Number(estimatedTotalPrice) || 0,
      status: 'New',
      notes: notes ? String(notes).trim() : '',
    });

    await logActivity({
      actorEmail: String(phoneOrEmail).trim(),
      actorRole: 'Website Visitor',
      action: 'New quotation received',
      entityType: 'quote',
      entityLabel: `${lead.customerName}${lead.companyName ? ` (${lead.companyName})` : ''}`,
    });

    if (sessionId) {
      const ua = req.headers['user-agent'] || '';
      await recordAnalyticsEvent({
        sessionId: String(sessionId),
        visitorHash: String(sessionId),
        eventType: 'form_submit',
        slideIndex: 7,
        productId: selectedProductId ? Number(selectedProductId) : null,
        deviceType: detectDevice(ua),
        browser: detectBrowser(ua),
        country: 'Egypt',
        city: 'Alexandria / North Coast',
        referrer: 'Direct',
        durationMs: 0,
      }).catch(() => {});
    }

    res.status(201).json(lead);
  } catch (error: unknown) {
    if (isDbUnavailableError(error)) {
      return res.status(503).json({
        error:
          'Quote database is temporarily unavailable. Please reach us directly via WhatsApp (+20 100 670 6626).',
      });
    }
    const msg = error instanceof Error ? error.message : 'Failed to submit inquiry';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/public/assistant/chat', publicAssistantLimiter, async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      messages?: unknown;
      language?: unknown;
      currentRoute?: unknown;
    };

    const messages = Array.isArray(body.messages)
      ? (body.messages as AssistantHistoryMessage[])
      : [];
    const language = body.language === 'en' ? 'en' : 'ar';
    const currentRoute =
      typeof body.currentRoute === 'string' ? body.currentRoute.slice(0, 120) : '/';

    const result = await runMarassiAssistantChat({
      messages,
      language,
      currentRoute,
    });

    res.json(result);
  } catch (error: unknown) {
    if (error instanceof GeminiAssistantError) {
      return res.status(error.statusCode).json({
        error: error.message,
        errorCode: error.errorCode,
      });
    }
    const msg = error instanceof Error ? error.message : 'Assistant request failed';
    return res.status(500).json({
      error: msg,
      errorCode: 'INTERNAL_ERROR',
    });
  }
});

// ========================
// PROTECTED ADMIN API ROUTES (Firebase Auth + 4-Role PostgreSQL RBAC)
// ========================
app.use('/api/admin', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

app.get('/api/admin/me', requireAuth, async (req: AuthRequest, res) => {
  const dbConnected = await checkDbHealth();
  res.json({
    user: req.dbUser,
    databaseConnected: dbConnected,
  });
});

app.get('/api/admin/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const overview = await getAdminOverview({
      uid: req.dbUser!.uid,
      role: req.dbUser!.role,
    });
    res.json(overview);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load dashboard overview';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/admin/activity-logs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawTypes =
      typeof req.query.entityTypes === 'string' ? req.query.entityTypes : '';
    const entityTypes = rawTypes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const limit = Number(req.query.limit) || 25;
    const logs = await getActivityLogs({ entityTypes, limit });
    res.json(logs);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load activity logs';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/admin/analytics', requireAuth, async (req: AuthRequest, res) => {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : '7d';
    const start = typeof req.query.start === 'string' ? req.query.start : undefined;
    const end = typeof req.query.end === 'string' ? req.query.end : undefined;
    const summary = await getAnalyticsSummary(range, start, end);
    res.json(summary);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load analytics';
    res.status(500).json({ error: msg });
  }
});

app.post(
  '/api/admin/analytics/test-event',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const slideIdx = Number(req.body?.slideIndex) || 4;
      const eventType = String(req.body?.eventType || 'calculator_used');
      const created = await recordAnalyticsEvent({
        sessionId: `admin_test_${Date.now()}`,
        visitorHash: `test_${req.dbUser?.uid.slice(0, 8) || 'demo'}`,
        eventType,
        slideIndex: slideIdx,
        productId: null,
        deviceType: 'Desktop',
        browser: 'Chrome',
        country: 'Egypt',
        city: 'New Alamein / North Coast',
        referrer: 'Admin Diagnostic',
        durationMs: 14500,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to record test event';
      res.status(500).json({ error: msg });
    }
  }
);

// Website Content Sections & Config
app.put(
  '/api/admin/sections/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid slide ID.' });
      }
      const updated = await updateSiteSection(id, req.body ?? {});
      if (!updated) {
        return res.status(404).json({ error: 'Slide section not found.' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Website content modified',
        entityType: 'section',
        entityLabel: `Slide ${updated.slideNumber || id} (${updated.slug || ''})`,
      });
      res.json(updated);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to update section');
    }
  }
);

app.put(
  '/api/admin/site-config',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const existing = await getSiteConfigRecord();
      const beforeParsed = parseSocialAndQrConfig(toSiteConfigInput(existing));

      let normalizedSocialLinksJson: string | undefined;
      if (typeof body.socialLinksJson === 'string') {
        try {
          JSON.parse(body.socialLinksJson);
        } catch {
          return res.status(400).json({ error: 'Invalid social/QR JSON payload.' });
        }
        const parsed = parseSocialAndQrConfig({
          ...(existing ?? {}),
          updatedAt:
            existing?.updatedAt instanceof Date
              ? existing.updatedAt.toISOString()
              : String(existing?.updatedAt || ''),
          socialLinksJson: body.socialLinksJson,
          phoneDisplay:
            typeof body.phoneDisplay === 'string'
              ? stripBidiControlChars(body.phoneDisplay).trim()
              : existing?.phoneDisplay,
          whatsappNumber:
            typeof body.whatsappNumber === 'string'
              ? stripBidiControlChars(body.whatsappNumber).trim()
              : existing?.whatsappNumber,
          email:
            typeof body.email === 'string'
              ? stripBidiControlChars(body.email).trim()
              : existing?.email,
        });
        parsed.qr.customAboutUrl = normalizeExternalUrl(parsed.qr.customAboutUrl);
        normalizedSocialLinksJson = serializeSocialAndQrConfig(parsed);
      }

      const updated = await updateSiteConfig({
        ...(typeof body.phoneDisplay === 'string' ? { phoneDisplay: body.phoneDisplay } : {}),
        ...(typeof body.whatsappNumber === 'string' ? { whatsappNumber: body.whatsappNumber } : {}),
        ...(typeof body.email === 'string' ? { email: body.email } : {}),
        ...(typeof body.addressEn === 'string' ? { addressEn: body.addressEn } : {}),
        ...(typeof body.addressAr === 'string' ? { addressAr: body.addressAr } : {}),
        ...(typeof body.yearsExperience === 'string'
          ? { yearsExperience: body.yearsExperience }
          : {}),
        ...(typeof body.projectsCount === 'string' ? { projectsCount: body.projectsCount } : {}),
        ...(typeof body.clientsCount === 'string' ? { clientsCount: body.clientsCount } : {}),
        ...(typeof body.dailyCapacity === 'string' ? { dailyCapacity: body.dailyCapacity } : {}),
        ...(typeof body.whyChooseUsEn === 'string' ? { whyChooseUsEn: body.whyChooseUsEn } : {}),
        ...(typeof body.whyChooseUsAr === 'string' ? { whyChooseUsAr: body.whyChooseUsAr } : {}),
        ...(normalizedSocialLinksJson !== undefined
          ? { socialLinksJson: normalizedSocialLinksJson }
          : {}),
        ...(typeof body.footerTextEn === 'string' ? { footerTextEn: body.footerTextEn } : {}),
        ...(typeof body.footerTextAr === 'string' ? { footerTextAr: body.footerTextAr } : {}),
      });

      const afterParsed = parseSocialAndQrConfig(toSiteConfigInput(updated));
      const qrSocialDiffs = summarizeQrSocialDiff(beforeParsed, afterParsed);

      if (qrSocialDiffs.length > 0) {
        const preview = qrSocialDiffs.slice(0, 4).join(' | ');
        const extra =
          qrSocialDiffs.length > 4 ? ` (+${qrSocialDiffs.length - 4} more)` : '';
        await logActivity({
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'QR & Social links updated',
          entityType: 'qr_social',
          entityLabel: `${preview}${extra}`,
        });
      }

      const otherFieldsChanged =
        (typeof body.addressEn === 'string' && body.addressEn.trim() !== (existing?.addressEn || '').trim()) ||
        (typeof body.addressAr === 'string' && body.addressAr.trim() !== (existing?.addressAr || '').trim()) ||
        (typeof body.yearsExperience === 'string' && body.yearsExperience.trim() !== (existing?.yearsExperience || '').trim()) ||
        (typeof body.projectsCount === 'string' && body.projectsCount.trim() !== (existing?.projectsCount || '').trim()) ||
        (typeof body.clientsCount === 'string' && body.clientsCount.trim() !== (existing?.clientsCount || '').trim()) ||
        (typeof body.dailyCapacity === 'string' && body.dailyCapacity.trim() !== (existing?.dailyCapacity || '').trim()) ||
        (typeof body.footerTextEn === 'string' && body.footerTextEn !== (existing?.footerTextEn || '')) ||
        (typeof body.footerTextAr === 'string' && body.footerTextAr !== (existing?.footerTextAr || '')) ||
        JSON.stringify(beforeParsed.clientLogosBanner || {}) !==
          JSON.stringify(afterParsed.clientLogosBanner || {});

      if (otherFieldsChanged || qrSocialDiffs.length === 0) {
        await logActivity({
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'Website content modified',
          entityType: 'config',
          entityLabel: 'Company Stats, Client Logos & General Content',
        });
      }

      res.json(updated);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to update site config');
    }
  }
);

// Products CRUD
app.get('/api/admin/products', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const list = await getAdminProducts();
    res.json(list);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch products';
    res.status(500).json({ error: msg });
  }
});

app.post(
  '/api/admin/products',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createProduct(req.body);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Product created',
        entityType: 'product',
        entityLabel: created.name,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to create product');
    }
  }
);

app.put(
  '/api/admin/products/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      const updated = await updateProduct(id, req.body);
      if (!updated) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Product updated',
        entityType: 'product',
        entityLabel: updated.name,
      });
      res.json(updated);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to update product');
    }
  }
);

app.delete(
  '/api/admin/products/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      const result = await deleteProduct(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Product deleted',
        entityType: 'product',
        entityLabel: result.name,
      });
      res.json(result);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to delete product');
    }
  }
);

// Admin-Only Pricing Board & Delivery Rates (Strictly protected behind requireAuth; never exposed publicly)
app.get('/api/admin/pricing', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const [productsList, ratesList] = await Promise.all([
      getAdminProducts(),
      getDeliveryRates(),
    ]);
    res.json({
      products: productsList,
      deliveryRates: ratesList,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load pricing board';
    res.status(500).json({ error: msg });
  }
});

app.put(
  '/api/admin/pricing/products',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      if (rawItems.length === 0) {
        return res.status(400).json({ error: 'No product price updates provided.' });
      }
      const existingProducts = await getAdminProducts();
      const existingMap = new Map(existingProducts.map((p) => [p.id, p]));

      const updated = await bulkUpdateProductPrices(rawItems);
      const changedNames = updated
        .filter((p) => {
          const prev = existingMap.get(p.id);
          return (
            !prev ||
            prev.pricePerUnit !== p.pricePerUnit ||
            prev.pricePerThousand !== p.pricePerThousand ||
            prev.unitType !== p.unitType ||
            prev.stockStatus !== p.stockStatus
          );
        })
        .map((p) => p.nameAr || p.name);

      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Product pricing updated',
        entityType: 'pricing',
        entityLabel:
          changedNames.length > 0
            ? `${changedNames.slice(0, 3).join(', ')}${changedNames.length > 3 ? ` (+${changedNames.length - 3})` : ''}`
            : `${updated.length} products reviewed`,
      });

      res.json(updated);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to update product prices');
    }
  }
);

app.post(
  '/api/admin/pricing/delivery',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createDeliveryRate(req.body ?? {});
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Delivery zone added',
        entityType: 'pricing',
        entityLabel: `${created.zoneNameAr} (${created.rateEgp} EGP)`,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to add delivery rate', 400);
    }
  }
);

app.put(
  '/api/admin/pricing/delivery/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid delivery rate ID.' });
      }
      const updated = await updateDeliveryRate(id, req.body ?? {});
      if (!updated) {
        return res.status(404).json({ error: 'Delivery rate not found.' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Delivery rate updated',
        entityType: 'pricing',
        entityLabel: `${updated.zoneNameAr} (${updated.rateEgp} EGP)`,
      });
      res.json(updated);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to update delivery rate');
    }
  }
);

app.delete(
  '/api/admin/pricing/delivery/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid delivery rate ID.' });
      }
      const result = await deleteDeliveryRate(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Delivery zone removed',
        entityType: 'pricing',
        entityLabel: result.zoneName,
      });
      res.json(result);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to delete delivery rate');
    }
  }
);

// Projects CRUD
app.get('/api/admin/projects', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const list = await getAdminProjects();
    res.json(list);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch projects';
    res.status(500).json({ error: msg });
  }
});

app.post(
  '/api/admin/projects',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createProject(req.body);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: created.isPublished ? 'Project published' : 'Project saved as draft',
        entityType: 'project',
        entityLabel: created.title,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to create project';
      res.status(500).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/projects/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid project ID.' });
      }
      const updated = await updateProject(id, req.body);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: updated.isPublished ? 'Project published' : 'Project updated',
        entityType: 'project',
        entityLabel: updated.title,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update project';
      res.status(500).json({ error: msg });
    }
  }
);

app.delete(
  '/api/admin/projects/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid project ID.' });
      }
      const result = await deleteProject(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Project removed',
        entityType: 'project',
        entityLabel: result.title,
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to delete project';
      res.status(500).json({ error: msg });
    }
  }
);

// Licenses CRUD
app.post(
  '/api/admin/licenses',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createLicense(req.body);
      res.status(201).json(created);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to create license';
      res.status(500).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/licenses/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid license ID.' });
      }
      const updated = await updateLicense(id, req.body);
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update license';
      res.status(500).json({ error: msg });
    }
  }
);

app.delete(
  '/api/admin/licenses/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid license ID.' });
      }
      const result = await deleteLicense(id);
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to delete license';
      res.status(500).json({ error: msg });
    }
  }
);

// Quote Requests CRM
app.get('/api/admin/leads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await getLeads({
      uid: req.dbUser!.uid,
      role: req.dbUser!.role,
    });
    res.json(list);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load leads';
    res.status(500).json({ error: msg });
  }
});

app.put('/api/admin/leads/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveIntParam(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid quote request ID.' });
    }
    const existing = await getLeadById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Quote request not found' });
    }

    const role = req.dbUser!.role;
    if (role === 'Sales Employee') {
      if (existing.assignedToUid !== req.dbUser!.uid) {
        return res
          .status(403)
          .json({ error: 'Forbidden: You may only update quotes assigned to you.' });
      }
      const updated = await updateLead(id, {
        status: req.body.status ?? existing.status,
        notes: req.body.notes ?? existing.notes,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: role,
        action: 'Quote status updated',
        entityType: 'quote',
        entityLabel: `${updated.customerName} (${updated.status})`,
      });
      return res.json(updated);
    }

    const updated = await updateLead(id, req.body);
    await logActivity({
      actorEmail: req.dbUser!.email,
      actorRole: role,
      action:
        req.body.assignedToUid && req.body.assignedToUid !== existing.assignedToUid
          ? 'Quote assigned'
          : 'Quote updated',
      entityType: 'quote',
      entityLabel: `${updated.customerName} (${updated.status})`,
    });
    return res.json(updated);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update lead';
    res.status(500).json({ error: msg });
  }
});

app.delete(
  '/api/admin/leads/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid quote request ID.' });
      }
      const result = await deleteLead(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Quote request deleted',
        entityType: 'quote',
        entityLabel: result.customerName,
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to delete lead';
      res.status(500).json({ error: msg });
    }
  }
);

// Customers CRM
app.get('/api/admin/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await getCustomers({
      uid: req.dbUser!.uid,
      role: req.dbUser!.role,
    });
    res.json(list);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch customers';
    res.status(500).json({ error: msg });
  }
});

app.post(
  '/api/admin/customers',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      if (!req.body?.name) {
        return res.status(400).json({ error: 'Customer name is required.' });
      }
      const created = await createCustomerManual(req.body);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Customer profile saved',
        entityType: 'customer',
        entityLabel: created.name,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to save customer';
      res.status(500).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/customers/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid customer ID.' });
      }
      const updated = await updateCustomerRecord(id, req.body);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Customer profile updated',
        entityType: 'customer',
        entityLabel: updated.name,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update customer';
      res.status(500).json({ error: msg });
    }
  }
);

// Media Library
app.get('/api/admin/media', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const list = await getMediaAssets();
    res.json(list);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch media library';
    res.status(500).json({ error: msg });
  }
});

app.post(
  '/api/admin/media',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const { filename, folder, mimeType, dataBase64 } = req.body ?? {};
      if (!filename || !dataBase64) {
        return res.status(400).json({ error: 'Filename and image file data are required.' });
      }
      const cleanB64 = String(dataBase64).replace(/^data:[^;]+;base64,/, '');
      const byteLength = Buffer.from(cleanB64, 'base64').length;
      if (byteLength > 4 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image size must be 4 MB or smaller.' });
      }

      const created = await createMediaAsset({
        filename: String(filename).trim(),
        folder: String(folder || 'General').trim(),
        mimeType: String(mimeType || 'image/jpeg'),
        sizeBytes: byteLength,
        dataBase64: cleanB64,
        uploadedBy: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Media image uploaded',
        entityType: 'media',
        entityLabel: created.filename,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to upload media');
    }
  }
);

app.delete(
  '/api/admin/media/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid media ID.' });
      }
      const force = req.query.force === 'true';
      const result = await deleteMediaAsset(id, force);
      if (result.inUse) {
        return res.status(409).json(result);
      }
      if (!result.deleted) {
        return res.status(404).json({ error: result.reason || 'Media asset not found' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Media image deleted',
        entityType: 'media',
        entityLabel: result.filename || String(id),
      });
      res.json(result);
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to delete media');
    }
  }
);

// Sales Team Roster (for Quote assignment)
app.get(
  '/api/admin/sales-team',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      const team = await getAssignableTeam();
      res.json(team);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load sales team';
      res.status(500).json({ error: msg });
    }
  }
);

// Enterprise SEO Command Center Endpoints
function getGoogleAccessToken(req: AuthRequest): string | null {
  const token = req.header('x-google-access-token')?.trim();
  return token || null;
}

app.get(
  '/api/admin/seo',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      const data = await getSeoData();
      res.json(data);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load SEO settings';
      res.status(500).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/routes',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createSeoSetting(req.body ?? {});
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO route added',
        entityType: 'seo',
        entityLabel: created.routePath,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to create SEO route';
      res.status(400).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/seo/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid SEO setting ID.' });
      }
      const updated = await updateSeoSetting(id, req.body ?? {});
      if (!updated) {
        return res.status(404).json({ error: 'SEO route not found' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO metadata updated',
        entityType: 'seo',
        entityLabel: updated.routePath,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update SEO settings';
      res.status(400).json({ error: msg });
    }
  }
);

app.delete(
  '/api/admin/seo/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid SEO setting ID.' });
      }
      const result = await deleteSeoSetting(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO route removed',
        entityType: 'seo',
        entityLabel: result.routePath || String(id),
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to delete SEO route';
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/:id/draft',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid SEO setting ID.' });
      }
      const updated = await saveSeoDraft(id, req.body ?? {});
      if (!updated) {
        return res.status(404).json({ error: 'SEO route not found' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO draft saved',
        entityType: 'seo',
        entityLabel: updated.routePath,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to save SEO draft';
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/:id/publish',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid SEO setting ID.' });
      }
      const updated = await publishSeoSetting(
        id,
        req.body?.payload ?? null,
        req.dbUser!.email
      );
      if (!updated) {
        return res.status(404).json({ error: 'SEO route not found' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO configuration published',
        entityType: 'seo',
        entityLabel: updated.routePath,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to publish SEO settings';
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/:id/rollback',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid SEO setting ID.' });
      }
      const revisionVersion =
        req.body?.revisionVersion !== undefined
          ? Number(req.body.revisionVersion)
          : undefined;
      const updated = await rollbackSeoSetting(
        id,
        req.dbUser!.email,
        Number.isFinite(revisionVersion) ? revisionVersion : undefined
      );
      if (!updated) {
        return res.status(404).json({ error: 'SEO route not found' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO rolled back to previous revision',
        entityType: 'seo',
        entityLabel: updated.routePath,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to rollback SEO settings';
      res.status(400).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/:id/preview-html',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid SEO setting ID.' });
      }
      const setting = await getSeoSettingById(id);
      if (!setting) {
        return res.status(404).json({ error: 'SEO route not found' });
      }
      const siteData = await getPublicSiteData();
      const indexPath = path.resolve(process.cwd(), 'index.html');
      const rawTemplate = await fs.readFile(indexPath, 'utf-8');
      const useDraftOverlay = req.query.mode !== 'published';
      const resolved = resolveSeoForRequest(req, siteData, {
        overrideRoutePath: setting.routePath,
        useDraftOverlay,
      });
      const html = injectSeoIntoHtml(rawTemplate, resolved);
      res.json({ html, resolved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to render SEO preview HTML';
      res.status(500).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/keywords',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createSeoKeyword(req.body ?? {});
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO keyword added',
        entityType: 'seo',
        entityLabel: created.keyword,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to add SEO keyword';
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/keywords/import-csv',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      let rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
      let skippedCount = 0;
      if (!rows && typeof req.body?.csvText === 'string') {
        const parsed = parseKeywordsCsv(req.body.csvText);
        rows = parsed.rows;
        skippedCount = parsed.skippedCount;
      }
      if (!rows || rows.length === 0) {
        return res.status(400).json({ error: 'No valid keyword rows found in CSV payload.' });
      }
      const result = await bulkImportSeoKeywords(rows);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO keywords imported via CSV',
        entityType: 'seo',
        entityLabel: `${result.insertedCount} inserted, ${result.updatedCount} updated`,
      });
      res.json({ ...result, skippedCount });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to import CSV keywords';
      res.status(400).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/keywords/export-csv',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      const { keywords } = await getSeoData();
      const csv = buildKeywordsCsvExport(keywords);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="marassi-seo-keywords.csv"'
      );
      res.send(csv);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to export CSV keywords';
      res.status(500).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/keywords/cannibalization',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      const report = await getKeywordCannibalizationReport();
      res.json({ issues: report });
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : 'Failed to run cannibalization analysis';
      res.status(500).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/seo/keywords/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid keyword ID.' });
      }
      const updated = await updateSeoKeyword(id, req.body ?? {});
      if (!updated) {
        return res.status(404).json({ error: 'Keyword not found' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO keyword updated',
        entityType: 'seo',
        entityLabel: `${updated.keyword} (Rank #${updated.currentRank || '—'})`,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update SEO keyword';
      res.status(400).json({ error: msg });
    }
  }
);

app.delete(
  '/api/admin/seo/keywords/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid keyword ID.' });
      }
      const result = await deleteSeoKeyword(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO keyword deleted',
        entityType: 'seo',
        entityLabel: `Keyword #${id}`,
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to delete SEO keyword';
      res.status(500).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/audit',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      const audit = await runSeoAudit();
      res.json(audit);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to run SEO audit';
      res.status(500).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/audit/run',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const audit = await runSeoAudit({
        persist: true,
        triggeredBy: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Technical SEO audit executed',
        entityType: 'seo',
        entityLabel: `Score ${audit.score}/100 (${audit.passedCount} pass, ${audit.warningCount} warn, ${audit.failedCount} fail)`,
      });
      res.json(audit);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to run SEO audit';
      res.status(500).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/audit/history',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      const history = await getSeoAuditHistory(15);
      res.json(history);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load audit history';
      res.status(500).json({ error: msg });
    }
  }
);

// Redirects CRUD
app.get(
  '/api/admin/seo/redirects',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      const rows = await getSeoRedirects();
      res.json(rows);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load redirects';
      res.status(500).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/redirects',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createSeoRedirect({
        ...req.body,
        createdBy: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO redirect created',
        entityType: 'seo',
        entityLabel: `${created.sourcePath} → ${created.targetUrl || '410 Gone'} (${created.statusCode})`,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to create redirect';
      res.status(400).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/seo/redirects/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid redirect ID.' });
      }
      const updated = await updateSeoRedirect(id, req.body ?? {});
      if (!updated) {
        return res.status(404).json({ error: 'Redirect rule not found' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO redirect updated',
        entityType: 'seo',
        entityLabel: `${updated.sourcePath} → ${updated.targetUrl || '410 Gone'}`,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update redirect';
      res.status(400).json({ error: msg });
    }
  }
);

app.delete(
  '/api/admin/seo/redirects/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid redirect ID.' });
      }
      const result = await deleteSeoRedirect(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO redirect deleted',
        entityType: 'seo',
        entityLabel: result.sourcePath,
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to delete redirect';
      res.status(500).json({ error: msg });
    }
  }
);

// Persisted GSC & GA4 Sync Snapshots
app.get(
  '/api/admin/seo/snapshots',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      const snapshots = await getSeoSyncSnapshots(20);
      res.json(snapshots);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load SEO snapshots';
      res.status(500).json({ error: msg });
    }
  }
);

// Google Search Console & GA4 OAuth Proxy Endpoints
app.get(
  '/api/admin/seo/google/sites',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const token = getGoogleAccessToken(req);
      if (!token) {
        return res.status(401).json({
          code: 'GOOGLE_OAUTH_REQUIRED',
          error: 'Sign in with Google to authorize Search Console access.',
        });
      }
      const sites = await fetchGscSites(token);
      res.json({ sites });
    } catch (error: unknown) {
      const errObj = error as { statusCode?: number; message?: string };
      const status = errObj?.statusCode === 401 || errObj?.statusCode === 403 ? 401 : 500;
      res.status(status).json({
        code: status === 401 ? 'GOOGLE_OAUTH_REQUIRED' : 'GSC_ERROR',
        error: errObj?.message || 'Failed to fetch Search Console properties',
      });
    }
  }
);

app.post(
  '/api/admin/seo/google/gsc-sync',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const token = getGoogleAccessToken(req);
      if (!token) {
        return res.status(401).json({
          code: 'GOOGLE_OAUTH_REQUIRED',
          error: 'Sign in with Google to sync Search Console data.',
        });
      }
      const siteUrl = String(req.body?.siteUrl || '').trim();
      const dateRange = String(req.body?.dateRange || '28d').trim();
      if (!siteUrl) {
        return res.status(400).json({ error: 'Search Console siteUrl is required.' });
      }
      const bypassCache = Boolean(req.body?.bypassCache);
      const report = await fetchGscReport(token, siteUrl, dateRange, { bypassCache });
      const snapshot = await saveSeoSyncSnapshot({
        source: 'gsc',
        propertyIdentifier: siteUrl,
        dateRange,
        metrics: report,
        syncedBy: req.dbUser!.email,
      });
      const keywordSync = await syncKeywordsFromGsc(report.topQueries);

      const seoData = await getSeoData();
      const rootSeo = seoData.settings.find((s) => s.routePath === '/') ?? seoData.settings[0];
      if (rootSeo && rootSeo.gscPropertyUrl !== siteUrl) {
        await updateSeoSetting(rootSeo.id, { gscPropertyUrl: siteUrl });
      }

      const now = new Date();
      const currentGsc = (await getAllSeoIntegrations()).gsc;
      await upsertSeoIntegration('gsc', {
        status: 'connected',
        propertyId: siteUrl,
        propertyName: siteUrl,
        apiStatus: 'healthy',
        lastError: '',
        lastSyncAt: now,
        nextSyncAt:
          currentGsc.syncSchedule === 'daily'
            ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
            : null,
        updatedBy: req.dbUser!.email,
      });
      await appendSeoIntegrationLog({
        provider: 'gsc',
        eventType: 'sync',
        status: 'success',
        message: `Synced Search Console (${siteUrl}, ${dateRange}): ${report.totals.clicks} clicks, ${report.totals.impressions} impressions.`,
        details: { siteUrl, dateRange, clicks: report.totals.clicks },
        actorEmail: req.dbUser!.email,
      });

      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Search Console synced',
        entityType: 'seo',
        entityLabel: `${siteUrl} (${dateRange}) · ${report.totals.clicks} clicks`,
      });
      res.json({ report, snapshot, keywordSync });
    } catch (error: unknown) {
      const errObj = error as { statusCode?: number; code?: string; message?: string };
      const status = errObj?.statusCode === 401 || errObj?.statusCode === 403 ? 401 : errObj?.statusCode === 429 ? 429 : 500;
      const errMsg = errObj?.message || 'Failed to sync Google Search Console';
      await upsertSeoIntegration('gsc', {
        status: status === 401 ? 'auth_required' : 'error',
        apiStatus: status === 429 ? 'quota_exceeded' : status === 401 ? 'auth_required' : 'error',
        lastError: errMsg,
        updatedBy: req.dbUser!.email,
      }).catch(() => {});
      await appendSeoIntegrationLog({
        provider: 'gsc',
        eventType: 'error',
        status: 'error',
        message: errMsg,
        details: { statusCode: errObj?.statusCode || status },
        actorEmail: req.dbUser!.email,
      }).catch(() => {});
      res.status(status).json({
        code: status === 401 ? 'GOOGLE_OAUTH_REQUIRED' : errObj?.code || 'GSC_SYNC_ERROR',
        error: errMsg,
      });
    }
  }
);

app.post(
  '/api/admin/seo/google/inspect-url',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const token = getGoogleAccessToken(req);
      if (!token) {
        return res.status(401).json({
          code: 'GOOGLE_OAUTH_REQUIRED',
          error: 'Sign in with Google to inspect URL indexing status.',
        });
      }
      const siteUrl = String(req.body?.siteUrl || '').trim();
      const inspectionUrl = String(req.body?.inspectionUrl || '').trim();
      if (!siteUrl || !inspectionUrl) {
        return res.status(400).json({ error: 'siteUrl and inspectionUrl are required.' });
      }
      const result = await inspectGscUrl(token, siteUrl, inspectionUrl);
      res.json(result);
    } catch (error: unknown) {
      const errObj = error as { statusCode?: number; message?: string };
      const status = errObj?.statusCode === 401 || errObj?.statusCode === 403 ? 401 : 500;
      res.status(status).json({
        code: status === 401 ? 'GOOGLE_OAUTH_REQUIRED' : 'GSC_INSPECT_ERROR',
        error: errObj?.message || 'URL inspection failed',
      });
    }
  }
);

app.post(
  '/api/admin/seo/google/submit-sitemap',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const token = getGoogleAccessToken(req);
      if (!token) {
        return res.status(401).json({
          code: 'GOOGLE_OAUTH_REQUIRED',
          error: 'Sign in with Google to submit sitemap.',
        });
      }
      const siteUrl = String(req.body?.siteUrl || '').trim();
      const feedpath = String(req.body?.feedpath || '').trim();
      if (!siteUrl || !feedpath) {
        return res.status(400).json({ error: 'siteUrl and feedpath are required.' });
      }
      const result = await submitGscSitemap(token, siteUrl, feedpath);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'XML Sitemap submitted to GSC',
        entityType: 'seo',
        entityLabel: feedpath,
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to submit sitemap';
      res.status(500).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/google/ga4-properties',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const token = getGoogleAccessToken(req);
      if (!token) {
        return res.status(401).json({
          code: 'GOOGLE_OAUTH_REQUIRED',
          error: 'Sign in with Google to list GA4 properties.',
        });
      }
      const properties = await fetchGa4Properties(token);
      res.json({ properties });
    } catch (error: unknown) {
      const errObj = error as { statusCode?: number; message?: string };
      const status = errObj?.statusCode === 401 || errObj?.statusCode === 403 ? 401 : 500;
      res.status(status).json({
        code: status === 401 ? 'GOOGLE_OAUTH_REQUIRED' : 'GA4_ERROR',
        error: errObj?.message || 'Failed to fetch GA4 properties',
      });
    }
  }
);

app.post(
  '/api/admin/seo/google/ga4-sync',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const token = getGoogleAccessToken(req);
      if (!token) {
        return res.status(401).json({
          code: 'GOOGLE_OAUTH_REQUIRED',
          error: 'Sign in with Google to sync GA4 reports.',
        });
      }
      const propertyId = String(req.body?.propertyId || '').trim();
      const propertyName = String(req.body?.propertyName || `GA4 ${propertyId}`).trim();
      const dateRange = String(req.body?.dateRange || '28d').trim();
      const startDate = typeof req.body?.startDate === 'string' ? req.body.startDate : undefined;
      const endDate = typeof req.body?.endDate === 'string' ? req.body.endDate : undefined;
      if (!propertyId) {
        return res.status(400).json({ error: 'GA4 propertyId is required.' });
      }
      const bypassCache = Boolean(req.body?.bypassCache);
      const report = await fetchGa4Report(token, propertyId, propertyName, dateRange, {
        bypassCache,
        startDate,
        endDate,
      });
      const snapshot = await saveSeoSyncSnapshot({
        source: 'ga4',
        propertyIdentifier: propertyId,
        dateRange,
        metrics: report,
        syncedBy: req.dbUser!.email,
      });
      const now = new Date();
      const currentGa4 = (await getAllSeoIntegrations()).ga4;
      await upsertSeoIntegration('ga4', {
        status: 'connected',
        propertyId,
        propertyName,
        apiStatus: 'healthy',
        lastError: '',
        lastSyncAt: now,
        nextSyncAt:
          currentGa4.syncSchedule === 'daily'
            ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
            : null,
        updatedBy: req.dbUser!.email,
      });
      await appendSeoIntegrationLog({
        provider: 'ga4',
        eventType: 'sync',
        status: 'success',
        message: `Synced GA4 (${propertyName}, ${dateRange}): ${report.organicTotals?.sessions ?? 0} organic sessions, ${report.totals.conversions} conversions.`,
        details: { propertyId, dateRange },
        actorEmail: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'GA4 organic report synced',
        entityType: 'seo',
        entityLabel: `${propertyName} (${dateRange}) · ${report.totals.activeUsers} users`,
      });
      res.json({ report, snapshot });
    } catch (error: unknown) {
      const errObj = error as { statusCode?: number; code?: string; message?: string };
      const status = errObj?.statusCode === 401 || errObj?.statusCode === 403 ? 401 : errObj?.statusCode === 429 ? 429 : 500;
      const errMsg = errObj?.message || 'Failed to sync GA4 report';
      await upsertSeoIntegration('ga4', {
        status: status === 401 ? 'auth_required' : 'error',
        apiStatus: status === 429 ? 'quota_exceeded' : status === 401 ? 'auth_required' : 'error',
        lastError: errMsg,
        updatedBy: req.dbUser!.email,
      }).catch(() => {});
      await appendSeoIntegrationLog({
        provider: 'ga4',
        eventType: 'error',
        status: 'error',
        message: errMsg,
        details: { statusCode: errObj?.statusCode || status },
        actorEmail: req.dbUser!.email,
      }).catch(() => {});
      res.status(status).json({
        code: status === 401 ? 'GOOGLE_OAUTH_REQUIRED' : errObj?.code || 'GA4_SYNC_ERROR',
        error: errMsg,
      });
    }
  }
);

// SEO Integrations Center Endpoints (GSC, GA4, PageSpeed Insights, GTM Governance, Daily Sync)
app.get(
  '/api/admin/seo/integrations',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const [integrations, logs, pageSpeedHistory, snapshots] = await Promise.all([
        getAllSeoIntegrations(),
        listSeoIntegrationLogs(50),
        listPageSpeedRuns(15),
        getSeoSyncSnapshots(20),
      ]);

      const latestGscRow = snapshots.find((s) => s.source === 'gsc');
      const latestGa4Row = snapshots.find((s) => s.source === 'ga4');
      let latestGsc: GscMetricsSnapshot | null = null;
      let latestGa4: Ga4MetricsSnapshot | null = null;
      try {
        if (latestGscRow) latestGsc = JSON.parse(latestGscRow.metricsJson) as GscMetricsSnapshot;
      } catch {
        latestGsc = null;
      }
      try {
        if (latestGa4Row) latestGa4 = JSON.parse(latestGa4Row.metricsJson) as Ga4MetricsSnapshot;
      } catch {
        latestGa4 = null;
      }

      res.json({
        integrations,
        logs,
        pageSpeedHistory,
        latestGsc,
        latestGa4,
        envFlags: {
          hasEnvPageSpeedKey: Boolean(process.env.PAGESPEED_API_KEY?.trim()),
          hasEncryptionKeyEnv: Boolean(process.env.SEO_ENCRYPTION_KEY?.trim()),
          appUrl: resolveRequestBaseOrigin(req),
        },
      });
    } catch (error: unknown) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load SEO integrations state',
      });
    }
  }
);

app.post(
  '/api/admin/seo/integrations/connect',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const token = getGoogleAccessToken(req);
      if (!token) {
        return res.status(401).json({
          code: 'GOOGLE_OAUTH_REQUIRED',
          error: 'Google OAuth access token is required.',
        });
      }

      const verification = await verifyGoogleAccessToken(token);
      if (!verification.valid) {
        await Promise.all([
          upsertSeoIntegration('gsc', {
            status: 'auth_required',
            apiStatus: 'auth_required',
            lastError: verification.error || 'OAuth verification failed',
            updatedBy: req.dbUser!.email,
          }),
          upsertSeoIntegration('ga4', {
            status: 'auth_required',
            apiStatus: 'auth_required',
            lastError: verification.error || 'OAuth verification failed',
            updatedBy: req.dbUser!.email,
          }),
          appendSeoIntegrationLog({
            provider: 'system',
            eventType: 'connect',
            status: 'error',
            message: verification.error || 'Google OAuth token verification failed',
            actorEmail: req.dbUser!.email,
          }),
        ]);
        return res.status(401).json({
          code: 'GOOGLE_OAUTH_REQUIRED',
          error: verification.error || 'Invalid Google OAuth token.',
        });
      }

      let gscSites: Array<{ siteUrl: string; permissionLevel: string }> = [];
      let gscProbeError = '';
      if (verification.hasGscScope) {
        try {
          gscSites = await fetchGscSites(token);
        } catch (err: unknown) {
          gscProbeError = err instanceof Error ? err.message : 'Failed to list Search Console sites';
        }
      } else {
        gscProbeError = 'Missing Google Search Console scope (webmasters / webmasters.readonly).';
      }

      let ga4Properties: Array<{ propertyId: string; displayName: string; accountName: string }> = [];
      let ga4ProbeError = '';
      if (verification.hasGa4Scope) {
        try {
          ga4Properties = await fetchGa4Properties(token);
        } catch (err: unknown) {
          ga4ProbeError = err instanceof Error ? err.message : 'Failed to list GA4 properties';
        }
      } else {
        ga4ProbeError = 'Missing Google Analytics Read scope (analytics.readonly).';
      }

      const existing = await getAllSeoIntegrations();
      const pickedGscSite = existing.gsc.propertyId || gscSites[0]?.siteUrl || '';
      const pickedGa4Prop = existing.ga4.propertyId || ga4Properties[0]?.propertyId || '';
      const pickedGa4Name =
        existing.ga4.propertyName ||
        ga4Properties.find((p) => p.propertyId === pickedGa4Prop)?.displayName ||
        (pickedGa4Prop ? `GA4 ${pickedGa4Prop}` : '');

      await Promise.all([
        upsertSeoIntegration('gsc', {
          status: verification.hasGscScope && !gscProbeError ? 'connected' : 'error',
          accountEmail: verification.email || req.dbUser!.email,
          grantedScopes: verification.scopes,
          propertyId: pickedGscSite,
          propertyName: pickedGscSite,
          apiStatus: verification.hasGscScope && !gscProbeError ? 'healthy' : 'error',
          lastError: gscProbeError,
          updatedBy: req.dbUser!.email,
        }),
        upsertSeoIntegration('ga4', {
          status: verification.hasGa4Scope && !ga4ProbeError ? 'connected' : 'error',
          accountEmail: verification.email || req.dbUser!.email,
          grantedScopes: verification.scopes,
          propertyId: pickedGa4Prop,
          propertyName: pickedGa4Name,
          apiStatus: verification.hasGa4Scope && !ga4ProbeError ? 'healthy' : 'error',
          lastError: ga4ProbeError,
          updatedBy: req.dbUser!.email,
        }),
        appendSeoIntegrationLog({
          provider: 'system',
          eventType: 'connect',
          status: gscProbeError || ga4ProbeError ? 'warning' : 'success',
          message: `Google OAuth connected for ${verification.email || 'Google account'} (GSC sites: ${gscSites.length}, GA4 properties: ${ga4Properties.length}).`,
          details: {
            email: verification.email,
            hasGscScope: verification.hasGscScope,
            hasGa4Scope: verification.hasGa4Scope,
            gscProbeError,
            ga4ProbeError,
          },
          actorEmail: req.dbUser!.email,
        }),
        logActivity({
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'Google SEO OAuth connected',
          entityType: 'seo',
          entityLabel: verification.email || 'Google Account',
        }),
      ]);

      const integrations = await getAllSeoIntegrations();
      res.json({ verification, gscSites, ga4Properties, integrations });
    } catch (error: unknown) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to connect Google SEO OAuth',
      });
    }
  }
);

app.post(
  '/api/admin/seo/integrations/disconnect',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const target = String(req.body?.provider || 'all');
      const providers: Array<'gsc' | 'ga4'> =
        target === 'gsc' ? ['gsc'] : target === 'ga4' ? ['ga4'] : ['gsc', 'ga4'];

      for (const p of providers) {
        await upsertSeoIntegration(p, {
          status: 'disconnected',
          accountEmail: '',
          grantedScopes: [],
          apiStatus: 'auth_required',
          lastError: '',
          nextSyncAt: null,
          updatedBy: req.dbUser!.email,
        });
      }
      invalidateSeoIntegrationCache();
      await appendSeoIntegrationLog({
        provider: target === 'gsc' || target === 'ga4' ? target : 'system',
        eventType: 'disconnect',
        status: 'success',
        message: `Disconnected Google OAuth integration (${providers.join(', ')}).`,
        actorEmail: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Google SEO integration disconnected',
        entityType: 'seo',
        entityLabel: providers.join(', '),
      });

      res.json({ integrations: await getAllSeoIntegrations() });
    } catch (error: unknown) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to disconnect integration',
      });
    }
  }
);

app.put(
  '/api/admin/seo/integrations/settings',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const ga4MeasurementIdRaw = String(body.ga4MeasurementId ?? '').trim().toUpperCase();
      const gtmContainerIdRaw = String(body.gtmContainerId ?? '').trim().toUpperCase();
      const trackingModeRaw = String(body.trackingMode ?? 'ga4_only').trim() as TrackingMode;

      // Strict separation guard: G- vs GTM-
      if (ga4MeasurementIdRaw && !isStrictGa4Id(ga4MeasurementIdRaw)) {
        return res.status(400).json({
          error:
            'Invalid GA4 Measurement ID. It must start with "G-" (never paste a GTM- container ID here).',
        });
      }
      if (gtmContainerIdRaw && !isStrictGtmId(gtmContainerIdRaw)) {
        return res.status(400).json({
          error:
            'Invalid Google Tag Manager Container ID. It must start with "GTM-" (never paste a G- measurement ID here).',
        });
      }

      const validMode: TrackingMode =
        trackingModeRaw === 'gtm_only' || trackingModeRaw === 'ga4_and_gtm'
          ? trackingModeRaw
          : 'ga4_only';
      if (validMode !== 'ga4_only' && !gtmContainerIdRaw) {
        return res.status(400).json({
          error: 'Please enter a valid GTM Container ID (GTM-...) before activating GTM tracking mode.',
        });
      }

      const gscSchedule = body.gscSchedule === 'manual' ? 'manual' : 'daily';
      const ga4Schedule = body.ga4Schedule === 'manual' ? 'manual' : 'daily';
      const psiSchedule = body.psiSchedule === 'manual' ? 'manual' : 'daily';
      const psiTargetUrl = String(
        body.psiTargetUrl || `${resolveRequestBaseOrigin(req)}/`
      ).trim();

      const now = new Date();
      const nextDaily = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const gscPatch: Parameters<typeof upsertSeoIntegration>[1] = {
        syncSchedule: gscSchedule,
        nextSyncAt: gscSchedule === 'daily' ? nextDaily : null,
        updatedBy: req.dbUser!.email,
      };
      if (typeof body.gscPropertyUrl === 'string') {
        gscPatch.propertyId = body.gscPropertyUrl.trim();
        gscPatch.propertyName = body.gscPropertyUrl.trim();
      }

      const ga4Patch: Parameters<typeof upsertSeoIntegration>[1] = {
        syncSchedule: ga4Schedule,
        nextSyncAt: ga4Schedule === 'daily' ? nextDaily : null,
        updatedBy: req.dbUser!.email,
      };
      if (typeof body.ga4PropertyId === 'string') {
        ga4Patch.propertyId = body.ga4PropertyId.trim();
      }
      if (typeof body.ga4PropertyName === 'string') {
        ga4Patch.propertyName = body.ga4PropertyName.trim();
      }
      if (ga4MeasurementIdRaw) {
        ga4Patch.measurementId = ga4MeasurementIdRaw;
      }

      const psiPatch: Parameters<typeof upsertSeoIntegration>[1] = {
        targetUrl: psiTargetUrl,
        syncSchedule: psiSchedule,
        nextSyncAt: psiSchedule === 'daily' ? nextDaily : null,
        updatedBy: req.dbUser!.email,
      };
      if (body.clearPsiApiKey === true) {
        psiPatch.plainServerApiKey = null;
      } else if (typeof body.psiApiKey === 'string' && body.psiApiKey.trim()) {
        psiPatch.plainServerApiKey = body.psiApiKey.trim();
      }

      await Promise.all([
        upsertSeoIntegration('gsc', gscPatch),
        upsertSeoIntegration('ga4', ga4Patch),
        upsertSeoIntegration('pagespeed', psiPatch),
        upsertSeoIntegration('gtm', {
          status: validMode === 'ga4_only' || gtmContainerIdRaw ? 'connected' : 'not_configured',
          measurementId: ga4MeasurementIdRaw || 'G-L7QY655X25',
          containerId: gtmContainerIdRaw,
          trackingMode: validMode,
          apiStatus: 'healthy',
          lastError: '',
          updatedBy: req.dbUser!.email,
        }),
      ]);

      // Keep root seo_settings synced where DB is available
      try {
        const seoData = await getSeoData();
        const rootSeo = seoData.settings.find((s) => s.routePath === '/') ?? seoData.settings[0];
        if (rootSeo) {
          await updateSeoSetting(rootSeo.id, {
            ...(ga4MeasurementIdRaw ? { ga4MeasurementId: ga4MeasurementIdRaw } : {}),
            ...(typeof body.gscPropertyUrl === 'string' && body.gscPropertyUrl.trim()
              ? { gscPropertyUrl: body.gscPropertyUrl.trim() }
              : {}),
          });
        }
      } catch {
        // Non-fatal if DB unavailable
      }

      invalidateSeoIntegrationCache();
      await appendSeoIntegrationLog({
        provider: 'gtm',
        eventType: 'config',
        status: 'success',
        message: `Updated integration settings (Tracking Mode: ${validMode}, GA4: ${ga4MeasurementIdRaw || 'default'}, GTM: ${gtmContainerIdRaw || 'none'}).`,
        details: { trackingMode: validMode, gscSchedule, ga4Schedule, psiSchedule },
        actorEmail: req.dbUser!.email,
      });

      res.json({ integrations: await getAllSeoIntegrations() });
    } catch (error: unknown) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to update integration settings',
      });
    }
  }
);

app.post(
  '/api/admin/seo/integrations/pagespeed/run',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  adminSeoHeavyLimiter,
  async (req: AuthRequest, res) => {
    const actorEmail = req.dbUser!.email;
    const integrationsBefore = await getAllSeoIntegrations();
    const targetUrl = String(
      req.body?.targetUrl ||
        integrationsBefore.pagespeed.targetUrl ||
        `${resolveRequestBaseOrigin(req)}/`
    ).trim();
    const bypassCache = req.body?.bypassCache !== false;

    try {
      const storedKey = await getDecryptedProviderSecret('pagespeed');
      const result = await runLivePageSpeedAudit({
        targetUrl,
        serverStoredApiKey: storedKey,
        bypassCache,
      });

      const savedRun = await savePageSpeedRun({
        ...result,
        triggeredBy: actorEmail,
      });

      const now = new Date();
      await upsertSeoIntegration('pagespeed', {
        status: 'connected',
        targetUrl,
        apiStatus: 'healthy',
        lastError: '',
        lastSyncAt: now,
        nextSyncAt:
          integrationsBefore.pagespeed.syncSchedule === 'daily'
            ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
            : null,
        updatedBy: actorEmail,
      });

      await appendSeoIntegrationLog({
        provider: 'pagespeed',
        eventType: 'pagespeed',
        status: 'success',
        message: `PageSpeed Insights audit succeeded for ${targetUrl}: Mobile ${result.mobilePerformance ?? '—'}/100, Desktop ${result.desktopPerformance ?? '—'}/100, SEO ${result.seoScore ?? '—'}/100.`,
        details: {
          targetUrl,
          mobilePerformance: result.mobilePerformance,
          desktopPerformance: result.desktopPerformance,
          mobileLcpMs: result.mobileLcpMs,
          mobileInpMs: result.mobileInpMs,
          mobileCls: result.mobileCls,
        },
        actorEmail,
      });

      await logActivity({
        actorEmail,
        actorRole: req.dbUser!.role,
        action: 'PageSpeed Insights audit completed',
        entityType: 'seo',
        entityLabel: `${targetUrl} · M:${result.mobilePerformance ?? '-'} D:${result.desktopPerformance ?? '-'}`,
      });

      res.json({
        run: savedRun,
        integrations: await getAllSeoIntegrations(),
      });
    } catch (error: unknown) {
      const errObj = error as GoogleIntegrationError & { statusCode?: number; code?: string };
      const msg = errObj?.message || 'PageSpeed Insights API check failed.';
      const isQuota = errObj?.code === 'QUOTA_EXCEEDED' || errObj?.statusCode === 429;
      const status = errObj?.statusCode === 400 ? 400 : isQuota ? 429 : 502;

      const failedRun = await savePageSpeedRun({
        targetUrl,
        mobilePerformance: null,
        desktopPerformance: null,
        seoScore: null,
        accessibilityScore: null,
        bestPracticesScore: null,
        mobileLcpMs: null,
        mobileInpMs: null,
        mobileCls: null,
        desktopLcpMs: null,
        desktopInpMs: null,
        desktopCls: null,
        status: 'error',
        errorMessage: msg,
        triggeredBy: actorEmail,
      });

      await upsertSeoIntegration('pagespeed', {
        status: 'error',
        targetUrl,
        apiStatus: isQuota ? 'quota_exceeded' : 'error',
        lastError: msg,
        updatedBy: actorEmail,
      });

      await appendSeoIntegrationLog({
        provider: 'pagespeed',
        eventType: 'error',
        status: 'error',
        message: msg,
        details: { targetUrl, code: errObj?.code || 'PSI_ERROR' },
        actorEmail,
      });

      res.status(status).json({
        code: errObj?.code || 'PSI_ERROR',
        error: msg,
        run: failedRun,
        integrations: await getAllSeoIntegrations(),
      });
    }
  }
);

app.post(
  '/api/admin/seo/integrations/sync-now',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  adminSeoHeavyLimiter,
  async (req: AuthRequest, res) => {
    const provider = String(req.body?.provider || 'all');
    const dateRange = String(req.body?.dateRange || '28d');
    const startDate = typeof req.body?.startDate === 'string' ? req.body.startDate : undefined;
    const endDate = typeof req.body?.endDate === 'string' ? req.body.endDate : undefined;
    const bypassCache = req.body?.bypassCache !== false;
    const token = getGoogleAccessToken(req);
    const integrations = await getAllSeoIntegrations();
    const results: Record<string, { ok: boolean; message: string; data?: unknown }> = {};

    const syncGsc = async () => {
      const siteUrl = String(req.body?.siteUrl || integrations.gsc.propertyId || '').trim();
      if (!token) {
        const msg = 'Google OAuth sign-in is required to sync Search Console.';
        results.gsc = { ok: false, message: msg };
        await upsertSeoIntegration('gsc', {
          status: 'auth_required',
          apiStatus: 'auth_required',
          lastError: msg,
          updatedBy: req.dbUser!.email,
        });
        return;
      }
      if (!siteUrl) {
        const msg = 'Select a Search Console Property first.';
        results.gsc = { ok: false, message: msg };
        return;
      }
      try {
        const report = await fetchGscReport(token, siteUrl, dateRange, {
          bypassCache,
          startDate,
          endDate,
        });
        await saveSeoSyncSnapshot({
          source: 'gsc',
          propertyIdentifier: siteUrl,
          dateRange,
          metrics: report,
          syncedBy: req.dbUser!.email,
        });
        await syncKeywordsFromGsc(report.topQueries).catch(() => {});
        const now = new Date();
        await upsertSeoIntegration('gsc', {
          status: 'connected',
          propertyId: siteUrl,
          propertyName: siteUrl,
          apiStatus: 'healthy',
          lastError: '',
          lastSyncAt: now,
          nextSyncAt:
            integrations.gsc.syncSchedule === 'daily'
              ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
              : null,
          updatedBy: req.dbUser!.email,
        });
        await appendSeoIntegrationLog({
          provider: 'gsc',
          eventType: 'sync',
          status: 'success',
          message: `Synced GSC (${siteUrl}, ${dateRange}): ${report.totals.clicks} clicks, ${report.totals.impressions} impressions.`,
          actorEmail: req.dbUser!.email,
        });
        results.gsc = { ok: true, message: 'Search Console synced successfully.', data: report };
      } catch (err: unknown) {
        const errObj = err as GoogleIntegrationError;
        const msg = errObj?.message || 'Search Console sync failed.';
        await upsertSeoIntegration('gsc', {
          status: errObj?.statusCode === 401 ? 'auth_required' : 'error',
          apiStatus:
            errObj?.code === 'QUOTA_EXCEEDED'
              ? 'quota_exceeded'
              : errObj?.statusCode === 401
                ? 'auth_required'
                : 'error',
          lastError: msg,
          updatedBy: req.dbUser!.email,
        });
        await appendSeoIntegrationLog({
          provider: 'gsc',
          eventType: 'error',
          status: 'error',
          message: msg,
          actorEmail: req.dbUser!.email,
        });
        results.gsc = { ok: false, message: msg };
      }
    };

    const syncGa4 = async () => {
      const propertyId = String(req.body?.propertyId || integrations.ga4.propertyId || '').trim();
      const propertyName = String(
        req.body?.propertyName || integrations.ga4.propertyName || `GA4 ${propertyId}`
      ).trim();
      if (!token) {
        const msg = 'Google OAuth sign-in is required to sync GA4.';
        results.ga4 = { ok: false, message: msg };
        await upsertSeoIntegration('ga4', {
          status: 'auth_required',
          apiStatus: 'auth_required',
          lastError: msg,
          updatedBy: req.dbUser!.email,
        });
        return;
      }
      if (!propertyId) {
        const msg = 'Select a GA4 Property ID first.';
        results.ga4 = { ok: false, message: msg };
        return;
      }
      try {
        const report = await fetchGa4Report(token, propertyId, propertyName, dateRange, {
          bypassCache,
          startDate,
          endDate,
        });
        await saveSeoSyncSnapshot({
          source: 'ga4',
          propertyIdentifier: propertyId,
          dateRange,
          metrics: report,
          syncedBy: req.dbUser!.email,
        });
        const now = new Date();
        await upsertSeoIntegration('ga4', {
          status: 'connected',
          propertyId,
          propertyName,
          apiStatus: 'healthy',
          lastError: '',
          lastSyncAt: now,
          nextSyncAt:
            integrations.ga4.syncSchedule === 'daily'
              ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
              : null,
          updatedBy: req.dbUser!.email,
        });
        await appendSeoIntegrationLog({
          provider: 'ga4',
          eventType: 'sync',
          status: 'success',
          message: `Synced GA4 (${propertyName}, ${dateRange}): ${report.organicTotals?.sessions ?? 0} organic sessions.`,
          actorEmail: req.dbUser!.email,
        });
        results.ga4 = { ok: true, message: 'GA4 synced successfully.', data: report };
      } catch (err: unknown) {
        const errObj = err as GoogleIntegrationError;
        const msg = errObj?.message || 'GA4 sync failed.';
        await upsertSeoIntegration('ga4', {
          status: errObj?.statusCode === 401 ? 'auth_required' : 'error',
          apiStatus:
            errObj?.code === 'QUOTA_EXCEEDED'
              ? 'quota_exceeded'
              : errObj?.statusCode === 401
                ? 'auth_required'
                : 'error',
          lastError: msg,
          updatedBy: req.dbUser!.email,
        });
        await appendSeoIntegrationLog({
          provider: 'ga4',
          eventType: 'error',
          status: 'error',
          message: msg,
          actorEmail: req.dbUser!.email,
        });
        results.ga4 = { ok: false, message: msg };
      }
    };

    const syncPsi = async () => {
      const targetUrl = String(
        req.body?.targetUrl ||
          integrations.pagespeed.targetUrl ||
          `${resolveRequestBaseOrigin(req)}/`
      ).trim();
      try {
        const storedKey = await getDecryptedProviderSecret('pagespeed');
        const runData = await runLivePageSpeedAudit({
          targetUrl,
          serverStoredApiKey: storedKey,
          bypassCache,
        });
        const saved = await savePageSpeedRun({
          ...runData,
          triggeredBy: req.dbUser!.email,
        });
        const now = new Date();
        await upsertSeoIntegration('pagespeed', {
          status: 'connected',
          targetUrl,
          apiStatus: 'healthy',
          lastError: '',
          lastSyncAt: now,
          nextSyncAt:
            integrations.pagespeed.syncSchedule === 'daily'
              ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
              : null,
          updatedBy: req.dbUser!.email,
        });
        await appendSeoIntegrationLog({
          provider: 'pagespeed',
          eventType: 'sync',
          status: 'success',
          message: `PageSpeed audit finished for ${targetUrl} (Mobile ${runData.mobilePerformance}, Desktop ${runData.desktopPerformance}).`,
          actorEmail: req.dbUser!.email,
        });
        results.pagespeed = { ok: true, message: 'PageSpeed audit succeeded.', data: saved };
      } catch (err: unknown) {
        const errObj = err as GoogleIntegrationError;
        const msg = errObj?.message || 'PageSpeed audit failed.';
        await upsertSeoIntegration('pagespeed', {
          status: 'error',
          apiStatus: errObj?.code === 'QUOTA_EXCEEDED' ? 'quota_exceeded' : 'error',
          lastError: msg,
          updatedBy: req.dbUser!.email,
        });
        await appendSeoIntegrationLog({
          provider: 'pagespeed',
          eventType: 'error',
          status: 'error',
          message: msg,
          actorEmail: req.dbUser!.email,
        });
        results.pagespeed = { ok: false, message: msg };
      }
    };

    if (provider === 'gsc') await syncGsc();
    else if (provider === 'ga4') await syncGa4();
    else if (provider === 'pagespeed') await syncPsi();
    else {
      await Promise.all([syncGsc(), syncGa4(), syncPsi()]);
    }

    res.json({
      results,
      integrations: await getAllSeoIntegrations(),
    });
  }
);

app.get(
  '/api/admin/seo/integrations/verify-tags',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const routePath = String(req.query.path || '/').trim() || '/';
      const indexPath = path.resolve(process.cwd(), 'index.html');
      const rawHtml = await fs.readFile(indexPath, 'utf-8');
      const [siteData, trackingConfig] = await Promise.all([
        getPublicSiteData(),
        getActiveTrackingTagConfig(),
      ]);
      const resolved = resolveSeoForRequest(req, siteData, {
        overrideRoutePath: routePath,
        trackingConfig,
      });
      const renderedHtml = injectSeoIntoHtml(rawHtml, resolved);
      const report = verifyHtmlTrackingTags(renderedHtml, {
        checkedUrl: `${resolveRequestBaseOrigin(req)}${routePath}`,
        trackingMode: resolved.trackingMode,
        ga4MeasurementId: resolved.ga4MeasurementId,
        gtmContainerId: resolved.gtmContainerId,
      });
      res.json(report);
    } catch (error: unknown) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to verify tracking tags',
      });
    }
  }
);

app.post(
  '/api/admin/seo/integrations/logs/clear',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      await clearSeoIntegrationLogs();
      await appendSeoIntegrationLog({
        provider: 'system',
        eventType: 'config',
        status: 'success',
        message: 'Integration logs cleared by administrator.',
        actorEmail: req.dbUser!.email,
      });
      res.json({ ok: true, logs: await listSeoIntegrationLogs(50) });
    } catch (error: unknown) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to clear integration logs',
      });
    }
  }
);

// Gemini AI SEO Draft Generator (Human Review & Diff Before Save)
app.post(
  '/api/admin/seo/ai-generate',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  adminSeoHeavyLimiter,
  async (req: AuthRequest, res) => {
    try {
      const routePath = String(req.body?.routePath || '/').trim();
      const targetLanguage =
        req.body?.targetLanguage === 'en' || req.body?.targetLanguage === 'ar'
          ? req.body.targetLanguage
          : 'bilingual';
      const notes = String(req.body?.notes || '').trim();

      const draft = await generateSeoAiDraft({
        routePath,
        targetLanguage,
        notes,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO AI draft generated',
        entityType: 'seo',
        entityLabel: routePath,
      });
      res.json(draft);
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : 'Failed to generate AI SEO draft';
      res.status(500).json({ error: msg });
    }
  }
);

// Real HTTP Technical SEO Crawler & Audit System
function resolveRequestBaseOrigin(req: express.Request): string {
  return (
    process.env.APP_URL ||
    `${req.protocol}://${req.get('host') || `127.0.0.1:${Number(process.env.PORT) || 3000}`}`
  ).replace(/\/+$/, '');
}

app.get(
  '/api/admin/seo/crawler/runs',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const limit = Number(req.query.limit) || 20;
      const runs = await listSeoCrawlRuns(limit);
      res.json({ runs });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load crawl runs';
      res.status(503).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/crawler/start',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  adminSeoHeavyLimiter,
  async (req: AuthRequest, res) => {
    try {
      const localPort = Number(process.env.PORT) || 3000;
      const reqHost = (req.get('host') || '').toLowerCase();
      const requestedBase = typeof req.body?.baseUrl === 'string' ? req.body.baseUrl.trim() : '';

      // If user leaves default current host or omits baseUrl, crawl the live local Express server directly
      let targetOrigin = `http://127.0.0.1:${localPort}`;
      if (requestedBase) {
        try {
          const parsed = new URL(requestedBase);
          if (parsed.host.toLowerCase() !== reqHost && !parsed.hostname.includes('127.0.0.1') && parsed.hostname !== 'localhost') {
            targetOrigin = parsed.origin;
          }
        } catch {
          return res.status(400).json({ error: 'Invalid baseUrl format. Must start with http:// or https://' });
        }
      }

      const run = await startCrawlJob({
        baseOrigin: targetOrigin,
        triggeredBy: req.dbUser!.email,
        maxPages: req.body?.maxPages !== undefined ? Number(req.body.maxPages) : 50,
        crawlDelayMs: req.body?.crawlDelayMs !== undefined ? Number(req.body.crawlDelayMs) : 300,
        checkExternalLinks:
          req.body?.checkExternalLinks !== undefined ? Boolean(req.body.checkExternalLinks) : true,
        includePageSpeedApi:
          req.body?.includePageSpeedApi !== undefined ? Boolean(req.body.includePageSpeedApi) : true,
        forceCooldownOverride: Boolean(req.body?.forceCooldownOverride),
      });

      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Real HTTP SEO crawl started',
        entityType: 'seo',
        entityLabel: `Run #${run.id} · max ${run.maxPages} pages · delay ${run.crawlDelayMs}ms`,
      });
      res.status(201).json(run);
    } catch (error: unknown) {
      if (error instanceof CrawlJobError) {
        return res.status(error.statusCode).json({
          error: error.message,
          cooldownRemainingSec: error.cooldownRemainingSec,
        });
      }
      const msg = error instanceof Error ? error.message : 'Failed to start HTTP crawler';
      res.status(503).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/crawler/runs/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const runId = Number(req.params.id);
      if (!Number.isInteger(runId) || runId <= 0) {
        return res.status(400).json({ error: 'Invalid crawl run ID.' });
      }
      const details = await getSeoCrawlRunDetails(runId, {
        pagesPage: Number(req.query.pagesPage) || 1,
        pagesLimit: Number(req.query.pagesLimit) || 15,
        issuesPage: Number(req.query.issuesPage) || 1,
        issuesLimit: Number(req.query.issuesLimit) || 20,
        severity: typeof req.query.severity === 'string' ? req.query.severity : 'all',
        category: typeof req.query.category === 'string' ? req.query.category : 'all',
        fixStatus: typeof req.query.fixStatus === 'string' ? req.query.fixStatus : 'all',
        search: typeof req.query.search === 'string' ? req.query.search : '',
      });
      if (!details) {
        return res.status(404).json({ error: 'Crawl run not found.' });
      }
      res.json(details);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load crawl run details';
      res.status(503).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/crawler/runs/:id/pause',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid crawl run ID.' });
      }
      const run = await pauseCrawlJob(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO crawl paused',
        entityType: 'seo',
        entityLabel: `Run #${run.id}`,
      });
      res.json(run);
    } catch (error: unknown) {
      if (error instanceof CrawlJobError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to pause crawl' });
    }
  }
);

app.post(
  '/api/admin/seo/crawler/runs/:id/resume',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid crawl run ID.' });
      }
      const run = await resumeCrawlJob(id, {
        includePageSpeedApi:
          req.body?.includePageSpeedApi !== undefined ? Boolean(req.body.includePageSpeedApi) : true,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO crawl resumed',
        entityType: 'seo',
        entityLabel: `Run #${run.id}`,
      });
      res.json(run);
    } catch (error: unknown) {
      if (error instanceof CrawlJobError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to resume crawl' });
    }
  }
);

app.post(
  '/api/admin/seo/crawler/runs/:id/cancel',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntParam(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid crawl run ID.' });
      }
      const run = await cancelCrawlJob(id);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO crawl stopped',
        entityType: 'seo',
        entityLabel: `Run #${run.id}`,
      });
      res.json(run);
    } catch (error: unknown) {
      if (error instanceof CrawlJobError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to stop crawl' });
    }
  }
);

app.patch(
  '/api/admin/seo/crawler/issues/:issueId',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const issueId = parsePositiveIntParam(req.params.issueId);
      const fixStatus = String(req.body?.fixStatus || '').trim() as CrawlIssueFixStatus;
      if (!issueId) {
        return res.status(400).json({ error: 'Invalid issue ID.' });
      }
      if (!['open', 'fixed', 'ignored'].includes(fixStatus)) {
        return res.status(400).json({ error: 'fixStatus must be open, fixed, or ignored.' });
      }
      const updated = await updateCrawlIssueFixStatus({
        issueId,
        fixStatus,
        actorEmail: req.dbUser!.email,
      });
      if (!updated) {
        return res.status(404).json({ error: 'Crawl issue not found.' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: `SEO issue marked ${fixStatus}`,
        entityType: 'seo',
        entityLabel: `${updated.issueType} (${updated.affectedUrl})`,
      });
      res.json(updated);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update issue status' });
    }
  }
);

app.get(
  '/api/admin/seo/crawler/runs/:id/export',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const runId = parsePositiveIntParam(req.params.id);
      if (!runId) {
        return res.status(400).json({ error: 'Invalid crawl run ID.' });
      }
      const format = req.query.format === 'json' ? 'json' : 'csv';
      const payload = await getCrawlRunExportPayload(runId);
      if (!payload) {
        return res.status(404).json({ error: 'Crawl run not found.' });
      }
      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="marassi-seo-crawl-run-${runId}.json"`
        );
        return res.send(JSON.stringify(payload, null, 2));
      }
      const csv = buildCrawlReportCsv(payload);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="marassi-seo-crawl-run-${runId}.csv"`
      );
      res.send(csv);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to export crawl report' });
    }
  }
);

// Safe Robots.txt Governance & Version Restore + Live Sitemap Validation
app.get(
  '/api/admin/seo/robots',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const baseOrigin = resolveRequestBaseOrigin(req);
      const workspace = await getRobotsWorkspace(baseOrigin);
      const validation = validateRobotsTxtConfig(workspace.liveContent, baseOrigin);
      res.json({ ...workspace, validation });
    } catch (error: unknown) {
      res.status(503).json({ error: error instanceof Error ? error.message : 'Failed to load robots workspace' });
    }
  }
);

app.post(
  '/api/admin/seo/robots/validate',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const baseOrigin = resolveRequestBaseOrigin(req);
      const content = String(req.body?.content || '');
      const testPaths = Array.isArray(req.body?.testPaths)
        ? req.body.testPaths.map((p: unknown) => String(p || '').trim()).filter(Boolean)
        : [];
      const validation = validateRobotsTxtConfig(content, baseOrigin, testPaths);
      res.json(validation);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Validation failed' });
    }
  }
);

app.put(
  '/api/admin/seo/robots',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const baseOrigin = resolveRequestBaseOrigin(req);
      const content = String(req.body?.content || '');
      const note = typeof req.body?.note === 'string' ? req.body.note : '';
      const result = await saveRobotsTxtSafe({
        content,
        baseOrigin,
        savedBy: req.dbUser!.email,
        note,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Live robots.txt saved',
        entityType: 'seo',
        entityLabel: `Version #${result.version.id}${note ? ` (${note})` : ''}`,
      });
      res.json(result);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save robots.txt' });
    }
  }
);

app.post(
  '/api/admin/seo/robots/restore/:versionId',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const baseOrigin = resolveRequestBaseOrigin(req);
      const versionId = Number(req.params.versionId);
      if (!Number.isInteger(versionId) || versionId <= 0) {
        return res.status(400).json({ error: 'Invalid robots.txt version ID.' });
      }
      const result = await restoreRobotsTxtVersion({
        versionId,
        baseOrigin,
        restoredBy: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Live robots.txt restored',
        entityType: 'seo',
        entityLabel: `Restored from version #${versionId} → new version #${result.version.id}`,
      });
      res.json(result);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to restore robots.txt version' });
    }
  }
);

app.get(
  '/api/admin/seo/sitemap/validate',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const baseUrl = resolveRequestBaseOrigin(req);
      const dataset = await getSitemapDataset();
      const { report } = buildVerifiedSitemapXml({
        baseUrl,
        seo: dataset.seo,
        products: dataset.products,
        projects: dataset.projects,
        redirects: dataset.redirects,
        config: dataset.config,
      });
      res.json(report);
    } catch (error: unknown) {
      res.status(503).json({ error: error instanceof Error ? error.message : 'Failed to validate sitemap' });
    }
  }
);

// ========================
// External SEO Data Providers (Encrypted API Credentials)
// ========================
app.get(
  '/api/admin/seo/external-providers',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (_req: AuthRequest, res) => {
    try {
      res.json({ providers: await getExternalProvidersStatus() });
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load external providers' });
    }
  }
);

app.put(
  '/api/admin/seo/external-providers',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const provider = String(req.body?.provider || '').trim() as ExternalSeoProviderId;
      if (!['dataforseo', 'serpapi', 'semrush', 'ahrefs'].includes(provider)) {
        return res.status(400).json({ error: 'Invalid external SEO provider.' });
      }
      const updated = await saveExternalProviderCredentials({
        provider,
        apiKey: typeof req.body?.apiKey === 'string' ? req.body.apiKey : undefined,
        accountLogin: typeof req.body?.accountLogin === 'string' ? req.body.accountLogin : undefined,
        clearKey: Boolean(req.body?.clearKey),
        actorEmail: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: req.body?.clearKey
          ? `Removed external SEO provider key (${provider})`
          : `Saved encrypted external SEO provider key (${provider})`,
        entityType: 'seo',
        entityLabel: updated.label,
      });
      res.json({ provider: updated, providers: await getExternalProvidersStatus() });
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save provider credentials' });
    }
  }
);

// ========================
// Rank Tracking, Period Comparison, History & Drop Alerts
// ========================
app.get(
  '/api/admin/seo/rank-tracking',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const [keywords, snapshots, alerts, alertRule, externalProviders] = await Promise.all([
        listTrackedKeywordsResilient(),
        listRankSnapshots(),
        listRankAlerts(),
        getRankAlertRule(),
        getExternalProvidersStatus(),
      ]);

      const payload = computeRankTrackingOverview({
        keywords,
        snapshots,
        alerts,
        alertRule,
        externalProviders,
        filters: {
          language: String(req.query.language || ''),
          country: String(req.query.country || ''),
          city: String(req.query.city || ''),
          cluster: String(req.query.cluster || ''),
          positionType: String(req.query.positionType || ''),
          periodDays: Number(req.query.periodDays || 28),
          search: String(req.query.search || ''),
        },
      });
      res.json(payload);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to compute rank tracking overview' });
    }
  }
);

app.post(
  '/api/admin/seo/rank-tracking/snapshot',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const entries = Array.isArray(req.body?.entries)
        ? req.body.entries
        : req.body?.keyword
          ? [req.body]
          : [];
      if (entries.length === 0) {
        return res.status(400).json({ error: 'Provide keyword & rankPosition to record snapshot.' });
      }
      const normalized = entries.map((e: Record<string, unknown>) => ({
        keywordId: e.keywordId ? Number(e.keywordId) : null,
        keyword: String(e.keyword || '').trim(),
        targetRoute: typeof e.targetRoute === 'string' ? e.targetRoute : undefined,
        language: typeof e.language === 'string' ? e.language : undefined,
        country: typeof e.country === 'string' ? e.country : undefined,
        city: typeof e.city === 'string' ? e.city : undefined,
        rankPosition: Number(e.rankPosition ?? 0),
        positionType: (typeof e.positionType === 'string'
          ? e.positionType
          : 'manual') as RankPositionType,
        provider: typeof e.provider === 'string' && e.provider.trim() ? e.provider.trim() : 'Manual Verified Check',
        clicks: e.clicks !== undefined ? Number(e.clicks) : undefined,
        impressions: e.impressions !== undefined ? Number(e.impressions) : undefined,
        ctr: e.ctr !== undefined ? Number(e.ctr) : undefined,
        recordedDate: typeof e.recordedDate === 'string' ? e.recordedDate : undefined,
      }));
      const result = await recordRankSnapshotsBatch({
        entries: normalized,
        actorEmail: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'SEO rank snapshot recorded',
        entityType: 'seo',
        entityLabel: `${result.recordedCount} snapshot(s), ${result.alertsTriggeredCount} alert(s)`,
      });
      res.status(201).json(result);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to record rank snapshot' });
    }
  }
);

app.post(
  '/api/admin/seo/rank-tracking/sync-gsc',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const accessToken = String(req.headers['x-google-access-token'] || '').trim();
      const integrations = await getAllSeoIntegrations();
      const siteUrl = String(req.body?.siteUrl || integrations.gsc.propertyId || '').trim();
      const dateRange = req.body?.dateRange === '7d' ? '7d' : req.body?.dateRange === '90d' ? '90d' : '28d';

      if (!accessToken) {
        return res.status(401).json({
          error: 'Google OAuth authorization required to fetch Search Console historical average positions.',
        });
      }
      if (!siteUrl) {
        return res.status(400).json({ error: 'Select a Search Console property first.' });
      }

      const report = await fetchGscReport(accessToken, siteUrl, dateRange);
      const trackedKeywords = await listTrackedKeywordsResilient();
      const gscMap = new Map(
        report.topQueries.map((q) => [q.query.trim().toLowerCase(), q])
      );

      const entriesToRecord = trackedKeywords
        .map((kw) => {
          const match = gscMap.get(kw.keyword.trim().toLowerCase());
          if (!match) return null;
          return {
            keywordId: kw.id,
            keyword: kw.keyword,
            targetRoute: kw.targetRoute,
            language: kw.language,
            country: kw.country,
            city: kw.city,
            rankPosition: Number(match.position.toFixed(1)),
            positionType: 'gsc_avg' as const,
            provider: 'Google Search Console (Avg Position)',
            clicks: match.clicks,
            impressions: match.impressions,
            ctr: match.ctr,
            recordedDate: report.endDate,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const result = await recordRankSnapshotsBatch({
        entries: entriesToRecord,
        actorEmail: req.dbUser!.email,
      });

      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Synced GSC historical average positions',
        entityType: 'seo',
        entityLabel: `${result.recordedCount} matched keywords (${dateRange})`,
      });

      res.json({
        ...result,
        matchedQueriesCount: entriesToRecord.length,
        totalGscQueries: report.topQueries.length,
        endDate: report.endDate,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to sync GSC rank positions';
      const status = (error as { statusCode?: number })?.statusCode || 500;
      res.status(status).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/seo/rank-tracking/sync-provider',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    const provider = (String(req.body?.provider || 'serpapi').trim() || 'serpapi') as ExternalSeoProviderId;
    try {
      const creds = await getDecryptedExternalProviderKey(provider);
      if (!creds.apiKey) {
        return res.status(400).json({
          error: `External rank provider "${provider}" is not configured. Add an encrypted API key first.`,
        });
      }

      const country = String(req.body?.country || 'EG').trim().toUpperCase();
      const city = String(req.body?.city || '').trim();
      const targetDomain = String(req.body?.targetDomain || 'marassibrickegypt.com').trim();
      const keywordIds = Array.isArray(req.body?.keywordIds)
        ? req.body.keywordIds.map(Number).filter(Number.isInteger)
        : [];

      const allKeywords = await listTrackedKeywordsResilient();
      const targets = (
        keywordIds.length > 0
          ? allKeywords.filter((k) => keywordIds.includes(k.id))
          : allKeywords.slice(0, 10)
      ).slice(0, 15);

      const entries: Array<{
        keywordId: number;
        keyword: string;
        targetRoute: string;
        language: string;
        country: string;
        city: string;
        rankPosition: number;
        positionType: RankPositionType;
        provider: string;
      }> = [];

      for (const kw of targets) {
        const resRank = await fetchLocalizedSerpRankFromProvider({
          provider,
          apiKey: creds.apiKey,
          accountLogin: creds.accountLogin,
          keyword: kw.keyword,
          targetDomain,
          countryCode: country || kw.country || 'EG',
          city: city || kw.city || '',
          language: kw.language === 'en' ? 'en' : 'ar',
        });
        entries.push({
          keywordId: kw.id,
          keyword: kw.keyword,
          targetRoute: kw.targetRoute,
          language: kw.language || 'ar',
          country: country || kw.country || 'EG',
          city: city || kw.city || '',
          rankPosition: resRank.position,
          positionType: 'external_exact',
          provider: resRank.providerLabel,
        });
      }

      const saved = await recordRankSnapshotsBatch({
        entries,
        actorEmail: req.dbUser!.email,
      });
      await markExternalProviderSyncResult({
        provider,
        actorEmail: req.dbUser!.email,
      });

      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: `Synced exact SERP ranks via ${provider}`,
        entityType: 'seo',
        entityLabel: `${saved.recordedCount} keyword(s) (${country}${city ? ` - ${city}` : ''})`,
      });

      res.json({ ...saved, provider });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'External rank provider sync failed';
      await markExternalProviderSyncResult({
        provider,
        error: msg,
        actorEmail: req.dbUser!.email,
      }).catch(() => {});
      res.status(400).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/seo/rank-tracking/alerts/rules',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const updated = await updateRankAlertRule({
        dropThreshold: req.body?.dropThreshold,
        alertOnTop10Exit: req.body?.alertOnTop10Exit,
        alertOnOutOfIndex: req.body?.alertOnOutOfIndex,
        enabled: req.body?.enabled,
        actorEmail: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Updated rank drop alert rules',
        entityType: 'seo',
        entityLabel: `Threshold >= ${updated.dropThreshold} positions`,
      });
      res.json(updated);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save alert rules' });
    }
  }
);

app.post(
  '/api/admin/seo/rank-tracking/alerts/:id/status',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = String(req.body?.status || '').trim();
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid alert ID.' });
      }
      if (!['open', 'acknowledged', 'resolved'].includes(status)) {
        return res.status(400).json({ error: 'status must be open, acknowledged, or resolved.' });
      }
      const updated = await updateRankAlertStatus({
        id,
        status: status as 'open' | 'acknowledged' | 'resolved',
        actorEmail: req.dbUser!.email,
      });
      if (!updated) {
        return res.status(404).json({ error: 'Alert not found.' });
      }
      res.json(updated);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update alert status' });
    }
  }
);

app.get(
  '/api/admin/seo/rank-tracking/export',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const [keywords, snapshots, alerts, alertRule, externalProviders] = await Promise.all([
        listTrackedKeywordsResilient(),
        listRankSnapshots(),
        listRankAlerts(),
        getRankAlertRule(),
        getExternalProvidersStatus(),
      ]);
      const payload = computeRankTrackingOverview({
        keywords,
        snapshots,
        alerts,
        alertRule,
        externalProviders,
        filters: {
          language: String(req.query.language || ''),
          country: String(req.query.country || ''),
          city: String(req.query.city || ''),
          cluster: String(req.query.cluster || ''),
          positionType: String(req.query.positionType || ''),
          periodDays: Number(req.query.periodDays || 28),
          search: String(req.query.search || ''),
        },
      });
      const csv = buildRankTrackingCsv(payload.rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="marassi-rank-tracking.csv"');
      res.send(csv);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to export rank CSV' });
    }
  }
);

// ========================
// Competitor Analysis Registry, Live Content Audit, Keyword Gap & Visibility
// ========================
app.get(
  '/api/admin/seo/competitors',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const selectedCompetitorId = req.query.competitorId ? Number(req.query.competitorId) : null;
      const [{ competitors, competitorKeywords }, marassiKeywords, backlinks, externalProviders] =
        await Promise.all([
          listCompetitorsAndKeywords(),
          listTrackedKeywordsResilient(),
          listBacklinks({ includeCompetitors: true }),
          getExternalProvidersStatus(),
        ]);

      const overview = buildCompetitorAnalysisOverview({
        competitors,
        competitorKeywords,
        marassiKeywords,
        backlinks,
        externalProviders,
        selectedCompetitorId:
          selectedCompetitorId && Number.isInteger(selectedCompetitorId)
            ? selectedCompetitorId
            : null,
      });
      res.json(overview);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load competitor analysis' });
    }
  }
);

app.post(
  '/api/admin/seo/competitors',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createCompetitor({
        domain: String(req.body?.domain || ''),
        companyName: String(req.body?.companyName || ''),
        website: typeof req.body?.website === 'string' ? req.body.website : '',
        country: typeof req.body?.country === 'string' ? req.body.country : 'EG',
        notes: typeof req.body?.notes === 'string' ? req.body.notes : '',
        trackingStatus: req.body?.trackingStatus,
        actorEmail: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Competitor added',
        entityType: 'seo',
        entityLabel: `${created.companyName} (${created.domain})`,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to add competitor' });
    }
  }
);

app.put(
  '/api/admin/seo/competitors/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid competitor ID.' });
      }
      const updated = await updateCompetitor(id, req.body ?? {});
      if (!updated) return res.status(404).json({ error: 'Competitor not found.' });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Competitor updated',
        entityType: 'seo',
        entityLabel: `${updated.companyName} (${updated.domain})`,
      });
      res.json(updated);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update competitor' });
    }
  }
);

app.delete(
  '/api/admin/seo/competitors/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid competitor ID.' });
      }
      const ok = await deleteCompetitor(id);
      if (!ok) return res.status(404).json({ error: 'Competitor not found.' });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Competitor deleted',
        entityType: 'seo',
        entityLabel: `Competitor #${id}`,
      });
      res.json({ deleted: true });
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete competitor' });
    }
  }
);

app.post(
  '/api/admin/seo/competitors/:id/analyze-content',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid competitor ID.' });
      }
      const { competitors } = await listCompetitorsAndKeywords();
      const comp = competitors.find((c) => c.id === id);
      if (!comp) return res.status(404).json({ error: 'Competitor not found.' });

      const targetUrl = String(req.body?.url || comp.website || '').trim();
      const marassiRoute = String(req.body?.marassiRoute || '/').trim() || '/';
      const allSettings = await listSeoSettingsResilient();
      const marassiBaseline =
        allSettings.find((s) => s.routePath === marassiRoute) || allSettings[0] || null;

      const analysis = await analyzeCompetitorPageContent({
        url: targetUrl,
        marassiBaseline,
        marassiRoutePath: marassiRoute,
      });

      const updated = await updateCompetitor(id, { contentAnalysis: analysis });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Analyzed live competitor content',
        entityType: 'seo',
        entityLabel: `${comp.domain} (HTTP ${analysis.statusCode}, ${analysis.wordCount} words)`,
      });
      res.json({ analysis, competitor: updated });
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Live competitor content analysis failed' });
    }
  }
);

app.post(
  '/api/admin/seo/competitors/:id/keywords/import',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid competitor ID.' });
      }
      const { competitors } = await listCompetitorsAndKeywords();
      const comp = competitors.find((c) => c.id === id);
      if (!comp) return res.status(404).json({ error: 'Competitor not found.' });

      let rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
      let skippedCount = 0;
      if (!rows && typeof req.body?.csvText === 'string') {
        const parsed = parseCompetitorKeywordsCsv(req.body.csvText);
        rows = parsed.rows;
        skippedCount = parsed.skippedCount;
      }
      if (!rows || rows.length === 0) {
        return res.status(400).json({ error: 'No valid competitor keyword observations found.' });
      }

      const result = await upsertCompetitorKeywords({ competitorId: id, rows });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Imported competitor keywords',
        entityType: 'seo',
        entityLabel: `${comp.domain}: +${result.insertedCount} / ~${result.updatedCount}`,
      });
      res.json({ ...result, skippedCount });
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to import competitor keywords' });
    }
  }
);

app.post(
  '/api/admin/seo/competitors/:id/sync-provider',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    const provider = (String(req.body?.provider || 'semrush').trim() || 'semrush') as ExternalSeoProviderId;
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid competitor ID.' });
      }
      const { competitors } = await listCompetitorsAndKeywords();
      const comp = competitors.find((c) => c.id === id);
      if (!comp) return res.status(404).json({ error: 'Competitor not found.' });

      const creds = await getDecryptedExternalProviderKey(provider);
      if (!creds.apiKey) {
        return res.status(400).json({
          error: `Connect a ${provider.toUpperCase()} API key first to fetch verified competitor keywords and organic visibility.`,
        });
      }

      const synced = await fetchCompetitorDomainFromProvider({
        provider,
        apiKey: creds.apiKey,
        domain: comp.domain,
        countryCode: comp.country || 'EG',
      });

      const kwRes = await upsertCompetitorKeywords({
        competitorId: id,
        rows: synced.keywords,
      });
      const updatedComp = await updateCompetitor(id, {
        providerMetrics: synced.metrics,
      });
      await markExternalProviderSyncResult({
        provider,
        actorEmail: req.dbUser!.email,
      });

      res.json({ ...kwRes, competitor: updatedComp });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Competitor provider sync failed';
      await markExternalProviderSyncResult({
        provider,
        error: msg,
        actorEmail: req.dbUser!.email,
      }).catch(() => {});
      res.status(400).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/competitors/export',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const selectedCompetitorId = req.query.competitorId ? Number(req.query.competitorId) : null;
      const [{ competitors, competitorKeywords }, marassiKeywords, backlinks, externalProviders] =
        await Promise.all([
          listCompetitorsAndKeywords(),
          listTrackedKeywordsResilient(),
          listBacklinks({ includeCompetitors: true }),
          getExternalProvidersStatus(),
        ]);
      const overview = buildCompetitorAnalysisOverview({
        competitors,
        competitorKeywords,
        marassiKeywords,
        backlinks,
        externalProviders,
        selectedCompetitorId:
          selectedCompetitorId && Number.isInteger(selectedCompetitorId)
            ? selectedCompetitorId
            : null,
      });
      const csv = buildCompetitorGapCsv(overview.gapRows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="marassi-competitor-keyword-gap.csv"');
      res.send(csv);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to export competitor gap CSV' });
    }
  }
);

// ========================
// Backlinks Manager CRUD, Referring Domains, Provider Sync & CSV
// ========================
app.get(
  '/api/admin/seo/backlinks',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const competitorIdParam = req.query.competitorId ? Number(req.query.competitorId) : null;
      const [rawBacklinks, externalProviders] = await Promise.all([
        listBacklinks({
          competitorId:
            competitorIdParam && Number.isInteger(competitorIdParam)
              ? competitorIdParam
              : null,
          includeCompetitors: req.query.includeCompetitors === 'true',
        }),
        getExternalProvidersStatus(),
      ]);

      const linkTypeFilter = String(req.query.linkType || '').trim().toLowerCase();
      const linkStatusFilter = String(req.query.linkStatus || '').trim().toLowerCase();
      const domainFilter = String(req.query.referringDomain || '').trim().toLowerCase();
      const searchFilter = String(req.query.search || '').trim().toLowerCase();

      const filtered = rawBacklinks.filter((b) => {
        if (linkTypeFilter && linkTypeFilter !== 'all' && b.linkType.toLowerCase() !== linkTypeFilter) {
          return false;
        }
        if (linkStatusFilter && linkStatusFilter !== 'all' && b.linkStatus.toLowerCase() !== linkStatusFilter) {
          return false;
        }
        if (domainFilter && !b.referringDomain.toLowerCase().includes(domainFilter)) {
          return false;
        }
        if (
          searchFilter &&
          !b.referringDomain.toLowerCase().includes(searchFilter) &&
          !b.backlinkUrl.toLowerCase().includes(searchFilter) &&
          !b.anchorText.toLowerCase().includes(searchFilter) &&
          !b.targetUrl.toLowerCase().includes(searchFilter)
        ) {
          return false;
        }
        return true;
      });

      res.json(
        buildBacklinksOverview({
          backlinks: filtered,
          externalProviders,
        })
      );
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load backlinks' });
    }
  }
);

app.post(
  '/api/admin/seo/backlinks',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createBacklink(req.body ?? {}, req.dbUser!.email);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Backlink added',
        entityType: 'seo',
        entityLabel: `${created.referringDomain} → ${created.targetUrl}`,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to add backlink' });
    }
  }
);

app.put(
  '/api/admin/seo/backlinks/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid backlink ID.' });
      }
      const updated = await updateBacklink(id, req.body ?? {});
      if (!updated) return res.status(404).json({ error: 'Backlink not found.' });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Backlink updated',
        entityType: 'seo',
        entityLabel: `${updated.referringDomain} (${updated.linkStatus})`,
      });
      res.json(updated);
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update backlink' });
    }
  }
);

app.delete(
  '/api/admin/seo/backlinks/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid backlink ID.' });
      }
      const ok = await deleteBacklink(id);
      if (!ok) return res.status(404).json({ error: 'Backlink not found.' });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Backlink deleted',
        entityType: 'seo',
        entityLabel: `Backlink #${id}`,
      });
      res.json({ deleted: true });
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete backlink' });
    }
  }
);

app.post(
  '/api/admin/seo/backlinks/import',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      let rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
      let skippedCount = 0;
      if (!rows && typeof req.body?.csvText === 'string') {
        const parsed = parseBacklinksCsv(req.body.csvText);
        rows = parsed.rows;
        skippedCount = parsed.skippedCount;
      }
      if (!rows || rows.length === 0) {
        return res.status(400).json({ error: 'No valid backlinks found in CSV/payload.' });
      }
      const competitorId = req.body?.competitorId ? Number(req.body.competitorId) : null;
      const result = await bulkUpsertBacklinks({
        rows,
        competitorId,
        actorEmail: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Backlinks imported',
        entityType: 'seo',
        entityLabel: `+${result.insertedCount} / ~${result.updatedCount}`,
      });
      res.json({ ...result, skippedCount });
    } catch (error: unknown) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to import backlinks' });
    }
  }
);

app.post(
  '/api/admin/seo/backlinks/sync-provider',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    const provider = (String(req.body?.provider || 'ahrefs').trim() || 'ahrefs') as ExternalSeoProviderId;
    try {
      const creds = await getDecryptedExternalProviderKey(provider);
      if (!creds.apiKey) {
        return res.status(400).json({
          error: `Connect an ${provider.toUpperCase()} API key first to fetch verified backlinks & Referring Domain Authority.`,
        });
      }
      const competitorId = req.body?.competitorId ? Number(req.body.competitorId) : null;
      let targetDomain = String(req.body?.targetDomain || 'marassibrickegypt.com').trim();
      if (competitorId) {
        const { competitors } = await listCompetitorsAndKeywords();
        const match = competitors.find((c) => c.id === competitorId);
        if (match) targetDomain = match.domain;
      }

      const fetched = await fetchBacklinksFromProvider({
        provider,
        apiKey: creds.apiKey,
        accountLogin: creds.accountLogin,
        targetDomain,
      });

      const resSave = await bulkUpsertBacklinks({
        rows: fetched,
        competitorId,
        actorEmail: req.dbUser!.email,
      });
      await markExternalProviderSyncResult({
        provider,
        actorEmail: req.dbUser!.email,
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: `Synced backlinks via ${provider}`,
        entityType: 'seo',
        entityLabel: `${targetDomain}: +${resSave.insertedCount} / ~${resSave.updatedCount}`,
      });
      res.json({ ...resSave, fetchedCount: fetched.length });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Backlink provider sync failed';
      await markExternalProviderSyncResult({
        provider,
        error: msg,
        actorEmail: req.dbUser!.email,
      }).catch(() => {});
      res.status(400).json({ error: msg });
    }
  }
);

app.get(
  '/api/admin/seo/backlinks/export',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const competitorId = req.query.competitorId ? Number(req.query.competitorId) : null;
      const rows = await listBacklinks({
        competitorId: competitorId && Number.isInteger(competitorId) ? competitorId : null,
      });
      const csv = buildBacklinksCsv(rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="marassi-backlinks.csv"');
      res.send(csv);
    } catch (error: unknown) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to export backlinks CSV' });
    }
  }
);

// Gemini SEO Assistant (Marassi Brick Egypt Specialized AI SEO Engine — Human Review & Approval Gated)
app.get(
  '/api/admin/seo/gemini-assistant/context',
  requireAuth,
  requireRole(['Super Admin', 'Administrator', 'Sales Manager']),
  async (req: AuthRequest, res) => {
    try {
      const routePath = String(req.query.routePath || '/').trim() || '/';
      const [context, items] = await Promise.all([
        buildGeminiPageContext(routePath),
        listSeoAiItems(40),
      ]);
      res.json({ context, items });
    } catch (error: unknown) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Failed to inspect page SEO context',
      });
    }
  }
);

app.post(
  '/api/admin/seo/gemini-assistant/generate',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  adminSeoHeavyLimiter,
  async (req: AuthRequest, res) => {
    try {
      const mode = String(req.body?.mode || 'page_optimization').trim() as GeminiSeoToolMode;
      const routePath = String(req.body?.routePath || '/').trim() || '/';
      const language =
        req.body?.language === 'en' || req.body?.language === 'ar'
          ? req.body.language
          : 'bilingual';
      const topicOrKeyword = String(req.body?.topicOrKeyword || '').trim();
      const focusNotes = String(req.body?.focusNotes || '').trim();
      const draftContentToOptimize = String(
        req.body?.draftContentToOptimize || ''
      ).trim();

      const { context, recommendation } = await generateGeminiSeoRecommendation({
        mode,
        routePath,
        language,
        topicOrKeyword,
        focusNotes,
        draftContentToOptimize,
      });

      const title =
        recommendation.articleDraft?.title ||
        recommendation.proposedSeoTitle ||
        topicOrKeyword ||
        `${mode} · ${routePath}`;

      const item = await createSeoAiItem({
        toolMode: mode,
        targetRoute: context.routePath,
        language,
        title,
        status: 'generated',
        contextSnapshot: context,
        payload: recommendation,
        createdBy: req.dbUser!.email,
      });

      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: `Gemini SEO generated (${mode})`,
        entityType: 'seo',
        entityLabel: `${context.routePath}${topicOrKeyword ? ` · ${topicOrKeyword}` : ''}`,
      });

      res.json({ item, context, recommendation });
    } catch (error: unknown) {
      const status =
        error instanceof GeminiSeoAssistantError ? error.statusCode : 500;
      const msg =
        error instanceof Error
          ? error.message
          : 'Failed to generate Gemini SEO recommendations';
      res.status(status).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/seo/gemini-assistant/items/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid assistant item ID.' });
      }
      const updated = await updateSeoAiItem(id, {
        title: typeof req.body?.title === 'string' ? req.body.title : undefined,
        status: req.body?.status === 'approved' ? 'approved' : 'draft',
        payload: req.body?.payload,
        approvedBy: req.body?.status === 'approved' ? req.dbUser!.email : undefined,
        markApproved: req.body?.status === 'approved',
      });
      if (!updated) {
        return res.status(404).json({ error: 'Assistant draft item not found.' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Gemini SEO draft saved',
        entityType: 'seo',
        entityLabel: `${updated.targetRoute} · ${updated.title}`,
      });
      res.json({ item: updated });
    } catch (error: unknown) {
      res.status(400).json({
        error:
          error instanceof Error ? error.message : 'Failed to update SEO draft item',
      });
    }
  }
);

app.post(
  '/api/admin/seo/gemini-assistant/apply',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const action = req.body?.action === 'publish_approved' ? 'publish_approved' : 'save_draft';
      const approved = Boolean(req.body?.approved);
      if (action === 'publish_approved' && !approved) {
        return res.status(400).json({
          error:
            'Explicit human approval is required before publishing Gemini SEO changes.',
        });
      }

      const routePath = String(req.body?.routePath || '/').trim() || '/';
      const payload = req.body?.payload || {};
      const itemId = req.body?.itemId ? Number(req.body.itemId) : null;

      const seoPatch: Record<string, string> = {};
      if (typeof payload.proposedSeoTitle === 'string' && payload.proposedSeoTitle.trim()) {
        seoPatch.metaTitle = payload.proposedSeoTitle.trim();
      }
      if (
        typeof payload.proposedMetaDescription === 'string' &&
        payload.proposedMetaDescription.trim()
      ) {
        seoPatch.metaDescription = payload.proposedMetaDescription.trim();
      }
      if (Array.isArray(payload.focusKeywords) && payload.focusKeywords.length > 0) {
        seoPatch.focusKeywords = payload.focusKeywords.join(', ');
      }
      if (
        Array.isArray(payload.secondaryKeywords) &&
        payload.secondaryKeywords.length > 0
      ) {
        seoPatch.secondaryKeywords = payload.secondaryKeywords.join(', ');
      }
      if (typeof payload.proposedH1 === 'string' && payload.proposedH1.trim()) {
        seoPatch.h1Heading = payload.proposedH1.trim();
      }
      if (Array.isArray(payload.proposedH2s) && payload.proposedH2s.length > 0) {
        seoPatch.h2HeadingsJson = JSON.stringify(payload.proposedH2s);
      }
      if (Array.isArray(payload.internalLinks) && payload.internalLinks.length > 0) {
        seoPatch.internalLinksJson = JSON.stringify(
          payload.internalLinks.map((l: { anchorText?: string; targetRoute?: string; url?: string }) => ({
            anchor: String(l.anchorText || ''),
            url: String(l.targetRoute || l.url || '/'),
          }))
        );
      }
      if (
        typeof payload.proposedSchemaJsonLd === 'string' &&
        payload.proposedSchemaJsonLd.trim()
      ) {
        JSON.parse(payload.proposedSchemaJsonLd.trim());
        seoPatch.schemaJsonLd = payload.proposedSchemaJsonLd.trim();
      }

      const shouldApplyToRoute = req.body?.applyToRoute !== false && Object.keys(seoPatch).length > 0;
      const seoSetting = shouldApplyToRoute
        ? await applyGeminiToSeoRoute({
            routePath,
            mode: action === 'publish_approved' ? 'publish' : 'draft',
            actorEmail: req.dbUser!.email,
            patch: seoPatch,
          })
        : null;

      let updatedItem = null;
      if (itemId && Number.isInteger(itemId) && itemId > 0) {
        updatedItem = await updateSeoAiItem(itemId, {
          title:
            typeof req.body?.title === 'string'
              ? req.body.title
              : payload.articleDraft?.title || payload.proposedSeoTitle || undefined,
          status: action === 'publish_approved' ? 'published' : 'draft',
          payload,
          approvedBy: req.dbUser!.email,
          markApproved: action === 'publish_approved',
          markPublished: action === 'publish_approved',
        });
      }

      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action:
          action === 'publish_approved'
            ? 'Gemini SEO changes approved & published'
            : 'Gemini SEO changes saved as draft',
        entityType: 'seo',
        entityLabel: routePath,
      });

      res.json({ item: updatedItem, seoSetting });
    } catch (error: unknown) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : 'Failed to apply Gemini SEO recommendation',
      });
    }
  }
);

app.delete(
  '/api/admin/seo/gemini-assistant/items/:id',
  requireAuth,
  requireRole(['Super Admin', 'Administrator']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid assistant item ID.' });
      }
      const deleted = await deleteSeoAiItem(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Assistant item not found.' });
      }
      res.json({ deleted: true });
    } catch (error: unknown) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Failed to delete Gemini SEO item',
      });
    }
  }
);

// Users & Permissions (Super Admin only)
app.get(
  '/api/admin/users',
  requireAuth,
  requireRole(['Super Admin']),
  async (_req: AuthRequest, res) => {
    try {
      const usersList = await getAllUsers();
      res.json(usersList);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to fetch team users';
      res.status(500).json({ error: msg });
    }
  }
);

app.post(
  '/api/admin/users',
  requireAuth,
  requireRole(['Super Admin']),
  async (req: AuthRequest, res) => {
    try {
      const created = await createOrInviteUser({
        email: String(req.body?.email || ''),
        displayName: String(req.body?.displayName || ''),
        role: String(req.body?.role || 'Sales Employee'),
      });
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'Team user invited / updated',
        entityType: 'user',
        entityLabel: `${created.email} (${created.role})`,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to invite user';
      res.status(400).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/users/:id',
  requireAuth,
  requireRole(['Super Admin']),
  async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      if (targetId === req.dbUser!.id && req.body.isActive === false) {
        return res
          .status(400)
          .json({ error: 'Cannot deactivate your own active Super Admin account.' });
      }
      const updated = await updateUserAccess(targetId, {
        role: req.body.role,
        isActive: req.body.isActive,
        displayName: req.body.displayName,
      });
      if (!updated) {
        return res.status(404).json({ error: 'User not found' });
      }
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'User permissions updated',
        entityType: 'user',
        entityLabel: `${updated.email} (${updated.role})`,
      });
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update user';
      res.status(400).json({ error: msg });
    }
  }
);

app.put(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRole(['Super Admin']),
  async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      const updated = await updateUserAccess(targetId, {
        role: String(req.body.role),
      });
      if (!updated) {
        return res.status(404).json({ error: 'User not found' });
      }
      res.json(updated);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update user role';
      res.status(400).json({ error: msg });
    }
  }
);

app.delete(
  '/api/admin/users/:id',
  requireAuth,
  requireRole(['Super Admin']),
  async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      if (targetId === req.dbUser!.id) {
        return res
          .status(400)
          .json({ error: 'Cannot remove your own Super Admin account.' });
      }
      const result = await deleteUserById(targetId);
      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'User removed',
        entityType: 'user',
        entityLabel: `User #${targetId}`,
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to delete user';
      res.status(400).json({ error: msg });
    }
  }
);

// Settings (Super Admin write, Admin read)
app.get('/api/admin/settings', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const [config, seoData, dbOk, firebaseProjectId] = await Promise.all([
      getSiteConfigRecord(),
      getSeoData(),
      checkDbHealth(),
      resolveFirebaseProjectId(),
    ]);
    const rootSeo =
      seoData.settings.find((s) => s.routePath === '/') ?? seoData.settings[0] ?? null;

    res.json({
      config,
      rootSeoId: rootSeo?.id ?? null,
      ga4MeasurementId: rootSeo?.ga4MeasurementId || '',
      databaseConnected: dbOk,
      firebaseProjectId,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load settings';
    res.status(500).json({ error: msg });
  }
});

app.put(
  '/api/admin/settings',
  requireAuth,
  requireRole(['Super Admin']),
  async (req: AuthRequest, res) => {
    try {
      const {
        ga4MeasurementId,
        rootSeoId,
        defaultSeoTitle,
        defaultSeoDescription,
        phoneDisplay,
        whatsappNumber,
        email,
        addressEn,
        addressAr,
        logoUrl,
        defaultLanguage,
      } = req.body ?? {};

      const existing = await getSiteConfigRecord();
      let syncedSocialLinksJson: string | undefined;
      if (existing) {
        const parsed = parseSocialAndQrConfig({
          ...existing,
          updatedAt:
            existing.updatedAt instanceof Date
              ? existing.updatedAt.toISOString()
              : String(existing.updatedAt || ''),
        });
        let modified = false;
        if (typeof whatsappNumber === 'string') {
          const cleanWa = stripBidiControlChars(whatsappNumber).trim();
          parsed.channels.whatsapp = {
            ...parsed.channels.whatsapp,
            url: cleanWa,
          };
          modified = true;
        }
        if (typeof phoneDisplay === 'string') {
          const cleanPhone = stripBidiControlChars(phoneDisplay).trim();
          parsed.channels.phone = {
            ...parsed.channels.phone,
            url: cleanPhone,
            handle: cleanPhone,
          };
          modified = true;
        }
        if (typeof email === 'string') {
          const cleanEmail = stripBidiControlChars(email).trim();
          parsed.channels.email = {
            ...parsed.channels.email,
            url: cleanEmail,
            handle: cleanEmail,
          };
          modified = true;
        }
        if (modified) {
          syncedSocialLinksJson = serializeSocialAndQrConfig(parsed);
        }
      }

      const beforeParsed = parseSocialAndQrConfig(toSiteConfigInput(existing));
      const updatedConfig = await updateSiteConfig({
        ...(typeof phoneDisplay === 'string' ? { phoneDisplay } : {}),
        ...(typeof whatsappNumber === 'string' ? { whatsappNumber } : {}),
        ...(typeof email === 'string' ? { email } : {}),
        ...(typeof addressEn === 'string' ? { addressEn } : {}),
        ...(typeof addressAr === 'string' ? { addressAr } : {}),
        ...(typeof logoUrl === 'string' ? { logoUrl } : {}),
        ...(defaultLanguage === 'ar' || defaultLanguage === 'en'
          ? { defaultLanguage }
          : {}),
        ...(typeof defaultSeoTitle === 'string' ? { defaultSeoTitle } : {}),
        ...(typeof defaultSeoDescription === 'string' ? { defaultSeoDescription } : {}),
        ...(syncedSocialLinksJson !== undefined
          ? { socialLinksJson: syncedSocialLinksJson }
          : {}),
      });

      if (rootSeoId) {
        await updateSeoSetting(Number(rootSeoId), {
          ...(ga4MeasurementId !== undefined ? { ga4MeasurementId: String(ga4MeasurementId).trim() } : {}),
          ...(defaultSeoTitle ? { metaTitle: String(defaultSeoTitle).trim() } : {}),
          ...(defaultSeoDescription
            ? { metaDescription: String(defaultSeoDescription).trim() }
            : {}),
        });
      }

      const afterParsed = parseSocialAndQrConfig(toSiteConfigInput(updatedConfig));
      const qrSocialDiffs = summarizeQrSocialDiff(beforeParsed, afterParsed);
      if (qrSocialDiffs.length > 0) {
        await logActivity({
          actorEmail: req.dbUser!.email,
          actorRole: req.dbUser!.role,
          action: 'Contact links synced via Settings',
          entityType: 'qr_social',
          entityLabel: qrSocialDiffs.slice(0, 4).join(' | '),
        });
      }

      await logActivity({
        actorEmail: req.dbUser!.email,
        actorRole: req.dbUser!.role,
        action: 'System settings updated',
        entityType: 'settings',
        entityLabel: 'Company, Logo & Integration Settings',
      });

      res.json({ ok: true, config: updatedConfig });
    } catch (error: unknown) {
      sendRouteError(res, error, 'Failed to save settings');
    }
  }
);

app.post(
  '/api/admin/seed',
  requireAuth,
  requireRole(['Super Admin']),
  async (_req: AuthRequest, res) => {
    try {
      await runSeedForce();
      res.json({ ok: true });
    } catch (error: unknown) {
      sendRouteError(res, error, 'Seed execution failed');
    }
  }
);

// ========================
// VITE DEV MIDDLEWARE / PROD STATIC
// ========================
const PORT = Number(process.env.PORT) || 3000;

app.use((req, res, next) => {
  if (req.path.startsWith('/assets/')) {
    const isHashed = /\.[a-zA-Z0-9_-]{8,}\./.test(req.path);
    res.setHeader(
      'Cache-Control',
      isHashed
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=2592000'
    );
  } else if (req.path.startsWith('/images/') || req.path.startsWith('/videos/')) {
    res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
  }
  next();
});

function shouldInjectSsrHtml(req: express.Request): boolean {
  if (req.method !== 'GET') return false;
  const p = req.path || '/';
  if (
    p.startsWith('/api/') ||
    p.startsWith('/@') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/') ||
    p.startsWith('/assets/') ||
    p.startsWith('/images/') ||
    p.startsWith('/videos/') ||
    p === '/tracker.js' ||
    p === '/robots.txt' ||
    p === '/sitemap.xml'
  ) {
    return false;
  }
  if (path.extname(p)) return false;
  return Boolean(req.accepts('html'));
}

async function renderHtmlWithSeo(
  req: express.Request,
  templateHtml: string
): Promise<{ html: string; statusCode: number }> {
  try {
    const [siteData, trackingConfig] = await Promise.all([
      getPublicSiteData(),
      getActiveTrackingTagConfig(),
    ]);
    const known = isKnownPublicRoute(req.path, siteData);
    const resolved = resolveSeoForRequest(req, siteData, { trackingConfig });
    if (!known) {
      return {
        html: injectSeoIntoHtml(templateHtml, {
          ...resolved,
          title: 'الصفحة غير موجودة (404) | شركة مراسي للطوب الإسمنتي',
          description: 'الصفحة المطلوبة غير متوفرة حالياً على موقع مراسي.',
          robotsContent: 'noindex, nofollow',
        }),
        statusCode: 404,
      };
    }
    return {
      html: injectSeoIntoHtml(templateHtml, resolved),
      statusCode: 200,
    };
  } catch (err) {
    console.error('SSR SEO injection fallback:', err);
    return { html: templateHtml, statusCode: 200 };
  }
}

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      if (!shouldInjectSsrHtml(req)) return next();
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawTemplate = await fs.readFile(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const { html: finalHtml, statusCode } = await renderHtmlWithSeo(req, transformed);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.status(statusCode).send(finalHtml);
      } catch (err) {
        return next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '30d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', async (req, res, next) => {
      try {
        const template = await fs.readFile(path.join(distPath, 'index.html'), 'utf-8');
        const { html: finalHtml, statusCode } = await renderHtmlWithSeo(req, template);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.status(statusCode).send(finalHtml);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Marassi Brick full-stack server running on http://0.0.0.0:${PORT}`);
    startSeoIntegrationsScheduler();
  });
}

function startSeoIntegrationsScheduler() {
  const CHECK_INTERVAL_MS = 30 * 60 * 1000;
  setInterval(async () => {
    try {
      const integrations = await getAllSeoIntegrations();
      const now = Date.now();
      const psi = integrations.pagespeed;
      if (
        psi.syncSchedule === 'daily' &&
        psi.targetUrl &&
        psi.nextSyncAt &&
        new Date(psi.nextSyncAt).getTime() <= now
      ) {
        try {
          const storedKey = await getDecryptedProviderSecret('pagespeed');
          const runData = await runLivePageSpeedAudit({
            targetUrl: psi.targetUrl,
            serverStoredApiKey: storedKey,
            bypassCache: true,
          });
          await savePageSpeedRun({ ...runData, triggeredBy: 'scheduler' });
          const next = new Date(now + 24 * 60 * 60 * 1000);
          await upsertSeoIntegration('pagespeed', {
            status: 'connected',
            apiStatus: 'healthy',
            lastError: '',
            lastSyncAt: new Date(now),
            nextSyncAt: next,
            updatedBy: 'scheduler',
          });
          await appendSeoIntegrationLog({
            provider: 'pagespeed',
            eventType: 'schedule',
            status: 'success',
            message: `Scheduled daily PageSpeed audit completed for ${psi.targetUrl}.`,
            actorEmail: 'scheduler',
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Scheduled PageSpeed check failed.';
          await upsertSeoIntegration('pagespeed', {
            status: 'error',
            apiStatus: /quota|429/i.test(msg) ? 'quota_exceeded' : 'error',
            lastError: msg,
            nextSyncAt: new Date(now + 6 * 60 * 60 * 1000),
            updatedBy: 'scheduler',
          });
          await appendSeoIntegrationLog({
            provider: 'pagespeed',
            eventType: 'schedule',
            status: 'error',
            message: msg,
            actorEmail: 'scheduler',
          });
        }
      }

      // Check GSC / GA4 scheduled syncs (OAuth user session required unless re-authenticated)
      for (const provider of ['gsc', 'ga4'] as const) {
        const state = integrations[provider];
        if (
          state.syncSchedule === 'daily' &&
          state.nextSyncAt &&
          new Date(state.nextSyncAt).getTime() <= now
        ) {
          await upsertSeoIntegration(provider, {
            apiStatus: 'auth_required',
            lastError:
              'Daily schedule due: Re-authorize Google OAuth in Admin SEO Integrations Center to execute sync.',
            nextSyncAt: new Date(now + 24 * 60 * 60 * 1000),
            updatedBy: 'scheduler',
          });
          await appendSeoIntegrationLog({
            provider,
            eventType: 'schedule',
            status: 'warning',
            message: `Daily ${provider.toUpperCase()} schedule window reached — awaiting fresh Google OAuth session token from Admin.`,
            actorEmail: 'scheduler',
          });
        }
      }
    } catch {
      // Non-fatal background check
    }
  }, CHECK_INTERVAL_MS);
}

startServer();
