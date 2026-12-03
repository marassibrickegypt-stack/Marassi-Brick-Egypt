import fs from 'node:fs/promises';
import path from 'node:path';
import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  seoIntegrationLogs,
  seoIntegrations,
  seoPageSpeedRuns,
  seoSyncSnapshots,
} from './schema.ts';
import {
  decryptSecret,
  encryptSecret,
  isStrictGa4Id,
  isStrictGtmId,
  maskSecretHint,
} from '../lib/seoIntegrationsCore.ts';
import type {
  DbSeoSyncSnapshot,
  IntegrationApiHealthStatus,
  IntegrationConnectionStatus,
  IntegrationProviderId,
  PageSpeedRunResult,
  SeoIntegrationLogEntry,
  SeoIntegrationState,
  TrackingMode,
} from '../types/marassi.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const INTEGRATIONS_FILE = path.join(DATA_DIR, 'seo-integrations-fallback.json');
const SNAPSHOTS_FILE = path.join(DATA_DIR, 'seo-sync-snapshots.json');

interface IntegrationsFallbackStore {
  integrations: Record<IntegrationProviderId, InternalIntegrationRecord>;
  logs: SeoIntegrationLogEntry[];
  pageSpeedRuns: PageSpeedRunResult[];
  nextLogId: number;
  nextPsiId: number;
}

interface InternalIntegrationRecord extends SeoIntegrationState {
  encryptedSecret: string;
}

function isDbOffline(err: unknown): boolean {
  const seen = new Set<unknown>();
  let curr: unknown = err;
  while (curr && typeof curr === 'object' && !seen.has(curr)) {
    seen.add(curr);
    const e = curr as { code?: string; message?: string; cause?: unknown };
    const code = String(e.code || '');
    const msg = String(e.message || '');
    if (
      code === 'ENOENT' ||
      code === 'ECONNREFUSED' ||
      code === '57P01' ||
      code === '42P01' ||
      msg.includes('ENOENT') ||
      msg.includes('ECONNREFUSED') ||
      msg.includes('Failed query') ||
      msg.includes('does not exist')
    ) {
      return true;
    }
    curr = e.cause;
  }
  return false;
}

function createDefaultIntegrationsMap(): Record<
  IntegrationProviderId,
  InternalIntegrationRecord
> {
  const now = new Date().toISOString();
  const baseUrl = (process.env.APP_URL || 'https://marassibrickegypt.com').replace(
    /\/+$/,
    ''
  );
  return {
    gsc: {
      provider: 'gsc',
      status: 'disconnected',
      accountEmail: '',
      grantedScopes: [],
      propertyId: '',
      propertyName: '',
      measurementId: '',
      containerId: '',
      trackingMode: 'ga4_only',
      syncSchedule: 'daily',
      hasServerApiKey: false,
      serverApiKeyHint: '',
      apiStatus: 'auth_required',
      lastError: '',
      lastSyncAt: null,
      nextSyncAt: null,
      encryptedSecret: '',
      updatedBy: 'system',
      updatedAt: now,
    },
    ga4: {
      provider: 'ga4',
      status: 'disconnected',
      accountEmail: '',
      grantedScopes: [],
      propertyId: '',
      propertyName: '',
      measurementId: 'G-L7QY655X25',
      containerId: '',
      trackingMode: 'ga4_only',
      syncSchedule: 'daily',
      hasServerApiKey: false,
      serverApiKeyHint: '',
      apiStatus: 'auth_required',
      lastError: '',
      lastSyncAt: null,
      nextSyncAt: null,
      encryptedSecret: '',
      updatedBy: 'system',
      updatedAt: now,
    },
    pagespeed: {
      provider: 'pagespeed',
      status: 'not_configured',
      accountEmail: '',
      grantedScopes: [],
      propertyId: '',
      propertyName: '',
      measurementId: '',
      containerId: '',
      trackingMode: 'ga4_only',
      syncSchedule: 'daily',
      hasServerApiKey: Boolean(process.env.PAGESPEED_API_KEY?.trim()),
      serverApiKeyHint: process.env.PAGESPEED_API_KEY?.trim()
        ? 'Configured via ENV'
        : '',
      apiStatus: 'not_configured',
      lastError: '',
      lastSyncAt: null,
      nextSyncAt: null,
      targetUrl: `${baseUrl}/`,
      encryptedSecret: '',
      updatedBy: 'system',
      updatedAt: now,
    },
    gtm: {
      provider: 'gtm',
      status: 'connected',
      accountEmail: '',
      grantedScopes: [],
      propertyId: '',
      propertyName: '',
      measurementId: 'G-L7QY655X25',
      containerId: '',
      trackingMode: 'ga4_only',
      syncSchedule: 'manual',
      hasServerApiKey: false,
      serverApiKeyHint: '',
      apiStatus: 'healthy',
      lastError: '',
      lastSyncAt: null,
      nextSyncAt: null,
      encryptedSecret: '',
      updatedBy: 'system',
      updatedAt: now,
    },
  };
}

