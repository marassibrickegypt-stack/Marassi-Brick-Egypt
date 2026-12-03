import { GoogleGenAI, Type } from '@google/genai';
import { getPublicSiteData } from '../db/repository.ts';
import {
  GoogleIntegrationError,
  withCacheAndRetry,
} from './seoIntegrationsCore.ts';
import type {
  Ga4MetricsSnapshot,
  GscMetricsSnapshot,
  SeoAiDraftPayload,
} from '../types/marassi.ts';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getDateWindow(
  dateRange: string,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string } {
  if (
    customStart &&
    customEnd &&
    /^\d{4}-\d{2}-\d{2}$/.test(customStart) &&
    /^\d{4}-\d{2}-\d{2}$/.test(customEnd)
  ) {
    return { startDate: customStart, endDate: customEnd };
  }
  const days = dateRange === '90d' ? 90 : dateRange === '7d' ? 7 : 28;
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

async function googleFetchJson<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
  cacheOptions?: { cacheKey?: string; ttlMs?: number; bypassCache?: boolean }
): Promise<T> {
  return withCacheAndRetry({
    cacheKey: cacheOptions?.cacheKey,
    ttlMs: cacheOptions?.ttlMs ?? 5 * 60 * 1000,
    bypassCache: cacheOptions?.bypassCache,
    maxAttempts: 3,
    baseDelayMs: 650,
    fn: async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      try {
        const res = await fetch(url, {
          ...init,
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            ...(init.headers || {}),
          },
        });
        const text = await res.text();
        let parsed: unknown = null;
        try {
          parsed = text ? JSON.parse(text) : {};
        } catch {
          parsed = { raw: text };
        }
        if (!res.ok) {
          const errBody = parsed as {
            error?: { message?: string; status?: string };
          };
          const message =
            errBody?.error?.message ||
            `Google API request failed with HTTP ${res.status}`;
          const isQuota =
            res.status === 429 ||
            errBody?.error?.status === 'RESOURCE_EXHAUSTED' ||
            /quota|rate limit/i.test(message);
          const isAuth = res.status === 401 || res.status === 403;
          throw new GoogleIntegrationError(
            message,
            res.status,
            isQuota
              ? 'QUOTA_EXCEEDED'
              : isAuth
                ? 'GOOGLE_OAUTH_REQUIRED'
                : 'API_ERROR'
          );
        }
        return parsed as T;
      } finally {
        clearTimeout(timer);
      }
    },
  });
}

export async function fetchGscSites(accessToken: string) {
  const data = await googleFetchJson<{
    siteEntry?: Array<{ siteUrl: string; permissionLevel: string }>;
  }>('https://www.googleapis.com/webmasters/v3/sites', accessToken);
  return data.siteEntry ?? [];
}

