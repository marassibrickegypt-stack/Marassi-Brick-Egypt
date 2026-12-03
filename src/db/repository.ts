import { asc, desc, eq, gte, inArray, lte, and, sql, ne, lt } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  analyticsEvents,
  customers,
  deliveryRates,
  leadsQuotes,
  licenses,
  mediaAssets,
  products,
  projects,
  seoAuditRuns,
  seoCrawlIssues,
  seoCrawlPages,
  seoCrawlRuns,
  seoKeywords,
  seoRedirects,
  seoRobotsVersions,
  seoSettings,
  siteConfig,
  siteSections,
} from './schema.ts';
import {
  getSeoSnapshotsResilient,
  saveSeoSnapshotResilient,
} from './seoIntegrationsRepo.ts';
import {
  ensureDatabaseSeeded,
  ensureDeliveryRatesSeeded,
  getBaselineAdminProducts,
  getBaselineDeliveryRates,
  getBaselineMediaAssets,
  getBaselinePublicSiteData,
  getBaselineSeoKeywords,
} from './seed.ts';
import {
  getPgErrorCode,
  isDbUnavailableError,
  warnDbUnavailableOnce,
  withDbRetry,
} from './errors.ts';
import {
  bulkUpdateOfflineProductPrices,
  createOfflineDeliveryRate,
  createOfflineProduct,
  deleteOfflineDeliveryRate,
  deleteOfflineProduct,
  getOfflineSeoSettingsOrBaseline,
  readOfflineDeliveryRates,
  readOfflineProducts,
  readOfflineSeoKeywords,
  readOfflineSeoRedirects,
  readOfflineSeoRobotsVersions,
  readOfflineSeoSettingsOverlay,
  updateOfflineDeliveryRate,
  updateOfflineProduct,
  writeOfflineSeoKeywords,
  writeOfflineSeoRedirects,
  writeOfflineSeoRobotsVersions,
  writeOfflineSeoSettingsOverlay,
} from './offlineCatalog.ts';
export { isDbUnavailableError };
import {
  buildEntityCatalog,
  detectKeywordCannibalization,
  evaluateOnPageAlerts,
  extractOnPagePayloadFromRow,
  inferEntityTypeFromRoute,
  inferSlugFromRoute,
  isVerifiedMetricSource,
  parsePositionHistory,
  parseRevisionHistory,
  type ParsedKeywordCsvRow,
} from '../lib/seoIntelligence.ts';
import { validateRobotsTxtConfig } from '../lib/seoRobotsAndSitemap.ts';
import type {
  CrawlComparisonDelta,
  CrawlIssueFixStatus,
  DbProduct,
  DbProject,
  DbSeoCrawlIssue,
  DbSeoCrawlPage,
  DbSeoCrawlRun,
  DbSeoKeyword,
  DbSeoRobotsVersion,
  DbSeoSetting,
  SeoOnPagePayload,
  SeoRevisionEntry,
} from '../types/marassi.ts';

export async function logActivity(entry: {
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityLabel: string;
}) {
  try {
    await db.insert(activityLogs).values(entry);
  } catch (err) {
    if (isDbUnavailableError(err)) {
      warnDbUnavailableOnce('logActivity');
      return;
    }
    console.error('Failed to write activity log:', err);
  }
}

export async function getActivityLogs(options?: {
  entityTypes?: string[];
  limit?: number;
}) {
  try {
    const safeLimit = Math.max(1, Math.min(100, options?.limit ?? 25));
    const types = (options?.entityTypes ?? []).filter((t) => t.trim().length > 0);
    if (types.length > 0) {
      return await db
        .select()
        .from(activityLogs)
        .where(inArray(activityLogs.entityType, types))
        .orderBy(desc(activityLogs.createdAt))
        .limit(safeLimit);
    }
    return await db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(safeLimit);
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getActivityLogs');
      return [];
    }
    console.error('Failed to fetch activity logs:', error);
    throw new Error('Failed to load activity logs.', { cause: error });
  }
}

function toSafePositiveInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.trunc(num);
  return rounded > 0 && rounded <= 2147483647 ? rounded : null;
}

function toSafeInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export async function getPublicSiteData() {
  try {
    await ensureDatabaseSeeded();
    const [
      sectionsList,
      productsList,
      projectsList,
      licensesList,
      seoList,
      configList,
    ] = await Promise.all([
      db.select().from(siteSections).orderBy(asc(siteSections.slideNumber)),
      db
        .select()
        .from(products)
        .where(eq(products.isPublished, true))
        .orderBy(asc(products.sortOrder), asc(products.id)),
      db
        .select()
        .from(projects)
        .where(eq(projects.isPublished, true))
        .orderBy(asc(projects.sortOrder), desc(projects.id)),
      db.select().from(licenses).orderBy(asc(licenses.id)),
      db.select().from(seoSettings).orderBy(asc(seoSettings.id)),
      db.select().from(siteConfig).limit(1),
    ]);

    return {
      sections: sectionsList,
      products: productsList,
      projects: projectsList,
      licenses: licensesList,
      seo: seoList,
      config: configList[0] ?? null,
    };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getPublicSiteData');
      const baseline = getBaselinePublicSiteData();
      return {
        ...baseline,
        products: readOfflineProducts().filter((p) => p.isPublished),
        seo: readOfflineSeoSettingsOverlay() ?? baseline.seo,
      };
    }
    console.error('Failed to fetch public site data:', error);
    throw new Error('Failed to load site data.', { cause: error });
  }
}

export async function getAdminOverview(user: { uid: string; role: string }) {
  try {
    await ensureDatabaseSeeded();
    const isSalesEmployee = user.role === 'Sales Employee';

    const [allLeads, allProducts, allProjects, recentLogs] = await Promise.all([
      isSalesEmployee
        ? db
            .select()
            .from(leadsQuotes)
            .where(eq(leadsQuotes.assignedToUid, user.uid))
            .orderBy(desc(leadsQuotes.createdAt))
        : db.select().from(leadsQuotes).orderBy(desc(leadsQuotes.createdAt)),
      db.select().from(products),
      db.select().from(projects),
      db
        .select()
        .from(activityLogs)
        .orderBy(desc(activityLogs.createdAt))
        .limit(12),
    ]);

    const productMap = new Map(allProducts.map((p) => [p.id, p.name]));

    const recentQuotes = allLeads.slice(0, 6).map((q) => ({
      ...q,
      productName: q.selectedProductId
        ? productMap.get(q.selectedProductId) || q.projectType
        : q.projectType,
    }));

    return {
      kpis: {
        totalQuotes: allLeads.length,
        newPendingQuotes: allLeads.filter((l) => l.status === 'New').length,
        activeProducts: allProducts.filter((p) => p.isPublished).length,
        publishedProjects: allProjects.filter((p) => p.isPublished).length,
      },
      recentQuotes,
      recentActivity: recentLogs,
    };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getAdminOverview');
      const baseline = getBaselinePublicSiteData();
      const offlineProducts = readOfflineProducts();
      return {
        kpis: {
          totalQuotes: 0,
          newPendingQuotes: 0,
          activeProducts: offlineProducts.filter((p) => p.isPublished).length,
          publishedProjects: baseline.projects.filter((p) => p.isPublished).length,
        },
        recentQuotes: [],
        recentActivity: [],
      };
    }
    console.error('Failed to load admin overview:', error);
    throw new Error('Failed to load overview metrics.', { cause: error });
  }
}

export async function getAdminProducts() {
  try {
    await ensureDatabaseSeeded();
    return await db
      .select()
      .from(products)
      .orderBy(asc(products.sortOrder), asc(products.id));
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getAdminProducts');
      return readOfflineProducts();
    }
    console.error('Failed to load admin products:', error);
    throw new Error('Failed to load products.', { cause: error });
  }
}

export async function getAdminProjects() {
  try {
    await ensureDatabaseSeeded();
    return await db
      .select()
      .from(projects)
      .orderBy(asc(projects.sortOrder), desc(projects.id));
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getAdminProjects');
      return getBaselinePublicSiteData().projects;
    }
    console.error('Failed to load admin projects:', error);
    throw new Error('Failed to load projects.', { cause: error });
  }
}

export async function getSiteConfigRecord() {
  try {
    await ensureDatabaseSeeded();
    const rows = await db.select().from(siteConfig).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getSiteConfigRecord');
      return getBaselinePublicSiteData().config;
    }
    throw error;
  }
}

function cleanConfigString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  return val.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim();
}

export async function updateSiteSection(
  id: number,
  data: Partial<typeof siteSections.$inferInsert>
) {
  try {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('Invalid slide section ID.');
    }
    const patch: Partial<typeof siteSections.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (typeof data.eyebrowText === 'string') patch.eyebrowText = data.eyebrowText;
    if (typeof data.eyebrowTextAr === 'string') patch.eyebrowTextAr = data.eyebrowTextAr;
    if (typeof data.headline === 'string') patch.headline = data.headline;
    if (typeof data.headlineAr === 'string') patch.headlineAr = data.headlineAr;
    if (typeof data.subheadline === 'string') patch.subheadline = data.subheadline;
    if (typeof data.subheadlineAr === 'string') patch.subheadlineAr = data.subheadlineAr;
    if (typeof data.accentNote === 'string') patch.accentNote = data.accentNote;
    if (typeof data.accentNoteAr === 'string') patch.accentNoteAr = data.accentNoteAr;
    if (typeof data.ctaText === 'string') patch.ctaText = data.ctaText;
    if (typeof data.ctaTextAr === 'string') patch.ctaTextAr = data.ctaTextAr;
    if (typeof data.ctaTarget === 'string') patch.ctaTarget = data.ctaTarget;
    if (typeof data.mediaUrl === 'string') patch.mediaUrl = data.mediaUrl;
    if (typeof data.isActive === 'boolean') patch.isActive = data.isActive;

    const [updated] = await withDbRetry(() =>
      db
        .update(siteSections)
        .set(patch)
        .where(eq(siteSections.id, id))
        .returning()
    );
    return updated ?? null;
  } catch (error) {
    console.error('Failed to update site section:', error);
    throw new Error('Failed to update slide section.', { cause: error });
  }
}

export async function updateSiteConfig(
  data: Partial<typeof siteConfig.$inferInsert>
) {
  try {
    await ensureDatabaseSeeded();
    const existing = await withDbRetry(() => db.select().from(siteConfig).limit(1));

    const sanitized: Partial<typeof siteConfig.$inferInsert> = {};
    const phoneDisplay = cleanConfigString(data.phoneDisplay);
    if (phoneDisplay !== undefined) sanitized.phoneDisplay = phoneDisplay;
    const whatsappNumber = cleanConfigString(data.whatsappNumber);
    if (whatsappNumber !== undefined) sanitized.whatsappNumber = whatsappNumber;
    const email = cleanConfigString(data.email);
    if (email !== undefined) sanitized.email = email;
    if (typeof data.addressEn === 'string') sanitized.addressEn = data.addressEn.trim();
    if (typeof data.addressAr === 'string') sanitized.addressAr = data.addressAr.trim();
    if (typeof data.yearsExperience === 'string') sanitized.yearsExperience = data.yearsExperience.trim();
    if (typeof data.projectsCount === 'string') sanitized.projectsCount = data.projectsCount.trim();
    if (typeof data.clientsCount === 'string') sanitized.clientsCount = data.clientsCount.trim();
    if (typeof data.dailyCapacity === 'string') sanitized.dailyCapacity = data.dailyCapacity.trim();
    if (typeof data.whyChooseUsEn === 'string') sanitized.whyChooseUsEn = data.whyChooseUsEn;
    if (typeof data.whyChooseUsAr === 'string') sanitized.whyChooseUsAr = data.whyChooseUsAr;
    if (typeof data.socialLinksJson === 'string') sanitized.socialLinksJson = data.socialLinksJson;
    if (typeof data.footerTextEn === 'string') sanitized.footerTextEn = data.footerTextEn;
    if (typeof data.footerTextAr === 'string') sanitized.footerTextAr = data.footerTextAr;
    if (typeof data.logoUrl === 'string') sanitized.logoUrl = data.logoUrl.trim();
    if (data.defaultLanguage === 'ar' || data.defaultLanguage === 'en') {
      sanitized.defaultLanguage = data.defaultLanguage;
    }
    if (typeof data.defaultSeoTitle === 'string') sanitized.defaultSeoTitle = data.defaultSeoTitle;
    if (typeof data.defaultSeoDescription === 'string') {
      sanitized.defaultSeoDescription = data.defaultSeoDescription;
    }

    if (existing.length === 0) {
      const [created] = await withDbRetry(() =>
        db
          .insert(siteConfig)
          .values({
            key: 'main',
            phoneDisplay: sanitized.phoneDisplay || '+20 100 670 6626',
            whatsappNumber: sanitized.whatsappNumber || '+201006706626',
            email: sanitized.email || 'marassibrickegypt@gmail.com',
            addressEn: sanitized.addressEn || 'Industrial Area, El Saff City',
            addressAr: sanitized.addressAr || 'المنطقة الصناعية، مدينة الصف',
            yearsExperience: sanitized.yearsExperience || '+10',
            projectsCount: sanitized.projectsCount || '+99',
            clientsCount: sanitized.clientsCount || '+99',
            dailyCapacity: sanitized.dailyCapacity || '3',
            whyChooseUsEn: sanitized.whyChooseUsEn || '',
            whyChooseUsAr: sanitized.whyChooseUsAr || '',
            socialLinksJson: sanitized.socialLinksJson || '{}',
            footerTextEn: sanitized.footerTextEn || '',
            footerTextAr: sanitized.footerTextAr || '',
            logoUrl:
              sanitized.logoUrl ||
              '/assets/aistudio/579221155_822958743939159_5183128984658417474_n_8c0ea655.jpg',
            defaultLanguage: sanitized.defaultLanguage || 'ar',
            defaultSeoTitle: sanitized.defaultSeoTitle || '',
            defaultSeoDescription: sanitized.defaultSeoDescription || '',
          })
          .returning()
      );
      return created;
    }

    const [updated] = await withDbRetry(() =>
      db
        .update(siteConfig)
        .set({ ...sanitized, updatedAt: new Date() })
        .where(eq(siteConfig.id, existing[0].id))
        .returning()
    );
    return updated;
  } catch (error) {
    console.error('Failed to update site config:', error);
    throw new Error('Failed to update site configuration.', { cause: error });
  }
}

export async function createProduct(data: typeof products.$inferInsert) {
  try {
    const [created] = await db.insert(products).values(data).returning();
    return created;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('createProduct');
      return createOfflineProduct(data);
    }
    console.error('Failed to create product:', error);
    throw new Error('Failed to create product.', { cause: error });
  }
}

export async function updateProduct(
  id: number,
  data: Partial<typeof products.$inferInsert>
) {
  try {
    const [updated] = await db
      .update(products)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    return updated ?? null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('updateProduct');
      return updateOfflineProduct(id, data);
    }
    console.error('Failed to update product:', error);
    throw new Error('Failed to update product.', { cause: error });
  }
}

export async function deleteProduct(id: number) {
  try {
    const [existing] = await db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);
    await db.delete(products).where(eq(products.id, id));
    return { deleted: true, name: existing?.name || String(id) };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('deleteProduct');
      return deleteOfflineProduct(id);
    }
    console.error('Failed to delete product:', error);
    throw new Error('Failed to delete product.', { cause: error });
  }
}