async function readIntegrationsFallback(): Promise<IntegrationsFallbackStore> {
  try {
    const raw = await fs.readFile(INTEGRATIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<IntegrationsFallbackStore>;
    const defaults = createDefaultIntegrationsMap();
    const merged = { ...defaults };
    if (parsed.integrations) {
      for (const p of ['gsc', 'ga4', 'pagespeed', 'gtm'] as IntegrationProviderId[]) {
        if (parsed.integrations[p]) {
          merged[p] = { ...defaults[p], ...parsed.integrations[p], provider: p };
        }
      }
    }
    return {
      integrations: merged,
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      pageSpeedRuns: Array.isArray(parsed.pageSpeedRuns) ? parsed.pageSpeedRuns : [],
      nextLogId: Number(parsed.nextLogId) || 1,
      nextPsiId: Number(parsed.nextPsiId) || 1,
    };
  } catch {
    return {
      integrations: createDefaultIntegrationsMap(),
      logs: [],
      pageSpeedRuns: [],
      nextLogId: 1,
      nextPsiId: 1,
    };
  }
}

async function writeIntegrationsFallback(
  store: IntegrationsFallbackStore
): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(INTEGRATIONS_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function sanitizeIntegrationState(
  rec: InternalIntegrationRecord
): SeoIntegrationState {
  const { encryptedSecret, ...rest } = rec;
  const decrypted = encryptedSecret ? decryptSecret(encryptedSecret) : '';
  const hasEnvPsi =
    rec.provider === 'pagespeed' && Boolean(process.env.PAGESPEED_API_KEY?.trim());
  return {
    ...rest,
    hasServerApiKey: Boolean(decrypted || hasEnvPsi),
    serverApiKeyHint: decrypted
      ? maskSecretHint(decrypted)
      : hasEnvPsi
        ? 'Configured via ENV'
        : '',
  };
}

function dbRowToInternal(
  row: typeof seoIntegrations.$inferSelect
): InternalIntegrationRecord {
  let cfg: Record<string, unknown> = {};
  try {
    cfg = JSON.parse(row.configJson || '{}') as Record<string, unknown>;
  } catch {
    cfg = {};
  }
  const decrypted = row.encryptedSecret ? decryptSecret(row.encryptedSecret) : '';
  return {
    provider: row.provider as IntegrationProviderId,
    status: row.status as IntegrationConnectionStatus,
    accountEmail: row.accountEmail || '',
    grantedScopes: String(row.grantedScopes || '')
      .split(/\s+/)
      .filter(Boolean),
    propertyId: row.propertyId || '',
    propertyName: row.propertyName || '',
    measurementId: row.measurementId || '',
    containerId: row.containerId || '',
    trackingMode: (row.trackingMode as TrackingMode) || 'ga4_only',
    syncSchedule: row.syncSchedule === 'manual' ? 'manual' : 'daily',
    hasServerApiKey: Boolean(decrypted),
    serverApiKeyHint: decrypted ? maskSecretHint(decrypted) : '',
    apiStatus: (row.apiStatus as IntegrationApiHealthStatus) || 'not_configured',
    lastError: row.lastError || '',
    lastSyncAt: row.lastSyncAt ? row.lastSyncAt.toISOString() : null,
    nextSyncAt: row.nextSyncAt ? row.nextSyncAt.toISOString() : null,
    targetUrl: typeof cfg.targetUrl === 'string' ? cfg.targetUrl : undefined,
    encryptedSecret: row.encryptedSecret || '',
    updatedBy: row.updatedBy || 'system',
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
  };
}

export async function getAllSeoIntegrations(): Promise<
  Record<IntegrationProviderId, SeoIntegrationState>
> {
  const defaults = createDefaultIntegrationsMap();
  try {
    const rows = await db.select().from(seoIntegrations);
    const out = {} as Record<IntegrationProviderId, SeoIntegrationState>;
    for (const p of ['gsc', 'ga4', 'pagespeed', 'gtm'] as IntegrationProviderId[]) {
      const match = rows.find((r) => r.provider === p);
      out[p] = sanitizeIntegrationState(
        match ? dbRowToInternal(match) : defaults[p]
      );
    }
    return out;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readIntegrationsFallback();
    return {
      gsc: sanitizeIntegrationState(store.integrations.gsc),
      ga4: sanitizeIntegrationState(store.integrations.ga4),
      pagespeed: sanitizeIntegrationState(store.integrations.pagespeed),
      gtm: sanitizeIntegrationState(store.integrations.gtm),
    };
  }
}

export async function getDecryptedProviderSecret(
  provider: IntegrationProviderId
): Promise<string> {
  try {
    const [row] = await db
      .select()
      .from(seoIntegrations)
      .where(eq(seoIntegrations.provider, provider))
      .limit(1);
    return row?.encryptedSecret ? decryptSecret(row.encryptedSecret) : '';
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readIntegrationsFallback();
    const enc = store.integrations[provider]?.encryptedSecret || '';
    return enc ? decryptSecret(enc) : '';
  }
}

export async function upsertSeoIntegration(
  provider: IntegrationProviderId,
  patch: Partial<{
    status: IntegrationConnectionStatus;
    accountEmail: string;
    grantedScopes: string[];
    propertyId: string;
    propertyName: string;
    measurementId: string;
    containerId: string;
    trackingMode: TrackingMode;
    syncSchedule: 'daily' | 'manual';
    plainServerApiKey: string | null;
    apiStatus: IntegrationApiHealthStatus;
    lastError: string;
    lastSyncAt: Date | null;
    nextSyncAt: Date | null;
    targetUrl: string;
    updatedBy: string;
  }>
): Promise<SeoIntegrationState> {
  const defaults = createDefaultIntegrationsMap();

  try {
    const [existingRow] = await db
      .select()
      .from(seoIntegrations)
      .where(eq(seoIntegrations.provider, provider))
      .limit(1);
    const curr = existingRow
      ? dbRowToInternal(existingRow)
      : defaults[provider];

    let nextEncrypted = curr.encryptedSecret;
    if (patch.plainServerApiKey !== undefined) {
      nextEncrypted = patch.plainServerApiKey
        ? encryptSecret(patch.plainServerApiKey)
        : '';
    }

    const nextCfg = {
      ...(curr.targetUrl ? { targetUrl: curr.targetUrl } : {}),
      ...(patch.targetUrl !== undefined ? { targetUrl: patch.targetUrl } : {}),
    };

    const values = {
      provider,
      status: patch.status ?? curr.status,
      accountEmail: patch.accountEmail ?? curr.accountEmail,
      grantedScopes: (patch.grantedScopes ?? curr.grantedScopes).join(' '),
      propertyId: patch.propertyId ?? curr.propertyId,
      propertyName: patch.propertyName ?? curr.propertyName,
      measurementId: patch.measurementId ?? curr.measurementId,
      containerId: patch.containerId ?? curr.containerId,
      trackingMode: patch.trackingMode ?? curr.trackingMode,
      syncSchedule: patch.syncSchedule ?? curr.syncSchedule,
      encryptedSecret: nextEncrypted,
      apiStatus: patch.apiStatus ?? curr.apiStatus,
      lastError: patch.lastError ?? curr.lastError,
      lastSyncAt:
        patch.lastSyncAt !== undefined
          ? patch.lastSyncAt
          : curr.lastSyncAt
            ? new Date(curr.lastSyncAt)
            : null,
      nextSyncAt:
        patch.nextSyncAt !== undefined
          ? patch.nextSyncAt
          : curr.nextSyncAt
            ? new Date(curr.nextSyncAt)
            : null,
      configJson: JSON.stringify(nextCfg),
      updatedBy: patch.updatedBy ?? curr.updatedBy,
      updatedAt: new Date(),
    };

    const [saved] = existingRow
      ? await db
          .update(seoIntegrations)
          .set(values)
          .where(eq(seoIntegrations.provider, provider))
          .returning()
      : await db.insert(seoIntegrations).values(values).returning();

    return sanitizeIntegrationState(dbRowToInternal(saved));
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readIntegrationsFallback();
    const curr = store.integrations[provider] || defaults[provider];
    let nextEncrypted = curr.encryptedSecret || '';
    if (patch.plainServerApiKey !== undefined) {
      nextEncrypted = patch.plainServerApiKey
        ? encryptSecret(patch.plainServerApiKey)
        : '';
    }
    const updated: InternalIntegrationRecord = {
      ...curr,
      status: patch.status ?? curr.status,
      accountEmail: patch.accountEmail ?? curr.accountEmail,
      grantedScopes: patch.grantedScopes ?? curr.grantedScopes,
      propertyId: patch.propertyId ?? curr.propertyId,
      propertyName: patch.propertyName ?? curr.propertyName,
      measurementId: patch.measurementId ?? curr.measurementId,
      containerId: patch.containerId ?? curr.containerId,
      trackingMode: patch.trackingMode ?? curr.trackingMode,
      syncSchedule: patch.syncSchedule ?? curr.syncSchedule,
      apiStatus: patch.apiStatus ?? curr.apiStatus,
      lastError: patch.lastError ?? curr.lastError,
      lastSyncAt:
        patch.lastSyncAt !== undefined
          ? patch.lastSyncAt
            ? patch.lastSyncAt.toISOString()
            : null
          : curr.lastSyncAt,
      nextSyncAt:
        patch.nextSyncAt !== undefined
          ? patch.nextSyncAt
            ? patch.nextSyncAt.toISOString()
            : null
          : curr.nextSyncAt,
      targetUrl: patch.targetUrl ?? curr.targetUrl,
      encryptedSecret: nextEncrypted,
      updatedBy: patch.updatedBy ?? curr.updatedBy,
      updatedAt: new Date().toISOString(),
    };
    store.integrations[provider] = updated;
    await writeIntegrationsFallback(store);
    return sanitizeIntegrationState(updated);
  }
}

export async function appendSeoIntegrationLog(input: {
  provider: IntegrationProviderId | 'system';
  eventType: string;
  status: 'success' | 'warning' | 'error';
  message: string;
  details?: Record<string, unknown>;
  actorEmail: string;
}): Promise<SeoIntegrationLogEntry> {
  const detailsJson = JSON.stringify(input.details || {});
  try {
    const [row] = await db
      .insert(seoIntegrationLogs)
      .values({
        provider: input.provider,
        eventType: input.eventType,
        status: input.status,
        message: input.message,
        detailsJson,
        actorEmail: input.actorEmail || 'system',
      })
      .returning();
    return {
      id: row.id,
      provider: row.provider as IntegrationProviderId | 'system',
      eventType: row.eventType,
      status: row.status as 'success' | 'warning' | 'error',
      message: row.message,
      details: input.details || {},
      actorEmail: row.actorEmail,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readIntegrationsFallback();
    const entry: SeoIntegrationLogEntry = {
      id: store.nextLogId++,
      provider: input.provider,
      eventType: input.eventType,
      status: input.status,
      message: input.message,
      details: input.details || {},
      actorEmail: input.actorEmail || 'system',
      createdAt: new Date().toISOString(),
    };
    store.logs = [entry, ...store.logs].slice(0, 100);
    await writeIntegrationsFallback(store);
    return entry;
  }
}

export async function listSeoIntegrationLogs(
  limit = 40
): Promise<SeoIntegrationLogEntry[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  try {
    const rows = await db
      .select()
      .from(seoIntegrationLogs)
      .orderBy(desc(seoIntegrationLogs.createdAt))
      .limit(safeLimit);
    return rows.map((r) => {
      let details: Record<string, unknown> = {};
      try {
        details = JSON.parse(r.detailsJson || '{}');
      } catch {
        details = {};
      }
      return {
        id: r.id,
        provider: r.provider as IntegrationProviderId | 'system',
        eventType: r.eventType,
        status: r.status as 'success' | 'warning' | 'error',
        message: r.message,
        details,
        actorEmail: r.actorEmail,
        createdAt: r.createdAt.toISOString(),
      };
    });
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readIntegrationsFallback();
    return store.logs.slice(0, safeLimit);
  }
}

export async function clearSeoIntegrationLogs(): Promise<void> {
  try {
    await db.delete(seoIntegrationLogs);
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readIntegrationsFallback();
    store.logs = [];
    await writeIntegrationsFallback(store);
  }
}

export async function savePageSpeedRun(
  input: Omit<PageSpeedRunResult, 'id' | 'createdAt'>
): Promise<PageSpeedRunResult> {
  const rawSummaryJson = JSON.stringify(input.rawSummary || {});
  try {
    const [row] = await db
      .insert(seoPageSpeedRuns)
      .values({
        targetUrl: input.targetUrl,
        mobilePerformance: input.mobilePerformance,
        desktopPerformance: input.desktopPerformance,
        seoScore: input.seoScore,
        accessibilityScore: input.accessibilityScore,
        bestPracticesScore: input.bestPracticesScore,
        mobileLcpMs: input.mobileLcpMs,
        mobileInpMs: input.mobileInpMs,
        mobileCls: input.mobileCls,
        desktopLcpMs: input.desktopLcpMs,
        desktopInpMs: input.desktopInpMs,
        desktopCls: input.desktopCls,
        status: input.status,
        errorMessage: input.errorMessage || '',
        rawSummaryJson,
        triggeredBy: input.triggeredBy || 'system',
      })
      .returning();
    return {
      ...input,
      id: row.id,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readIntegrationsFallback();
    const entry: PageSpeedRunResult = {
      ...input,
      id: store.nextPsiId++,
      createdAt: new Date().toISOString(),
    };
    store.pageSpeedRuns = [entry, ...store.pageSpeedRuns].slice(0, 40);
    await writeIntegrationsFallback(store);
    return entry;
  }
}

export async function listPageSpeedRuns(
  limit = 15
): Promise<PageSpeedRunResult[]> {
  const safeLimit = Math.max(1, Math.min(50, limit));
  try {
    const rows = await db
      .select()
      .from(seoPageSpeedRuns)
      .orderBy(desc(seoPageSpeedRuns.createdAt))
      .limit(safeLimit);
    return rows.map((r) => {
      let rawSummary: PageSpeedRunResult['rawSummary'] = {};
      try {
        rawSummary = JSON.parse(r.rawSummaryJson || '{}');
      } catch {
        rawSummary = {};
      }
      return {
        id: r.id,
        targetUrl: r.targetUrl,
        mobilePerformance: r.mobilePerformance,
        desktopPerformance: r.desktopPerformance,
        seoScore: r.seoScore,
        accessibilityScore: r.accessibilityScore,
        bestPracticesScore: r.bestPracticesScore,
        mobileLcpMs: r.mobileLcpMs,
        mobileInpMs: r.mobileInpMs,
        mobileCls: r.mobileCls,
        desktopLcpMs: r.desktopLcpMs,
        desktopInpMs: r.desktopInpMs,
        desktopCls: r.desktopCls,
        status: (r.status === 'error' ? 'error' : 'completed') as
          | 'completed'
          | 'error',
        errorMessage: r.errorMessage || '',
        rawSummary,
        triggeredBy: r.triggeredBy,
        createdAt: r.createdAt.toISOString(),
      };
    });
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readIntegrationsFallback();
    return store.pageSpeedRuns.slice(0, safeLimit);
  }
}

// Offline-resilient Snapshots storage helper (used when PostgreSQL is offline)
export async function saveSeoSnapshotResilient(input: {
  source: 'gsc' | 'ga4';
  propertyIdentifier: string;
  dateRange: string;
  metrics: unknown;
  syncedBy: string;
}): Promise<DbSeoSyncSnapshot> {
  const metricsJson = JSON.stringify(input.metrics);
  try {
    const [created] = await db
      .insert(seoSyncSnapshots)
      .values({
        source: input.source,
        propertyIdentifier: input.propertyIdentifier,
        dateRange: input.dateRange,
        metricsJson,
        syncedBy: input.syncedBy,
      })
      .returning();
    return {
      ...created,
      source: created.source as 'gsc' | 'ga4',
      syncedAt: created.syncedAt.toISOString(),
    };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    let list: DbSeoSyncSnapshot[] = [];
    try {
      const raw = await fs.readFile(SNAPSHOTS_FILE, 'utf-8');
      list = JSON.parse(raw) as DbSeoSyncSnapshot[];
    } catch {
      list = [];
    }
    const nextId = list.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1;
    const created: DbSeoSyncSnapshot = {
      id: nextId,
      source: input.source,
      propertyIdentifier: input.propertyIdentifier,
      dateRange: input.dateRange,
      metricsJson,
      syncedBy: input.syncedBy,
      syncedAt: new Date().toISOString(),
    };
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(
      SNAPSHOTS_FILE,
      JSON.stringify([created, ...list].slice(0, 40), null, 2),
      'utf-8'
    );
    return created;
  }
}

export async function getSeoSnapshotsResilient(
  limit = 20
): Promise<DbSeoSyncSnapshot[]> {
  try {
    const rows = await db
      .select()
      .from(seoSyncSnapshots)
      .orderBy(desc(seoSyncSnapshots.syncedAt))
      .limit(limit);
    return rows.map((r) => ({
      ...r,
      source: r.source as 'gsc' | 'ga4',
      syncedAt: r.syncedAt.toISOString(),
    }));
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    try {
      const raw = await fs.readFile(SNAPSHOTS_FILE, 'utf-8');
      const list = JSON.parse(raw) as DbSeoSyncSnapshot[];
      return Array.isArray(list) ? list.slice(0, limit) : [];
    } catch {
      return [];
    }
  }
}

// Resolves clean Tag Governance configuration for SSR HTML injection
export async function getActiveTrackingTagConfig(): Promise<{
  ga4MeasurementId: string;
  gtmContainerId: string;
  trackingMode: TrackingMode;
}> {
  try {
    const integrations = await getAllSeoIntegrations();
    const gtmState = integrations.gtm;
    const ga4State = integrations.ga4;

    const rawGa4 = (
      gtmState.measurementId ||
      ga4State.measurementId ||
      'G-L7QY655X25'
    ).trim();
    const rawGtm = (gtmState.containerId || '').trim();
    const ga4MeasurementId = isStrictGa4Id(rawGa4) ? rawGa4.toUpperCase() : 'G-L7QY655X25';
    const gtmContainerId = isStrictGtmId(rawGtm) ? rawGtm.toUpperCase() : '';

    let trackingMode: TrackingMode = gtmState.trackingMode || 'ga4_only';
    if (!gtmContainerId && trackingMode === 'gtm_only') {
      trackingMode = 'ga4_only';
    }
    return {
      ga4MeasurementId,
      gtmContainerId,
      trackingMode,
    };
  } catch {
    return {
      ga4MeasurementId: 'G-L7QY655X25',
      gtmContainerId: '',
      trackingMode: 'ga4_only',
    };
  }
}
