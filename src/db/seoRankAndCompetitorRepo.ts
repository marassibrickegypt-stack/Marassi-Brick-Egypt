import fs from 'node:fs/promises';
import path from 'node:path';
import { asc, desc, eq, isNull } from 'drizzle-orm';
import { db } from './index.ts';
import { getBaselineSeoKeywords } from './seed.ts';
import {
  seoBacklinks,
  seoCompetitorKeywords,
  seoCompetitors,
  seoIntegrations,
  seoKeywords,
  seoRankAlertRules,
  seoRankAlerts,
  seoRankSnapshots,
  seoSettings,
} from './schema.ts';
import {
  decryptSecret,
  encryptSecret,
  maskSecretHint,
} from '../lib/seoIntegrationsCore.ts';
import {
  EXTERNAL_PROVIDER_META,
  isVerifiedAuthoritySource,
  normalizeDomain,
  normalizePositionType,
  normalizeWebsiteUrl,
  evaluateRankDropAlerts,
} from '../lib/seoRankAndCompetitorCore.ts';
import { parsePositionHistory } from '../lib/seoIntelligence.ts';
import type {
  BacklinkLinkStatus,
  BacklinkLinkType,
  CompetitorContentAnalysis,
  CompetitorProviderMetrics,
  CompetitorTrackingStatus,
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
  RankPositionType,
} from '../types/marassi.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'seo-rank-competitors-fallback.json');

interface InternalExternalProvider {
  provider: ExternalSeoProviderId;
  encryptedKey: string;
  accountLogin: string;
  status: 'connected' | 'not_configured' | 'error';
  lastError: string;
  lastSyncAt: string | null;
}

interface RankCompetitorFallbackStore {
  snapshots: DbSeoRankSnapshot[];
  alertRule: DbSeoRankAlertRule;
  alerts: DbSeoRankAlert[];
  competitors: DbSeoCompetitor[];
  competitorKeywords: DbSeoCompetitorKeyword[];
  backlinks: DbSeoBacklink[];
  keywordOverrides: Record<number, Partial<DbSeoKeyword>>;
  externalProviders: Record<ExternalSeoProviderId, InternalExternalProvider>;
  nextIds: {
    snapshot: number;
    alert: number;
    competitor: number;
    competitorKeyword: number;
    backlink: number;
  };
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

function createEmptyStore(): RankCompetitorFallbackStore {
  const now = new Date().toISOString();
  return {
    snapshots: [],
    alertRule: {
      id: 1,
      name: 'Default Drop Alert',
      dropThreshold: 3,
      alertOnTop10Exit: true,
      alertOnOutOfIndex: true,
      enabled: true,
      updatedBy: 'system',
      updatedAt: now,
    },
    alerts: [],
    // STRICT ANTI-FABRICATION RULE: Never seed default competitors or default backlinks
    competitors: [],
    competitorKeywords: [],
    backlinks: [],
    keywordOverrides: {},
    externalProviders: {
      dataforseo: {
        provider: 'dataforseo',
        encryptedKey: '',
        accountLogin: '',
        status: 'not_configured',
        lastError: '',
        lastSyncAt: null,
      },
      serpapi: {
        provider: 'serpapi',
        encryptedKey: '',
        accountLogin: '',
        status: 'not_configured',
        lastError: '',
        lastSyncAt: null,
      },
      semrush: {
        provider: 'semrush',
        encryptedKey: '',
        accountLogin: '',
        status: 'not_configured',
        lastError: '',
        lastSyncAt: null,
      },
      ahrefs: {
        provider: 'ahrefs',
        encryptedKey: '',
        accountLogin: '',
        status: 'not_configured',
        lastError: '',
        lastSyncAt: null,
      },
    },
    nextIds: {
      snapshot: 1,
      alert: 1,
      competitor: 1,
      competitorKeyword: 1,
      backlink: 1,
    },
  };
}

async function readFallbackStore(): Promise<RankCompetitorFallbackStore> {
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<RankCompetitorFallbackStore>;
    const base = createEmptyStore();
    return {
      ...base,
      ...parsed,
      alertRule: parsed.alertRule || base.alertRule,
      externalProviders: {
        ...base.externalProviders,
        ...(parsed.externalProviders || {}),
      },
      nextIds: {
        ...base.nextIds,
        ...(parsed.nextIds || {}),
      },
    };
  } catch {
    return createEmptyStore();
  }
}