interface GscSearchAnalyticsRowsResponse {
  rows?: Array<{
    keys: string[];
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
}

function mapGscDimRows(rows: GscSearchAnalyticsRowsResponse['rows']) {
  return (rows ?? []).map((r) => ({
    key: r.keys?.[0] || '',
    clicks: Math.round(r.clicks || 0),
    impressions: Math.round(r.impressions || 0),
    ctr: Number(((r.ctr || 0) * 100).toFixed(2)),
    position: Number((r.position || 0).toFixed(1)),
  }));
}

export async function fetchGscReport(
  accessToken: string,
  siteUrl: string,
  dateRange = '28d',
  options?: { bypassCache?: boolean; startDate?: string; endDate?: string }
): Promise<GscMetricsSnapshot> {
  const { startDate, endDate } = getDateWindow(
    dateRange,
    options?.startDate,
    options?.endDate
  );
  const encodedSite = encodeURIComponent(siteUrl);
  const queryUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/searchAnalytics/query`;

  const runDimensionQuery = (dimensions: string[], rowLimit: number) =>
    googleFetchJson<GscSearchAnalyticsRowsResponse>(
      queryUrl,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          startDate,
          endDate,
          dimensions,
          rowLimit,
        }),
      },
      {
        cacheKey: `gsc:${siteUrl}:${startDate}:${endDate}:${dimensions.join(',')}:${rowLimit}`,
        ttlMs: 5 * 60 * 1000,
        bypassCache: options?.bypassCache,
      }
    );

  const [
    queriesRes,
    pagesRes,
    datesRes,
    countriesRes,
    devicesRes,
    appearanceRes,
    sitemapsRes,
  ] = await Promise.all([
    runDimensionQuery(['query'], 30),
    runDimensionQuery(['page'], 25),
    runDimensionQuery(['date'], 90),
    runDimensionQuery(['country'], 20).catch(() => ({ rows: [] })),
    runDimensionQuery(['device'], 10).catch(() => ({ rows: [] })),
    runDimensionQuery(['searchAppearance'], 15).catch(() => ({ rows: [] })),
    googleFetchJson<{
      sitemap?: Array<{
        path: string;
        lastSubmitted?: string;
        isPending?: boolean;
        warnings?: string;
        errors?: string;
      }>;
    }>(
      `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/sitemaps`,
      accessToken
    ).catch(() => ({ sitemap: [] })),
  ]);

  const dailyRows = datesRes.rows ?? [];
  const totalClicks = dailyRows.reduce((s, r) => s + (r.clicks || 0), 0);
  const totalImpressions = dailyRows.reduce((s, r) => s + (r.impressions || 0), 0);
  const avgCtr = totalImpressions > 0 ? totalClicks / totalImpressions : 0;
  const weightedPos =
    totalImpressions > 0
      ? dailyRows.reduce((s, r) => s + (r.position || 0) * (r.impressions || 0), 0) /
        totalImpressions
      : 0;

  return {
    siteUrl,
    startDate,
    endDate,
    totals: {
      clicks: Math.round(totalClicks),
      impressions: Math.round(totalImpressions),
      ctr: Number((avgCtr * 100).toFixed(2)),
      position: Number(weightedPos.toFixed(1)),
    },
    topQueries: mapGscDimRows(queriesRes.rows).map(({ key, ...rest }) => ({
      query: key,
      ...rest,
    })),
    topPages: mapGscDimRows(pagesRes.rows).map(({ key, ...rest }) => ({
      page: key,
      ...rest,
    })),
    countries: mapGscDimRows(countriesRes.rows).map(({ key, ...rest }) => ({
      country: key.toUpperCase(),
      ...rest,
    })),
    devices: mapGscDimRows(devicesRes.rows).map(({ key, ...rest }) => ({
      device: key,
      ...rest,
    })),
    searchAppearance: mapGscDimRows(appearanceRes.rows).map(({ key, ...rest }) => ({
      appearance: key,
      ...rest,
    })),
    dailySeries: dailyRows
      .map((r) => ({
        date: r.keys?.[0] || '',
        clicks: Math.round(r.clicks || 0),
        impressions: Math.round(r.impressions || 0),
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    sitemaps: sitemapsRes.sitemap ?? [],
  };
}

export async function inspectGscUrl(
  accessToken: string,
  siteUrl: string,
  inspectionUrl: string
) {
  return googleFetchJson<{
    inspectionResult?: {
      indexStatusResult?: {
        verdict?: string;
        coverageState?: string;
        robotsTxtState?: string;
        indexingState?: string;
        lastCrawlTime?: string;
        googleCanonical?: string;
        userCanonical?: string;
      };
      mobileUsabilityResult?: {
        verdict?: string;
      };
    };
  }>('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      inspectionUrl,
      siteUrl,
      languageCode: 'ar',
    }),
  });
}

export async function submitGscSitemap(
  accessToken: string,
  siteUrl: string,
  feedpath: string
) {
  const encodedSite = encodeURIComponent(siteUrl);
  const encodedFeed = encodeURIComponent(feedpath);
  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/sitemaps/${encodedFeed}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new GoogleIntegrationError(
      text || `Failed to submit sitemap (HTTP ${res.status})`,
      res.status,
      res.status === 401 || res.status === 403 ? 'GOOGLE_OAUTH_REQUIRED' : 'API_ERROR'
    );
  }
  return { submitted: true, feedpath };
}

export async function fetchGa4Properties(accessToken: string) {
  const data = await googleFetchJson<{
    accountSummaries?: Array<{
      account: string;
      displayName: string;
      propertySummaries?: Array<{
        property: string;
        displayName: string;
      }>;
    }>;
  }>('https://analyticsadmin.googleapis.com/v1beta/accountSummaries', accessToken);

  const list: Array<{
    propertyId: string;
    displayName: string;
    accountName: string;
  }> = [];

  for (const acc of data.accountSummaries ?? []) {
    for (const prop of acc.propertySummaries ?? []) {
      const id = prop.property.replace(/^properties\//, '');
      list.push({
        propertyId: id,
        displayName: prop.displayName,
        accountName: acc.displayName,
      });
    }
  }
  return list;
}

interface Ga4RunReportResponse {
  rows?: Array<{
    dimensionValues?: Array<{ value: string }>;
    metricValues: Array<{ value: string }>;
  }>;
}

export async function fetchGa4Report(
  accessToken: string,
  propertyId: string,
  propertyName: string,
  dateRange = '28d',
  options?: { bypassCache?: boolean; startDate?: string; endDate?: string }
): Promise<Ga4MetricsSnapshot> {
  const hasCustomDates =
    Boolean(options?.startDate && options?.endDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(options?.startDate)) &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(options?.endDate));
  const daysStr =
    dateRange === '90d' ? '90daysAgo' : dateRange === '7d' ? '7daysAgo' : '28daysAgo';
  const ga4DateRange = hasCustomDates
    ? { startDate: String(options!.startDate), endDate: String(options!.endDate) }
    : { startDate: daysStr, endDate: 'today' };
  const cleanPropId = propertyId.replace(/^properties\//, '');
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(
    cleanPropId
  )}:runReport`;

  const runGa4 = (tag: string, body: Record<string, unknown>) =>
    googleFetchJson<Ga4RunReportResponse>(
      url,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      {
        cacheKey: `ga4:${cleanPropId}:${ga4DateRange.startDate}:${ga4DateRange.endDate}:${tag}`,
        ttlMs: 5 * 60 * 1000,
        bypassCache: options?.bypassCache,
      }
    );

  const organicFilter = {
    filter: {
      fieldName: 'sessionDefaultChannelGroup',
      stringFilter: { matchType: 'CONTAINS', value: 'Organic' },
    },
  };

  const [
    summaryRes,
    organicSummaryRes,
    pagesRes,
    channelsRes,
    eventsRes,
    organicSourcesRes,
  ] = await Promise.all([
    runGa4('summary', {
      dateRanges: [ga4DateRange],
      metrics: [
        { name: 'activeUsers' },
        { name: 'sessions' },
        { name: 'screenPageViews' },
        { name: 'conversions' },
        { name: 'engagementRate' },
        { name: 'averageSessionDuration' },
      ],
    }),
    runGa4('organic_summary', {
      dateRanges: [ga4DateRange],
      metrics: [
        { name: 'sessions' },
        { name: 'activeUsers' },
        { name: 'engagementRate' },
        { name: 'conversions' },
        { name: 'screenPageViews' },
      ],
      dimensionFilter: organicFilter,
    }).catch(() => ({ rows: [] })),
    runGa4('organic_pages', {
      dateRanges: [ga4DateRange],
      dimensions: [{ name: 'landingPagePlusQueryString' }],
      metrics: [
        { name: 'sessions' },
        { name: 'activeUsers' },
        { name: 'engagementRate' },
        { name: 'conversions' },
      ],
      dimensionFilter: organicFilter,
      limit: 20,
    }),
    runGa4('channels', {
      dateRanges: [ga4DateRange],
      dimensions: [{ name: 'sessionDefaultChannelGroup' }],
      metrics: [
        { name: 'sessions' },
        { name: 'activeUsers' },
        { name: 'conversions' },
      ],
      limit: 12,
    }),
    runGa4('conversion_events', {
      dateRanges: [ga4DateRange],
      dimensions: [
        { name: 'eventName' },
        { name: 'sessionDefaultChannelGroup' },
      ],
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: {
        filter: {
          fieldName: 'eventName',
          inListFilter: {
            values: [
              'quote_request',
              'whatsapp_click',
              'phone_click',
              'generate_lead',
              'form_submit',
            ],
          },
        },
      },
      limit: 50,
    }).catch(() => ({ rows: [] })),
    runGa4('organic_sources', {
      dateRanges: [ga4DateRange],
      dimensions: [{ name: 'sessionSourceMedium' }],
      metrics: [
        { name: 'sessions' },
        { name: 'activeUsers' },
        { name: 'conversions' },
      ],
      dimensionFilter: organicFilter,
      limit: 15,
    }).catch(() => ({ rows: [] })),
  ]);

  const m = summaryRes.rows?.[0]?.metricValues ?? [];
  const om = organicSummaryRes.rows?.[0]?.metricValues ?? [];

  // Aggregate conversion events into total vs organic counts
  const eventMap = new Map<
    string,
    { organicCount: number; totalCount: number; primaryChannel: string; topCount: number }
  >();
  for (const trackedName of ['quote_request', 'whatsapp_click', 'phone_click']) {
    eventMap.set(trackedName, {
      organicCount: 0,
      totalCount: 0,
      primaryChannel: '—',
      topCount: 0,
    });
  }
  for (const row of eventsRes.rows ?? []) {
    const evName = row.dimensionValues?.[0]?.value || 'unknown';
    const chName = row.dimensionValues?.[1]?.value || 'Other';
    const count = Math.round(Number(row.metricValues?.[0]?.value || 0));
    const curr = eventMap.get(evName) || {
      organicCount: 0,
      totalCount: 0,
      primaryChannel: chName,
      topCount: 0,
    };
    curr.totalCount += count;
    if (/organic/i.test(chName)) {
      curr.organicCount += count;
    }
    if (count > curr.topCount) {
      curr.topCount = count;
      curr.primaryChannel = chName;
    }
    eventMap.set(evName, curr);
  }

  return {
    propertyId: cleanPropId,
    propertyName,
    dateRange,
    totals: {
      activeUsers: Math.round(Number(m[0]?.value || 0)),
      sessions: Math.round(Number(m[1]?.value || 0)),
      screenPageViews: Math.round(Number(m[2]?.value || 0)),
      conversions: Math.round(Number(m[3]?.value || 0)),
      engagementRate: Number((Number(m[4]?.value || 0) * 100).toFixed(1)),
      avgSessionDurationSec: Math.round(Number(m[5]?.value || 0)),
    },
    organicTotals: {
      sessions: Math.round(Number(om[0]?.value || 0)),
      activeUsers: Math.round(Number(om[1]?.value || 0)),
      engagementRate: Number((Number(om[2]?.value || 0) * 100).toFixed(1)),
      conversions: Math.round(Number(om[3]?.value || 0)),
      screenPageViews: Math.round(Number(om[4]?.value || 0)),
    },
    organicLandingPages: (pagesRes.rows ?? []).map((r) => ({
      pagePath: r.dimensionValues?.[0]?.value || '/',
      sessions: Math.round(Number(r.metricValues?.[0]?.value || 0)),
      activeUsers: Math.round(Number(r.metricValues?.[1]?.value || 0)),
      engagementRate: Number((Number(r.metricValues?.[2]?.value || 0) * 100).toFixed(1)),
      conversions: Math.round(Number(r.metricValues?.[3]?.value || 0)),
    })),
    channels: (channelsRes.rows ?? []).map((r) => ({
      channel: r.dimensionValues?.[0]?.value || 'Other',
      sessions: Math.round(Number(r.metricValues?.[0]?.value || 0)),
      activeUsers: Math.round(Number(r.metricValues?.[1]?.value || 0)),
      conversions: Math.round(Number(r.metricValues?.[2]?.value || 0)),
    })),
    conversionEvents: Array.from(eventMap.entries()).map(([eventName, info]) => ({
      eventName,
      organicCount: info.organicCount,
      totalCount: info.totalCount,
      primaryChannel: info.primaryChannel,
    })),
    organicSources: (organicSourcesRes.rows ?? []).map((r) => ({
      sourceMedium: r.dimensionValues?.[0]?.value || 'google / organic',
      sessions: Math.round(Number(r.metricValues?.[0]?.value || 0)),
      activeUsers: Math.round(Number(r.metricValues?.[1]?.value || 0)),
      conversions: Math.round(Number(r.metricValues?.[2]?.value || 0)),
    })),
  };
}

export async function generateSeoAiDraft(params: {
  routePath: string;
  targetLanguage?: 'ar' | 'en' | 'bilingual';
  notes?: string;
}): Promise<SeoAiDraftPayload> {
  const ai = createGeminiClient();
  const siteData = await getPublicSiteData();
  const route = params.routePath.trim() || '/';
  const langMode = params.targetLanguage || 'bilingual';

  let entityContext = `Company: Marassi Brick Egypt (شركة مراسي للطوب الإسمنتي الآلي) — El Saff Industrial Zone, serving Cairo, Giza, Alexandria, New Alamein, North Coast. Address: ${
    siteData.config?.addressAr || 'المنطقة الصناعية بمدينة الصف'
  }. Phone: ${siteData.config?.phoneDisplay || '+20 100 670 6626'}.`;

  if (route.startsWith('/products/')) {
    const slug = decodeURIComponent(route.slice('/products/'.length));
    const prod = siteData.products.find((p) => p.slug === slug);
    if (prod) {
      entityContext += `\nTarget Product:\n- Name (AR): ${prod.nameAr}\n- Name (EN): ${prod.name}\n- Category: ${prod.category}\n- Dimensions: ${prod.dimensionsMm}\n- Strength: ${prod.compressiveStrengthMpa} MPa\n- Weight: ${prod.weightKg} kg\n- Pieces/m2: ${prod.piecesPerSqm}\n- Applications (AR): ${prod.applicationsAr}\n- Description (AR): ${prod.descriptionAr}\n- Description (EN): ${prod.description}`;
    }
  } else {
    entityContext += `\nCatalog Summary: ${siteData.products
      .slice(0, 6)
      .map((p) => `${p.nameAr} (${p.dimensionsMm}, ${p.compressiveStrengthMpa} MPa)`)
      .join(' | ')}`;
  }

  const existingRouteSeo = siteData.seo.find((s) => s.routePath === route);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Generate an Enterprise SEO optimization proposal for route "${route}".
Language preference: ${langMode === 'en' ? 'English primary' : langMode === 'ar' ? 'Arabic primary with brand name' : 'Arabic primary with high-value English technical/brand terms where natural'}.
${params.notes ? `Admin instructions: ${params.notes}` : ''}
Existing metaTitle: ${existingRouteSeo?.metaTitle || 'None'}
Existing metaDescription: ${existingRouteSeo?.metaDescription || 'None'}

${entityContext}`,
    config: {
      systemInstruction: `You are a Senior Enterprise Technical SEO Strategist specializing in Egyptian construction materials and B2B manufacturing (Marassi Brick).
Rules:
1. Never include unit prices or fake EGP numbers in meta tags or Schema offers.
2. Keep metaTitle strictly between 40 and 62 characters.
3. Keep metaDescription strictly between 125 and 160 characters with a clear engineering/supply call-to-action.
4. Provide 6-10 comma-separated high-intent Egyptian market focusKeywords (Arabic + English).
5. Return valid pretty-printed Schema.org JSON-LD string for schemaJsonLd (LocalBusiness for '/' or '/about', Product + BreadcrumbList for '/products/*').
6. Explain your optimization reasoning concisely in rationale.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          metaTitle: { type: Type.STRING },
          metaDescription: { type: Type.STRING },
          focusKeywords: { type: Type.STRING },
          schemaJsonLd: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: [
          'metaTitle',
          'metaDescription',
          'focusKeywords',
          'schemaJsonLd',
          'rationale',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  let formattedSchema = String(parsed.schemaJsonLd || '');
  try {
    formattedSchema = JSON.stringify(JSON.parse(formattedSchema), null, 2);
  } catch {
    // keep raw string if already object text
  }

  return {
    routePath: route,
    metaTitle: String(parsed.metaTitle || '').trim(),
    metaDescription: String(parsed.metaDescription || '').trim(),
    focusKeywords: String(parsed.focusKeywords || '').trim(),
    schemaJsonLd: formattedSchema,
    rationale: String(parsed.rationale || '').trim(),
  };
}