// =====================================
// ADMIN-ONLY PRICING & DELIVERY RATES
// =====================================
export async function bulkUpdateProductPrices(
  items: Array<{
    id: number;
    unitType?: string;
    pricePerUnit?: number;
    pricePerThousand?: number;
    stockStatus?: string;
  }>
) {
  try {
    await ensureDatabaseSeeded();
    const updatedRows: Array<typeof products.$inferSelect> = [];
    for (const item of items) {
      const id = Number(item.id);
      if (!Number.isInteger(id) || id <= 0) continue;

      const patch: Partial<typeof products.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (
        item.unitType === 'per_1000' ||
        item.unitType === 'per_sqm' ||
        item.unitType === 'per_piece'
      ) {
        patch.unitType = item.unitType;
      }
      if (item.pricePerUnit !== undefined && Number.isFinite(Number(item.pricePerUnit))) {
        patch.pricePerUnit = Math.max(0, Number(item.pricePerUnit));
      }
      if (
        item.pricePerThousand !== undefined &&
        Number.isFinite(Number(item.pricePerThousand))
      ) {
        patch.pricePerThousand = Math.max(0, Number(item.pricePerThousand));
      }
      if (
        typeof item.stockStatus === 'string' &&
        item.stockStatus.trim().length > 0
      ) {
        patch.stockStatus = item.stockStatus.trim();
      }

      const [updated] = await withDbRetry(() =>
        db
          .update(products)
          .set(patch)
          .where(eq(products.id, id))
          .returning()
      );
      if (updated) updatedRows.push(updated);
    }
    return updatedRows;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('bulkUpdateProductPrices');
      return bulkUpdateOfflineProductPrices(items);
    }
    console.error('Failed to bulk update product prices:', error);
    throw new Error('Failed to save product prices.', { cause: error });
  }
}

export async function getDeliveryRates() {
  try {
    await ensureDatabaseSeeded();
    await ensureDeliveryRatesSeeded();
    return await db
      .select()
      .from(deliveryRates)
      .orderBy(asc(deliveryRates.sortOrder), asc(deliveryRates.id));
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getDeliveryRates');
      return readOfflineDeliveryRates();
    }
    console.error('Failed to load delivery rates:', error);
    throw new Error('Failed to load delivery rates.', { cause: error });
  }
}

export async function createDeliveryRate(
  data: Partial<typeof deliveryRates.$inferInsert>
) {
  try {
    const zoneNameAr = String(data.zoneNameAr || '').trim();
    const zoneNameEn = String(data.zoneNameEn || zoneNameAr).trim();
    if (!zoneNameAr && !zoneNameEn) {
      throw new Error('Delivery zone name is required.');
    }

    const mode =
      data.pricingMode === 'per_1000' ||
      data.pricingMode === 'per_sqm' ||
      data.pricingMode === 'per_ton' ||
      data.pricingMode === 'per_trip'
        ? data.pricingMode
        : 'per_trip';

    const [created] = await withDbRetry(() =>
      db
        .insert(deliveryRates)
        .values({
          zoneNameAr: zoneNameAr || zoneNameEn,
          zoneNameEn: zoneNameEn || zoneNameAr,
          governorateAr: String(data.governorateAr || '').trim(),
          governorateEn: String(data.governorateEn || '').trim(),
          vehicleTypeAr: String(data.vehicleTypeAr || 'شاحنة مرسيدس / تريلا').trim(),
          vehicleTypeEn: String(data.vehicleTypeEn || 'Mercedes Heavy Truck').trim(),
          pricingMode: mode,
          rateEgp: Math.max(0, Number(data.rateEgp) || 0),
          unloadingFeeEgp: Math.max(0, Number(data.unloadingFeeEgp) || 0),
          maxUnitsPerTrip: toSafeInt(data.maxUnitsPerTrip, 10000, 100, 200000),
          maxTonsPerTrip: Math.max(1, Number(data.maxTonsPerTrip) || 30),
          estimatedTimeAr: String(data.estimatedTimeAr || 'نفس اليوم / 24 ساعة').trim(),
          estimatedTimeEn: String(data.estimatedTimeEn || 'Same day / 24h').trim(),
          notes: String(data.notes || '').trim(),
          sortOrder: toSafeInt(data.sortOrder, 0, 0, 10000),
          isActive: data.isActive !== false,
          updatedAt: new Date(),
        })
        .returning()
    );
    return created;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('createDeliveryRate');
      return createOfflineDeliveryRate(data);
    }
    console.error('Failed to create delivery rate:', error);
    throw new Error('Failed to create delivery rate.', { cause: error });
  }
}

export async function updateDeliveryRate(
  id: number,
  data: Partial<typeof deliveryRates.$inferInsert>
) {
  try {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('Invalid delivery rate ID.');
    }
    const patch: Partial<typeof deliveryRates.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (typeof data.zoneNameAr === 'string') patch.zoneNameAr = data.zoneNameAr.trim();
    if (typeof data.zoneNameEn === 'string') patch.zoneNameEn = data.zoneNameEn.trim();
    if (typeof data.governorateAr === 'string') patch.governorateAr = data.governorateAr.trim();
    if (typeof data.governorateEn === 'string') patch.governorateEn = data.governorateEn.trim();
    if (typeof data.vehicleTypeAr === 'string') patch.vehicleTypeAr = data.vehicleTypeAr.trim();
    if (typeof data.vehicleTypeEn === 'string') patch.vehicleTypeEn = data.vehicleTypeEn.trim();
    if (
      data.pricingMode === 'per_trip' ||
      data.pricingMode === 'per_1000' ||
      data.pricingMode === 'per_sqm' ||
      data.pricingMode === 'per_ton'
    ) {
      patch.pricingMode = data.pricingMode;
    }
    if (data.rateEgp !== undefined && Number.isFinite(Number(data.rateEgp))) {
      patch.rateEgp = Math.max(0, Number(data.rateEgp));
    }
    if (data.unloadingFeeEgp !== undefined && Number.isFinite(Number(data.unloadingFeeEgp))) {
      patch.unloadingFeeEgp = Math.max(0, Number(data.unloadingFeeEgp));
    }
    if (data.maxUnitsPerTrip !== undefined) {
      patch.maxUnitsPerTrip = toSafeInt(data.maxUnitsPerTrip, 10000, 100, 200000);
    }
    if (data.maxTonsPerTrip !== undefined && Number.isFinite(Number(data.maxTonsPerTrip))) {
      patch.maxTonsPerTrip = Math.max(1, Number(data.maxTonsPerTrip));
    }
    if (typeof data.estimatedTimeAr === 'string') {
      patch.estimatedTimeAr = data.estimatedTimeAr.trim();
    }
    if (typeof data.estimatedTimeEn === 'string') {
      patch.estimatedTimeEn = data.estimatedTimeEn.trim();
    }
    if (typeof data.notes === 'string') patch.notes = data.notes.trim();
    if (data.sortOrder !== undefined) {
      patch.sortOrder = toSafeInt(data.sortOrder, 0, 0, 10000);
    }
    if (typeof data.isActive === 'boolean') patch.isActive = data.isActive;

    const [updated] = await withDbRetry(() =>
      db
        .update(deliveryRates)
        .set(patch)
        .where(eq(deliveryRates.id, id))
        .returning()
    );
    return updated ?? null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('updateDeliveryRate');
      return updateOfflineDeliveryRate(id, data);
    }
    console.error('Failed to update delivery rate:', error);
    throw new Error('Failed to update delivery rate.', { cause: error });
  }
}

export async function deleteDeliveryRate(id: number) {
  try {
    const [existing] = await db
      .select()
      .from(deliveryRates)
      .where(eq(deliveryRates.id, id))
      .limit(1);
    await db.delete(deliveryRates).where(eq(deliveryRates.id, id));
    return { deleted: true, zoneName: existing?.zoneNameAr || String(id) };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('deleteDeliveryRate');
      return deleteOfflineDeliveryRate(id);
    }
    console.error('Failed to delete delivery rate:', error);
    throw new Error('Failed to delete delivery rate.', { cause: error });
  }
}

export async function createProject(data: typeof projects.$inferInsert) {
  try {
    const [created] = await db.insert(projects).values(data).returning();
    return created;
  } catch (error) {
    console.error('Failed to create project:', error);
    throw new Error('Failed to create project.', { cause: error });
  }
}

export async function updateProject(
  id: number,
  data: Partial<typeof projects.$inferInsert>
) {
  try {
    const [updated] = await db
      .update(projects)
      .set(data)
      .where(eq(projects.id, id))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed to update project:', error);
    throw new Error('Failed to update project.', { cause: error });
  }
}

export async function deleteProject(id: number) {
  try {
    const [existing] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, id))
      .limit(1);
    await db.delete(projects).where(eq(projects.id, id));
    return { deleted: true, title: existing?.title || String(id) };
  } catch (error) {
    console.error('Failed to delete project:', error);
    throw new Error('Failed to delete project.', { cause: error });
  }
}

export async function createLicense(data: typeof licenses.$inferInsert) {
  try {
    const [created] = await db.insert(licenses).values(data).returning();
    return created;
  } catch (error) {
    console.error('Failed to create license:', error);
    throw new Error('Failed to create license.', { cause: error });
  }
}

export async function updateLicense(
  id: number,
  data: Partial<typeof licenses.$inferInsert>
) {
  try {
    const [updated] = await db
      .update(licenses)
      .set(data)
      .where(eq(licenses.id, id))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed to update license:', error);
    throw new Error('Failed to update license.', { cause: error });
  }
}

export async function deleteLicense(id: number) {
  try {
    await db.delete(licenses).where(eq(licenses.id, id));
    return { deleted: true };
  } catch (error) {
    console.error('Failed to delete license:', error);
    throw new Error('Failed to delete license.', { cause: error });
  }
}

// =====================================
// CUSTOMERS CRM (Deduplicated by phone or email)
// =====================================
function normalizePhone(input: string): string {
  return input.replace(/[^\d]/g, '');
}

export async function upsertCustomerRecord(input: {
  name: string;
  companyName?: string;
  phone?: string;
  email?: string;
  location?: string;
  notes?: string;
}) {
  const cleanPhone = normalizePhone(input.phone || '');
  const cleanEmail = (input.email || '').trim().toLowerCase();

  const allCustomers = await db.select().from(customers);
  const existing = allCustomers.find((c) => {
    const phoneMatch = cleanPhone.length >= 6 && normalizePhone(c.phone) === cleanPhone;
    const emailMatch = cleanEmail.length > 3 && c.email.trim().toLowerCase() === cleanEmail;
    return phoneMatch || emailMatch;
  });

  if (existing) {
    const [updated] = await db
      .update(customers)
      .set({
        name: input.name || existing.name,
        companyName: input.companyName || existing.companyName,
        phone: input.phone || existing.phone,
        email: input.email || existing.email,
        location: input.location || existing.location,
        updatedAt: new Date(),
      })
      .where(eq(customers.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(customers)
    .values({
      name: input.name.trim(),
      companyName: (input.companyName || '').trim(),
      phone: (input.phone || '').trim(),
      email: (input.email || '').trim(),
      location: (input.location || '').trim(),
      notes: (input.notes || '').trim(),
    })
    .returning();
  return created;
}

export async function getCustomers(user?: { uid: string; role: string }) {
  try {
    const [allCustomers, allLeads] = await Promise.all([
      db.select().from(customers).orderBy(desc(customers.updatedAt)),
      db.select().from(leadsQuotes).orderBy(desc(leadsQuotes.createdAt)),
    ]);

    const visibleCustomers =
      user?.role === 'Sales Employee'
        ? allCustomers.filter((c) =>
            allLeads.some(
              (l) => l.customerId === c.id && l.assignedToUid === user.uid
            )
          )
        : allCustomers;

    return visibleCustomers.map((c) => {
      const custLeads = allLeads.filter((l) => l.customerId === c.id);
      return {
        ...c,
        quoteCount: custLeads.length,
        lastQuoteAt: custLeads[0]?.createdAt ?? null,
      };
    });
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getCustomers');
      return [];
    }
    console.error('Failed to fetch customers:', error);
    throw new Error('Failed to load customers.', { cause: error });
  }
}

export async function createCustomerManual(input: {
  name: string;
  companyName?: string;
  phone?: string;
  email?: string;
  location?: string;
  notes?: string;
}) {
  return upsertCustomerRecord(input);
}

export async function updateCustomerRecord(
  id: number,
  data: Partial<typeof customers.$inferInsert>
) {
  try {
    const [updated] = await db
      .update(customers)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed to update customer:', error);
    throw new Error('Failed to update customer.', { cause: error });
  }
}

// =====================================
// QUOTE REQUESTS CRM
// =====================================
export async function getLeads(user?: { uid: string; role: string }) {
  try {
    const [allLeads, allProducts] = await Promise.all([
      user?.role === 'Sales Employee'
        ? db
            .select()
            .from(leadsQuotes)
            .where(eq(leadsQuotes.assignedToUid, user.uid))
            .orderBy(desc(leadsQuotes.createdAt))
        : db.select().from(leadsQuotes).orderBy(desc(leadsQuotes.createdAt)),
      db.select().from(products),
    ]);

    const prodMap = new Map(allProducts.map((p) => [p.id, p.name]));
    return allLeads.map((l) => ({
      ...l,
      productName: l.selectedProductId
        ? prodMap.get(l.selectedProductId) || l.projectType
        : l.projectType,
    }));
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getLeads');
      return [];
    }
    console.error('Failed to fetch leads:', error);
    throw new Error('Failed to retrieve quote requests.', { cause: error });
  }
}

export async function createLead(data: typeof leadsQuotes.$inferInsert) {
  try {
    const phonePart = data.phoneOrEmail.split('·')[0]?.trim() || data.phoneOrEmail;
    const emailPart =
      data.email ||
      (data.phoneOrEmail.includes('@')
        ? data.phoneOrEmail.split('·').find((s) => s.includes('@'))?.trim() || ''
        : '');

    const customer = await upsertCustomerRecord({
      name: data.customerName,
      companyName: data.companyName,
      phone: phonePart,
      email: emailPart,
      location: data.projectLocation,
    });

    const safeProductId = toSafePositiveInt(data.selectedProductId);
    const payload = {
      ...data,
      selectedProductId: safeProductId,
      calculatedAreaSqm: Number.isFinite(Number(data.calculatedAreaSqm))
        ? Math.max(0, Number(data.calculatedAreaSqm))
        : 0,
      estimatedQuantity: toSafeInt(data.estimatedQuantity, 0, 0, 2147483647),
      estimatedTotalPrice: Number.isFinite(Number(data.estimatedTotalPrice))
        ? Math.max(0, Number(data.estimatedTotalPrice))
        : 0,
      customerId: customer.id,
      email: emailPart,
    };

    try {
      const [created] = await withDbRetry(() =>
        db.insert(leadsQuotes).values(payload).returning()
      );
      return created;
    } catch (insertErr) {
      if (getPgErrorCode(insertErr) === '23503' && payload.selectedProductId !== null) {
        const [created] = await withDbRetry(() =>
          db
            .insert(leadsQuotes)
            .values({ ...payload, selectedProductId: null })
            .returning()
        );
        return created;
      }
      throw insertErr;
    }
  } catch (error) {
    console.error('Failed to save lead inquiry:', error);
    throw new Error('Failed to save quote inquiry.', { cause: error });
  }
}

export async function getLeadById(id: number) {
  const rows = await db
    .select()
    .from(leadsQuotes)
    .where(eq(leadsQuotes.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function updateLead(
  id: number,
  data: Partial<typeof leadsQuotes.$inferInsert>
) {
  try {
    const [updated] = await db
      .update(leadsQuotes)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(leadsQuotes.id, id))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed to update lead:', error);
    throw new Error('Failed to update lead status.', { cause: error });
  }
}

export async function deleteLead(id: number) {
  try {
    const [existing] = await db
      .select()
      .from(leadsQuotes)
      .where(eq(leadsQuotes.id, id))
      .limit(1);
    await db.delete(leadsQuotes).where(eq(leadsQuotes.id, id));
    return { deleted: true, customerName: existing?.customerName || String(id) };
  } catch (error) {
    console.error('Failed to delete lead:', error);
    throw new Error('Failed to delete lead.', { cause: error });
  }
}

// =====================================
// MEDIA LIBRARY
// =====================================
export async function getMediaAssets() {
  try {
    await ensureDatabaseSeeded();
    const [assets, allProducts, allProjects, allSections, configs] =
      await Promise.all([
        db
          .select({
            id: mediaAssets.id,
            filename: mediaAssets.filename,
            folder: mediaAssets.folder,
            mimeType: mediaAssets.mimeType,
            sizeBytes: mediaAssets.sizeBytes,
            url: mediaAssets.url,
            uploadedBy: mediaAssets.uploadedBy,
            createdAt: mediaAssets.createdAt,
          })
          .from(mediaAssets)
          .orderBy(desc(mediaAssets.createdAt)),
        db.select().from(products),
        db.select().from(projects),
        db.select().from(siteSections),
        db.select().from(siteConfig).limit(1),
      ]);

    const cfg = configs[0];

    return assets.map((asset) => {
      const usedIn: string[] = [];
      for (const p of allProducts) {
        if (p.isPublished && p.imageUrl === asset.url) {
          usedIn.push(`Product: ${p.name}`);
        }
      }
      for (const pr of allProjects) {
        if (
          pr.isPublished &&
          (pr.coverImageUrl === asset.url || pr.galleryImages.includes(asset.url))
        ) {
          usedIn.push(`Project: ${pr.title}`);
        }
      }
      for (const s of allSections) {
        if (s.isActive && s.mediaUrl === asset.url) {
          usedIn.push(`Section: Slide ${s.slideNumber}`);
        }
      }
      if (cfg && cfg.logoUrl === asset.url) {
        usedIn.push('Settings: Brand Logo');
      }
      return { ...asset, usedIn };
    });
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getMediaAssets');
      return getBaselineMediaAssets();
    }
    console.error('Failed to fetch media assets:', error);
    throw new Error('Failed to load media library.', { cause: error });
  }
}

export async function createMediaAsset(input: {
  filename: string;
  folder: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
  uploadedBy: string;
}) {
  try {
    const [inserted] = await db
      .insert(mediaAssets)
      .values({
        filename: input.filename,
        folder: input.folder || 'General',
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        url: '',
        dataBase64: input.dataBase64,
        uploadedBy: input.uploadedBy,
      })
      .returning();

    const finalUrl = `/api/media/${inserted.id}`;
    const [updated] = await db
      .update(mediaAssets)
      .set({ url: finalUrl })
      .where(eq(mediaAssets.id, inserted.id))
      .returning({
        id: mediaAssets.id,
        filename: mediaAssets.filename,
        folder: mediaAssets.folder,
        mimeType: mediaAssets.mimeType,
        sizeBytes: mediaAssets.sizeBytes,
        url: mediaAssets.url,
        uploadedBy: mediaAssets.uploadedBy,
        createdAt: mediaAssets.createdAt,
      });

    return { ...updated, usedIn: [] };
  } catch (error) {
    console.error('Failed to upload media asset:', error);
    throw new Error('Failed to upload image.', { cause: error });
  }
}

export async function getMediaBinaryById(id: number) {
  try {
    const [asset] = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);
    return asset ?? null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getMediaBinaryById');
      return null;
    }
    throw error;
  }
}

