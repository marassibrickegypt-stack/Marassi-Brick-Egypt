import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PageSpeedRunResult } from '../types/marassi.ts';

export class GoogleIntegrationError extends Error {
  statusCode: number;
  code:
    | 'QUOTA_EXCEEDED'
    | 'GOOGLE_OAUTH_REQUIRED'
    | 'INVALID_URL'
    | 'API_ERROR'
    | 'VALIDATION_ERROR';

  constructor(
    message: string,
    statusCode = 500,
    code: GoogleIntegrationError['code'] = 'API_ERROR'
  ) {
    super(message);
    this.name = 'GoogleIntegrationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

// ========================
// AES-256-GCM Secret Storage Encryption
// ========================
let inMemoryMasterKey: Buffer | null = null;

function resolveEncryptionKey(): Buffer {
  const envSecret = process.env.SEO_ENCRYPTION_KEY?.trim();
  if (envSecret) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (inMemoryMasterKey) {
    return inMemoryMasterKey;
  }
  const keyFile = path.resolve(process.cwd(), '.data', '.seo-master.key');
  try {
    if (fs.existsSync(keyFile)) {
      const hex = fs.readFileSync(keyFile, 'utf-8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        inMemoryMasterKey = Buffer.from(hex, 'hex');
        return inMemoryMasterKey;
      }
    }
    fs.mkdirSync(path.dirname(keyFile), { recursive: true });
    const generated = crypto.randomBytes(32);
    fs.writeFileSync(keyFile, generated.toString('hex'), { mode: 0o600 });
    inMemoryMasterKey = generated;
    return generated;
  } catch {
    inMemoryMasterKey = crypto.randomBytes(32);
    return inMemoryMasterKey;
  }
}

export function encryptSecret(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) return '';
  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(encoded: string): string {
  const raw = (encoded || '').trim();
  if (!raw || !raw.startsWith('v1:')) return '';
  try {
    const [, ivB64, tagB64, cipherB64] = raw.split(':');
    if (!ivB64 || !tagB64 || !cipherB64) return '';
    const key = resolveEncryptionKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecretHint(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) return '';
  if (clean.length <= 6) return '••••••';
  return `••••••${clean.slice(-4)}`;
}

// ========================
// ID Validation (Strict GA4 vs GTM Separation)
// ========================
export function isStrictGa4Id(value: string): boolean {
  return /^G-[A-Z0-9]{4,20}$/i.test((value || '').trim());
}

export function isStrictGtmId(value: string): boolean {
  return /^GTM-[A-Z0-9]{4,20}$/i.test((value || '').trim());
}

// ========================
// Server-Side TTL Cache + Retry + Quota Backoff
// ========================
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const apiCache = new Map<string, CacheEntry<unknown>>();

export function invalidateSeoIntegrationCache(prefix?: string): void {
  if (!prefix) {
    apiCache.clear();
    return;
  }
  for (const key of apiCache.keys()) {
    if (key.startsWith(prefix)) {
      apiCache.delete(key);
    }
  }
}

export async function withCacheAndRetry<T>(options: {
  cacheKey?: string;
  ttlMs?: number;
  bypassCache?: boolean;
  maxAttempts?: number;
  baseDelayMs?: number;
  fn: () => Promise<T>;
}): Promise<T> {
  const {
    cacheKey,
    ttlMs = 5 * 60 * 1000,
    bypassCache = false,
    maxAttempts = 3,
    baseDelayMs = 600,
    fn,
  } = options;

  if (cacheKey && !bypassCache) {
    const hit = apiCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.value as T;
    }
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const value = await fn();
      if (cacheKey) {
        apiCache.set(cacheKey, {
          value,
          expiresAt: Date.now() + ttlMs,
        });
      }
      return value;
    } catch (err: unknown) {
      lastError = err;
      const errObj = err as { statusCode?: number; code?: string; name?: string };
      const status = errObj?.statusCode;
      const retryable =
        status === 429 ||
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504 ||
        errObj?.name === 'AbortError' ||
        errObj?.code === 'ETIMEDOUT';

      if (!retryable || attempt >= maxAttempts) {
        break;
      }
      const jitter = Math.floor(Math.random() * 250);
      const waitMs = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  throw lastError;
}

// ========================
// Google OAuth Token & Scope Inspection
// ========================
export interface GoogleTokenVerification {
  valid: boolean;
  email: string;
  scopes: string[];
  expiresInSec: number;
  hasGscScope: boolean;
  hasGa4Scope: boolean;
  error?: string;
}

export async function verifyGoogleAccessToken(
  accessToken: string
): Promise<GoogleTokenVerification> {
  const token = accessToken.trim();
  if (!token) {
    return {
      valid: false,
      email: '',
      scopes: [],
      expiresInSec: 0,
      hasGscScope: false,
      hasGa4Scope: false,
      error: 'Missing OAuth access token.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/tokeninfo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ access_token: token }).toString(),
      signal: controller.signal,
    });
    const body = (await res.json().catch(() => ({}))) as {
      email?: string;
      scope?: string;
      expires_in?: string;
      error_description?: string;
      error?: string;
    };

    if (!res.ok) {
      return {
        valid: false,
        email: '',
        scopes: [],
        expiresInSec: 0,
        hasGscScope: false,
        hasGa4Scope: false,
        error:
          body.error_description ||
          body.error ||
          `Google OAuth token verification failed (HTTP ${res.status}).`,
      };
    }

    const scopes = String(body.scope || '')
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const hasGscScope = scopes.some(
      (s) =>
        s === 'https://www.googleapis.com/auth/webmasters' ||
        s === 'https://www.googleapis.com/auth/webmasters.readonly'
    );
    const hasGa4Scope = scopes.some(
      (s) => s === 'https://www.googleapis.com/auth/analytics.readonly'
    );

    return {
      valid: true,
      email: String(body.email || '').trim(),
      scopes,
      expiresInSec: Number(body.expires_in || 0) || 0,
      hasGscScope,
      hasGa4Scope,
    };
  } catch (err: unknown) {
    return {
      valid: false,
      email: '',
      scopes: [],
      expiresInSec: 0,
      hasGscScope: false,
      hasGa4Scope: false,
      error:
        err instanceof Error
          ? err.message
          : 'Network error while verifying Google OAuth token.',
    };
  } finally {
    clearTimeout(timer);
  }
}

// ========================
// Live Google PageSpeed Insights v5 API (Mobile + Desktop)
// ========================
interface PsiStrategyData {
  performanceScore: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  bestPracticesScore: number | null;
  lcpMs: number | null;
  inpMs: number | null;
  cls: number | null;
  fcpMs: number | null;
  ttfbMs: number | null;
}

async function fetchSinglePsiStrategy(
  targetUrl: string,
  strategy: 'mobile' | 'desktop',
  apiKey?: string
): Promise<PsiStrategyData> {
  const qs = new URLSearchParams();
  qs.set('url', targetUrl);
  qs.set('strategy', strategy);
  qs.append('category', 'performance');
  qs.append('category', 'seo');
  qs.append('category', 'accessibility');
  qs.append('category', 'best-practices');
  if (apiKey) {
    qs.set('key', apiKey);
  }

  return withCacheAndRetry({
    cacheKey: `psi:${strategy}:${targetUrl}`,
    ttlMs: 10 * 60 * 1000,
    maxAttempts: 2,
    baseDelayMs: 900,
    fn: async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 32000);
      try {
        const res = await fetch(
          `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${qs.toString()}`,
          { signal: controller.signal }
        );
        const body = (await res.json().catch(() => ({}))) as {
          error?: { code?: number; message?: string; status?: string };
          lighthouseResult?: {
            categories?: {
              performance?: { score?: number };
              seo?: { score?: number };
              accessibility?: { score?: number };
              'best-practices'?: { score?: number };
            };
            audits?: Record<string, { numericValue?: number }>;
          };
        };

        if (!res.ok) {
          const msg =
            body.error?.message ||
            `PageSpeed Insights API returned HTTP ${res.status} for ${strategy}.`;
          const isQuota =
            res.status === 429 ||
            /quota|rate limit/i.test(msg) ||
            body.error?.status === 'RESOURCE_EXHAUSTED';
          throw new GoogleIntegrationError(
            msg,
            res.status,
            isQuota ? 'QUOTA_EXCEEDED' : 'API_ERROR'
          );
        }

        const cats = body.lighthouseResult?.categories || {};
        const audits = body.lighthouseResult?.audits || {};
        const toPct = (score?: number) =>
          typeof score === 'number' ? Math.round(score * 100) : null;
        const toMs = (key: string) => {
          const val = audits[key]?.numericValue;
          return typeof val === 'number' ? Math.round(val) : null;
        };
        const clsRaw = audits['cumulative-layout-shift']?.numericValue;

        return {
          performanceScore: toPct(cats.performance?.score),
          seoScore: toPct(cats.seo?.score),
          accessibilityScore: toPct(cats.accessibility?.score),
          bestPracticesScore: toPct(cats['best-practices']?.score),
          lcpMs: toMs('largest-contentful-paint'),
          inpMs:
            toMs('interaction-to-next-paint') ?? toMs('max-potential-fid') ?? null,
          cls: typeof clsRaw === 'number' ? Number(clsRaw.toFixed(3)) : null,
          fcpMs: toMs('first-contentful-paint'),
          ttfbMs: toMs('server-response-time'),
        };
      } finally {
        clearTimeout(timer);
      }
    },
  });
}

