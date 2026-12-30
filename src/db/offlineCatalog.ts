import fs from 'node:fs';
import path from 'node:path';
import type {
  deliveryRates,
  products,
  seoKeywords,
  seoRedirects,
  seoRobotsVersions,
  seoSettings,
} from './schema.ts';
import { LEGACY_PRODUCT_SLUGS } from '../data/officialCatalog2026.ts';
import {
  getBaselineAdminProducts,
  getBaselineDeliveryRates,
  getBaselinePublicSiteData,
  getBaselineSeoKeywords,
} from './seed.ts';

type ProductRow = typeof products.$inferSelect;
type DeliveryRateRow = typeof deliveryRates.$inferSelect;
type SeoKeywordRow = typeof seoKeywords.$inferSelect;
type SeoRedirectRow = typeof seoRedirects.$inferSelect;
type SeoRobotsVersionRow = typeof seoRobotsVersions.$inferSelect;

const DATA_DIR = path.resolve(process.cwd(), '.data');
const OFFLINE_PRODUCTS_FILE = path.join(DATA_DIR, 'products-fallback.json');
const OFFLINE_DELIVERY_FILE = path.join(DATA_DIR, 'delivery-rates-fallback.json');

function toDate(value: unknown): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function normalizeProductRow(raw: Partial<ProductRow>, fallbackId: number): ProductRow {
  const unitType =
    raw.unitType === 'per_sqm' ||
    raw.unitType === 'per_piece' ||
    raw.unitType === 'per_1000'
      ? raw.unitType
      : 'per_1000';
  const name = String(raw.name || raw.nameAr || `Product ${fallbackId}`).trim();
  const nameAr = String(raw.nameAr || name).trim();
  const slugBase = String(raw.slug || name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return {
    id: Number.isInteger(raw.id) && (raw.id as number) > 0 ? (raw.id as number) : fallbackId,
    slug: slugBase || `product-${fallbackId}`,
    name,
    nameAr,
    category: String(raw.category || 'Solid Brick').trim() || 'Solid Brick',
    dimensionsMm: String(raw.dimensionsMm || '250 × 120 × 60 mm').trim(),
    compressiveStrengthMpa: Number.isFinite(Number(raw.compressiveStrengthMpa))
      ? Math.max(0, Number(raw.compressiveStrengthMpa))
      : 12,
    weightKg: Number.isFinite(Number(raw.weightKg))
      ? Math.max(0, Number(raw.weightKg))
      : 3.1,
    piecesPerSqm: Number.isFinite(Number(raw.piecesPerSqm))
      ? Math.max(0, Number(raw.piecesPerSqm))
      : 56,
    pricePerUnit: Number.isFinite(Number(raw.pricePerUnit))
      ? Math.max(0, Number(raw.pricePerUnit))
      : 0,
    pricePerThousand: Number.isFinite(Number(raw.pricePerThousand))
      ? Math.max(0, Number(raw.pricePerThousand))
      : 0,
    unitType,
    cadSvgConfig: String(raw.cadSvgConfig || 'solid-250-120-60'),
    imageUrl: String(raw.imageUrl || '/images/solid-cement-bricks.jpg'),
    description: String(raw.description || ''),
    descriptionAr: String(raw.descriptionAr || ''),
    applications: String(raw.applications || ''),
    applicationsAr: String(raw.applicationsAr || ''),
    technicalSpecs: String(raw.technicalSpecs || ''),
    seoTitle: String(raw.seoTitle || ''),
    seoDescription: String(raw.seoDescription || ''),
    stockStatus: String(raw.stockStatus || 'In Stock').trim() || 'In Stock',
    sortOrder: Number.isFinite(Number(raw.sortOrder))
      ? Math.round(Number(raw.sortOrder))
      : fallbackId,
    isFeatured: Boolean(raw.isFeatured),
    isPublished: raw.isPublished !== false,
    updatedAt: toDate(raw.updatedAt),
  };
}

function writeOfflineProducts(list: ProductRow[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    OFFLINE_PRODUCTS_FILE,
    JSON.stringify(
      list.map((p) => ({
        ...p,
        updatedAt: toDate(p.updatedAt).toISOString(),
      })),
      null,
      2
    ),
    'utf8'
  );
}

export function readOfflineProducts(): ProductRow[] {
  let list: ProductRow[] = [];
  let shouldPersist = false;

  try {
    if (fs.existsSync(OFFLINE_PRODUCTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(OFFLINE_PRODUCTS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        list = parsed
          .filter((item): item is Partial<ProductRow> => Boolean(item && typeof item === 'object'))
          .map((item, idx) => normalizeProductRow(item, idx + 1));

        // Automatically upgrade untouched legacy 10-product seed cache to 2026 16-product catalog
        if (
          list.length > 0 &&
          list.length <= 10 &&
          list.every((item) => LEGACY_PRODUCT_SLUGS.has(item.slug))
        ) {
          list = getBaselineAdminProducts();
          shouldPersist = true;
        }
      } else {
        shouldPersist = true;
      }
    } else {
      list = getBaselineAdminProducts();
      shouldPersist = true;
    }
  } catch {
    list = getBaselineAdminProducts();
    shouldPersist = true;
  }

  if (shouldPersist) {
    try {
      writeOfflineProducts(list);
    } catch (err) {
      console.error('Failed to persist offline products fallback file:', err);
    }
  }

  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

export function createOfflineProduct(
  data: Partial<typeof products.$inferInsert>
): ProductRow {
  const list = readOfflineProducts();
  const nextId = list.reduce((max, item) => Math.max(max, item.id), 0) + 1;

  const baseSlug = String(data.slug || data.name || data.nameAr || `product-${nextId}`)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `product-${nextId}`;

  let uniqueSlug = baseSlug;
  let suffix = 2;
  const existingSlugs = new Set(list.map((p) => p.slug.toLowerCase()));
  while (existingSlugs.has(uniqueSlug.toLowerCase())) {
    uniqueSlug = `${baseSlug}-${suffix++}`;
  }

  const created = normalizeProductRow(
    {
      ...data,
      id: nextId,
      slug: uniqueSlug,
      sortOrder:
        data.sortOrder !== undefined && Number.isFinite(Number(data.sortOrder))
          ? Math.round(Number(data.sortOrder))
          : nextId,
      updatedAt: new Date(),
    },
    nextId
  );

  list.push(created);
  writeOfflineProducts(list);
  return created;
}

export function updateOfflineProduct(
  id: number,
  data: Partial<typeof products.$inferInsert>
): ProductRow | null {
  const list = readOfflineProducts();
  const idx = list.findIndex((p) => p.id === id);
  if (idx < 0) return null;

  const current = list[idx];
  let nextSlug = current.slug;
  if (typeof data.slug === 'string' && data.slug.trim()) {
    const candidate = data.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (
      candidate &&
      !list.some((p) => p.id !== id && p.slug.toLowerCase() === candidate)
    ) {
      nextSlug = candidate;
    }
  }

  const merged = normalizeProductRow(
    {
      ...current,
      ...data,
      id: current.id,
      slug: nextSlug,
      updatedAt: new Date(),
    },
    current.id
  );

  list[idx] = merged;
  writeOfflineProducts(list);
  return merged;
}

export function deleteOfflineProduct(id: number): { deleted: boolean; name: string } {
  const list = readOfflineProducts();
  const target = list.find((p) => p.id === id);
  if (!target) {
    throw new Error('Product not found.');
  }
  const next = list.filter((p) => p.id !== id);
  writeOfflineProducts(next);
  return { deleted: true, name: target.name || target.nameAr || String(id) };
}

export function bulkUpdateOfflineProductPrices(
  items: Array<{
    id: number;
    unitType?: string;
    pricePerUnit?: number;
    pricePerThousand?: number;
    stockStatus?: string;
  }>
): ProductRow[] {
  const list = readOfflineProducts();
  const itemMap = new Map<number, (typeof items)[number]>();
  for (const item of items) {
    const id = Number(item.id);
    if (Number.isInteger(id) && id > 0) {
      itemMap.set(id, item);
    }
  }

  const now = new Date();
  const updatedRows: ProductRow[] = [];

  const nextList = list.map((current) => {
    const patch = itemMap.get(current.id);
    if (!patch) return current;

    const updated = { ...current, updatedAt: now };
    if (
      patch.unitType === 'per_1000' ||
      patch.unitType === 'per_sqm' ||
      patch.unitType === 'per_piece'
    ) {
      updated.unitType = patch.unitType;
    }
    if (patch.pricePerUnit !== undefined && Number.isFinite(Number(patch.pricePerUnit))) {
      updated.pricePerUnit = Math.max(0, Number(patch.pricePerUnit));
    }
    if (
      patch.pricePerThousand !== undefined &&
      Number.isFinite(Number(patch.pricePerThousand))
    ) {
      updated.pricePerThousand = Math.max(0, Number(patch.pricePerThousand));
    }
    if (typeof patch.stockStatus === 'string' && patch.stockStatus.trim().length > 0) {
      updated.stockStatus = patch.stockStatus.trim();
    }

    updatedRows.push(updated);
    return updated;
  });

  writeOfflineProducts(nextList);
  return updatedRows;
}

function normalizeDeliveryRow(
  raw: Partial<DeliveryRateRow>,
  fallbackId: number
): DeliveryRateRow {
  const mode =
    raw.pricingMode === 'per_1000' ||
    raw.pricingMode === 'per_sqm' ||
    raw.pricingMode === 'per_ton' ||
    raw.pricingMode === 'per_trip'
      ? raw.pricingMode
      : 'per_trip';

  const zoneNameAr = String(raw.zoneNameAr || raw.zoneNameEn || `Zone ${fallbackId}`).trim();
  const zoneNameEn = String(raw.zoneNameEn || zoneNameAr).trim();

  return {
    id: Number.isInteger(raw.id) && (raw.id as number) > 0 ? (raw.id as number) : fallbackId,
    zoneNameAr,
    zoneNameEn,
    governorateAr: String(raw.governorateAr || '').trim(),
    governorateEn: String(raw.governorateEn || '').trim(),
    vehicleTypeAr: String(raw.vehicleTypeAr || 'شاحنة مرسيدس / تريلا').trim(),
    vehicleTypeEn: String(raw.vehicleTypeEn || 'Mercedes Heavy Truck').trim(),
    pricingMode: mode,
    rateEgp: Number.isFinite(Number(raw.rateEgp)) ? Math.max(0, Number(raw.rateEgp)) : 0,
    unloadingFeeEgp: Number.isFinite(Number(raw.unloadingFeeEgp))
      ? Math.max(0, Number(raw.unloadingFeeEgp))
      : 0,
    maxUnitsPerTrip: Number.isFinite(Number(raw.maxUnitsPerTrip))
      ? Math.max(100, Math.min(200000, Math.round(Number(raw.maxUnitsPerTrip))))
      : 10000,
    maxTonsPerTrip: Number.isFinite(Number(raw.maxTonsPerTrip))
      ? Math.max(1, Number(raw.maxTonsPerTrip))
      : 30,
    estimatedTimeAr: String(raw.estimatedTimeAr || 'نفس اليوم / 24 ساعة').trim(),
    estimatedTimeEn: String(raw.estimatedTimeEn || 'Same day / 24h').trim(),
    notes: String(raw.notes || '').trim(),
    sortOrder: Number.isFinite(Number(raw.sortOrder))
      ? Math.max(0, Math.round(Number(raw.sortOrder)))
      : fallbackId,
    isActive: raw.isActive !== false,
    updatedAt: toDate(raw.updatedAt),
  };
}

function writeOfflineDeliveryRates(list: DeliveryRateRow[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    OFFLINE_DELIVERY_FILE,
    JSON.stringify(
      list.map((r) => ({
        ...r,
        updatedAt: toDate(r.updatedAt).toISOString(),
      })),
      null,
      2
    ),
    'utf8'
  );
}

export function readOfflineDeliveryRates(): DeliveryRateRow[] {
  let list: DeliveryRateRow[] = [];
  let shouldPersist = false;

  try {
    if (fs.existsSync(OFFLINE_DELIVERY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(OFFLINE_DELIVERY_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        list = parsed
          .filter((item): item is Partial<DeliveryRateRow> => Boolean(item && typeof item === 'object'))
          .map((item, idx) => normalizeDeliveryRow(item, idx + 1));
      } else {
        shouldPersist = true;
      }
    } else {
      list = getBaselineDeliveryRates();
      shouldPersist = true;
    }
  } catch {
    list = getBaselineDeliveryRates();
    shouldPersist = true;
  }

  if (shouldPersist) {
    try {
      writeOfflineDeliveryRates(list);
    } catch (err) {
      console.error('Failed to persist offline delivery rates fallback file:', err);
    }
  }

  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

export function createOfflineDeliveryRate(
  data: Partial<typeof deliveryRates.$inferInsert>
): DeliveryRateRow {
  const zoneNameAr = String(data.zoneNameAr || '').trim();
  const zoneNameEn = String(data.zoneNameEn || zoneNameAr).trim();
  if (!zoneNameAr && !zoneNameEn) {
    throw new Error('Delivery zone name is required.');
  }

  const list = readOfflineDeliveryRates();
  const nextId = list.reduce((max, r) => Math.max(max, r.id), 0) + 1;
  const created = normalizeDeliveryRow(
    {
      ...data,
      id: nextId,
      zoneNameAr: zoneNameAr || zoneNameEn,
      zoneNameEn: zoneNameEn || zoneNameAr,
      updatedAt: new Date(),
    },
    nextId
  );

  list.push(created);
  writeOfflineDeliveryRates(list);
  return created;
}

export function updateOfflineDeliveryRate(
  id: number,
  data: Partial<typeof deliveryRates.$inferInsert>
): DeliveryRateRow | null {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid delivery rate ID.');
  }
  const list = readOfflineDeliveryRates();
  const idx = list.findIndex((r) => r.id === id);
  if (idx < 0) return null;

  const updated = normalizeDeliveryRow(
    {
      ...list[idx],
      ...data,
      id: list[idx].id,
      updatedAt: new Date(),
    },
    list[idx].id
  );
  list[idx] = updated;
  writeOfflineDeliveryRates(list);
  return updated;
}

export function deleteOfflineDeliveryRate(id: number): { deleted: boolean; zoneName: string } {
  const list = readOfflineDeliveryRates();
  const target = list.find((r) => r.id === id);
  if (!target) {
    throw new Error('Delivery rate not found.');
  }
  writeOfflineDeliveryRates(list.filter((r) => r.id !== id));
  return { deleted: true, zoneName: target.zoneNameAr || String(id) };
}

type SeoSettingRow = typeof seoSettings.$inferSelect;
const OFFLINE_SEO_SETTINGS_FILE = path.join(DATA_DIR, 'seo-settings-offline.json');
const OFFLINE_SEO_KEYWORDS_FILE = path.join(DATA_DIR, 'seo-keywords-offline.json');
const OFFLINE_SEO_REDIRECTS_FILE = path.join(DATA_DIR, 'seo-redirects-offline.json');
const OFFLINE_SEO_ROBOTS_FILE = path.join(DATA_DIR, 'seo-robots-versions-offline.json');

export function readOfflineSeoSettingsOverlay(): SeoSettingRow[] | null {
  try {
    if (!fs.existsSync(OFFLINE_SEO_SETTINGS_FILE)) return null;
    const raw = fs.readFileSync(OFFLINE_SEO_SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return null;
    return parsed.map((row) => ({
      ...(row as unknown as SeoSettingRow),
      publishedAt: row.publishedAt ? new Date(String(row.publishedAt)) : null,
      updatedAt: row.updatedAt ? new Date(String(row.updatedAt)) : new Date(),
    }));
  } catch {
    return null;
  }
}

export function getOfflineSeoSettingsOrBaseline(): SeoSettingRow[] {
  return readOfflineSeoSettingsOverlay() ?? getBaselinePublicSiteData().seo;
}

export function writeOfflineSeoSettingsOverlay(rows: SeoSettingRow[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    OFFLINE_SEO_SETTINGS_FILE,
    JSON.stringify(
      rows.map((r) => ({
        ...r,
        publishedAt: r.publishedAt ? toDate(r.publishedAt).toISOString() : null,
        updatedAt: toDate(r.updatedAt).toISOString(),
      })),
      null,
      2
    ),
    'utf8'
  );
}

export function readOfflineSeoKeywords(): SeoKeywordRow[] {
  try {
    if (fs.existsSync(OFFLINE_SEO_KEYWORDS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(OFFLINE_SEO_KEYWORDS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed.map((row: Record<string, unknown>) => ({
          ...(row as unknown as SeoKeywordRow),
          lastSyncedAt: row.lastSyncedAt ? new Date(String(row.lastSyncedAt)) : null,
          updatedAt: toDate(row.updatedAt),
          createdAt: toDate(row.createdAt),
        }));
      }
    }
  } catch {
    // fall through to baseline
  }
  return getBaselineSeoKeywords();
}

export function writeOfflineSeoKeywords(rows: SeoKeywordRow[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    OFFLINE_SEO_KEYWORDS_FILE,
    JSON.stringify(
      rows.map((r) => ({
        ...r,
        lastSyncedAt: r.lastSyncedAt ? toDate(r.lastSyncedAt).toISOString() : null,
        updatedAt: toDate(r.updatedAt).toISOString(),
        createdAt: toDate(r.createdAt).toISOString(),
      })),
      null,
      2
    ),
    'utf8'
  );
}

export function readOfflineSeoRedirects(): SeoRedirectRow[] {
  try {
    if (fs.existsSync(OFFLINE_SEO_REDIRECTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(OFFLINE_SEO_REDIRECTS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed.map((row: Record<string, unknown>) => ({
          ...(row as unknown as SeoRedirectRow),
          lastHitAt: row.lastHitAt ? new Date(String(row.lastHitAt)) : null,
          createdAt: toDate(row.createdAt),
          updatedAt: toDate(row.updatedAt),
        }));
      }
    }
  } catch {
    // fall through
  }
  return [];
}

export function writeOfflineSeoRedirects(rows: SeoRedirectRow[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    OFFLINE_SEO_REDIRECTS_FILE,
    JSON.stringify(
      rows.map((r) => ({
        ...r,
        lastHitAt: r.lastHitAt ? toDate(r.lastHitAt).toISOString() : null,
        createdAt: toDate(r.createdAt).toISOString(),
        updatedAt: toDate(r.updatedAt).toISOString(),
      })),
      null,
      2
    ),
    'utf8'
  );
}

export function readOfflineSeoRobotsVersions(): SeoRobotsVersionRow[] {
  try {
    if (fs.existsSync(OFFLINE_SEO_ROBOTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(OFFLINE_SEO_ROBOTS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed.map((row: Record<string, unknown>) => ({
          ...(row as unknown as SeoRobotsVersionRow),
          createdAt: toDate(row.createdAt),
        }));
      }
    }
  } catch {
    // fall through
  }
  return [];
}

export function writeOfflineSeoRobotsVersions(rows: SeoRobotsVersionRow[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    OFFLINE_SEO_ROBOTS_FILE,
    JSON.stringify(
      rows.map((r) => ({
        ...r,
        createdAt: toDate(r.createdAt).toISOString(),
      })),
      null,
      2
    ),
    'utf8'
  );
}