export async function deleteMediaAsset(id: number, force = false) {
  const all = await getMediaAssets();
  const target = all.find((a) => a.id === id);
  if (!target) {
    return { deleted: false, reason: 'Not found' };
  }
  if (!force && target.usedIn.length > 0) {
    return {
      deleted: false,
      inUse: true,
      usedIn: target.usedIn,
    };
  }
  await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
  return { deleted: true, filename: target.filename };
}

// =====================================
// ANALYTICS & TELEMETRY (ZERO FAKE DATA)
// =====================================
export async function recordAnalyticsEvent(
  data: typeof analyticsEvents.$inferInsert
): Promise<typeof analyticsEvents.$inferSelect | { id: null; skipped: true }> {
  const sanitized: typeof analyticsEvents.$inferInsert = {
    sessionId: String(data.sessionId || 'anon').trim().slice(0, 120) || 'anon',
    visitorHash:
      String(data.visitorHash || data.sessionId || 'anon').trim().slice(0, 120) || 'anon',
    eventType: String(data.eventType || 'page_view').trim().slice(0, 40) || 'page_view',
    slideIndex: toSafeInt(data.slideIndex, 1, 1, 20),
    productId: toSafePositiveInt(data.productId),
    deviceType: String(data.deviceType || 'Desktop').trim().slice(0, 40) || 'Desktop',
    browser: String(data.browser || 'Chrome').trim().slice(0, 40) || 'Chrome',
    country: String(data.country || 'Egypt').trim().slice(0, 80) || 'Egypt',
    city:
      String(data.city || 'Alexandria / North Coast').trim().slice(0, 80) ||
      'Alexandria / North Coast',
    referrer: String(data.referrer || 'Direct').trim().slice(0, 160) || 'Direct',
    durationMs: toSafeInt(data.durationMs, 0, 0, 3600000),
  };

  try {
    try {
      const [created] = await withDbRetry(() =>
        db.insert(analyticsEvents).values(sanitized).returning()
      );
      return created;
    } catch (insertErr) {
      if (getPgErrorCode(insertErr) === '23503' && sanitized.productId !== null) {
        const [created] = await withDbRetry(() =>
          db
            .insert(analyticsEvents)
            .values({ ...sanitized, productId: null })
            .returning()
        );
        return created;
      }
      throw insertErr;
    }
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('recordAnalyticsEvent');
      return { id: null, skipped: true };
    }
    console.error('Failed to record analytics event:', error);
    throw new Error('Failed to log analytics event.', { cause: error });
  }
}

export async function getAnalyticsSummary(
  range: string = '7d',
  customStart?: string,
  customEnd?: string
) {
  try {
    const now = new Date();
    let sinceDate: Date | null = null;
    let untilDate: Date | null = null;
    let daysBack = 7;

    if (range === 'today') {
      sinceDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      daysBack = 1;
    } else if (range === '7d') {
      sinceDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      daysBack = 7;
    } else if (range === '30d') {
      sinceDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      daysBack = 30;
    } else if (range === '90d') {
      sinceDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      daysBack = 90;
    } else if (range === 'custom' && customStart) {
      sinceDate = new Date(customStart);
      untilDate = customEnd ? new Date(`${customEnd}T23:59:59Z`) : now;
      daysBack = Math.max(
        1,
        Math.min(
          90,
          Math.ceil((untilDate.getTime() - sinceDate.getTime()) / (24 * 60 * 60 * 1000))
        )
      );
    }

    const eventWhere =
      sinceDate && untilDate
        ? and(
            gte(analyticsEvents.createdAt, sinceDate),
            lte(analyticsEvents.createdAt, untilDate)
          )
        : sinceDate
          ? gte(analyticsEvents.createdAt, sinceDate)
          : undefined;

    const leadWhere =
      sinceDate && untilDate
        ? and(
            gte(leadsQuotes.createdAt, sinceDate),
            lte(leadsQuotes.createdAt, untilDate)
          )
        : sinceDate
          ? gte(leadsQuotes.createdAt, sinceDate)
          : undefined;

    const [events, leads, allProducts, seoRows] = await Promise.all([
      eventWhere
        ? db
            .select()
            .from(analyticsEvents)
            .where(eventWhere)
            .orderBy(desc(analyticsEvents.createdAt))
        : db.select().from(analyticsEvents).orderBy(desc(analyticsEvents.createdAt)),
      leadWhere
        ? db.select().from(leadsQuotes).where(leadWhere)
        : db.select().from(leadsQuotes),
      db.select().from(products),
      db.select().from(seoSettings).limit(1),
    ]);

    const ga4MeasurementId = seoRows[0]?.ga4MeasurementId?.trim() || 'G-L7QY655X25';
    const ga4Connected = /^G-[A-Z0-9]+$/i.test(ga4MeasurementId);

    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const activeSessionSet = new Set<string>();
    const totalSessionSet = new Set<string>();
    let pageViews = 0;
    let formSubmissions = 0;
    let totalDurationMs = 0;
    let durationSamples = 0;

    const sourceStats = {
      all: 0,
      seo: 0,
      social: 0,
      referral: 0,
      direct: 0,
      ads: 0,
    };

    const productViewCounts = new Map<number, number>();

    const slideSessionMap: Record<number, Set<string>> = {
      1: new Set(),
      2: new Set(),
      3: new Set(),
      4: new Set(),
      5: new Set(),
      6: new Set(),
      7: new Set(),
    };
    const slideDwellMap: Record<number, { totalMs: number; count: number }> = {
      1: { totalMs: 0, count: 0 },
      2: { totalMs: 0, count: 0 },
      3: { totalMs: 0, count: 0 },
      4: { totalMs: 0, count: 0 },
      5: { totalMs: 0, count: 0 },
      6: { totalMs: 0, count: 0 },
      7: { totalMs: 0, count: 0 },
    };

    const deviceCounts: Record<string, number> = {};
    const cityCounts: Record<string, number> = {};
    const referrerCounts: Record<string, number> = {};

    const dailyMap = new Map<string, { visits: number; submissions: number }>();
    const bucketDays = Math.min(daysBack, 30);
    for (let i = bucketDays - 1; i >= 0; i--) {
      const d = new Date((untilDate || now).getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { visits: 0, submissions: 0 });
    }

    for (const ev of events) {
      totalSessionSet.add(ev.sessionId);
      if (new Date(ev.createdAt) >= fiveMinutesAgo) {
        activeSessionSet.add(ev.sessionId);
      }
      if (ev.eventType === 'page_view') {
        pageViews += 1;
        sourceStats.all += 1;
        const ref = (ev.referrer || 'Direct').toLowerCase();
        if (ref.includes('google') || ref.includes('bing') || ref.includes('search')) {
          sourceStats.seo += 1;
        } else if (
          ref.includes('facebook') ||
          ref.includes('instagram') ||
          ref.includes('linkedin')
        ) {
          sourceStats.social += 1;
        } else if (ref.includes('ads') || ref.includes('utm')) {
          sourceStats.ads += 1;
        } else if (ref === 'direct' || ref === '') {
          sourceStats.direct += 1;
        } else {
          sourceStats.referral += 1;
        }

        const dayKey = new Date(ev.createdAt).toISOString().slice(0, 10);
        if (dailyMap.has(dayKey)) {
          dailyMap.get(dayKey)!.visits += 1;
        }
      }
      if (ev.eventType === 'form_submit') {
        formSubmissions += 1;
        const dayKey = new Date(ev.createdAt).toISOString().slice(0, 10);
        if (dailyMap.has(dayKey)) {
          dailyMap.get(dayKey)!.submissions += 1;
        }
      }
      if (ev.eventType === 'product_inspect' && ev.productId) {
        productViewCounts.set(
          ev.productId,
          (productViewCounts.get(ev.productId) || 0) + 1
        );
      }
      if (ev.durationMs > 0) {
        totalDurationMs += ev.durationMs;
        durationSamples += 1;
      }
      if (ev.slideIndex >= 1 && ev.slideIndex <= 7) {
        slideSessionMap[ev.slideIndex].add(ev.sessionId);
        if (ev.durationMs > 0) {
          slideDwellMap[ev.slideIndex].totalMs += ev.durationMs;
          slideDwellMap[ev.slideIndex].count += 1;
        }
      }

      deviceCounts[ev.deviceType] = (deviceCounts[ev.deviceType] || 0) + 1;
      cityCounts[ev.city] = (cityCounts[ev.city] || 0) + 1;
      referrerCounts[ev.referrer] = (referrerCounts[ev.referrer] || 0) + 1;
    }

    const totalSessions = totalSessionSet.size;
    const avgDurationSeconds =
      durationSamples > 0 ? Math.round(totalDurationMs / durationSamples / 1000) : 0;

    let engagedSessions = 0;
    const sessionSlideSets = new Map<string, Set<number>>();
    for (const ev of events) {
      if (!sessionSlideSets.has(ev.sessionId)) {
        sessionSlideSets.set(ev.sessionId, new Set());
      }
      sessionSlideSets.get(ev.sessionId)!.add(ev.slideIndex);
    }
    sessionSlideSets.forEach((slides) => {
      if (slides.size > 1) engagedSessions += 1;
    });

    const engagementRate =
      totalSessions > 0 ? Math.round((engagedSessions / totalSessions) * 100) : 0;

    const effectiveSubmissions = Math.max(leads.length, formSubmissions);
    const conversionRate =
      totalSessions > 0
        ? Number(((effectiveSubmissions / totalSessions) * 100).toFixed(1))
        : 0;

    const prodMap = new Map(allProducts.map((p) => [p.id, p.name]));
    const topViewedProducts = Array.from(productViewCounts.entries())
      .map(([productId, views]) => ({
        productId,
        name: prodMap.get(productId) || `Product #${productId}`,
        views,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6);

    const dailySeries = Array.from(dailyMap.entries()).map(([date, val]) => {
      const dt = new Date(date);
      const label = dt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      return {
        date,
        label,
        visits: val.visits,
        submissions: val.submissions,
      };
    });

    const slideLabels = [
      '01 Hero',
      '02 About',
      '03 Catalog',
      '04 Calculator',
      '05 Projects',
      '06 Quality',
      '07 Contacts',
    ];

    const slideFunnel = [1, 2, 3, 4, 5, 6, 7].map((idx) => {
      const sessions = slideSessionMap[idx].size;
      const retentionPct =
        totalSessions > 0 ? Math.round((sessions / totalSessions) * 100) : 0;
      const dwell = slideDwellMap[idx];
      const avgDwellSec =
        dwell.count > 0 ? Number((dwell.totalMs / dwell.count / 1000).toFixed(1)) : 0;
      return {
        slideIndex: idx,
        label: slideLabels[idx - 1],
        sessions,
        retentionPct,
        avgDwellSec,
      };
    });

    return {
      range,
      ga4Connected,
      ga4MeasurementId,
      liveActiveVisitors: activeSessionSet.size,
      totalSessions,
      pageViews,
      formSubmissions: effectiveSubmissions,
      totalEvents: events.length,
      avgDurationSeconds,
      engagementRate,
      conversionRate,
      leadsCount: leads.length,
      sources: sourceStats,
      dailySeries,
      topViewedProducts,
      slideFunnel,
      devices: Object.entries(deviceCounts).map(([name, value]) => ({ name, value })),
      cities: Object.entries(cityCounts)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6),
      referrers: Object.entries(referrerCounts)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6),
      recentEvents: events.slice(0, 20),
    };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getAnalyticsSummary');
      const now = new Date();
      let daysBack = 7;
      let untilDate: Date | null = null;
      if (range === 'today') daysBack = 1;
      else if (range === '30d') daysBack = 30;
      else if (range === '90d') daysBack = 90;
      else if (range === 'custom' && customStart) {
        const sinceDate = new Date(customStart);
        untilDate = customEnd ? new Date(`${customEnd}T23:59:59Z`) : now;
        if (!Number.isNaN(sinceDate.getTime()) && !Number.isNaN(untilDate.getTime())) {
          daysBack = Math.max(
            1,
            Math.min(
              90,
              Math.ceil((untilDate.getTime() - sinceDate.getTime()) / (24 * 60 * 60 * 1000))
            )
          );
        }
      }
      const bucketDays = Math.min(daysBack, 30);
      const dailySeries: Array<{
        date: string;
        label: string;
        visits: number;
        submissions: number;
      }> = [];
      for (let i = bucketDays - 1; i >= 0; i--) {
        const d = new Date((untilDate || now).getTime() - i * 24 * 60 * 60 * 1000);
        const date = d.toISOString().slice(0, 10);
        dailySeries.push({
          date,
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          visits: 0,
          submissions: 0,
        });
      }
      const slideLabels = [
        '01 Hero',
        '02 About',
        '03 Catalog',
        '04 Calculator',
        '05 Projects',
        '06 Quality',
        '07 Contacts',
      ];
      const baselineSeo = getBaselinePublicSiteData().seo;
      const ga4MeasurementId =
        baselineSeo[0]?.ga4MeasurementId?.trim() || 'G-L7QY655X25';
      return {
        range,
        ga4Connected: /^G-[A-Z0-9]+$/i.test(ga4MeasurementId),
        ga4MeasurementId,
        liveActiveVisitors: 0,
        totalSessions: 0,
        pageViews: 0,
        formSubmissions: 0,
        totalEvents: 0,
        avgDurationSeconds: 0,
        engagementRate: 0,
        conversionRate: 0,
        leadsCount: 0,
        sources: { all: 0, seo: 0, social: 0, referral: 0, direct: 0, ads: 0 },
        dailySeries,
        topViewedProducts: [],
        slideFunnel: [1, 2, 3, 4, 5, 6, 7].map((idx) => ({
          slideIndex: idx,
          label: slideLabels[idx - 1],
          sessions: 0,
          retentionPct: 0,
          avgDwellSec: 0,
        })),
        devices: [],
        cities: [],
        referrers: [],
        recentEvents: [],
      };
    }
    console.error('Failed to compute analytics summary:', error);
    throw new Error('Failed to load analytics telemetry.', { cause: error });
  }
}