export async function runLivePageSpeedAudit(params: {
  targetUrl: string;
  serverStoredApiKey?: string;
  bypassCache?: boolean;
}): Promise<Omit<PageSpeedRunResult, 'id' | 'triggeredBy' | 'createdAt'>> {
  const cleanUrl = params.targetUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    throw new GoogleIntegrationError(
      'Invalid target URL for PageSpeed Insights.',
      400,
      'INVALID_URL'
    );
  }

  if (
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
  ) {
    throw new GoogleIntegrationError(
      'Google PageSpeed Insights requires a publicly reachable HTTPS URL (localhost cannot be tested remotely).',
      400,
      'INVALID_URL'
    );
  }

  if (params.bypassCache) {
    invalidateSeoIntegrationCache(`psi:mobile:${cleanUrl}`);
    invalidateSeoIntegrationCache(`psi:desktop:${cleanUrl}`);
  }

  const effectiveKey =
    (params.serverStoredApiKey || '').trim() ||
    (process.env.PAGESPEED_API_KEY || '').trim();

  const [mobile, desktop] = await Promise.all([
    fetchSinglePsiStrategy(cleanUrl, 'mobile', effectiveKey),
    fetchSinglePsiStrategy(cleanUrl, 'desktop', effectiveKey),
  ]);

  return {
    targetUrl: cleanUrl,
    mobilePerformance: mobile.performanceScore,
    desktopPerformance: desktop.performanceScore,
    seoScore: mobile.seoScore ?? desktop.seoScore,
    accessibilityScore: mobile.accessibilityScore ?? desktop.accessibilityScore,
    bestPracticesScore:
      mobile.bestPracticesScore ?? desktop.bestPracticesScore,
    mobileLcpMs: mobile.lcpMs,
    mobileInpMs: mobile.inpMs,
    mobileCls: mobile.cls,
    desktopLcpMs: desktop.lcpMs,
    desktopInpMs: desktop.inpMs,
    desktopCls: desktop.cls,
    status: 'completed',
    errorMessage: '',
    rawSummary: {
      mobileFcpMs: mobile.fcpMs,
      desktopFcpMs: desktop.fcpMs,
      mobileTtfbMs: mobile.ttfbMs,
      desktopTtfbMs: desktop.ttfbMs,
      desktopSeoScore: desktop.seoScore,
      desktopAccessibilityScore: desktop.accessibilityScore,
      desktopBestPracticesScore: desktop.bestPracticesScore,
      hasEnvApiKey: Boolean(process.env.PAGESPEED_API_KEY?.trim()),
      apiKeyUsed: Boolean(effectiveKey),
    },
  };
}
