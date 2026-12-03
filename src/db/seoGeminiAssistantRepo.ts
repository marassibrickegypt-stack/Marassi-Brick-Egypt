import fs from 'node:fs/promises';
import path from 'node:path';
import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { seoAiItems, seoSettings } from './schema.ts';
import {
  createSeoSetting,
  publishSeoSetting,
  saveSeoDraft,
} from './repository.ts';
import { readOfflineSeoSettingsOverlay } from './offlineCatalog.ts';
import { getBaselinePublicSiteData } from './seed.ts';
import type {
  DbSeoAiItem,
  DbSeoSetting,
  GeminiPageContextSummary,
  GeminiSeoItemStatus,
  GeminiSeoRecommendationPayload,
  GeminiSeoToolMode,
  SeoOnPagePayload,
} from '../types/marassi.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const AI_ITEMS_FALLBACK_FILE = path.join(DATA_DIR, 'seo-gemini-assistant-fallback.json');
const OFFLINE_SEO_SETTINGS_FILE = path.join(DATA_DIR, 'seo-settings-offline.json');

interface AiAssistantFallbackStore {
  items: DbSeoAiItem[];
  nextId: number;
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

async function readFallbackStore(): Promise<AiAssistantFallbackStore> {
  try {
    const raw = await fs.readFile(AI_ITEMS_FALLBACK_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AiAssistantFallbackStore>;
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      nextId: Number(parsed.nextId) > 0 ? Number(parsed.nextId) : 1,
    };
  } catch {
    return { items: [], nextId: 1 };
  }
}

async function writeFallbackStore(store: AiAssistantFallbackStore): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(AI_ITEMS_FALLBACK_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function serializeDbRow(row: typeof seoAiItems.$inferSelect): DbSeoAiItem {
  let contextSnapshot: GeminiPageContextSummary | null = null;
  let payload = {} as GeminiSeoRecommendationPayload;
  try {
    const parsedCtx = JSON.parse(row.contextSnapshotJson || '{}');
    if (parsedCtx && typeof parsedCtx === 'object' && parsedCtx.routePath) {
      contextSnapshot = parsedCtx as GeminiPageContextSummary;
    }
  } catch {
    contextSnapshot = null;
  }
  try {
    payload = JSON.parse(row.payloadJson || '{}') as GeminiSeoRecommendationPayload;
  } catch {
    payload = {} as GeminiSeoRecommendationPayload;
  }

  return {
    id: row.id,
    toolMode: row.toolMode,
    targetRoute: row.targetRoute,
    language: row.language,
    title: row.title,
    status: row.status,
    contextSnapshot,
    payload,
    createdBy: row.createdBy,
    approvedBy: row.approvedBy,
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listSeoAiItems(limit = 30): Promise<DbSeoAiItem[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  try {
    const rows = await db
      .select()
      .from(seoAiItems)
      .orderBy(desc(seoAiItems.updatedAt))
      .limit(safeLimit);
    return rows.map(serializeDbRow);
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    return [...store.items]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, safeLimit);
  }
}

export async function getSeoAiItemById(id: number): Promise<DbSeoAiItem | null> {
  try {
    const [row] = await db
      .select()
      .from(seoAiItems)
      .where(eq(seoAiItems.id, id))
      .limit(1);
    return row ? serializeDbRow(row) : null;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    return store.items.find((i) => i.id === id) ?? null;
  }
}

export async function createSeoAiItem(input: {
  toolMode: GeminiSeoToolMode | string;
  targetRoute: string;
  language: string;
  title: string;
  status?: GeminiSeoItemStatus;
  contextSnapshot: GeminiPageContextSummary | null;
  payload: GeminiSeoRecommendationPayload;
  createdBy: string;
}): Promise<DbSeoAiItem> {
  const status: GeminiSeoItemStatus = input.status || 'generated';
  try {
    const [created] = await db
      .insert(seoAiItems)
      .values({
        toolMode: input.toolMode,
        targetRoute: input.targetRoute || '/',
        language: input.language || 'bilingual',
        title: input.title || `${input.toolMode} (${input.targetRoute})`,
        status,
        contextSnapshotJson: JSON.stringify(input.contextSnapshot || {}),
        payloadJson: JSON.stringify(input.payload || {}),
        createdBy: input.createdBy,
      })
      .returning();
    return serializeDbRow(created);
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const now = new Date().toISOString();
    const item: DbSeoAiItem = {
      id: store.nextId++,
      toolMode: input.toolMode,
      targetRoute: input.targetRoute || '/',
      language: input.language || 'bilingual',
      title: input.title || `${input.toolMode} (${input.targetRoute})`,
      status,
      contextSnapshot: input.contextSnapshot,
      payload: input.payload,
      createdBy: input.createdBy,
      approvedBy: '',
      approvedAt: null,
      publishedAt: null,
      updatedAt: now,
      createdAt: now,
    };
    store.items.unshift(item);
    store.items = store.items.slice(0, 80);
    await writeFallbackStore(store);
    return item;
  }
}

export async function updateSeoAiItem(
  id: number,
  patch: {
    title?: string;
    status?: GeminiSeoItemStatus;
    payload?: GeminiSeoRecommendationPayload;
    approvedBy?: string;
    markApproved?: boolean;
    markPublished?: boolean;
  }
): Promise<DbSeoAiItem | null> {
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  try {
    const [existing] = await db
      .select()
      .from(seoAiItems)
      .where(eq(seoAiItems.id, id))
      .limit(1);
    if (!existing) return null;

    const updateValues: Partial<typeof seoAiItems.$inferInsert> = {
      updatedAt: nowDate,
    };
    if (patch.title !== undefined) updateValues.title = patch.title;
    if (patch.status !== undefined) updateValues.status = patch.status;
    if (patch.payload !== undefined) {
      updateValues.payloadJson = JSON.stringify(patch.payload);
    }
    if (patch.markApproved && patch.approvedBy) {
      updateValues.approvedBy = patch.approvedBy;
      updateValues.approvedAt = nowDate;
    }
    if (patch.markPublished) {
      updateValues.status = 'published';
      updateValues.publishedAt = nowDate;
      if (patch.approvedBy) {
        updateValues.approvedBy = patch.approvedBy;
        updateValues.approvedAt = existing.approvedAt ?? nowDate;
      }
    }

    const [updated] = await db
      .update(seoAiItems)
      .set(updateValues)
      .where(eq(seoAiItems.id, id))
      .returning();
    return updated ? serializeDbRow(updated) : null;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const idx = store.items.findIndex((i) => i.id === id);
    if (idx === -1) return null;

    const current = store.items[idx];
    const next: DbSeoAiItem = {
      ...current,
      title: patch.title !== undefined ? patch.title : current.title,
      status: patch.markPublished
        ? 'published'
        : patch.status !== undefined
          ? patch.status
          : current.status,
      payload: patch.payload !== undefined ? patch.payload : current.payload,
      approvedBy:
        (patch.markApproved || patch.markPublished) && patch.approvedBy
          ? patch.approvedBy
          : current.approvedBy,
      approvedAt:
        patch.markApproved || patch.markPublished
          ? current.approvedAt || nowIso
          : current.approvedAt,
      publishedAt: patch.markPublished ? nowIso : current.publishedAt,
      updatedAt: nowIso,
    };
    store.items[idx] = next;
    await writeFallbackStore(store);
    return next;
  }
}

export async function deleteSeoAiItem(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(seoAiItems)
      .where(eq(seoAiItems.id, id))
      .returning({ id: seoAiItems.id });
    return deleted.length > 0;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    const store = await readFallbackStore();
    const before = store.items.length;
    store.items = store.items.filter((i) => i.id !== id);
    if (store.items.length !== before) {
      await writeFallbackStore(store);
      return true;
    }
    return false;
  }
}

// Offline SEO settings overlay so Save as Draft / Publish After Approval remain durable when Cloud SQL is offline
async function upsertOfflineSeoRoute(params: {
  routePath: string;
  patch: Partial<SeoOnPagePayload>;
  mode: 'draft' | 'publish';
  actorEmail: string;
}): Promise<DbSeoSetting> {
  const existingOverlay = readOfflineSeoSettingsOverlay();
  const baseRows = existingOverlay || getBaselinePublicSiteData().seo;
  const normalized = params.routePath.startsWith('/')
    ? params.routePath
    : `/${params.routePath}`;
  const now = new Date();
  const nowIso = now.toISOString();

  let list = [...baseRows];
  let idx = list.findIndex((s) => s.routePath === normalized);
  if (idx === -1) {
    const maxId = list.reduce((m, r) => Math.max(m, r.id), 0);
    const created: typeof seoSettings.$inferSelect = {
      id: maxId + 1,
      routePath: normalized,
      entityType: normalized.startsWith('/products/') ? 'product' : 'page',
      entitySlug: normalized.replace(/^\/+/, ''),
      metaTitle: params.patch.metaTitle || `Marassi Brick | ${normalized}`,
      metaDescription: params.patch.metaDescription || '',
      focusKeywords: params.patch.focusKeywords || '',
      secondaryKeywords: params.patch.secondaryKeywords || '',
      ogTitle: params.patch.metaTitle || '',
      ogDescription: params.patch.metaDescription || '',
      ogType: 'website',
      ogImageUrl: '',
      twitterCard: 'summary_large_image',
      twitterTitle: params.patch.metaTitle || '',
      twitterDescription: params.patch.metaDescription || '',
      twitterImageUrl: '',
      imageAltText: '',
      h1Heading: params.patch.h1Heading || '',
      h2HeadingsJson: params.patch.h2HeadingsJson || '[]',
      internalLinksJson: params.patch.internalLinksJson || '[]',
      breadcrumbsJson: '[]',
      hreflangJson: '[]',
      canonicalUrl: '',
      schemaJsonLd: params.patch.schemaJsonLd || '',
      robotsTxt: '',
      ga4MeasurementId: '',
      gscPropertyUrl: '',
      noindex: false,
      status: params.mode === 'publish' ? 'published' : 'draft',
      draftPayloadJson:
        params.mode === 'draft' ? JSON.stringify(params.patch) : null,
      previousPublishedJson: null,
      revisionHistoryJson: '[]',
      publishedAt: params.mode === 'publish' ? now : null,
      publishedBy: params.mode === 'publish' ? params.actorEmail : '',
      updatedAt: now,
    };
    list.push(created);
    idx = list.length - 1;
  } else {
    const cur = list[idx];
    if (params.mode === 'draft') {
      list[idx] = {
        ...cur,
        status: 'draft',
        draftPayloadJson: JSON.stringify({
          metaTitle: params.patch.metaTitle ?? cur.metaTitle,
          metaDescription: params.patch.metaDescription ?? cur.metaDescription,
          focusKeywords: params.patch.focusKeywords ?? cur.focusKeywords,
          secondaryKeywords: params.patch.secondaryKeywords ?? cur.secondaryKeywords,
          h1Heading: params.patch.h1Heading ?? cur.h1Heading,
          h2HeadingsJson: params.patch.h2HeadingsJson ?? cur.h2HeadingsJson,
          internalLinksJson: params.patch.internalLinksJson ?? cur.internalLinksJson,
          schemaJsonLd: params.patch.schemaJsonLd ?? cur.schemaJsonLd,
        }),
        updatedAt: now,
      };
    } else {
      list[idx] = {
        ...cur,
        metaTitle: params.patch.metaTitle ?? cur.metaTitle,
        metaDescription: params.patch.metaDescription ?? cur.metaDescription,
        focusKeywords: params.patch.focusKeywords ?? cur.focusKeywords,
        secondaryKeywords: params.patch.secondaryKeywords ?? cur.secondaryKeywords,
        h1Heading: params.patch.h1Heading ?? cur.h1Heading,
        h2HeadingsJson: params.patch.h2HeadingsJson ?? cur.h2HeadingsJson,
        internalLinksJson: params.patch.internalLinksJson ?? cur.internalLinksJson,
        schemaJsonLd: params.patch.schemaJsonLd ?? cur.schemaJsonLd,
        ogTitle: params.patch.metaTitle ?? cur.ogTitle,
        ogDescription: params.patch.metaDescription ?? cur.ogDescription,
        twitterTitle: params.patch.metaTitle ?? cur.twitterTitle,
        twitterDescription: params.patch.metaDescription ?? cur.twitterDescription,
        status: 'published',
        draftPayloadJson: null,
        publishedAt: now,
        publishedBy: params.actorEmail,
        updatedAt: now,
      };
    }
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(
    OFFLINE_SEO_SETTINGS_FILE,
    JSON.stringify(
      list.map((r) => ({
        ...r,
        publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
        updatedAt: r.updatedAt.toISOString(),
      })),
      null,
      2
    ),
    'utf8'
  );

  const target = list[idx];
  return {
    ...target,
    publishedAt: target.publishedAt ? target.publishedAt.toISOString() : null,
    updatedAt: target.updatedAt ? target.updatedAt.toISOString() : nowIso,
  };
}

export async function applyGeminiToSeoRoute(params: {
  routePath: string;
  mode: 'draft' | 'publish';
  actorEmail: string;
  patch: Partial<SeoOnPagePayload>;
}): Promise<DbSeoSetting> {
  const cleanRoute = params.routePath.startsWith('/')
    ? params.routePath
    : `/${params.routePath}`;
  if (cleanRoute.startsWith('/admin') || cleanRoute.startsWith('/api')) {
    throw new Error('Admin and API paths cannot be targeted by SEO publishing.');
  }

  try {
    const [existing] = await db
      .select()
      .from(seoSettings)
      .where(eq(seoSettings.routePath, cleanRoute))
      .limit(1);

    if (!existing) {
      const created = await createSeoSetting({
        routePath: cleanRoute,
        metaTitle: params.patch.metaTitle || `Marassi Brick | ${cleanRoute}`,
        metaDescription: params.patch.metaDescription || '',
        focusKeywords: params.patch.focusKeywords || '',
        secondaryKeywords: params.patch.secondaryKeywords || '',
        h1Heading: params.patch.h1Heading || '',
        h2HeadingsJson: params.patch.h2HeadingsJson || '[]',
        internalLinksJson: params.patch.internalLinksJson || '[]',
        schemaJsonLd: params.patch.schemaJsonLd || '',
      });
      if (params.mode === 'draft') {
        const drafted = await saveSeoDraft(created.id, params.patch);
        return drafted || created;
      }
      const published = await publishSeoSetting(created.id, params.patch, params.actorEmail);
      return published || created;
    }

    if (params.mode === 'draft') {
      const drafted = await saveSeoDraft(existing.id, params.patch);
      if (!drafted) throw new Error('Failed to save SEO draft.');
      return drafted;
    }

    const published = await publishSeoSetting(
      existing.id,
      params.patch,
      params.actorEmail
    );
    if (!published) throw new Error('Failed to publish approved SEO changes.');
    return published;
  } catch (err) {
    if (!isDbOffline(err)) throw err;
    return upsertOfflineSeoRoute({
      routePath: cleanRoute,
      patch: params.patch,
      mode: params.mode,
      actorEmail: params.actorEmail,
    });
  }
}