function normalizeRoutePath(input: string): string {
  const trimmed = String(input || '').trim();
  if (!trimmed) return '/';
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (withSlash.length > 1) {
    return withSlash.replace(/\/+$/, '');
  }
  return '/';
}

function validateRobotsTxtSafety(robotsTxt: string) {
  const lines = robotsTxt.split(/\r?\n/).map((l) => l.trim());
  let inWildcardAgent = false;
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    if (/^user-agent:\s*\*/i.test(line)) {
      inWildcardAgent = true;
      continue;
    }
    if (/^user-agent:/i.test(line)) {
      inWildcardAgent = false;
      continue;
    }
    if (inWildcardAgent && /^disallow:\s*\/\s*$/i.test(line)) {
      throw new Error(
        'Unsafe robots.txt rule detected: "Disallow: /" under User-agent: * would de-index the entire website.'
      );
    }
  }
}

function serializeSeoSettingRow(row: typeof seoSettings.$inferSelect): DbSeoSetting {
  return {
    ...row,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeSeoKeywordRow(row: typeof seoKeywords.$inferSelect): DbSeoKeyword {
  return {
    ...row,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function sanitizeJsonStringField(val: unknown, fallback = '[]'): string {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    try {
      JSON.parse(trimmed);
      return trimmed;
    } catch {
      throw new Error('Structured SEO JSON array field contains invalid JSON.');
    }
  }
  if (Array.isArray(val)) {
    return JSON.stringify(val);
  }
  return fallback;
}

function validateAndSanitizeSeoPatch(
  data: Partial<SeoOnPagePayload> & Record<string, unknown>,
  base?: Partial<SeoOnPagePayload>
): Partial<typeof seoSettings.$inferInsert> {
  const patch: Partial<typeof seoSettings.$inferInsert> = {};

  if (typeof data.entityType === 'string' && ['page', 'product', 'project', 'article'].includes(data.entityType)) {
    patch.entityType = data.entityType;
  } else if (base?.entityType) {
    patch.entityType = base.entityType;
  }

  if (typeof data.entitySlug === 'string') {
    patch.entitySlug = data.entitySlug.trim();
  }
  if (typeof data.metaTitle === 'string') patch.metaTitle = data.metaTitle.trim();
  if (typeof data.metaDescription === 'string') patch.metaDescription = data.metaDescription.trim();
  if (typeof data.focusKeywords === 'string') patch.focusKeywords = data.focusKeywords.trim();
  if (typeof data.secondaryKeywords === 'string') {
    patch.secondaryKeywords = data.secondaryKeywords.trim();
  }
  if (typeof data.ogTitle === 'string') patch.ogTitle = data.ogTitle.trim();
  if (typeof data.ogDescription === 'string') patch.ogDescription = data.ogDescription.trim();
  if (typeof data.ogType === 'string') patch.ogType = data.ogType.trim() || 'website';
  if (typeof data.ogImageUrl === 'string') patch.ogImageUrl = data.ogImageUrl.trim();
  if (typeof data.twitterCard === 'string') {
    patch.twitterCard = data.twitterCard.trim() || 'summary_large_image';
  }
  if (typeof data.twitterTitle === 'string') patch.twitterTitle = data.twitterTitle.trim();
  if (typeof data.twitterDescription === 'string') {
    patch.twitterDescription = data.twitterDescription.trim();
  }
  if (typeof data.twitterImageUrl === 'string') {
    patch.twitterImageUrl = data.twitterImageUrl.trim();
  }
  if (typeof data.imageAltText === 'string') patch.imageAltText = data.imageAltText.trim();
  if (typeof data.h1Heading === 'string') patch.h1Heading = data.h1Heading.trim();

  if (data.h2HeadingsJson !== undefined) {
    patch.h2HeadingsJson = sanitizeJsonStringField(data.h2HeadingsJson, '[]');
  }
  if (data.internalLinksJson !== undefined) {
    patch.internalLinksJson = sanitizeJsonStringField(data.internalLinksJson, '[]');
  }
  if (data.breadcrumbsJson !== undefined) {
    patch.breadcrumbsJson = sanitizeJsonStringField(data.breadcrumbsJson, '[]');
  }
  if (data.hreflangJson !== undefined) {
    patch.hreflangJson = sanitizeJsonStringField(data.hreflangJson, '[]');
  }

  if (typeof data.canonicalUrl === 'string') {
    const trimmedCanon = data.canonicalUrl.trim();
    if (trimmedCanon && !/^https?:\/\//i.test(trimmedCanon)) {
      throw new Error('Canonical URL must start with http:// or https://.');
    }
    patch.canonicalUrl = trimmedCanon;
  }

  if (typeof data.schemaJsonLd === 'string') {
    const trimmedJson = data.schemaJsonLd.trim();
    if (trimmedJson) {
      try {
        JSON.parse(trimmedJson);
      } catch {
        throw new Error('Schema JSON-LD must be valid JSON.');
      }
    }
    patch.schemaJsonLd = trimmedJson;
  }

  if (typeof data.robotsTxt === 'string') {
    const trimmedRobots = data.robotsTxt.trim();
    if (trimmedRobots) {
      validateRobotsTxtSafety(trimmedRobots);
    }
    patch.robotsTxt = trimmedRobots;
  }

  if (typeof data.ga4MeasurementId === 'string') {
    const trimmedGa4 = data.ga4MeasurementId.trim();
    if (trimmedGa4 && !/^G-[A-Z0-9]{4,20}$/i.test(trimmedGa4)) {
      throw new Error('GA4 Measurement ID must match format G-XXXXXXXXXX.');
    }
    patch.ga4MeasurementId = trimmedGa4;
  }

  if (typeof data.gscPropertyUrl === 'string') {
    patch.gscPropertyUrl = data.gscPropertyUrl.trim();
  }
  if (typeof data.noindex === 'boolean') {
    patch.noindex = data.noindex;
  }

  return patch;
}

export async function getSeoData() {
  try {
    await ensureDatabaseSeeded();
    const [
      settingsList,
      keywordsList,
      redirectsList,
      auditHistory,
      snapshotsList,
      productsList,
      projectsList,
    ] = await Promise.all([
      db.select().from(seoSettings).orderBy(asc(seoSettings.id)),
      db
        .select()
        .from(seoKeywords)
        .orderBy(desc(seoKeywords.isPrimary), desc(seoKeywords.impressions), asc(seoKeywords.id)),
      db.select().from(seoRedirects).orderBy(desc(seoRedirects.updatedAt)),
      db.select().from(seoAuditRuns).orderBy(desc(seoAuditRuns.createdAt)).limit(10),
      getSeoSnapshotsResilient(20),
      db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id)),
      db.select().from(projects).orderBy(asc(projects.sortOrder), desc(projects.id)),
    ]);

    const serializedSettings = settingsList.map(serializeSeoSettingRow);
    const serializedKeywords = keywordsList.map(serializeSeoKeywordRow);
    const serializedProducts: DbProduct[] = productsList.map((p) => ({
      ...p,
      updatedAt: p.updatedAt.toISOString(),
    }));
    const serializedProjects: DbProject[] = projectsList.map((pr) => ({
      ...pr,
      createdAt: pr.createdAt.toISOString(),
    }));

    const entityCatalog = buildEntityCatalog({
      settings: serializedSettings,
      products: serializedProducts,
      projects: serializedProjects,
    });
    const onPageAlerts = evaluateOnPageAlerts(serializedSettings);
    const cannibalizationIssues = detectKeywordCannibalization(
      serializedKeywords,
      serializedSettings
    );

    return {
      settings: serializedSettings,
      keywords: serializedKeywords,
      redirects: redirectsList,
      latestAuditRun: auditHistory[0] ?? null,
      auditHistory,
      snapshots: snapshotsList,
      entityCatalog,
      onPageAlerts,
      cannibalizationIssues,
    };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getSeoData');
      const baseline = getBaselinePublicSiteData();
      const seoRows = getOfflineSeoSettingsOrBaseline();
      const serializedSettings = seoRows.map(serializeSeoSettingRow);
      const serializedKeywords = readOfflineSeoKeywords().map(serializeSeoKeywordRow);
      const offlineRedirects = readOfflineSeoRedirects();
      const serializedProducts: DbProduct[] = readOfflineProducts().map((p) => ({
        ...p,
        updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : String(p.updatedAt),
      }));
      const serializedProjects: DbProject[] = baseline.projects.map((pr) => ({
        ...pr,
        createdAt: pr.createdAt.toISOString(),
      }));
      return {
        settings: serializedSettings,
        keywords: serializedKeywords,
        redirects: offlineRedirects,
        latestAuditRun: null,
        auditHistory: [],
        snapshots: await getSeoSnapshotsResilient(20),
        entityCatalog: buildEntityCatalog({
          settings: serializedSettings,
          products: serializedProducts,
          projects: serializedProjects,
        }),
        onPageAlerts: evaluateOnPageAlerts(serializedSettings),
        cannibalizationIssues: detectKeywordCannibalization(
          serializedKeywords,
          serializedSettings
        ),
      };
    }
    console.error('Failed to load SEO settings:', error);
    throw new Error('Failed to retrieve SEO settings.', { cause: error });
  }
}

export async function getSeoSettingById(id: number) {
  try {
    const [row] = await db
      .select()
      .from(seoSettings)
      .where(eq(seoSettings.id, id))
      .limit(1);
    return row ? serializeSeoSettingRow(row) : null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getSeoSettingById');
      const match = getOfflineSeoSettingsOrBaseline().find((s) => s.id === id);
      return match ? serializeSeoSettingRow(match) : null;
    }
    throw error;
  }
}

export async function createSeoSetting(data: {
  routePath: string;
  entityType?: string;
  entitySlug?: string;
  metaTitle: string;
  metaDescription: string;
  focusKeywords?: string;
  secondaryKeywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogType?: string;
  ogImageUrl?: string;
  twitterCard?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImageUrl?: string;
  imageAltText?: string;
  h1Heading?: string;
  h2HeadingsJson?: string;
  internalLinksJson?: string;
  breadcrumbsJson?: string;
  hreflangJson?: string;
  canonicalUrl?: string;
  schemaJsonLd?: string;
  robotsTxt?: string;
  ga4MeasurementId?: string;
  gscPropertyUrl?: string;
  noindex?: boolean;
}) {
  try {
    const routePath = normalizeRoutePath(data.routePath);
    if (routePath.startsWith('/admin') || routePath.startsWith('/api')) {
      throw new Error('Admin and API paths cannot be added as indexable SEO routes.');
    }
    const existing = await db
      .select()
      .from(seoSettings)
      .where(eq(seoSettings.routePath, routePath))
      .limit(1);
    if (existing.length > 0) {
      throw new Error(`SEO configuration for "${routePath}" already exists.`);
    }

    const sanitized = validateAndSanitizeSeoPatch(data as Record<string, unknown>);
    const entityType =
      (sanitized.entityType as string) || inferEntityTypeFromRoute(routePath);
    const entitySlug =
      sanitized.entitySlug || inferSlugFromRoute(routePath);

    const [created] = await db
      .insert(seoSettings)
      .values({
        routePath,
        entityType,
        entitySlug,
        metaTitle: sanitized.metaTitle || `Marassi Brick | ${routePath}`,
        metaDescription: sanitized.metaDescription || '',
        focusKeywords: sanitized.focusKeywords || '',
        secondaryKeywords: sanitized.secondaryKeywords || '',
        ogTitle: sanitized.ogTitle || '',
        ogDescription: sanitized.ogDescription || '',
        ogType: sanitized.ogType || (entityType === 'product' ? 'product' : entityType === 'article' ? 'article' : 'website'),
        ogImageUrl: sanitized.ogImageUrl || '',
        twitterCard: sanitized.twitterCard || 'summary_large_image',
        twitterTitle: sanitized.twitterTitle || '',
        twitterDescription: sanitized.twitterDescription || '',
        twitterImageUrl: sanitized.twitterImageUrl || '',
        imageAltText: sanitized.imageAltText || '',
        h1Heading: sanitized.h1Heading || '',
        h2HeadingsJson: sanitized.h2HeadingsJson || '[]',
        internalLinksJson: sanitized.internalLinksJson || '[]',
        breadcrumbsJson: sanitized.breadcrumbsJson || '[]',
        hreflangJson: sanitized.hreflangJson || '[]',
        canonicalUrl: sanitized.canonicalUrl || '',
        schemaJsonLd: sanitized.schemaJsonLd || '',
        robotsTxt: sanitized.robotsTxt || '',
        ga4MeasurementId: sanitized.ga4MeasurementId || '',
        gscPropertyUrl: sanitized.gscPropertyUrl || '',
        noindex: Boolean(sanitized.noindex),
        status: 'published',
      })
      .returning();
    return serializeSeoSettingRow(created);
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('createSeoSetting');
      const routePath = normalizeRoutePath(data.routePath);
      if (routePath.startsWith('/admin') || routePath.startsWith('/api')) {
        throw new Error('Admin and API paths cannot be added as indexable SEO routes.');
      }
      const list = getOfflineSeoSettingsOrBaseline();
      if (list.some((s) => s.routePath === routePath)) {
        throw new Error(`SEO configuration for "${routePath}" already exists.`);
      }
      const sanitized = validateAndSanitizeSeoPatch(data as Record<string, unknown>);
      const entityType =
        (sanitized.entityType as string) || inferEntityTypeFromRoute(routePath);
      const entitySlug = sanitized.entitySlug || inferSlugFromRoute(routePath);
      const nextId = list.reduce((max, s) => Math.max(max, s.id), 0) + 1;
      const now = new Date();
      const createdRow: typeof seoSettings.$inferSelect = {
        id: nextId,
        routePath,
        entityType,
        entitySlug,
        metaTitle: sanitized.metaTitle || `Marassi Brick | ${routePath}`,
        metaDescription: sanitized.metaDescription || '',
        focusKeywords: sanitized.focusKeywords || '',
        secondaryKeywords: sanitized.secondaryKeywords || '',
        ogTitle: sanitized.ogTitle || '',
        ogDescription: sanitized.ogDescription || '',
        ogType:
          sanitized.ogType ||
          (entityType === 'product' ? 'product' : entityType === 'article' ? 'article' : 'website'),
        ogImageUrl: sanitized.ogImageUrl || '',
        twitterCard: sanitized.twitterCard || 'summary_large_image',
        twitterTitle: sanitized.twitterTitle || '',
        twitterDescription: sanitized.twitterDescription || '',
        twitterImageUrl: sanitized.twitterImageUrl || '',
        imageAltText: sanitized.imageAltText || '',
        h1Heading: sanitized.h1Heading || '',
        h2HeadingsJson: sanitized.h2HeadingsJson || '[]',
        internalLinksJson: sanitized.internalLinksJson || '[]',
        breadcrumbsJson: sanitized.breadcrumbsJson || '[]',
        hreflangJson: sanitized.hreflangJson || '[]',
        canonicalUrl: sanitized.canonicalUrl || '',
        schemaJsonLd: sanitized.schemaJsonLd || '',
        robotsTxt: sanitized.robotsTxt || '',
        ga4MeasurementId: sanitized.ga4MeasurementId || '',
        gscPropertyUrl: sanitized.gscPropertyUrl || '',
        noindex: Boolean(sanitized.noindex),
        status: 'published',
        draftPayloadJson: null,
        previousPublishedJson: null,
        revisionHistoryJson: '[]',
        publishedAt: now,
        publishedBy: 'offline-admin',
        updatedAt: now,
      };
      writeOfflineSeoSettingsOverlay([...list, createdRow]);
      return serializeSeoSettingRow(createdRow);
    }
    console.error('Failed to create SEO route setting:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to create SEO route setting.', { cause: error });
  }
}