async function writeFallbackStore(store: RankCompetitorFallbackStore): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function serializeKeyword(row: typeof seoKeywords.$inferSelect): DbSeoKeyword {
  return {
    ...row,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeCompetitorRow(
  row: typeof seoCompetitors.$inferSelect,
  keywordsCount = 0,
  backlinksCount = 0
): DbSeoCompetitor {
  let providerMetrics: CompetitorProviderMetrics = {};
  let contentAnalysis: CompetitorContentAnalysis | null = null;
  try {
    const parsedPm = JSON.parse(row.providerMetricsJson || '{}');
    if (parsedPm && typeof parsedPm === 'object') providerMetrics = parsedPm;
  } catch {
    providerMetrics = {};
  }
  try {
    const parsedCa = JSON.parse(row.contentAnalysisJson || '{}');
    if (parsedCa && typeof parsedCa === 'object' && parsedCa.analyzedUrl) {
      contentAnalysis = parsedCa as CompetitorContentAnalysis;
    }
  } catch {
    contentAnalysis = null;
  }

  return {
    id: row.id,
    domain: row.domain,
    companyName: row.companyName,
    website: row.website,
    country: row.country,
    notes: row.notes,
    trackingStatus: row.trackingStatus,
    providerMetrics,
    contentAnalysis,
    keywordsCount,
    backlinksCount,
    lastAnalyzedAt: row.lastAnalyzedAt ? row.lastAnalyzedAt.toISOString() : null,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeBacklinkRow(row: typeof seoBacklinks.$inferSelect): DbSeoBacklink {
  return {
    id: row.id,
    competitorId: row.competitorId ?? null,
    referringDomain: row.referringDomain,
    backlinkUrl: row.backlinkUrl,
    anchorText: row.anchorText,
    targetUrl: row.targetUrl,
    linkType: row.linkType,
    firstSeen: row.firstSeen,
    lastSeen: row.lastSeen,
    linkStatus: row.linkStatus,
    domainAuthority: row.domainAuthority ?? null,
    dataSource: row.dataSource,
    notes: row.notes,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

// ========================
// Keywords Resilient Reader (supports offline rank tracking overrides)
// ========================
export async function listTrackedKeywordsResilient(): Promise<DbSeoKeyword[]> {
  try {
    const rows = await db
      .select()
      .from(seoKeywords)
      .orderBy(desc(seoKeywords.isPrimary), asc(seoKeywords.id));
    return rows.map(serializeKeyword);
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    return getBaselineSeoKeywords().map((base) => {
      const override = store.keywordOverrides[base.id];
      return {
        ...base,
        ...override,
        lastSyncedAt:
          override?.lastSyncedAt ??
          (base.lastSyncedAt ? base.lastSyncedAt.toISOString() : null),
        updatedAt: String(override?.updatedAt || base.updatedAt.toISOString()),
        createdAt: base.createdAt.toISOString(),
      };
    });
  }
}

export async function listSeoSettingsResilient(): Promise<DbSeoSetting[]> {
  try {
    const rows = await db.select().from(seoSettings).orderBy(asc(seoSettings.id));
    return rows.map((r) => ({
      ...r,
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
      updatedAt: r.updatedAt.toISOString(),
    }));
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    return [];
  }
}

// ========================
// External SEO Providers (Encrypted API Key Storage)
// ========================
function providerRowKey(provider: ExternalSeoProviderId): string {
  return `ext_${provider}`;
}

function formatProviderStatus(
  provider: ExternalSeoProviderId,
  encryptedKey: string,
  accountLogin: string,
  status: 'connected' | 'not_configured' | 'error',
  lastError: string,
  lastSyncAt: string | null
): ExternalSeoProviderStatus {
  const meta = EXTERNAL_PROVIDER_META.find((m) => m.provider === provider)!;
  const plain = encryptedKey ? decryptSecret(encryptedKey) : '';
  return {
    provider,
    label: meta.label,
    supportsRankTracking: meta.supportsRankTracking,
    supportsCompetitors: meta.supportsCompetitors,
    supportsBacklinks: meta.supportsBacklinks,
    configured: Boolean(plain),
    apiKeyHint: plain ? maskSecretHint(plain) : '',
    accountLoginHint: accountLogin ? accountLogin : undefined,
    status: plain ? status : 'not_configured',
    lastError,
    lastSyncAt,
  };
}

export async function getExternalProvidersStatus(): Promise<ExternalSeoProviderStatus[]> {
  try {
    const rows = await db.select().from(seoIntegrations);
    const byKey = new Map(rows.map((r) => [r.provider, r]));
    return EXTERNAL_PROVIDER_META.map((meta) => {
      const match = byKey.get(providerRowKey(meta.provider));
      if (!match) {
        return formatProviderStatus(meta.provider, '', '', 'not_configured', '', null);
      }
      let accountLogin = '';
      try {
        const cfg = JSON.parse(match.configJson || '{}') as { accountLogin?: string };
        accountLogin = String(cfg.accountLogin || '');
      } catch {
        accountLogin = '';
      }
      const st: 'connected' | 'not_configured' | 'error' =
        match.status === 'error'
          ? 'error'
          : match.encryptedSecret
            ? 'connected'
            : 'not_configured';
      return formatProviderStatus(
        meta.provider,
        match.encryptedSecret,
        accountLogin,
        st,
        match.lastError,
        match.lastSyncAt ? match.lastSyncAt.toISOString() : null
      );
    });
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    return EXTERNAL_PROVIDER_META.map((meta) => {
      const rec = store.externalProviders[meta.provider];
      return formatProviderStatus(
        meta.provider,
        rec.encryptedKey,
        rec.accountLogin,
        rec.status,
        rec.lastError,
        rec.lastSyncAt
      );
    });
  }
}

export async function getDecryptedExternalProviderKey(
  provider: ExternalSeoProviderId
): Promise<{ apiKey: string; accountLogin: string }> {
  try {
    const [row] = await db
      .select()
      .from(seoIntegrations)
      .where(eq(seoIntegrations.provider, providerRowKey(provider)))
      .limit(1);
    if (!row || !row.encryptedSecret) return { apiKey: '', accountLogin: '' };
    let accountLogin = '';
    try {
      const cfg = JSON.parse(row.configJson || '{}') as { accountLogin?: string };
      accountLogin = String(cfg.accountLogin || '');
    } catch {
      accountLogin = '';
    }
    return {
      apiKey: decryptSecret(row.encryptedSecret),
      accountLogin,
    };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const rec = store.externalProviders[provider];
    return {
      apiKey: rec?.encryptedKey ? decryptSecret(rec.encryptedKey) : '',
      accountLogin: rec?.accountLogin || '',
    };
  }
}

export async function saveExternalProviderCredentials(params: {
  provider: ExternalSeoProviderId;
  apiKey?: string;
  accountLogin?: string;
  clearKey?: boolean;
  actorEmail: string;
}): Promise<ExternalSeoProviderStatus> {
  const key = providerRowKey(params.provider);
  const encrypted = params.clearKey
    ? ''
    : params.apiKey?.trim()
      ? encryptSecret(params.apiKey.trim())
      : undefined;
  const loginClean = (params.accountLogin || '').trim();

  try {
    const [existing] = await db
      .select()
      .from(seoIntegrations)
      .where(eq(seoIntegrations.provider, key))
      .limit(1);

    const nextEncrypted =
      encrypted !== undefined ? encrypted : existing?.encryptedSecret || '';
    const nextStatus = nextEncrypted ? 'connected' : 'not_configured';

    if (existing) {
      await db
        .update(seoIntegrations)
        .set({
          encryptedSecret: nextEncrypted,
          status: nextStatus,
          apiStatus: nextEncrypted ? 'healthy' : 'not_configured',
          lastError: '',
          configJson: JSON.stringify({ accountLogin: loginClean }),
          updatedBy: params.actorEmail,
          updatedAt: new Date(),
        })
        .where(eq(seoIntegrations.id, existing.id));
    } else {
      await db.insert(seoIntegrations).values({
        provider: key,
        status: nextStatus,
        apiStatus: nextEncrypted ? 'healthy' : 'not_configured',
        encryptedSecret: nextEncrypted,
        configJson: JSON.stringify({ accountLogin: loginClean }),
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      });
    }

    return formatProviderStatus(
      params.provider,
      nextEncrypted,
      loginClean,
      nextEncrypted ? 'connected' : 'not_configured',
      '',
      existing?.lastSyncAt ? existing.lastSyncAt.toISOString() : null
    );
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const cur = store.externalProviders[params.provider];
    const nextEncrypted =
      encrypted !== undefined ? encrypted : cur?.encryptedKey || '';
    store.externalProviders[params.provider] = {
      provider: params.provider,
      encryptedKey: nextEncrypted,
      accountLogin: loginClean,
      status: nextEncrypted ? 'connected' : 'not_configured',
      lastError: '',
      lastSyncAt: cur?.lastSyncAt || null,
    };
    await writeFallbackStore(store);
    return formatProviderStatus(
      params.provider,
      nextEncrypted,
      loginClean,
      nextEncrypted ? 'connected' : 'not_configured',
      '',
      cur?.lastSyncAt || null
    );
  }
}

export async function markExternalProviderSyncResult(params: {
  provider: ExternalSeoProviderId;
  error?: string;
  actorEmail: string;
}) {
  const now = new Date();
  const key = providerRowKey(params.provider);
  try {
    await db
      .update(seoIntegrations)
      .set({
        status: params.error ? 'error' : 'connected',
        lastError: params.error || '',
        lastSyncAt: params.error ? undefined : now,
        updatedBy: params.actorEmail,
        updatedAt: now,
      })
      .where(eq(seoIntegrations.provider, key));
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const rec = store.externalProviders[params.provider];
    if (rec) {
      rec.status = params.error ? 'error' : 'connected';
      rec.lastError = params.error || '';
      if (!params.error) rec.lastSyncAt = now.toISOString();
      await writeFallbackStore(store);
    }
  }
}

// ========================
// Rank Snapshots & Drop Alerts Repository
// ========================
export async function getRankAlertRule(): Promise<DbSeoRankAlertRule> {
  try {
    const [rule] = await db.select().from(seoRankAlertRules).limit(1);
    if (rule) {
      return {
        ...rule,
        updatedAt: rule.updatedAt.toISOString(),
      };
    }
    const [created] = await db
      .insert(seoRankAlertRules)
      .values({
        name: 'Default Drop Alert',
        dropThreshold: 3,
        alertOnTop10Exit: true,
        alertOnOutOfIndex: true,
        enabled: true,
        updatedBy: 'system',
      })
      .returning();
    return { ...created, updatedAt: created.updatedAt.toISOString() };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    return store.alertRule;
  }
}

export async function updateRankAlertRule(params: {
  dropThreshold?: number;
  alertOnTop10Exit?: boolean;
  alertOnOutOfIndex?: boolean;
  enabled?: boolean;
  actorEmail: string;
}): Promise<DbSeoRankAlertRule> {
  const dropThreshold = Math.max(1, Math.min(50, Math.round(Number(params.dropThreshold ?? 3))));
  try {
    const existing = await getRankAlertRule();
    const [updated] = await db
      .update(seoRankAlertRules)
      .set({
        dropThreshold,
        alertOnTop10Exit:
          typeof params.alertOnTop10Exit === 'boolean'
            ? params.alertOnTop10Exit
            : existing.alertOnTop10Exit,
        alertOnOutOfIndex:
          typeof params.alertOnOutOfIndex === 'boolean'
            ? params.alertOnOutOfIndex
            : existing.alertOnOutOfIndex,
        enabled:
          typeof params.enabled === 'boolean' ? params.enabled : existing.enabled,
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .where(eq(seoRankAlertRules.id, existing.id))
      .returning();
    return { ...updated, updatedAt: updated.updatedAt.toISOString() };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    store.alertRule = {
      ...store.alertRule,
      dropThreshold,
      alertOnTop10Exit:
        typeof params.alertOnTop10Exit === 'boolean'
          ? params.alertOnTop10Exit
          : store.alertRule.alertOnTop10Exit,
      alertOnOutOfIndex:
        typeof params.alertOnOutOfIndex === 'boolean'
          ? params.alertOnOutOfIndex
          : store.alertRule.alertOnOutOfIndex,
      enabled:
        typeof params.enabled === 'boolean'
          ? params.enabled
          : store.alertRule.enabled,
      updatedBy: params.actorEmail,
      updatedAt: new Date().toISOString(),
    };
    await writeFallbackStore(store);
    return store.alertRule;
  }
}

export async function listRankSnapshots(): Promise<DbSeoRankSnapshot[]> {
  try {
    const rows = await db
      .select()
      .from(seoRankSnapshots)
      .orderBy(desc(seoRankSnapshots.recordedDate), desc(seoRankSnapshots.id))
      .limit(1000);
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    return [...store.snapshots].sort(
      (a, b) => b.recordedDate.localeCompare(a.recordedDate) || b.id - a.id
    );
  }
}

export async function listRankAlerts(): Promise<DbSeoRankAlert[]> {
  try {
    const rows = await db
      .select()
      .from(seoRankAlerts)
      .orderBy(desc(seoRankAlerts.createdAt), desc(seoRankAlerts.id))
      .limit(200);
    return rows.map((r) => ({
      ...r,
      acknowledgedAt: r.acknowledgedAt ? r.acknowledgedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    return [...store.alerts].sort((a, b) => b.id - a.id);
  }
}

export async function updateRankAlertStatus(params: {
  id: number;
  status: 'open' | 'acknowledged' | 'resolved';
  actorEmail: string;
}): Promise<DbSeoRankAlert | null> {
  try {
    const [updated] = await db
      .update(seoRankAlerts)
      .set({
        status: params.status,
        acknowledgedBy: params.actorEmail,
        acknowledgedAt: new Date(),
      })
      .where(eq(seoRankAlerts.id, params.id))
      .returning();
    if (!updated) return null;
    return {
      ...updated,
      acknowledgedAt: updated.acknowledgedAt ? updated.acknowledgedAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const target = store.alerts.find((a) => a.id === params.id);
    if (!target) return null;
    target.status = params.status;
    target.acknowledgedBy = params.actorEmail;
    target.acknowledgedAt = new Date().toISOString();
    await writeFallbackStore(store);
    return target;
  }
}

export interface RecordRankSnapshotInput {
  keywordId?: number | null;
  keyword: string;
  targetRoute?: string;
  language?: string;
  country?: string;
  city?: string;
  rankPosition: number;
  positionType?: RankPositionType;
  provider?: string;
  clicks?: number;
  impressions?: number;
  ctr?: number;
  recordedDate?: string;
}

export async function recordRankSnapshotsBatch(params: {
  entries: RecordRankSnapshotInput[];
  actorEmail: string;
}): Promise<{ recordedCount: number; alertsTriggeredCount: number }> {
  const rule = await getRankAlertRule();
  const existingKeywords = await listTrackedKeywordsResilient();
  const existingSnapshots = await listRankSnapshots();

  const kwById = new Map(existingKeywords.map((k) => [k.id, k]));
  const kwByLower = new Map(
    existingKeywords.map((k) => [k.keyword.trim().toLowerCase(), k])
  );

  let recordedCount = 0;
  let alertsTriggeredCount = 0;
  const now = new Date();
  const defaultDate = now.toISOString().slice(0, 10);

  // Track previous position helper across snapshots & keyword baseline
  const findPrevPosition = (
    kwId: number | null,
    kwText: string,
    recordedDate: string
  ): number | null => {
    const prevSnaps = existingSnapshots.filter(
      (s) =>
        ((kwId && s.keywordId === kwId) ||
          s.keyword.trim().toLowerCase() === kwText.trim().toLowerCase()) &&
        s.recordedDate <= recordedDate
    );
    if (prevSnaps.length > 0) {
      const sorted = [...prevSnaps].sort(
        (a, b) => b.recordedDate.localeCompare(a.recordedDate) || b.id - a.id
      );
      if (sorted[0].recordedDate < recordedDate || sorted.length === 1) {
        return sorted[0].rankPosition > 0 ? sorted[0].rankPosition : null;
      }
      if (sorted.length > 1) {
        return sorted[1].rankPosition > 0 ? sorted[1].rankPosition : null;
      }
    }
    const kwMatch =
      (kwId ? kwById.get(kwId) : undefined) ||
      kwByLower.get(kwText.trim().toLowerCase());
    return kwMatch && kwMatch.currentRank > 0 ? kwMatch.currentRank : null;
  };

  try {
    for (const item of params.entries) {
      const kwClean = String(item.keyword || '').trim();
      if (!kwClean) continue;
      const kwMatch =
        (item.keywordId ? kwById.get(item.keywordId) : undefined) ||
        kwByLower.get(kwClean.toLowerCase());
      const recordedDate =
        item.recordedDate && /^\d{4}-\d{2}-\d{2}$/.test(item.recordedDate)
          ? item.recordedDate
          : defaultDate;
      const provider = String(item.provider || 'Manual').trim() || 'Manual';
      const positionType = normalizePositionType(provider, item.positionType);
      const posVal = Math.max(0, Number(item.rankPosition || 0));
      const prevPos = findPrevPosition(kwMatch?.id ?? null, kwClean, recordedDate);

      const language =
        item.language || kwMatch?.language || (/[\u0600-\u06FF]/.test(kwClean) ? 'ar' : 'en');
      const country = (item.country || kwMatch?.country || 'EG').toUpperCase();
      const city = item.city ?? kwMatch?.city ?? '';
      const targetRoute = item.targetRoute || kwMatch?.targetRoute || '/';

      const [inserted] = await db
        .insert(seoRankSnapshots)
        .values({
          keywordId: kwMatch?.id ?? null,
          keyword: kwClean,
          targetRoute,
          language,
          country,
          city,
          rankPosition: posVal,
          previousPosition: prevPos,
          positionType,
          provider,
          clicks: Math.max(0, Math.round(item.clicks ?? 0)),
          impressions: Math.max(0, Math.round(item.impressions ?? 0)),
          ctr: Math.max(0, Number(item.ctr ?? 0)),
          recordedDate,
          recordedBy: params.actorEmail,
        })
        .returning();

      existingSnapshots.unshift({
        ...inserted,
        createdAt: inserted.createdAt.toISOString(),
      });
      recordedCount += 1;

      if (kwMatch) {
        const roundedRank = posVal > 0 ? Math.round(posVal) : 0;
        const hist = parsePositionHistory(kwMatch.positionHistoryJson);
        const safeClicks = Math.max(0, Math.round(item.clicks ?? kwMatch.clicks ?? 0));
        const safeImpr = Math.max(0, Math.round(item.impressions ?? kwMatch.impressions ?? 0));
        const nextHist =
          roundedRank > 0
            ? [
                ...hist.filter((p) => p.date !== recordedDate),
                {
                  date: recordedDate,
                  position: roundedRank,
                  clicks: safeClicks,
                  impressions: safeImpr,
                  source: provider,
                },
              ].slice(-60)
            : hist;

        await db
          .update(seoKeywords)
          .set({
            previousRank: prevPos ? Math.round(prevPos) : (kwMatch.previousRank ?? 0),
            currentRank: roundedRank,
            clicks: safeClicks,
            impressions: safeImpr,
            ctr: item.ctr !== undefined ? Number(item.ctr) : (kwMatch.ctr ?? 0),
            dataSource: provider,
            positionHistoryJson: JSON.stringify(nextHist),
            lastSyncedAt: now,
            updatedAt: now,
          })
          .where(eq(seoKeywords.id, kwMatch.id));
      }

      const generatedAlerts = evaluateRankDropAlerts({
        keywordId: kwMatch?.id ?? null,
        keyword: kwClean,
        oldPosition: prevPos,
        newPosition: posVal,
        positionType,
        language,
        country,
        city,
        rule,
      });

      for (const al of generatedAlerts) {
        await db.insert(seoRankAlerts).values({
          ...al,
          status: 'open',
        });
        alertsTriggeredCount += 1;
      }
    }

    return { recordedCount, alertsTriggeredCount };
  } catch (err) {
    if (!isDbOffline(err)) throw err;

    const store = await readFallbackStore();
    for (const item of params.entries) {
      const kwClean = String(item.keyword || '').trim();
      if (!kwClean) continue;
      const kwMatch =
        (item.keywordId ? kwById.get(item.keywordId) : undefined) ||
        kwByLower.get(kwClean.toLowerCase());
      const recordedDate =
        item.recordedDate && /^\d{4}-\d{2}-\d{2}$/.test(item.recordedDate)
          ? item.recordedDate
          : defaultDate;
      const provider = String(item.provider || 'Manual').trim() || 'Manual';
      const positionType = normalizePositionType(provider, item.positionType);
      const posVal = Math.max(0, Number(item.rankPosition || 0));
      const prevPos = findPrevPosition(kwMatch?.id ?? null, kwClean, recordedDate);
      const language =
        item.language || kwMatch?.language || (/[\u0600-\u06FF]/.test(kwClean) ? 'ar' : 'en');
      const country = (item.country || kwMatch?.country || 'EG').toUpperCase();
      const city = item.city ?? kwMatch?.city ?? '';
      const targetRoute = item.targetRoute || kwMatch?.targetRoute || '/';

      const snap: DbSeoRankSnapshot = {
        id: store.nextIds.snapshot++,
        keywordId: kwMatch?.id ?? null,
        keyword: kwClean,
        targetRoute,
        language,
        country,
        city,
        rankPosition: posVal,
        previousPosition: prevPos,
        positionType,
        provider,
        clicks: Math.max(0, Math.round(item.clicks ?? 0)),
        impressions: Math.max(0, Math.round(item.impressions ?? 0)),
        ctr: Math.max(0, Number(item.ctr ?? 0)),
        recordedDate,
        recordedBy: params.actorEmail,
        createdAt: now.toISOString(),
      };
      store.snapshots.unshift(snap);
      existingSnapshots.unshift(snap);
      recordedCount += 1;

      if (kwMatch) {
        const roundedRank = posVal > 0 ? Math.round(posVal) : 0;
        const hist = parsePositionHistory(
          store.keywordOverrides[kwMatch.id]?.positionHistoryJson ??
            kwMatch.positionHistoryJson
        );
        const safeClicks = Math.max(0, Math.round(item.clicks ?? kwMatch.clicks ?? 0));
        const safeImpr = Math.max(0, Math.round(item.impressions ?? kwMatch.impressions ?? 0));
        const nextHist =
          roundedRank > 0
            ? [
                ...hist.filter((p) => p.date !== recordedDate),
                {
                  date: recordedDate,
                  position: roundedRank,
                  clicks: safeClicks,
                  impressions: safeImpr,
                  source: provider,
                },
              ].slice(-60)
            : hist;

        store.keywordOverrides[kwMatch.id] = {
          ...store.keywordOverrides[kwMatch.id],
          previousRank: prevPos ? Math.round(prevPos) : (kwMatch.previousRank ?? 0),
          currentRank: roundedRank,
          clicks: safeClicks,
          impressions: safeImpr,
          ctr: item.ctr !== undefined ? Number(item.ctr) : (kwMatch.ctr ?? 0),
          dataSource: provider,
          positionHistoryJson: JSON.stringify(nextHist),
          lastSyncedAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
      }

      const generatedAlerts = evaluateRankDropAlerts({
        keywordId: kwMatch?.id ?? null,
        keyword: kwClean,
        oldPosition: prevPos,
        newPosition: posVal,
        positionType,
        language,
        country,
        city,
        rule,
      });

      for (const al of generatedAlerts) {
        store.alerts.unshift({
          id: store.nextIds.alert++,
          ...al,
          status: 'open',
          acknowledgedBy: '',
          acknowledgedAt: null,
          createdAt: now.toISOString(),
        });
        alertsTriggeredCount += 1;
      }
    }
    await writeFallbackStore(store);
    return { recordedCount, alertsTriggeredCount };
  }
}

// ========================
// Competitors Registry, Keywords & Content Analysis Repository
// ========================
export async function listCompetitorsAndKeywords(): Promise<{
  competitors: DbSeoCompetitor[];
  competitorKeywords: DbSeoCompetitorKeyword[];
}> {
  try {
    const [compRows, kwRows, blRows] = await Promise.all([
      db.select().from(seoCompetitors).orderBy(asc(seoCompetitors.id)),
      db.select().from(seoCompetitorKeywords).orderBy(asc(seoCompetitorKeywords.position)),
      db.select().from(seoBacklinks),
    ]);

    const kwCountMap = new Map<number, number>();
    for (const k of kwRows) {
      kwCountMap.set(k.competitorId, (kwCountMap.get(k.competitorId) || 0) + 1);
    }
    const blCountMap = new Map<number, number>();
    for (const b of blRows) {
      if (b.competitorId) {
        blCountMap.set(b.competitorId, (blCountMap.get(b.competitorId) || 0) + 1);
      }
    }

    const compDomainMap = new Map(compRows.map((c) => [c.id, c.domain]));

    return {
      competitors: compRows.map((r) =>
        serializeCompetitorRow(
          r,
          kwCountMap.get(r.id) || 0,
          blCountMap.get(r.id) || 0
        )
      ),
      competitorKeywords: kwRows.map((k) => ({
        ...k,
        competitorDomain: compDomainMap.get(k.competitorId) || '',
        searchVolume: k.searchVolume ?? null,
        keywordDifficulty: k.keywordDifficulty ?? null,
        estimatedTraffic: k.estimatedTraffic ?? null,
        capturedAt: k.capturedAt.toISOString(),
      })),
    };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const kwCountMap = new Map<number, number>();
    for (const k of store.competitorKeywords) {
      kwCountMap.set(k.competitorId, (kwCountMap.get(k.competitorId) || 0) + 1);
    }
    const blCountMap = new Map<number, number>();
    for (const b of store.backlinks) {
      if (b.competitorId) {
        blCountMap.set(b.competitorId, (blCountMap.get(b.competitorId) || 0) + 1);
      }
    }
    const compDomainMap = new Map(store.competitors.map((c) => [c.id, c.domain]));
    return {
      competitors: store.competitors.map((c) => ({
        ...c,
        keywordsCount: kwCountMap.get(c.id) || 0,
        backlinksCount: blCountMap.get(c.id) || 0,
      })),
      competitorKeywords: store.competitorKeywords.map((k) => ({
        ...k,
        competitorDomain: compDomainMap.get(k.competitorId) || '',
      })),
    };
  }
}

export async function createCompetitor(params: {
  domain: string;
  companyName: string;
  website?: string;
  country?: string;
  notes?: string;
  trackingStatus?: CompetitorTrackingStatus;
  actorEmail: string;
}): Promise<DbSeoCompetitor> {
  const domain = normalizeDomain(params.domain || params.website || '');
  const companyName = String(params.companyName || '').trim();
  if (!domain) throw new Error('Competitor Domain is required.');
  if (!companyName) throw new Error('Competitor Company Name is required.');
  const website = normalizeWebsiteUrl(params.website || '', domain);
  const country = (params.country || 'EG').trim().toUpperCase() || 'EG';
  const notes = String(params.notes || '').trim();
  const trackingStatus: CompetitorTrackingStatus =
    params.trackingStatus === 'paused' || params.trackingStatus === 'archived'
      ? params.trackingStatus
      : 'active';

  try {
    const [created] = await db
      .insert(seoCompetitors)
      .values({
        domain,
        companyName,
        website,
        country,
        notes,
        trackingStatus,
        createdBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .returning();
    return serializeCompetitorRow(created, 0, 0);
  } catch (err) {
    if (!isDbOffline(err)) {
      if (String((err as { code?: string })?.code) === '23505') {
        throw new Error(`Competitor domain "${domain}" is already registered.`);
      }
      throw err;
    }
    const store = await readFallbackStore();
    if (store.competitors.some((c) => c.domain === domain)) {
      throw new Error(`Competitor domain "${domain}" is already registered.`);
    }
    const now = new Date().toISOString();
    const rec: DbSeoCompetitor = {
      id: store.nextIds.competitor++,
      domain,
      companyName,
      website,
      country,
      notes,
      trackingStatus,
      providerMetrics: {},
      contentAnalysis: null,
      keywordsCount: 0,
      backlinksCount: 0,
      lastAnalyzedAt: null,
      createdBy: params.actorEmail,
      updatedAt: now,
      createdAt: now,
    };
    store.competitors.push(rec);
    await writeFallbackStore(store);
    return rec;
  }
}

export async function updateCompetitor(
  id: number,
  params: Partial<{
    domain: string;
    companyName: string;
    website: string;
    country: string;
    notes: string;
    trackingStatus: CompetitorTrackingStatus;
    providerMetrics: CompetitorProviderMetrics;
    contentAnalysis: CompetitorContentAnalysis;
  }>
): Promise<DbSeoCompetitor | null> {
  try {
    const [existing] = await db
      .select()
      .from(seoCompetitors)
      .where(eq(seoCompetitors.id, id))
      .limit(1);
    if (!existing) return null;

    const patch: Partial<typeof seoCompetitors.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (typeof params.domain === 'string' && params.domain.trim()) {
      patch.domain = normalizeDomain(params.domain);
    }
    if (typeof params.companyName === 'string' && params.companyName.trim()) {
      patch.companyName = params.companyName.trim();
    }
    if (typeof params.website === 'string' && params.website.trim()) {
      patch.website = normalizeWebsiteUrl(params.website, patch.domain || existing.domain);
    }
    if (typeof params.country === 'string') {
      patch.country = params.country.trim().toUpperCase() || 'EG';
    }
    if (typeof params.notes === 'string') {
      patch.notes = params.notes.trim();
    }
    if (
      params.trackingStatus === 'active' ||
      params.trackingStatus === 'paused' ||
      params.trackingStatus === 'archived'
    ) {
      patch.trackingStatus = params.trackingStatus;
    }
    if (params.providerMetrics) {
      patch.providerMetricsJson = JSON.stringify(params.providerMetrics);
    }
    if (params.contentAnalysis) {
      patch.contentAnalysisJson = JSON.stringify(params.contentAnalysis);
      patch.lastAnalyzedAt = new Date();
    }

    const [updated] = await db
      .update(seoCompetitors)
      .set(patch)
      .where(eq(seoCompetitors.id, id))
      .returning();
    return updated ? serializeCompetitorRow(updated) : null;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const target = store.competitors.find((c) => c.id === id);
    if (!target) return null;
    if (typeof params.domain === 'string' && params.domain.trim()) {
      target.domain = normalizeDomain(params.domain);
    }
    if (typeof params.companyName === 'string' && params.companyName.trim()) {
      target.companyName = params.companyName.trim();
    }
    if (typeof params.website === 'string' && params.website.trim()) {
      target.website = normalizeWebsiteUrl(params.website, target.domain);
    }
    if (typeof params.country === 'string') {
      target.country = params.country.trim().toUpperCase() || 'EG';
    }
    if (typeof params.notes === 'string') target.notes = params.notes.trim();
    if (
      params.trackingStatus === 'active' ||
      params.trackingStatus === 'paused' ||
      params.trackingStatus === 'archived'
    ) {
      target.trackingStatus = params.trackingStatus;
    }
    if (params.providerMetrics) target.providerMetrics = params.providerMetrics;
    if (params.contentAnalysis) {
      target.contentAnalysis = params.contentAnalysis;
      target.lastAnalyzedAt = new Date().toISOString();
    }
    target.updatedAt = new Date().toISOString();
    await writeFallbackStore(store);
    return target;
  }
}

export async function deleteCompetitor(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(seoCompetitors)
      .where(eq(seoCompetitors.id, id))
      .returning();
    return deleted.length > 0;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const before = store.competitors.length;
    store.competitors = store.competitors.filter((c) => c.id !== id);
    store.competitorKeywords = store.competitorKeywords.filter(
      (k) => k.competitorId !== id
    );
    store.backlinks = store.backlinks.filter((b) => b.competitorId !== id);
    if (store.competitors.length === before) return false;
    await writeFallbackStore(store);
    return true;
  }
}

export async function upsertCompetitorKeywords(params: {
  competitorId: number;
  rows: Array<{
    keyword: string;
    language?: string;
    country?: string;
    position: number;
    searchVolume?: number | null;
    keywordDifficulty?: number | null;
    competitorUrl?: string;
    estimatedTraffic?: number | null;
    dataSource?: string;
  }>;
}): Promise<{ insertedCount: number; updatedCount: number }> {
  let insertedCount = 0;
  let updatedCount = 0;
  const now = new Date();

  try {
    const existing = await db
      .select()
      .from(seoCompetitorKeywords)
      .where(eq(seoCompetitorKeywords.competitorId, params.competitorId));
    const byLower = new Map(
      existing.map((r) => [r.keyword.trim().toLowerCase(), r])
    );

    for (const r of params.rows) {
      const kwClean = String(r.keyword || '').trim();
      const pos = Math.round(Number(r.position));
      if (!kwClean || !Number.isFinite(pos) || pos <= 0) continue;
      const source = (r.dataSource || 'Manual Import').trim();
      const verified = isVerifiedAuthoritySource(source);
      const match = byLower.get(kwClean.toLowerCase());
      if (match) {
        await db
          .update(seoCompetitorKeywords)
          .set({
            position: pos,
            searchVolume: verified ? (r.searchVolume ?? null) : null,
            keywordDifficulty: verified ? (r.keywordDifficulty ?? null) : null,
            competitorUrl: (r.competitorUrl || '').trim(),
            estimatedTraffic: verified ? (r.estimatedTraffic ?? null) : null,
            dataSource: source,
            capturedAt: now,
          })
          .where(eq(seoCompetitorKeywords.id, match.id));
        updatedCount += 1;
      } else {
        const [created] = await db
          .insert(seoCompetitorKeywords)
          .values({
            competitorId: params.competitorId,
            keyword: kwClean,
            language:
              r.language || (/[\u0600-\u06FF]/.test(kwClean) ? 'ar' : 'en'),
            country: (r.country || 'EG').toUpperCase(),
            position: pos,
            searchVolume: verified ? (r.searchVolume ?? null) : null,
            keywordDifficulty: verified ? (r.keywordDifficulty ?? null) : null,
            competitorUrl: (r.competitorUrl || '').trim(),
            estimatedTraffic: verified ? (r.estimatedTraffic ?? null) : null,
            dataSource: source,
            capturedAt: now,
          })
          .returning();
        byLower.set(kwClean.toLowerCase(), created);
        insertedCount += 1;
      }
    }
    return { insertedCount, updatedCount };
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    for (const r of params.rows) {
      const kwClean = String(r.keyword || '').trim();
      const pos = Math.round(Number(r.position));
      if (!kwClean || !Number.isFinite(pos) || pos <= 0) continue;
      const source = (r.dataSource || 'Manual Import').trim();
      const verified = isVerifiedAuthoritySource(source);
      const match = store.competitorKeywords.find(
        (k) =>
          k.competitorId === params.competitorId &&
          k.keyword.trim().toLowerCase() === kwClean.toLowerCase()
      );
      if (match) {
        match.position = pos;
        match.searchVolume = verified ? (r.searchVolume ?? null) : null;
        match.keywordDifficulty = verified ? (r.keywordDifficulty ?? null) : null;
        match.competitorUrl = (r.competitorUrl || '').trim();
        match.estimatedTraffic = verified ? (r.estimatedTraffic ?? null) : null;
        match.dataSource = source;
        match.capturedAt = now.toISOString();
        updatedCount += 1;
      } else {
        store.competitorKeywords.push({
          id: store.nextIds.competitorKeyword++,
          competitorId: params.competitorId,
          keyword: kwClean,
          language:
            r.language || (/[\u0600-\u06FF]/.test(kwClean) ? 'ar' : 'en'),
          country: (r.country || 'EG').toUpperCase(),
          position: pos,
          searchVolume: verified ? (r.searchVolume ?? null) : null,
          keywordDifficulty: verified ? (r.keywordDifficulty ?? null) : null,
          competitorUrl: (r.competitorUrl || '').trim(),
          estimatedTraffic: verified ? (r.estimatedTraffic ?? null) : null,
          dataSource: source,
          capturedAt: now.toISOString(),
        });
        insertedCount += 1;
      }
    }
    await writeFallbackStore(store);
    return { insertedCount, updatedCount };
  }
}

// ========================
// Backlinks Manager Repository (Empty by Default)
// ========================
export async function listBacklinks(options?: {
  competitorId?: number | null;
  includeCompetitors?: boolean;
}): Promise<DbSeoBacklink[]> {
  try {
    let rows: Array<typeof seoBacklinks.$inferSelect>;
    if (options?.includeCompetitors) {
      rows = await db
        .select()
        .from(seoBacklinks)
        .orderBy(desc(seoBacklinks.updatedAt), desc(seoBacklinks.id));
    } else if (options?.competitorId) {
      rows = await db
        .select()
        .from(seoBacklinks)
        .where(eq(seoBacklinks.competitorId, options.competitorId))
        .orderBy(desc(seoBacklinks.updatedAt), desc(seoBacklinks.id));
    } else {
      rows = await db
        .select()
        .from(seoBacklinks)
        .where(isNull(seoBacklinks.competitorId))
        .orderBy(desc(seoBacklinks.updatedAt), desc(seoBacklinks.id));
    }
    return rows.map(serializeBacklinkRow);
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    return store.backlinks
      .filter((b) => {
        if (options?.includeCompetitors) return true;
        if (options?.competitorId) return b.competitorId === options.competitorId;
        return b.competitorId === null;
      })
      .sort((a, b) => b.id - a.id);
  }
}

export interface BacklinkUpsertInput {
  competitorId?: number | null;
  referringDomain?: string;
  backlinkUrl: string;
  anchorText?: string;
  targetUrl?: string;
  linkType?: BacklinkLinkType;
  firstSeen?: string;
  lastSeen?: string;
  linkStatus?: BacklinkLinkStatus;
  domainAuthority?: number | null;
  dataSource?: string;
  notes?: string;
}

export async function createBacklink(
  input: BacklinkUpsertInput,
  actorEmail: string
): Promise<DbSeoBacklink> {
  const backlinkUrl = String(input.backlinkUrl || '').trim();
  if (!backlinkUrl) throw new Error('Backlink URL is required.');
  const referringDomain =
    normalizeDomain(input.referringDomain || '') || normalizeDomain(backlinkUrl);
  if (!referringDomain) throw new Error('Referring Domain could not be determined.');

  const targetUrl = String(input.targetUrl || '/').trim() || '/';
  const linkType: BacklinkLinkType =
    input.linkType === 'nofollow' ||
    input.linkType === 'sponsored' ||
    input.linkType === 'ugc'
      ? input.linkType
      : 'dofollow';
  const linkStatus: BacklinkLinkStatus =
    input.linkStatus === 'lost' ||
    input.linkStatus === 'broken' ||
    input.linkStatus === 'pending'
      ? input.linkStatus
      : 'active';

  const today = new Date().toISOString().slice(0, 10);
  const firstSeen = (input.firstSeen || today).trim();
  const lastSeen = (input.lastSeen || today).trim();
  const dataSource = String(input.dataSource || 'Manual').trim() || 'Manual';
  const verifiedDaSource = isVerifiedAuthoritySource(dataSource);
  const rawDa =
    verifiedDaSource &&
    input.domainAuthority !== null &&
    input.domainAuthority !== undefined &&
    Number.isFinite(Number(input.domainAuthority))
      ? Math.max(0, Math.min(100, Math.round(Number(input.domainAuthority))))
      : null;

  try {
    const [created] = await db
      .insert(seoBacklinks)
      .values({
        competitorId: input.competitorId ?? null,
        referringDomain,
        backlinkUrl,
        anchorText: String(input.anchorText || '').trim(),
        targetUrl,
        linkType,
        firstSeen,
        lastSeen,
        linkStatus,
        domainAuthority: rawDa,
        dataSource,
        notes: String(input.notes || '').trim(),
        createdBy: actorEmail,
        updatedAt: new Date(),
      })
      .returning();
    return serializeBacklinkRow(created);
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const now = new Date().toISOString();
    const rec: DbSeoBacklink = {
      id: store.nextIds.backlink++,
      competitorId: input.competitorId ?? null,
      referringDomain,
      backlinkUrl,
      anchorText: String(input.anchorText || '').trim(),
      targetUrl,
      linkType,
      firstSeen,
      lastSeen,
      linkStatus,
      domainAuthority: rawDa,
      dataSource,
      notes: String(input.notes || '').trim(),
      createdBy: actorEmail,
      updatedAt: now,
      createdAt: now,
    };
    store.backlinks.unshift(rec);
    await writeFallbackStore(store);
    return rec;
  }
}

export async function updateBacklink(
  id: number,
  input: Partial<BacklinkUpsertInput>
): Promise<DbSeoBacklink | null> {
  try {
    const [existing] = await db
      .select()
      .from(seoBacklinks)
      .where(eq(seoBacklinks.id, id))
      .limit(1);
    if (!existing) return null;

    const effectiveSource =
      typeof input.dataSource === 'string' && input.dataSource.trim()
        ? input.dataSource.trim()
        : existing.dataSource;
    const verified = isVerifiedAuthoritySource(effectiveSource);

    const patch: Partial<typeof seoBacklinks.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (typeof input.backlinkUrl === 'string' && input.backlinkUrl.trim()) {
      patch.backlinkUrl = input.backlinkUrl.trim();
      patch.referringDomain =
        normalizeDomain(input.referringDomain || '') ||
        normalizeDomain(input.backlinkUrl);
    } else if (typeof input.referringDomain === 'string' && input.referringDomain.trim()) {
      patch.referringDomain = normalizeDomain(input.referringDomain);
    }
    if (typeof input.anchorText === 'string') patch.anchorText = input.anchorText.trim();
    if (typeof input.targetUrl === 'string' && input.targetUrl.trim()) {
      patch.targetUrl = input.targetUrl.trim();
    }
    if (
      input.linkType === 'dofollow' ||
      input.linkType === 'nofollow' ||
      input.linkType === 'sponsored' ||
      input.linkType === 'ugc'
    ) {
      patch.linkType = input.linkType;
    }
    if (
      input.linkStatus === 'active' ||
      input.linkStatus === 'lost' ||
      input.linkStatus === 'broken' ||
      input.linkStatus === 'pending'
    ) {
      patch.linkStatus = input.linkStatus;
    }
    if (typeof input.firstSeen === 'string') patch.firstSeen = input.firstSeen.trim();
    if (typeof input.lastSeen === 'string') patch.lastSeen = input.lastSeen.trim();
    if (typeof input.notes === 'string') patch.notes = input.notes.trim();
    if (typeof input.dataSource === 'string' && input.dataSource.trim()) {
      patch.dataSource = input.dataSource.trim();
    }
    if (input.domainAuthority !== undefined) {
      patch.domainAuthority =
        verified && input.domainAuthority !== null && Number.isFinite(Number(input.domainAuthority))
          ? Math.max(0, Math.min(100, Math.round(Number(input.domainAuthority))))
          : null;
    } else if (!verified) {
      patch.domainAuthority = null;
    }

    const [updated] = await db
      .update(seoBacklinks)
      .set(patch)
      .where(eq(seoBacklinks.id, id))
      .returning();
    return updated ? serializeBacklinkRow(updated) : null;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const target = store.backlinks.find((b) => b.id === id);
    if (!target) return null;

    const effectiveSource =
      typeof input.dataSource === 'string' && input.dataSource.trim()
        ? input.dataSource.trim()
        : target.dataSource;
    const verified = isVerifiedAuthoritySource(effectiveSource);

    if (typeof input.backlinkUrl === 'string' && input.backlinkUrl.trim()) {
      target.backlinkUrl = input.backlinkUrl.trim();
      target.referringDomain =
        normalizeDomain(input.referringDomain || '') ||
        normalizeDomain(input.backlinkUrl);
    } else if (typeof input.referringDomain === 'string' && input.referringDomain.trim()) {
      target.referringDomain = normalizeDomain(input.referringDomain);
    }
    if (typeof input.anchorText === 'string') target.anchorText = input.anchorText.trim();
    if (typeof input.targetUrl === 'string' && input.targetUrl.trim()) {
      target.targetUrl = input.targetUrl.trim();
    }
    if (
      input.linkType === 'dofollow' ||
      input.linkType === 'nofollow' ||
      input.linkType === 'sponsored' ||
      input.linkType === 'ugc'
    ) {
      target.linkType = input.linkType;
    }
    if (
      input.linkStatus === 'active' ||
      input.linkStatus === 'lost' ||
      input.linkStatus === 'broken' ||
      input.linkStatus === 'pending'
    ) {
      target.linkStatus = input.linkStatus;
    }
    if (typeof input.firstSeen === 'string') target.firstSeen = input.firstSeen.trim();
    if (typeof input.lastSeen === 'string') target.lastSeen = input.lastSeen.trim();
    if (typeof input.notes === 'string') target.notes = input.notes.trim();
    target.dataSource = effectiveSource;
    if (input.domainAuthority !== undefined) {
      target.domainAuthority =
        verified && input.domainAuthority !== null && Number.isFinite(Number(input.domainAuthority))
          ? Math.max(0, Math.min(100, Math.round(Number(input.domainAuthority))))
          : null;
    } else if (!verified) {
      target.domainAuthority = null;
    }
    target.updatedAt = new Date().toISOString();
    await writeFallbackStore(store);
    return target;
  }
}

export async function deleteBacklink(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(seoBacklinks)
      .where(eq(seoBacklinks.id, id))
      .returning();
    return deleted.length > 0;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const before = store.backlinks.length;
    store.backlinks = store.backlinks.filter((b) => b.id !== id);
    if (store.backlinks.length === before) return false;
    await writeFallbackStore(store);
    return true;
  }
}

export async function bulkUpsertBacklinks(params: {
  rows: BacklinkUpsertInput[];
  competitorId?: number | null;
  actorEmail: string;
}): Promise<{ insertedCount: number; updatedCount: number }> {
  let insertedCount = 0;
  let updatedCount = 0;
  const existing = await listBacklinks({ includeCompetitors: true });
  const compId = params.competitorId ?? null;
  const byUrlKey = new Map(
    existing
      .filter((b) => b.competitorId === compId)
      .map((b) => [b.backlinkUrl.trim().toLowerCase(), b])
  );

  for (const r of params.rows) {
    const urlClean = String(r.backlinkUrl || '').trim();
    if (!urlClean) continue;
    const match = byUrlKey.get(urlClean.toLowerCase());
    if (match) {
      await updateBacklink(match.id, r);
      updatedCount += 1;
    } else {
      const created = await createBacklink(
        { ...r, competitorId: compId },
        params.actorEmail
      );
      byUrlKey.set(urlClean.toLowerCase(), created);
      insertedCount += 1;
    }
  }

  return { insertedCount, updatedCount };
}