export async function updateSeoSetting(
  id: number,
  data: Partial<typeof seoSettings.$inferInsert>
) {
  try {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('Invalid SEO setting ID.');
    }

    const patch = validateAndSanitizeSeoPatch(data as Record<string, unknown>);
    patch.updatedAt = new Date();

    const [updated] = await withDbRetry(() =>
      db
        .update(seoSettings)
        .set(patch)
        .where(eq(seoSettings.id, id))
        .returning()
    );
    return updated ? serializeSeoSettingRow(updated) : null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('updateSeoSetting');
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error('Invalid SEO setting ID.');
      }
      const list = getOfflineSeoSettingsOrBaseline();
      const idx = list.findIndex((s) => s.id === id);
      if (idx < 0) return null;
      const patch = validateAndSanitizeSeoPatch(data as Record<string, unknown>);
      const updated: typeof seoSettings.$inferSelect = {
        ...list[idx],
        ...patch,
        updatedAt: new Date(),
      };
      const nextList = [...list];
      nextList[idx] = updated;
      writeOfflineSeoSettingsOverlay(nextList);
      return serializeSeoSettingRow(updated);
    }
    console.error('Failed to update SEO settings:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to update SEO settings.', { cause: error });
  }
}

export async function saveSeoDraft(
  id: number,
  draftInput: Partial<SeoOnPagePayload>
) {
  try {
    const [existing] = await db
      .select()
      .from(seoSettings)
      .where(eq(seoSettings.id, id))
      .limit(1);
    if (!existing) return null;

    const basePayload = extractOnPagePayloadFromRow(serializeSeoSettingRow(existing));
    const sanitized = validateAndSanitizeSeoPatch(
      draftInput as Record<string, unknown>,
      basePayload
    );

    const mergedDraft: SeoOnPagePayload = {
      ...basePayload,
      ...(sanitized as Partial<SeoOnPagePayload>),
    };

    const [updated] = await withDbRetry(() =>
      db
        .update(seoSettings)
        .set({
          status: 'draft',
          draftPayloadJson: JSON.stringify(mergedDraft),
          updatedAt: new Date(),
        })
        .where(eq(seoSettings.id, id))
        .returning()
    );
    return updated ? serializeSeoSettingRow(updated) : null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('saveSeoDraft');
      const list = getOfflineSeoSettingsOrBaseline();
      const idx = list.findIndex((s) => s.id === id);
      if (idx < 0) return null;
      const existing = list[idx];
      const basePayload = extractOnPagePayloadFromRow(serializeSeoSettingRow(existing));
      const sanitized = validateAndSanitizeSeoPatch(
        draftInput as Record<string, unknown>,
        basePayload
      );
      const mergedDraft: SeoOnPagePayload = {
        ...basePayload,
        ...(sanitized as Partial<SeoOnPagePayload>),
      };
      const updated: typeof seoSettings.$inferSelect = {
        ...existing,
        status: 'draft',
        draftPayloadJson: JSON.stringify(mergedDraft),
        updatedAt: new Date(),
      };
      const nextList = [...list];
      nextList[idx] = updated;
      writeOfflineSeoSettingsOverlay(nextList);
      return serializeSeoSettingRow(updated);
    }
    console.error('Failed to save SEO draft:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to save SEO draft.', { cause: error });
  }
}

export async function publishSeoSetting(
  id: number,
  payloadInput: Partial<SeoOnPagePayload> | null,
  actorEmail: string
) {
  try {
    const [existing] = await db
      .select()
      .from(seoSettings)
      .where(eq(seoSettings.id, id))
      .limit(1);
    if (!existing) return null;

    const serializedExisting = serializeSeoSettingRow(existing);
    const currentPublished = extractOnPagePayloadFromRow(serializedExisting);

    let sourceInput: Partial<SeoOnPagePayload> | null = payloadInput;
    if (!sourceInput && existing.draftPayloadJson) {
      try {
        sourceInput = JSON.parse(existing.draftPayloadJson) as Partial<SeoOnPagePayload>;
      } catch {
        sourceInput = null;
      }
    }

    const sanitized = validateAndSanitizeSeoPatch(
      (sourceInput || currentPublished) as Record<string, unknown>,
      currentPublished
    );

    const existingRevisions = parseRevisionHistory(existing.revisionHistoryJson);
    const nextVersion =
      existingRevisions.length > 0
        ? Math.max(...existingRevisions.map((r) => r.version)) + 1
        : 1;
    const newRevision: SeoRevisionEntry = {
      version: nextVersion,
      savedAt: new Date().toISOString(),
      savedBy: actorEmail,
      action: 'publish',
      snapshot: currentPublished,
    };
    const updatedRevisions = [newRevision, ...existingRevisions].slice(0, 12);

    const [updated] = await withDbRetry(() =>
      db
        .update(seoSettings)
        .set({
          ...sanitized,
          status: 'published',
          draftPayloadJson: null,
          previousPublishedJson: JSON.stringify(currentPublished),
          revisionHistoryJson: JSON.stringify(updatedRevisions),
          publishedAt: new Date(),
          publishedBy: actorEmail,
          updatedAt: new Date(),
        })
        .where(eq(seoSettings.id, id))
        .returning()
    );

    // Keep linked product seoTitle / seoDescription synchronized if product route
    if (updated && updated.routePath.startsWith('/products/')) {
      const prodSlug = decodeURIComponent(updated.routePath.slice('/products/'.length));
      await db
        .update(products)
        .set({
          seoTitle: updated.metaTitle,
          seoDescription: updated.metaDescription,
          updatedAt: new Date(),
        })
        .where(eq(products.slug, prodSlug));
    }

    return updated ? serializeSeoSettingRow(updated) : null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('publishSeoSetting');
      const list = getOfflineSeoSettingsOrBaseline();
      const idx = list.findIndex((s) => s.id === id);
      if (idx < 0) return null;
      const existing = list[idx];
      const serializedExisting = serializeSeoSettingRow(existing);
      const currentPublished = extractOnPagePayloadFromRow(serializedExisting);
      let sourceInput: Partial<SeoOnPagePayload> | null = payloadInput;
      if (!sourceInput && existing.draftPayloadJson) {
        try {
          sourceInput = JSON.parse(existing.draftPayloadJson) as Partial<SeoOnPagePayload>;
        } catch {
          sourceInput = null;
        }
      }
      const sanitized = validateAndSanitizeSeoPatch(
        (sourceInput || currentPublished) as Record<string, unknown>,
        currentPublished
      );
      const existingRevisions = parseRevisionHistory(existing.revisionHistoryJson);
      const nextVersion =
        existingRevisions.length > 0
          ? Math.max(...existingRevisions.map((r) => r.version)) + 1
          : 1;
      const newRevision: SeoRevisionEntry = {
        version: nextVersion,
        savedAt: new Date().toISOString(),
        savedBy: actorEmail,
        action: 'publish',
        snapshot: currentPublished,
      };
      const updatedRevisions = [newRevision, ...existingRevisions].slice(0, 12);
      const now = new Date();
      const updated: typeof seoSettings.$inferSelect = {
        ...existing,
        ...sanitized,
        status: 'published',
        draftPayloadJson: null,
        previousPublishedJson: JSON.stringify(currentPublished),
        revisionHistoryJson: JSON.stringify(updatedRevisions),
        publishedAt: now,
        publishedBy: actorEmail,
        updatedAt: now,
      };
      const nextList = [...list];
      nextList[idx] = updated;
      writeOfflineSeoSettingsOverlay(nextList);
      return serializeSeoSettingRow(updated);
    }
    console.error('Failed to publish SEO configuration:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to publish SEO configuration.', { cause: error });
  }
}

export async function rollbackSeoSetting(
  id: number,
  actorEmail: string,
  revisionVersion?: number
) {
  try {
    const [existing] = await db
      .select()
      .from(seoSettings)
      .where(eq(seoSettings.id, id))
      .limit(1);
    if (!existing) return null;

    const serializedExisting = serializeSeoSettingRow(existing);
    const currentPublished = extractOnPagePayloadFromRow(serializedExisting);
    const revisions = parseRevisionHistory(existing.revisionHistoryJson);

    let targetSnapshot: SeoOnPagePayload | null = null;
    if (revisionVersion !== undefined) {
      const match = revisions.find((r) => r.version === revisionVersion);
      if (match) targetSnapshot = match.snapshot;
    }
    if (!targetSnapshot && existing.previousPublishedJson) {
      try {
        targetSnapshot = JSON.parse(existing.previousPublishedJson) as SeoOnPagePayload;
      } catch {
        targetSnapshot = null;
      }
    }
    if (!targetSnapshot && revisions.length > 0) {
      targetSnapshot = revisions[0].snapshot;
    }
    if (!targetSnapshot) {
      throw new Error('No previous published revision is available to roll back to.');
    }

    const sanitized = validateAndSanitizeSeoPatch(
      targetSnapshot as unknown as Record<string, unknown>
    );
    const nextVersion =
      revisions.length > 0 ? Math.max(...revisions.map((r) => r.version)) + 1 : 1;
    const rollbackEntry: SeoRevisionEntry = {
      version: nextVersion,
      savedAt: new Date().toISOString(),
      savedBy: actorEmail,
      action: 'rollback',
      snapshot: currentPublished,
    };

    const [updated] = await withDbRetry(() =>
      db
        .update(seoSettings)
        .set({
          ...sanitized,
          status: 'published',
          draftPayloadJson: null,
          previousPublishedJson: JSON.stringify(currentPublished),
          revisionHistoryJson: JSON.stringify([rollbackEntry, ...revisions].slice(0, 12)),
          publishedAt: new Date(),
          publishedBy: actorEmail,
          updatedAt: new Date(),
        })
        .where(eq(seoSettings.id, id))
        .returning()
    );

    if (updated && updated.routePath.startsWith('/products/')) {
      const prodSlug = decodeURIComponent(updated.routePath.slice('/products/'.length));
      await db
        .update(products)
        .set({
          seoTitle: updated.metaTitle,
          seoDescription: updated.metaDescription,
          updatedAt: new Date(),
        })
        .where(eq(products.slug, prodSlug));
    }

    return updated ? serializeSeoSettingRow(updated) : null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('rollbackSeoSetting');
      const list = getOfflineSeoSettingsOrBaseline();
      const idx = list.findIndex((s) => s.id === id);
      if (idx < 0) return null;
      const existing = list[idx];
      const serializedExisting = serializeSeoSettingRow(existing);
      const currentPublished = extractOnPagePayloadFromRow(serializedExisting);
      const revisions = parseRevisionHistory(existing.revisionHistoryJson);

      let targetSnapshot: SeoOnPagePayload | null = null;
      if (revisionVersion !== undefined) {
        const match = revisions.find((r) => r.version === revisionVersion);
        if (match) targetSnapshot = match.snapshot;
      }
      if (!targetSnapshot && existing.previousPublishedJson) {
        try {
          targetSnapshot = JSON.parse(existing.previousPublishedJson) as SeoOnPagePayload;
        } catch {
          targetSnapshot = null;
        }
      }
      if (!targetSnapshot && revisions.length > 0) {
        targetSnapshot = revisions[0].snapshot;
      }
      if (!targetSnapshot) {
        throw new Error('No previous published revision is available to roll back to.');
      }

      const sanitized = validateAndSanitizeSeoPatch(
        targetSnapshot as unknown as Record<string, unknown>
      );
      const nextVersion =
        revisions.length > 0 ? Math.max(...revisions.map((r) => r.version)) + 1 : 1;
      const rollbackEntry: SeoRevisionEntry = {
        version: nextVersion,
        savedAt: new Date().toISOString(),
        savedBy: actorEmail,
        action: 'rollback',
        snapshot: currentPublished,
      };
      const now = new Date();
      const updated: typeof seoSettings.$inferSelect = {
        ...existing,
        ...sanitized,
        status: 'published',
        draftPayloadJson: null,
        previousPublishedJson: JSON.stringify(currentPublished),
        revisionHistoryJson: JSON.stringify([rollbackEntry, ...revisions].slice(0, 12)),
        publishedAt: now,
        publishedBy: actorEmail,
        updatedAt: now,
      };
      const nextList = [...list];
      nextList[idx] = updated;
      writeOfflineSeoSettingsOverlay(nextList);
      return serializeSeoSettingRow(updated);
    }
    console.error('Failed to rollback SEO configuration:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to rollback SEO configuration.', { cause: error });
  }
}

export async function deleteSeoSetting(id: number) {
  try {
    const [existing] = await db
      .select()
      .from(seoSettings)
      .where(eq(seoSettings.id, id))
      .limit(1);
    if (!existing) {
      return { deleted: false, routePath: '' };
    }
    if (existing.routePath === '/' || existing.routePath === '/about') {
      throw new Error(`Core route "${existing.routePath}" cannot be deleted.`);
    }
    await db.delete(seoSettings).where(eq(seoSettings.id, id));
    return { deleted: true, routePath: existing.routePath };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('deleteSeoSetting');
      const list = getOfflineSeoSettingsOrBaseline();
      const existing = list.find((s) => s.id === id);
      if (!existing) {
        return { deleted: false, routePath: '' };
      }
      if (existing.routePath === '/' || existing.routePath === '/about') {
        throw new Error(`Core route "${existing.routePath}" cannot be deleted.`);
      }
      writeOfflineSeoSettingsOverlay(list.filter((s) => s.id !== id));
      return { deleted: true, routePath: existing.routePath };
    }
    console.error('Failed to delete SEO setting:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to delete SEO setting.', { cause: error });
  }
}

export async function createSeoKeyword(data: Partial<typeof seoKeywords.$inferInsert>) {
  const keyword = String(data.keyword || '').trim();
  if (!keyword) {
    throw new Error('Keyword is required.');
  }
  const language =
    data.language === 'en' || data.language === 'ar'
      ? data.language
      : /[\u0600-\u06FF]/.test(keyword)
        ? 'ar'
        : 'en';
  const dataSource = String(data.dataSource || 'Manual').trim() || 'Manual';
  const verified = isVerifiedMetricSource(dataSource);

  // Strictly do not fabricate Search Volume or Difficulty
  const monthlyVolume = verified
    ? toSafeInt(data.monthlyVolume, 0, 0, 10000000)
    : 0;
  const keywordDifficulty =
    verified && data.keywordDifficulty !== null && data.keywordDifficulty !== undefined
      ? toSafeInt(data.keywordDifficulty, 0, 0, 100)
      : null;

  const currentRank = toSafeInt(data.currentRank, 0, 0, 1000);
  const clicks = toSafeInt(data.clicks, 0, 0, 10000000);
  const impressions = toSafeInt(data.impressions, 0, 0, 100000000);
  const ctr = Number.isFinite(Number(data.ctr)) ? Math.max(0, Number(data.ctr)) : 0;

  // Only record initial position history if a real verified position > 0 is provided from a verified source or explicit manual tracking
  const initialHistory =
    currentRank > 0
      ? [
          {
            date: new Date().toISOString().slice(0, 10),
            position: currentRank,
            clicks,
            impressions,
            source: dataSource,
          },
        ]
      : [];

  const valuesPayload = {
    keyword,
    language,
    country: String(data.country || 'EG').trim().toUpperCase() || 'EG',
    city: String(data.city || '').trim(),
    searchIntent: String(data.searchIntent || 'Commercial').trim(),
    keywordCluster: String(data.keywordCluster || 'Core Brand & Manufacturing').trim(),
    isPrimary: Boolean(data.isPrimary),
    secondaryKeywords: String(data.secondaryKeywords || '').trim(),
    targetRoute: normalizeRoutePath(data.targetRoute || '/'),
    monthlyVolume,
    keywordDifficulty,
    currentRank,
    previousRank: toSafeInt(data.previousRank, 0, 0, 1000),
    clicks,
    impressions,
    ctr,
    dataSource,
    positionHistoryJson: JSON.stringify(initialHistory),
    updatedAt: new Date(),
  };

  try {
    const [created] = await db
      .insert(seoKeywords)
      .values(valuesPayload)
      .returning();
    return serializeSeoKeywordRow(created);
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('createSeoKeyword');
      const list = readOfflineSeoKeywords();
      const nextId = list.reduce((max, k) => Math.max(max, k.id), 0) + 1;
      const now = new Date();
      const createdRow: typeof seoKeywords.$inferSelect = {
        id: nextId,
        ...valuesPayload,
        lastSyncedAt: null,
        createdAt: now,
      };
      writeOfflineSeoKeywords([...list, createdRow]);
      return serializeSeoKeywordRow(createdRow);
    }
    console.error('Failed to create SEO keyword:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to add SEO keyword.', { cause: error });
  }
}

export async function updateSeoKeyword(
  id: number,
  data: Partial<typeof seoKeywords.$inferInsert>
) {
  const buildKeywordPatch = (existing: typeof seoKeywords.$inferSelect) => {
    const effectiveSource =
      typeof data.dataSource === 'string' && data.dataSource.trim()
        ? data.dataSource.trim()
        : existing.dataSource;
    const verified = isVerifiedMetricSource(effectiveSource);

    const patch: Partial<typeof seoKeywords.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (typeof data.keyword === 'string' && data.keyword.trim()) {
      patch.keyword = data.keyword.trim();
    }
    if (data.language === 'ar' || data.language === 'en') {
      patch.language = data.language;
    }
    if (typeof data.country === 'string') {
      patch.country = data.country.trim().toUpperCase() || 'EG';
    }
    if (typeof data.city === 'string') {
      patch.city = data.city.trim();
    }
    if (typeof data.searchIntent === 'string') {
      patch.searchIntent = data.searchIntent.trim();
    }
    if (typeof data.keywordCluster === 'string') {
      patch.keywordCluster = data.keywordCluster.trim() || 'Core Brand & Manufacturing';
    }
    if (typeof data.isPrimary === 'boolean') {
      patch.isPrimary = data.isPrimary;
    }
    if (typeof data.secondaryKeywords === 'string') {
      patch.secondaryKeywords = data.secondaryKeywords.trim();
    }
    if (typeof data.targetRoute === 'string') {
      patch.targetRoute = normalizeRoutePath(data.targetRoute);
    }
    if (typeof data.dataSource === 'string' && data.dataSource.trim()) {
      patch.dataSource = data.dataSource.trim();
    }

    if (data.monthlyVolume !== undefined) {
      patch.monthlyVolume = verified
        ? toSafeInt(data.monthlyVolume, existing.monthlyVolume, 0, 10000000)
        : 0;
    } else if (!verified) {
      patch.monthlyVolume = 0;
    }

    if (data.keywordDifficulty !== undefined) {
      patch.keywordDifficulty =
        verified && data.keywordDifficulty !== null
          ? toSafeInt(data.keywordDifficulty, 0, 0, 100)
          : null;
    } else if (!verified) {
      patch.keywordDifficulty = null;
    }

    if (data.clicks !== undefined) {
      patch.clicks = toSafeInt(data.clicks, existing.clicks, 0, 10000000);
    }
    if (data.impressions !== undefined) {
      patch.impressions = toSafeInt(data.impressions, existing.impressions, 0, 100000000);
    }
    if (data.ctr !== undefined && Number.isFinite(Number(data.ctr))) {
      patch.ctr = Math.max(0, Number(data.ctr));
    }

    if (data.currentRank !== undefined) {
      const nextRank = toSafeInt(data.currentRank, existing.currentRank, 0, 1000);
      if (nextRank !== existing.currentRank && existing.currentRank > 0) {
        patch.previousRank = existing.currentRank;
      }
      patch.currentRank = nextRank;

      if (nextRank > 0 && nextRank !== existing.currentRank) {
        const hist = parsePositionHistory(existing.positionHistoryJson);
        const today = new Date().toISOString().slice(0, 10);
        const updatedHist = [
          ...hist.filter((p) => p.date !== today),
          {
            date: today,
            position: nextRank,
            clicks: patch.clicks ?? existing.clicks,
            impressions: patch.impressions ?? existing.impressions,
            source: effectiveSource,
          },
        ].slice(-60);
        patch.positionHistoryJson = JSON.stringify(updatedHist);
      }
    }
    return patch;
  };

  try {
    const [existing] = await db
      .select()
      .from(seoKeywords)
      .where(eq(seoKeywords.id, id))
      .limit(1);
    if (!existing) return null;

    const patch = buildKeywordPatch(existing);
    const [updated] = await db
      .update(seoKeywords)
      .set(patch)
      .where(eq(seoKeywords.id, id))
      .returning();
    return updated ? serializeSeoKeywordRow(updated) : null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('updateSeoKeyword');
      const list = readOfflineSeoKeywords();
      const idx = list.findIndex((k) => k.id === id);
      if (idx < 0) return null;
      const patch = buildKeywordPatch(list[idx]);
      const updated: typeof seoKeywords.$inferSelect = {
        ...list[idx],
        ...patch,
      };
      const nextList = [...list];
      nextList[idx] = updated;
      writeOfflineSeoKeywords(nextList);
      return serializeSeoKeywordRow(updated);
    }
    console.error('Failed to update SEO keyword:', error);
    throw new Error('Failed to update SEO keyword.', { cause: error });
  }
}

export async function bulkImportSeoKeywords(rows: ParsedKeywordCsvRow[]) {
  try {
    const existing = await db.select().from(seoKeywords);
    const byLower = new Map(existing.map((k) => [k.keyword.trim().toLowerCase(), k]));
    let insertedCount = 0;
    let updatedCount = 0;
    const now = new Date();

    for (const row of rows) {
      const cleanKw = row.keyword.trim();
      if (!cleanKw) continue;
      const key = cleanKw.toLowerCase();
      const verified = isVerifiedMetricSource(row.dataSource);
      const safeVol = verified ? Math.max(0, row.monthlyVolume) : 0;
      const safeKd = verified ? row.keywordDifficulty : null;

      const match = byLower.get(key);
      if (match) {
        const hist = parsePositionHistory(match.positionHistoryJson);
        const today = now.toISOString().slice(0, 10);
        const nextHist =
          row.currentRank > 0 && row.currentRank !== match.currentRank
            ? [
                ...hist.filter((p) => p.date !== today),
                {
                  date: today,
                  position: row.currentRank,
                  clicks: row.clicks,
                  impressions: row.impressions,
                  source: row.dataSource,
                },
              ].slice(-60)
            : hist;

        await db
          .update(seoKeywords)
          .set({
            language: row.language,
            country: row.country,
            city: row.city,
            searchIntent: row.searchIntent,
            keywordCluster: row.keywordCluster,
            isPrimary: row.isPrimary,
            secondaryKeywords: row.secondaryKeywords,
            targetRoute: normalizeRoutePath(row.targetRoute),
            monthlyVolume: safeVol,
            keywordDifficulty: safeKd,
            previousRank:
              row.currentRank > 0 && match.currentRank > 0 && row.currentRank !== match.currentRank
                ? match.currentRank
                : match.previousRank,
            currentRank: row.currentRank > 0 ? row.currentRank : match.currentRank,
            impressions: row.impressions || match.impressions,
            clicks: row.clicks || match.clicks,
            ctr: row.ctr || match.ctr,
            dataSource: row.dataSource,
            positionHistoryJson: JSON.stringify(nextHist),
            updatedAt: now,
          })
          .where(eq(seoKeywords.id, match.id));
        updatedCount += 1;
      } else {
        const initHist =
          row.currentRank > 0
            ? [
                {
                  date: now.toISOString().slice(0, 10),
                  position: row.currentRank,
                  clicks: row.clicks,
                  impressions: row.impressions,
                  source: row.dataSource,
                },
              ]
            : [];
        const [created] = await db
          .insert(seoKeywords)
          .values({
            keyword: cleanKw,
            language: row.language,
            country: row.country,
            city: row.city,
            searchIntent: row.searchIntent,
            keywordCluster: row.keywordCluster,
            isPrimary: row.isPrimary,
            secondaryKeywords: row.secondaryKeywords,
            targetRoute: normalizeRoutePath(row.targetRoute),
            monthlyVolume: safeVol,
            keywordDifficulty: safeKd,
            currentRank: row.currentRank,
            previousRank: 0,
            impressions: row.impressions,
            clicks: row.clicks,
            ctr: row.ctr,
            dataSource: row.dataSource,
            positionHistoryJson: JSON.stringify(initHist),
            updatedAt: now,
          })
          .returning();
        byLower.set(key, created);
        insertedCount += 1;
      }
    }

    return { insertedCount, updatedCount, totalProcessed: insertedCount + updatedCount };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('bulkImportSeoKeywords');
      const existing = readOfflineSeoKeywords();
      const byLower = new Map(existing.map((k) => [k.keyword.trim().toLowerCase(), k]));
      let nextId = existing.reduce((max, k) => Math.max(max, k.id), 0) + 1;
      let insertedCount = 0;
      let updatedCount = 0;
      const now = new Date();
      for (const row of rows) {
        const cleanKw = row.keyword.trim();
        if (!cleanKw) continue;
        const key = cleanKw.toLowerCase();
        const verified = isVerifiedMetricSource(row.dataSource);
        const safeVol = verified ? Math.max(0, row.monthlyVolume) : 0;
        const safeKd = verified ? row.keywordDifficulty : null;
        const match = byLower.get(key);
        if (match) {
          byLower.set(key, {
            ...match,
            language: row.language,
            country: row.country,
            city: row.city,
            searchIntent: row.searchIntent,
            keywordCluster: row.keywordCluster,
            isPrimary: row.isPrimary,
            secondaryKeywords: row.secondaryKeywords,
            targetRoute: normalizeRoutePath(row.targetRoute),
            monthlyVolume: safeVol,
            keywordDifficulty: safeKd,
            previousRank:
              row.currentRank > 0 && match.currentRank > 0 && row.currentRank !== match.currentRank
                ? match.currentRank
                : match.previousRank,
            currentRank: row.currentRank > 0 ? row.currentRank : match.currentRank,
            impressions: row.impressions || match.impressions,
            clicks: row.clicks || match.clicks,
            ctr: row.ctr || match.ctr,
            dataSource: row.dataSource,
            updatedAt: now,
          });
          updatedCount += 1;
        } else {
          byLower.set(key, {
            id: nextId++,
            keyword: cleanKw,
            language: row.language,
            country: row.country,
            city: row.city,
            searchIntent: row.searchIntent,
            keywordCluster: row.keywordCluster,
            isPrimary: row.isPrimary,
            secondaryKeywords: row.secondaryKeywords,
            targetRoute: normalizeRoutePath(row.targetRoute),
            monthlyVolume: safeVol,
            keywordDifficulty: safeKd,
            currentRank: row.currentRank,
            previousRank: 0,
            impressions: row.impressions,
            clicks: row.clicks,
            ctr: row.ctr,
            dataSource: row.dataSource,
            positionHistoryJson: '[]',
            lastSyncedAt: null,
            updatedAt: now,
            createdAt: now,
          });
          insertedCount += 1;
        }
      }
      writeOfflineSeoKeywords(Array.from(byLower.values()));
      return { insertedCount, updatedCount, totalProcessed: insertedCount + updatedCount };
    }
    console.error('Failed to bulk import SEO keywords:', error);
    throw new Error('Failed to import SEO keywords.', { cause: error });
  }
}

export async function deleteSeoKeyword(id: number) {
  try {
    await db.delete(seoKeywords).where(eq(seoKeywords.id, id));
    return { deleted: true };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('deleteSeoKeyword');
      const list = readOfflineSeoKeywords();
      writeOfflineSeoKeywords(list.filter((k) => k.id !== id));
      return { deleted: true };
    }
    console.error('Failed to delete SEO keyword:', error);
    throw new Error('Failed to delete SEO keyword.', { cause: error });
  }
}

export async function syncKeywordsFromGsc(
  queries: Array<{
    query: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>
) {
  try {
    const existing = await db.select().from(seoKeywords);
    const byLower = new Map(existing.map((k) => [k.keyword.trim().toLowerCase(), k]));
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    let updatedCount = 0;

    for (const q of queries) {
      const clean = q.query.trim();
      if (!clean) continue;
      const match = byLower.get(clean.toLowerCase());
      if (match) {
        const roundedPos = Math.max(1, Math.round(q.position || 0));
        const clicks = Math.max(0, Math.round(q.clicks));
        const impressions = Math.max(0, Math.round(q.impressions));
        const hist = parsePositionHistory(match.positionHistoryJson);
        const nextHist = [
          ...hist.filter((p) => p.date !== today),
          {
            date: today,
            position: roundedPos,
            clicks,
            impressions,
            source: 'Google Search Console',
          },
        ].slice(-60);

        await db
          .update(seoKeywords)
          .set({
            previousRank: match.currentRank > 0 ? match.currentRank : roundedPos,
            currentRank: roundedPos,
            clicks,
            impressions,
            ctr: Number(q.ctr || 0),
            dataSource: 'Google Search Console',
            positionHistoryJson: JSON.stringify(nextHist),
            lastSyncedAt: now,
            updatedAt: now,
          })
          .where(eq(seoKeywords.id, match.id));
        updatedCount += 1;
      }
    }
    return { updatedCount };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('syncKeywordsFromGsc');
      const list = readOfflineSeoKeywords();
      const byLower = new Map(list.map((k) => [k.keyword.trim().toLowerCase(), k]));
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      let updatedCount = 0;
      for (const q of queries) {
        const clean = q.query.trim();
        if (!clean) continue;
        const match = byLower.get(clean.toLowerCase());
        if (match) {
          const roundedPos = Math.max(1, Math.round(q.position || 0));
          const clicks = Math.max(0, Math.round(q.clicks));
          const impressions = Math.max(0, Math.round(q.impressions));
          const hist = parsePositionHistory(match.positionHistoryJson);
          const nextHist = [
            ...hist.filter((p) => p.date !== today),
            {
              date: today,
              position: roundedPos,
              clicks,
              impressions,
              source: 'Google Search Console',
            },
          ].slice(-60);
          byLower.set(clean.toLowerCase(), {
            ...match,
            previousRank: match.currentRank > 0 ? match.currentRank : roundedPos,
            currentRank: roundedPos,
            clicks,
            impressions,
            ctr: Number(q.ctr || 0),
            dataSource: 'Google Search Console',
            positionHistoryJson: JSON.stringify(nextHist),
            lastSyncedAt: now,
            updatedAt: now,
          });
          updatedCount += 1;
        }
      }
      writeOfflineSeoKeywords(Array.from(byLower.values()));
      return { updatedCount };
    }
    throw error;
  }
}

export async function getKeywordCannibalizationReport() {
  try {
    const [keywordsList, settingsList] = await Promise.all([
      db.select().from(seoKeywords),
      db.select().from(seoSettings),
    ]);
    return detectKeywordCannibalization(
      keywordsList.map(serializeSeoKeywordRow),
      settingsList.map(serializeSeoSettingRow)
    );
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getKeywordCannibalizationReport');
      return detectKeywordCannibalization(
        readOfflineSeoKeywords().map(serializeSeoKeywordRow),
        getOfflineSeoSettingsOrBaseline().map(serializeSeoSettingRow)
      );
    }
    throw error;
  }
}

export async function getSeoRedirects() {
  try {
    return await db
      .select()
      .from(seoRedirects)
      .orderBy(desc(seoRedirects.updatedAt), desc(seoRedirects.id));
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getSeoRedirects');
      return readOfflineSeoRedirects();
    }
    console.error('Failed to load SEO redirects:', error);
    throw new Error('Failed to retrieve SEO redirects.', { cause: error });
  }
}

export async function getActiveRedirectByPath(rawPath: string) {
  const cleanPath = normalizeRoutePath(rawPath);
  try {
    const [row] = await db
      .select()
      .from(seoRedirects)
      .where(
        and(eq(seoRedirects.sourcePath, cleanPath), eq(seoRedirects.isActive, true))
      )
      .limit(1);
    return row ?? null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      return (
        readOfflineSeoRedirects().find((r) => r.isActive && r.sourcePath === cleanPath) ??
        null
      );
    }
    return null;
  }
}

export async function incrementRedirectHit(id: number) {
  try {
    await db
      .update(seoRedirects)
      .set({
        hitsCount: sql`${seoRedirects.hitsCount} + 1`,
        lastHitAt: new Date(),
      })
      .where(eq(seoRedirects.id, id));
  } catch {
    // non-fatal telemetry update
  }
}

async function validateRedirectRule(params: {
  id?: number;
  sourcePath: string;
  targetUrl: string;
  statusCode: number;
  existingRows?: Array<typeof seoRedirects.$inferSelect>;
}) {
  const sourcePath = normalizeRoutePath(params.sourcePath);
  const targetUrl = String(params.targetUrl || '').trim();
  const statusCode = Number(params.statusCode);

  if (sourcePath === '/') {
    throw new Error('The homepage "/" cannot be redirected.');
  }
  if (sourcePath.startsWith('/admin') || sourcePath.startsWith('/api')) {
    throw new Error('Cannot create redirects on reserved "/admin" or "/api" paths.');
  }
  if (![301, 302, 410].includes(statusCode)) {
    throw new Error('Status code must be 301, 302, or 410.');
  }
  if (statusCode !== 410) {
    if (!targetUrl) {
      throw new Error('Target URL is required for 301 and 302 redirects.');
    }
    const isRelative = targetUrl.startsWith('/');
    const isHttp = /^https?:\/\//i.test(targetUrl);
    if (!isRelative && !isHttp) {
      throw new Error('Target URL must start with "/" or "https://".');
    }
    const normalizedTargetPath = isRelative
      ? normalizeRoutePath(targetUrl.split('?')[0].split('#')[0])
      : '';
    if (normalizedTargetPath && normalizedTargetPath === sourcePath) {
      throw new Error('Redirect loop detected: source path and target path are identical.');
    }
    if (normalizedTargetPath) {
      const existing = params.existingRows ?? (await db.select().from(seoRedirects));
      const conflictReverse = existing.find(
        (r) =>
          r.id !== params.id &&
          r.isActive &&
          r.sourcePath === normalizedTargetPath &&
          normalizeRoutePath(r.targetUrl.split('?')[0].split('#')[0]) === sourcePath
      );
      if (conflictReverse) {
        throw new Error(
          `Redirect loop detected with existing rule "${conflictReverse.sourcePath} → ${conflictReverse.targetUrl}".`
        );
      }
    }
  }
  return { sourcePath, targetUrl: statusCode === 410 ? '' : targetUrl, statusCode };
}

export async function createSeoRedirect(data: {
  sourcePath: string;
  targetUrl: string;
  statusCode?: number;
  isActive?: boolean;
  notes?: string;
  createdBy?: string;
}) {
  try {
    const validated = await validateRedirectRule({
      sourcePath: data.sourcePath,
      targetUrl: data.targetUrl,
      statusCode: data.statusCode ?? 301,
    });
    const [created] = await db
      .insert(seoRedirects)
      .values({
        sourcePath: validated.sourcePath,
        targetUrl: validated.targetUrl,
        statusCode: validated.statusCode,
        isActive: data.isActive !== false,
        notes: String(data.notes || '').trim(),
        createdBy: String(data.createdBy || '').trim(),
      })
      .returning();
    return created;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('createSeoRedirect');
      const list = readOfflineSeoRedirects();
      const validated = await validateRedirectRule({
        sourcePath: data.sourcePath,
        targetUrl: data.targetUrl,
        statusCode: data.statusCode ?? 301,
        existingRows: list,
      });
      const nextId = list.reduce((max, r) => Math.max(max, r.id), 0) + 1;
      const now = new Date();
      const created: typeof seoRedirects.$inferSelect = {
        id: nextId,
        sourcePath: validated.sourcePath,
        targetUrl: validated.targetUrl,
        statusCode: validated.statusCode,
        isActive: data.isActive !== false,
        hitsCount: 0,
        lastHitAt: null,
        notes: String(data.notes || '').trim(),
        createdBy: String(data.createdBy || '').trim(),
        createdAt: now,
        updatedAt: now,
      };
      writeOfflineSeoRedirects([created, ...list]);
      return created;
    }
    console.error('Failed to create SEO redirect:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to create redirect rule.', { cause: error });
  }
}

export async function updateSeoRedirect(
  id: number,
  data: Partial<typeof seoRedirects.$inferInsert>
) {
  try {
    const [existing] = await db
      .select()
      .from(seoRedirects)
      .where(eq(seoRedirects.id, id))
      .limit(1);
    if (!existing) return null;

    const validated = await validateRedirectRule({
      id,
      sourcePath: data.sourcePath ?? existing.sourcePath,
      targetUrl: data.targetUrl ?? existing.targetUrl,
      statusCode: data.statusCode ?? existing.statusCode,
    });

    const [updated] = await db
      .update(seoRedirects)
      .set({
        sourcePath: validated.sourcePath,
        targetUrl: validated.targetUrl,
        statusCode: validated.statusCode,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive,
        notes: data.notes !== undefined ? String(data.notes).trim() : existing.notes,
        updatedAt: new Date(),
      })
      .where(eq(seoRedirects.id, id))
      .returning();
    return updated ?? null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('updateSeoRedirect');
      const list = readOfflineSeoRedirects();
      const idx = list.findIndex((r) => r.id === id);
      if (idx < 0) return null;
      const existing = list[idx];
      const validated = await validateRedirectRule({
        id,
        sourcePath: data.sourcePath ?? existing.sourcePath,
        targetUrl: data.targetUrl ?? existing.targetUrl,
        statusCode: data.statusCode ?? existing.statusCode,
        existingRows: list,
      });
      const updated: typeof seoRedirects.$inferSelect = {
        ...existing,
        sourcePath: validated.sourcePath,
        targetUrl: validated.targetUrl,
        statusCode: validated.statusCode,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive,
        notes: data.notes !== undefined ? String(data.notes).trim() : existing.notes,
        updatedAt: new Date(),
      };
      const nextList = [...list];
      nextList[idx] = updated;
      writeOfflineSeoRedirects(nextList);
      return updated;
    }
    console.error('Failed to update SEO redirect:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to update redirect rule.', { cause: error });
  }
}

export async function deleteSeoRedirect(id: number) {
  try {
    const [existing] = await db
      .select()
      .from(seoRedirects)
      .where(eq(seoRedirects.id, id))
      .limit(1);
    await db.delete(seoRedirects).where(eq(seoRedirects.id, id));
    return { deleted: true, sourcePath: existing?.sourcePath || String(id) };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('deleteSeoRedirect');
      const list = readOfflineSeoRedirects();
      const existing = list.find((r) => r.id === id);
      writeOfflineSeoRedirects(list.filter((r) => r.id !== id));
      return { deleted: true, sourcePath: existing?.sourcePath || String(id) };
    }
    console.error('Failed to delete SEO redirect:', error);
    throw new Error('Failed to delete redirect rule.', { cause: error });
  }
}

export async function runSeoAudit(options?: {
  persist?: boolean;
  triggeredBy?: string;
  aiSummary?: string;
}) {
  let sectionsList: Array<typeof siteSections.$inferSelect>;
  let productsList: Array<typeof products.$inferSelect>;
  let seoList: Array<typeof seoSettings.$inferSelect>;
  let keywordsList: Array<typeof seoKeywords.$inferSelect>;

  try {
    await ensureDatabaseSeeded();
    [sectionsList, productsList, seoList, keywordsList] = await Promise.all([
      db.select().from(siteSections),
      db.select().from(products).where(eq(products.isPublished, true)),
      db.select().from(seoSettings),
      db.select().from(seoKeywords),
    ]);
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('runSeoAudit');
      const baseline = getBaselinePublicSiteData();
      sectionsList = baseline.sections;
      productsList = readOfflineProducts().filter((p) => p.isPublished);
      seoList = getOfflineSeoSettingsOrBaseline();
      keywordsList = readOfflineSeoKeywords();
    } else {
      console.error('Failed to run SEO audit:', error);
      throw new Error('Failed to run technical SEO audit.', { cause: error });
    }
  }

  try {

    const rootSeo = seoList.find((s) => s.routePath === '/') ?? seoList[0];
    const aboutSeo = seoList.find((s) => s.routePath === '/about');

    const checks: Array<{
      id: string;
      label: string;
      passed: boolean;
      status: 'pass' | 'warn' | 'fail';
      category: 'Metadata' | 'Structured Data' | 'Crawlability' | 'Products' | 'Telemetry';
      routePath?: string;
      detail: string;
      weight: number;
    }> = [];

    const titleLen = rootSeo?.metaTitle.length ?? 0;
    checks.push({
      id: 'meta-title',
      label: 'Primary Meta Title Length (30–65 chars)',
      passed: titleLen >= 30 && titleLen <= 65,
      status: titleLen >= 30 && titleLen <= 65 ? 'pass' : titleLen > 0 ? 'warn' : 'fail',
      category: 'Metadata',
      routePath: '/',
      detail: `${titleLen} characters configured`,
      weight: 12,
    });

    const descLen = rootSeo?.metaDescription.length ?? 0;
    checks.push({
      id: 'meta-desc',
      label: 'Meta Description Snippet Length (120–165 chars)',
      passed: descLen >= 120 && descLen <= 165,
      status: descLen >= 120 && descLen <= 165 ? 'pass' : descLen > 60 ? 'warn' : 'fail',
      category: 'Metadata',
      routePath: '/',
      detail: `${descLen} characters configured`,
      weight: 12,
    });

    const rootCanonical = (rootSeo?.canonicalUrl || '').trim();
    const canonicalOk = /^https?:\/\//i.test(rootCanonical);
    checks.push({
      id: 'root-canonical',
      label: 'Root Canonical URL & OpenGraph Social Image',
      passed: canonicalOk && Boolean(rootSeo?.ogImageUrl?.trim()),
      status: canonicalOk ? (rootSeo?.ogImageUrl?.trim() ? 'pass' : 'warn') : 'fail',
      category: 'Metadata',
      routePath: '/',
      detail: canonicalOk
        ? `Canonical: ${rootCanonical}`
        : 'Missing valid https:// canonical URL on /',
      weight: 8,
    });

    const aboutReady = Boolean(
      aboutSeo &&
        aboutSeo.metaTitle.trim().length >= 20 &&
        aboutSeo.metaDescription.trim().length >= 60
    );
    checks.push({
      id: 'about-meta',
      label: '/about Hub Page Dedicated Metadata',
      passed: aboutReady,
      status: aboutReady ? 'pass' : 'warn',
      category: 'Metadata',
      routePath: '/about',
      detail: aboutReady
        ? 'Dedicated title & description active for /about'
        : 'Add complete title & description for /about',
      weight: 8,
    });

    let jsonLdValid = false;
    if (rootSeo?.schemaJsonLd?.trim()) {
      try {
        const parsed = JSON.parse(rootSeo.schemaJsonLd);
        jsonLdValid = Boolean(parsed && parsed['@context']);
      } catch {
        jsonLdValid = false;
      }
    }
    checks.push({
      id: 'json-ld',
      label: 'Schema.org JSON-LD Structured Data',
      passed: jsonLdValid,
      status: jsonLdValid ? 'pass' : 'fail',
      category: 'Structured Data',
      routePath: '/',
      detail: jsonLdValid
        ? 'Valid Schema.org JSON-LD markup verified'
        : 'Missing or invalid JSON-LD block on /',
      weight: 12,
    });

    const hasHeroHeadline = sectionsList.some(
      (s) => s.slideNumber === '01' && s.headline.trim().length > 10
    );
    checks.push({
      id: 'h1-hierarchy',
      label: 'Primary H1 & Active Showcase Hierarchy',
      passed: hasHeroHeadline,
      status: hasHeroHeadline ? 'pass' : 'fail',
      category: 'Crawlability',
      routePath: '/',
      detail: `${sectionsList.filter((s) => s.isActive).length} active sections indexed`,
      weight: 8,
    });

    const productsWithImages = productsList.filter((p) => p.imageUrl.trim().length > 0).length;
    const prodImgOk = productsList.length > 0 && productsWithImages === productsList.length;
    checks.push({
      id: 'product-media',
      label: 'Published Product Imagery Coverage',
      passed: prodImgOk,
      status: prodImgOk ? 'pass' : productsWithImages > 0 ? 'warn' : 'fail',
      category: 'Products',
      detail: `${productsWithImages}/${productsList.length} published products have imagery`,
      weight: 8,
    });

    const productsWithSeoTitle = productsList.filter(
      (p) => p.seoTitle.trim().length >= 20
    ).length;
    const prodSeoTitleOk =
      productsList.length > 0 && productsWithSeoTitle === productsList.length;
    checks.push({
      id: 'product-seo-title',
      label: 'Product Pages Dedicated SEO Titles',
      passed: prodSeoTitleOk,
      status: prodSeoTitleOk ? 'pass' : productsWithSeoTitle > 0 ? 'warn' : 'fail',
      category: 'Products',
      detail: `${productsWithSeoTitle}/${productsList.length} published products have custom SEO titles`,
      weight: 8,
    });

    const productsWithSeoDesc = productsList.filter(
      (p) => p.seoDescription.trim().length >= 60
    ).length;
    const prodSeoDescOk =
      productsList.length > 0 && productsWithSeoDesc === productsList.length;
    checks.push({
      id: 'product-seo-desc',
      label: 'Product Pages Meta Descriptions',
      passed: prodSeoDescOk,
      status: prodSeoDescOk ? 'pass' : productsWithSeoDesc > 0 ? 'warn' : 'fail',
      category: 'Products',
      detail: `${productsWithSeoDesc}/${productsList.length} published products have custom meta descriptions`,
      weight: 6,
    });

    const robotsText = rootSeo?.robotsTxt || '';
    const hasRobotsSitemap =
      robotsText.includes('Sitemap') && !/^disallow:\s*\/\s*$/im.test(robotsText);
    checks.push({
      id: 'robots-sitemap',
      label: 'robots.txt Directives & /sitemap.xml Routing',
      passed: hasRobotsSitemap,
      status: hasRobotsSitemap ? 'pass' : 'fail',
      category: 'Crawlability',
      routePath: '/robots.txt',
      detail: hasRobotsSitemap
        ? 'Safe crawl rules + /sitemap.xml directive active'
        : 'Missing Sitemap directive or unsafe Disallow rule',
      weight: 8,
    });

    const ga4Id = (rootSeo?.ga4MeasurementId || '').trim();
    const ga4Valid = /^G-[A-Z0-9]{4,20}$/i.test(ga4Id);
    checks.push({
      id: 'ga4-tag',
      label: 'Google Analytics 4 (gtag.js) Measurement ID',
      passed: ga4Valid,
      status: ga4Valid ? 'pass' : 'warn',
      category: 'Telemetry',
      detail: ga4Valid ? `Active GA4 ID: ${ga4Id}` : 'Missing or malformed GA4 Measurement ID',
      weight: 5,
    });

    const gscConfigured =
      Boolean(rootSeo?.gscPropertyUrl?.trim()) && keywordsList.length >= 3;
    checks.push({
      id: 'gsc-keywords',
      label: 'Search Console Property & Priority Keywords Tracked',
      passed: gscConfigured,
      status: gscConfigured ? 'pass' : keywordsList.length > 0 ? 'warn' : 'fail',
      category: 'Telemetry',
      detail: `${keywordsList.length} keywords tracked · GSC: ${
        rootSeo?.gscPropertyUrl?.trim() || 'Not set'
      }`,
      weight: 5,
    });

    const score = checks.reduce((acc, c) => (c.passed ? acc + c.weight : acc), 0);
    const passedCount = checks.filter((c) => c.status === 'pass').length;
    const warningCount = checks.filter((c) => c.status === 'warn').length;
    const failedCount = checks.filter((c) => c.status === 'fail').length;
    const ranAt = new Date().toISOString();

    if (options?.persist) {
      try {
        await db.insert(seoAuditRuns).values({
          triggeredBy: options.triggeredBy || 'system',
          overallScore: score,
          passedCount,
          warningCount,
          failedCount,
          resultsJson: JSON.stringify(checks),
          aiSummary: options.aiSummary || '',
        });
      } catch (persistErr) {
        if (!isDbUnavailableError(persistErr)) throw persistErr;
        warnDbUnavailableOnce('runSeoAudit.persist');
      }
    }

    return {
      score,
      checks,
      passedCount,
      warningCount,
      failedCount,
      ranAt,
      triggeredBy: options?.triggeredBy,
    };
  } catch (error) {
    console.error('Failed to run SEO audit:', error);
    throw new Error('Failed to run technical SEO audit.', { cause: error });
  }
}

export async function getSeoAuditHistory(limit = 15) {
  try {
    const safeLimit = Math.max(1, Math.min(50, limit));
    return await db
      .select()
      .from(seoAuditRuns)
      .orderBy(desc(seoAuditRuns.createdAt))
      .limit(safeLimit);
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getSeoAuditHistory');
      return [];
    }
    console.error('Failed to load SEO audit history:', error);
    throw new Error('Failed to load SEO audit history.', { cause: error });
  }
}

export async function saveSeoSyncSnapshot(input: {
  source: 'gsc' | 'ga4';
  propertyIdentifier: string;
  dateRange: string;
  metrics: unknown;
  syncedBy: string;
}) {
  return saveSeoSnapshotResilient(input);
}

export async function getSeoSyncSnapshots(limit = 20) {
  return getSeoSnapshotsResilient(limit);
}

export async function checkDbHealth(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}

export async function getSitemapDataset() {
  try {
    await ensureDatabaseSeeded();
    const [seoRows, productRows, projectRows, redirectRows, configRows] =
      await Promise.all([
        db.select().from(seoSettings).orderBy(asc(seoSettings.id)),
        db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id)),
        db.select().from(projects).orderBy(asc(projects.sortOrder), desc(projects.id)),
        db.select().from(seoRedirects).where(eq(seoRedirects.isActive, true)),
        db.select().from(siteConfig).limit(1),
      ]);

    return {
      seo: seoRows.map(serializeSeoSettingRow),
      products: productRows.map((p) => ({
        ...p,
        updatedAt: p.updatedAt.toISOString(),
      })),
      projects: projectRows.map((pr) => ({
        ...pr,
        createdAt: pr.createdAt.toISOString(),
      })),
      redirects: redirectRows.map((r) => ({
        ...r,
        lastHitAt: r.lastHitAt ? r.lastHitAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      config: configRows[0]
        ? { ...configRows[0], updatedAt: configRows[0].updatedAt.toISOString() }
        : null,
    };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getSitemapDataset');
      const baseline = getBaselinePublicSiteData();
      return {
        seo: getOfflineSeoSettingsOrBaseline().map(serializeSeoSettingRow),
        products: readOfflineProducts().map((p) => ({
          ...p,
          updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : String(p.updatedAt),
        })),
        projects: baseline.projects.map((pr) => ({
          ...pr,
          createdAt: pr.createdAt.toISOString(),
        })),
        redirects: readOfflineSeoRedirects()
          .filter((r) => r.isActive)
          .map((r) => ({
            ...r,
            lastHitAt: r.lastHitAt ? r.lastHitAt.toISOString() : null,
            createdAt: r.createdAt.toISOString(),
            updatedAt: r.updatedAt.toISOString(),
          })),
        config: {
          ...baseline.config,
          updatedAt: baseline.config.updatedAt.toISOString(),
        },
      };
    }
    throw error;
  }
}

function normalizeRobotsSitemapOrigin(raw: string, baseOrigin: string): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  return raw.replace(/^Sitemap:\s*\/sitemap\.xml\s*$/gim, `Sitemap: ${cleanOrigin}/sitemap.xml`);
}

export async function getRobotsWorkspace(baseOrigin: string): Promise<{
  liveContent: string;
  rootSeoId: number | null;
  versions: DbSeoRobotsVersion[];
}> {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const fallbackDefault = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${cleanOrigin}/sitemap.xml`;
  try {
    await ensureDatabaseSeeded();
    const [seoRows, versionRows] = await Promise.all([
      db.select().from(seoSettings).orderBy(asc(seoSettings.id)),
      db
        .select()
        .from(seoRobotsVersions)
        .orderBy(desc(seoRobotsVersions.createdAt))
        .limit(20),
    ]);
    const root = seoRows.find((s) => s.routePath === '/') ?? seoRows[0];
    const rawLive = (root?.robotsTxt || '').trim();
    const liveContent = rawLive ? normalizeRobotsSitemapOrigin(rawLive, cleanOrigin) : fallbackDefault;

    return {
      liveContent,
      rootSeoId: root?.id ?? null,
      versions: versionRows.map((v) => ({
        ...v,
        createdAt: v.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getRobotsWorkspace');
      const seoRows = getOfflineSeoSettingsOrBaseline();
      const root = seoRows.find((s) => s.routePath === '/') ?? seoRows[0];
      const rawLive = (root?.robotsTxt || '').trim();
      const liveContent = rawLive ? normalizeRobotsSitemapOrigin(rawLive, cleanOrigin) : fallbackDefault;
      const versions = readOfflineSeoRobotsVersions()
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 20)
        .map((v) => ({
          ...v,
          createdAt: v.createdAt.toISOString(),
        }));
      return {
        liveContent,
        rootSeoId: root?.id ?? null,
        versions,
      };
    }
    throw error;
  }
}

export async function saveRobotsTxtSafe(input: {
  content: string;
  baseOrigin: string;
  savedBy: string;
  note?: string;
}) {
  const clean = input.content.trim();
  const validation = validateRobotsTxtConfig(clean, input.baseOrigin);
  if (!validation.valid) {
    throw new Error(validation.errors[0] || 'Invalid robots.txt rules.');
  }

  try {
    await ensureDatabaseSeeded();
    const seoRows = await db.select().from(seoSettings).orderBy(asc(seoSettings.id));
    const root = seoRows.find((s) => s.routePath === '/') ?? seoRows[0];
    if (!root) {
      throw new Error('Root SEO record not found.');
    }

    const existingVersions = await db
      .select()
      .from(seoRobotsVersions)
      .orderBy(desc(seoRobotsVersions.createdAt))
      .limit(1);

    const previousLive = (root.robotsTxt || '').trim();
    if (
      previousLive &&
      (existingVersions.length === 0 || existingVersions[0].content.trim() !== previousLive)
    ) {
      await db.insert(seoRobotsVersions).values({
        content: previousLive,
        savedBy: 'system-snapshot',
        note: 'Previous live version snapshot before update',
        isActive: false,
      });
    }

    await db.update(seoRobotsVersions).set({ isActive: false });
    const [insertedVersion] = await db
      .insert(seoRobotsVersions)
      .values({
        content: clean,
        savedBy: input.savedBy,
        note: (input.note || '').trim() || 'Saved from Robots Governance Editor',
        isActive: true,
      })
      .returning();

    await db
      .update(seoSettings)
      .set({ robotsTxt: clean, updatedAt: new Date() })
      .where(eq(seoSettings.id, root.id));

    return {
      liveContent: clean,
      version: {
        ...insertedVersion,
        createdAt: insertedVersion.createdAt.toISOString(),
      },
      validation,
    };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('saveRobotsTxtSafe');
      const seoRows = getOfflineSeoSettingsOrBaseline();
      const rootIdx = seoRows.findIndex((s) => s.routePath === '/');
      const targetIdx = rootIdx >= 0 ? rootIdx : 0;
      const root = seoRows[targetIdx];
      if (!root) {
        throw new Error('Root SEO record not found.');
      }
      const versions = readOfflineSeoRobotsVersions();
      let nextVerId = versions.reduce((max, v) => Math.max(max, v.id), 0) + 1;
      const nextVersions = versions.map((v) => ({ ...v, isActive: false }));
      const previousLive = (root.robotsTxt || '').trim();
      const latestVer = [...versions].sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
      )[0];
      if (previousLive && (!latestVer || latestVer.content.trim() !== previousLive)) {
        nextVersions.unshift({
          id: nextVerId++,
          content: previousLive,
          savedBy: 'system-snapshot',
          note: 'Previous live version snapshot before update',
          isActive: false,
          createdAt: new Date(),
        });
      }
      const insertedVersion: typeof seoRobotsVersions.$inferSelect = {
        id: nextVerId++,
        content: clean,
        savedBy: input.savedBy,
        note: (input.note || '').trim() || 'Saved from Robots Governance Editor',
        isActive: true,
        createdAt: new Date(),
      };
      writeOfflineSeoRobotsVersions([insertedVersion, ...nextVersions].slice(0, 20));
      const updatedSeo = [...seoRows];
      updatedSeo[targetIdx] = {
        ...root,
        robotsTxt: clean,
        updatedAt: new Date(),
      };
      writeOfflineSeoSettingsOverlay(updatedSeo);
      return {
        liveContent: clean,
        version: {
          ...insertedVersion,
          createdAt: insertedVersion.createdAt.toISOString(),
        },
        validation,
      };
    }
    throw error;
  }
}

export async function restoreRobotsTxtVersion(input: {
  versionId: number;
  baseOrigin: string;
  restoredBy: string;
}) {
  let targetContent: string | null = null;
  let targetId = input.versionId;
  try {
    const [target] = await db
      .select()
      .from(seoRobotsVersions)
      .where(eq(seoRobotsVersions.id, input.versionId))
      .limit(1);
    if (target) {
      targetContent = target.content;
      targetId = target.id;
    }
  } catch (error) {
    if (!isDbUnavailableError(error)) throw error;
    warnDbUnavailableOnce('restoreRobotsTxtVersion');
    const offlineTarget = readOfflineSeoRobotsVersions().find(
      (v) => v.id === input.versionId
    );
    if (offlineTarget) {
      targetContent = offlineTarget.content;
      targetId = offlineTarget.id;
    }
  }
  if (!targetContent) {
    throw new Error('Selected robots.txt version does not exist.');
  }
  return saveRobotsTxtSafe({
    content: targetContent,
    baseOrigin: input.baseOrigin,
    savedBy: input.restoredBy,
    note: `Restored from version #${targetId}`,
  });
}

function serializeCrawlRun(row: typeof seoCrawlRuns.$inferSelect): DbSeoCrawlRun {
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

function serializeCrawlPage(row: typeof seoCrawlPages.$inferSelect): DbSeoCrawlPage {
  return {
    ...row,
    crawledAt: row.crawledAt.toISOString(),
  };
}

function serializeCrawlIssue(row: typeof seoCrawlIssues.$inferSelect): DbSeoCrawlIssue {
  return {
    ...row,
    fixedAt: row.fixedAt ? row.fixedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listSeoCrawlRuns(limit = 20): Promise<DbSeoCrawlRun[]> {
  try {
    const safeLimit = Math.max(1, Math.min(50, limit));
    const rows = await db
      .select()
      .from(seoCrawlRuns)
      .orderBy(desc(seoCrawlRuns.createdAt))
      .limit(safeLimit);
    return rows.map(serializeCrawlRun);
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('listSeoCrawlRuns');
      return [];
    }
    throw error;
  }
}

export async function getSeoCrawlRunDetails(
  runId: number,
  filters?: {
    pagesPage?: number;
    pagesLimit?: number;
    issuesPage?: number;
    issuesLimit?: number;
    severity?: string;
    category?: string;
    fixStatus?: string;
    search?: string;
  }
) {
  const [runRow] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.id, runId))
    .limit(1);
  if (!runRow) return null;

  const [previousCompleted] = await db
    .select()
    .from(seoCrawlRuns)
    .where(
      and(
        eq(seoCrawlRuns.status, 'completed'),
        lt(seoCrawlRuns.id, runId)
      )
    )
    .orderBy(desc(seoCrawlRuns.id))
    .limit(1);

  const [allPages, allIssues] = await Promise.all([
    db
      .select()
      .from(seoCrawlPages)
      .where(eq(seoCrawlPages.crawlRunId, runId))
      .orderBy(asc(seoCrawlPages.depth), asc(seoCrawlPages.id)),
    db
      .select()
      .from(seoCrawlIssues)
      .where(eq(seoCrawlIssues.crawlRunId, runId))
      .orderBy(asc(seoCrawlIssues.id)),
  ]);

  const severityRank: Record<string, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  const searchLower = (filters?.search || '').trim().toLowerCase();

  // Filter pages
  const filteredPages = searchLower
    ? allPages.filter(
        (p) =>
          p.path.toLowerCase().includes(searchLower) ||
          p.metaTitle.toLowerCase().includes(searchLower) ||
          String(p.statusCode).includes(searchLower)
      )
    : allPages;

  const pagesPageSize = Math.max(5, Math.min(100, filters?.pagesLimit || 15));
  const pagesTotal = filteredPages.length;
  const pagesTotalPages = Math.max(1, Math.ceil(pagesTotal / pagesPageSize));
  const pagesPage = Math.max(1, Math.min(pagesTotalPages, filters?.pagesPage || 1));
  const pagedPages = filteredPages
    .slice((pagesPage - 1) * pagesPageSize, pagesPage * pagesPageSize)
    .map(serializeCrawlPage);

  // Category & severity counts across entire run
  const categoryCounts: Record<string, number> = {};
  for (const iss of allIssues) {
    categoryCounts[iss.category] = (categoryCounts[iss.category] || 0) + 1;
  }

  // Filter & sort issues
  const filteredIssues = allIssues
    .filter((iss) => {
      if (filters?.severity && filters.severity !== 'all' && iss.severity !== filters.severity) {
        return false;
      }
      if (filters?.category && filters.category !== 'all' && iss.category !== filters.category) {
        return false;
      }
      if (filters?.fixStatus && filters.fixStatus !== 'all' && iss.fixStatus !== filters.fixStatus) {
        return false;
      }
      if (searchLower) {
        return (
          iss.title.toLowerCase().includes(searchLower) ||
          iss.affectedUrl.toLowerCase().includes(searchLower) ||
          iss.issueType.toLowerCase().includes(searchLower) ||
          iss.description.toLowerCase().includes(searchLower)
        );
      }
      return true;
    })
    .sort((a, b) => (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9));

  const issuesPageSize = Math.max(5, Math.min(100, filters?.issuesLimit || 20));
  const issuesTotal = filteredIssues.length;
  const issuesTotalPages = Math.max(1, Math.ceil(issuesTotal / issuesPageSize));
  const issuesPage = Math.max(1, Math.min(issuesTotalPages, filters?.issuesPage || 1));
  const pagedIssues = filteredIssues
    .slice((issuesPage - 1) * issuesPageSize, issuesPage * issuesPageSize)
    .map(serializeCrawlIssue);

  let comparisonDelta: CrawlComparisonDelta | null = null;
  if (previousCompleted) {
    comparisonDelta = {
      previousRunId: previousCompleted.id,
      previousCrawledAt: (
        previousCompleted.completedAt || previousCompleted.createdAt
      ).toISOString(),
      pagesCrawledDelta: runRow.pagesCrawled - previousCompleted.pagesCrawled,
      criticalDelta: runRow.criticalCount - previousCompleted.criticalCount,
      highDelta: runRow.highCount - previousCompleted.highCount,
      mediumDelta: runRow.mediumCount - previousCompleted.mediumCount,
      lowDelta: runRow.lowCount - previousCompleted.lowCount,
      avgTtfbDeltaMs: runRow.avgTtfbMs - previousCompleted.avgTtfbMs,
    };
  }

  return {
    run: serializeCrawlRun(runRow),
    previousRun: previousCompleted ? serializeCrawlRun(previousCompleted) : null,
    comparisonDelta,
    pages: {
      items: pagedPages,
      total: pagesTotal,
      page: pagesPage,
      pageSize: pagesPageSize,
      totalPages: pagesTotalPages,
    },
    issues: {
      items: pagedIssues,
      total: issuesTotal,
      page: issuesPage,
      pageSize: issuesPageSize,
      totalPages: issuesTotalPages,
      categoryCounts,
    },
  };
}

export async function updateCrawlIssueFixStatus(input: {
  issueId: number;
  fixStatus: CrawlIssueFixStatus;
  actorEmail: string;
}) {
  const [updated] = await db
    .update(seoCrawlIssues)
    .set({
      fixStatus: input.fixStatus,
      fixedBy: input.fixStatus === 'fixed' ? input.actorEmail : '',
      fixedAt: input.fixStatus === 'fixed' ? new Date() : null,
    })
    .where(eq(seoCrawlIssues.id, input.issueId))
    .returning();
  return updated ? serializeCrawlIssue(updated) : null;
}

export async function getCrawlRunExportPayload(runId: number) {
  const [runRow] = await db
    .select()
    .from(seoCrawlRuns)
    .where(eq(seoCrawlRuns.id, runId))
    .limit(1);
  if (!runRow) return null;
  const [pages, issues] = await Promise.all([
    db
      .select()
      .from(seoCrawlPages)
      .where(eq(seoCrawlPages.crawlRunId, runId))
      .orderBy(asc(seoCrawlPages.id)),
    db
      .select()
      .from(seoCrawlIssues)
      .where(eq(seoCrawlIssues.crawlRunId, runId))
      .orderBy(asc(seoCrawlIssues.id)),
  ]);
  return {
    run: serializeCrawlRun(runRow),
    pages: pages.map(serializeCrawlPage),
    issues: issues.map(serializeCrawlIssue),
  };
}
