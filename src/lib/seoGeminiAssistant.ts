import { GoogleGenAI, Type } from '@google/genai';
import { getPublicSiteData, getSeoData } from '../db/repository.ts';
import {
  getExternalProvidersStatus,
  listBacklinks,
  listCompetitorsAndKeywords,
} from '../db/seoRankAndCompetitorRepo.ts';
import { buildCompetitorAnalysisOverview } from './seoRankAndCompetitorCore.ts';
import { extractOnPagePayloadFromRow, parseJsonArray } from './seoIntelligence.ts';
import type {
  GeminiPageContextSummary,
  GeminiSeoRecommendationPayload,
  GeminiSeoToolMode,
  GscMetricsSnapshot,
} from '../types/marassi.ts';

export class GeminiSeoAssistantError extends Error {
  statusCode: number;
  errorCode: string;

  constructor(message: string, statusCode = 500, errorCode = 'GEMINI_SEO_ERROR') {
    super(message);
    this.name = 'GeminiSeoAssistantError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiSeoAssistantError(
      'GEMINI_API_KEY is not configured on the server. Add a valid key in Settings > Secrets.',
      503,
      'MISSING_API_KEY'
    );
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

function normalizeRoute(routePath?: string): string {
  const raw = String(routePath || '/').trim();
  if (!raw) return '/';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

function extractGscForRoute(
  snapshots: Array<{
    source: string;
    propertyIdentifier: string;
    dateRange: string;
    metricsJson: string;
  }>,
  routePath: string
): GeminiPageContextSummary['gscSummary'] {
  const latestGscRow = snapshots.find((s) => s.source === 'gsc');
  if (!latestGscRow) {
    return {
      available: false,
      topMatchingQueries: [],
    };
  }

  let parsed: GscMetricsSnapshot | null = null;
  try {
    parsed = JSON.parse(latestGscRow.metricsJson) as GscMetricsSnapshot;
  } catch {
    parsed = null;
  }

  if (!parsed) {
    return { available: false, topMatchingQueries: [] };
  }

  const normalizedRoute = routePath === '/' ? '/' : routePath.replace(/\/+$/, '');
  const matchedPage = (parsed.topPages || []).find((p) => {
    try {
      const pathName = p.page.startsWith('http')
        ? new URL(p.page).pathname.replace(/\/+$/, '') || '/'
        : p.page.replace(/\/+$/, '') || '/';
      return pathName === normalizedRoute;
    } catch {
      return p.page.includes(normalizedRoute);
    }
  });

  const slugKeywords = normalizedRoute
    .split('/')
    .filter(Boolean)
    .flatMap((seg) => seg.split('-'))
    .filter((w) => w.length >= 3);

  const matchingQueries = (parsed.topQueries || [])
    .filter((q) => {
      if (normalizedRoute === '/' || slugKeywords.length === 0) return true;
      const lowerQ = q.query.toLowerCase();
      return slugKeywords.some((w) => lowerQ.includes(w.toLowerCase()));
    })
    .slice(0, 12);

  const finalQueries =
    matchingQueries.length > 0
      ? matchingQueries
      : (parsed.topQueries || []).slice(0, 8);

  return {
    available: true,
    siteUrl: parsed.siteUrl || latestGscRow.propertyIdentifier,
    dateWindow:
      parsed.startDate && parsed.endDate
        ? `${parsed.startDate} to ${parsed.endDate}`
        : latestGscRow.dateRange,
    pageClicks: matchedPage ? matchedPage.clicks : parsed.totals?.clicks,
    pageImpressions: matchedPage
      ? matchedPage.impressions
      : parsed.totals?.impressions,
    pageCtr: matchedPage ? matchedPage.ctr : parsed.totals?.ctr,
    pagePosition: matchedPage ? matchedPage.position : parsed.totals?.position,
    topMatchingQueries: finalQueries,
  };
}

export async function buildGeminiPageContext(
  routePathInput?: string
): Promise<GeminiPageContextSummary> {
  const routePath = normalizeRoute(routePathInput);
  const [
    siteData,
    seoData,
    compData,
    backlinksData,
    externalProvidersData,
  ] = await Promise.all([
    getPublicSiteData(),
    getSeoData(),
    listCompetitorsAndKeywords().catch(() => ({
      competitors: [],
      competitorKeywords: [],
    })),
    listBacklinks({ includeCompetitors: true }).catch(() => []),
    getExternalProvidersStatus().catch(() => []),
  ]);

  const competitorOverview = buildCompetitorAnalysisOverview({
    competitors: compData.competitors,
    competitorKeywords: compData.competitorKeywords,
    marassiKeywords: seoData.keywords,
    backlinks: backlinksData,
    externalProviders: externalProvidersData,
    selectedCompetitorId: null,
  });

  const matchedSetting =
    seoData.settings.find((s) => s.routePath === routePath) ||
    seoData.settings.find((s) => s.routePath === '/');
  const onPage = matchedSetting
    ? extractOnPagePayloadFromRow(matchedSetting)
    : null;

  const catalogMatch = seoData.entityCatalog.find(
    (item) => item.routePath === routePath
  );

  // Build real content summary from site sections, products, projects, and config
  const contentParts: string[] = [];
  if (routePath === '/' || routePath === '') {
    contentParts.push(
      `Brand: Marassi Brick (مراسي للطوب الإسمنتي الآلي) — ${
        siteData.config?.addressAr || 'المنطقة الصناعية بمدينة الصف، الجيزة'
      } (${siteData.config?.addressEn || 'El Saff Industrial Zone, Egypt'}). Experience: ${
        siteData.config?.yearsExperience || '+10'
      } yrs, Projects: ${siteData.config?.projectsCount || '+250'}, Automated Production Lines: ${
        siteData.config?.dailyCapacity || '3'
      }.`
    );
    if (siteData.config?.whyChooseUsAr || siteData.config?.whyChooseUsEn) {
      contentParts.push(
        `Why Choose Us: ${siteData.config.whyChooseUsAr || ''} | ${
          siteData.config.whyChooseUsEn || ''
        }`
      );
    }
    for (const sec of siteData.sections.slice(0, 7)) {
      contentParts.push(
        `[Slide ${sec.slideNumber} - ${sec.slug}] AR: ${sec.headlineAr} — ${sec.subheadlineAr} | EN: ${sec.headline} — ${sec.subheadline}`
      );
    }
    contentParts.push(
      `Published Products (${siteData.products.length}): ${siteData.products
        .map((p) => `${p.nameAr} (${p.name}) [${p.dimensionsMm}, ${p.compressiveStrengthMpa} MPa]`)
        .join(' ; ')}`
    );
  } else if (routePath.startsWith('/products/')) {
    const slug = decodeURIComponent(routePath.slice('/products/'.length));
    const prod = siteData.products.find((p) => p.slug === slug);
    if (prod) {
      contentParts.push(
        `Product: ${prod.nameAr} (${prod.name}) | Category: ${prod.category}`,
        `Verified Dimensions: ${prod.dimensionsMm} | Compressive Strength: ${prod.compressiveStrengthMpa} MPa | Weight: ${prod.weightKg} kg/unit | Units/m²: ${prod.piecesPerSqm} | Stock: ${prod.stockStatus}`,
        `Description (AR): ${prod.descriptionAr}`,
        `Description (EN): ${prod.description}`,
        `Applications (AR): ${prod.applicationsAr}`,
        `Applications (EN): ${prod.applications}`,
        `Technical Specs Notes: ${prod.technicalSpecs || 'Same as verified database fields above.'}`
      );
    }
  } else if (routePath.startsWith('/projects')) {
    contentParts.push(
      `Reference Construction Projects (${siteData.projects.length}):`,
      ...siteData.projects.slice(0, 10).map(
        (pr) =>
          `- ${pr.titleAr || pr.title} (${pr.title}) | Location: ${
            pr.locationAr || pr.location
          } | Client: ${pr.clientName} | Scope: ${pr.areaSqm} m² / ${
            pr.bricksSupplied
          } | Year: ${pr.completionDate}`
      )
    );
  } else if (routePath === '/about') {
    contentParts.push(
      `Official Links, Communications & QR Profile (/about) for Marassi Brick Egypt.`,
      `Address AR: ${siteData.config?.addressAr || ''} | Address EN: ${
        siteData.config?.addressEn || ''
      }`,
      `Footer AR: ${siteData.config?.footerTextAr || ''} | Footer EN: ${
        siteData.config?.footerTextEn || ''
      }`
    );
  } else {
    contentParts.push(
      `Route: ${routePath}. Active Marassi Catalog covers cement bricks, hollow concrete blocks, interlock pavers, and pre-cast curbstones supplied from El Saff to Greater Cairo, Alexandria, and North Coast.`
    );
  }

  // Quality/licenses context (real only)
  if (siteData.licenses.length > 0) {
    contentParts.push(
      `Verified Quality Standards / Licenses in DB ONLY (do NOT invent any others): ${siteData.licenses
        .map((l) => `${l.titleAr || l.title} (${l.certificateNumber || l.issuingAuthority})`)
        .join(' | ')}`
    );
  } else {
    contentParts.push(
      'Verified Quality Standards / Licenses in DB: None explicitly listed in licenses table — DO NOT invent ISO numbers or test lab certificates.'
    );
  }

  const actualContentSummary = contentParts.join('\n').trim();
  const actualWordCountEstimate = actualContentSummary
    .split(/\s+/)
    .filter(Boolean).length;

  const verifiedProductSpecs = siteData.products.map((p) => ({
    slug: p.slug,
    nameAr: p.nameAr,
    nameEn: p.name,
    dimensionsMm: p.dimensionsMm,
    strengthMpa: `${p.compressiveStrengthMpa} MPa`,
    weightKg: p.weightKg,
    piecesPerSqm: p.piecesPerSqm,
  }));

  const linkedKeywords = seoData.keywords
    .filter(
      (k) =>
        k.targetRoute === routePath ||
        (routePath === '/' && !k.targetRoute) ||
        (matchedSetting?.entitySlug && k.targetRoute.includes(matchedSetting.entitySlug))
    )
    .slice(0, 20)
    .map((k) => ({
      keyword: k.keyword,
      language: k.language || 'ar',
      isPrimary: Boolean(k.isPrimary),
      currentRank: k.currentRank && k.currentRank > 0 ? k.currentRank : null,
      clicks: k.clicks ?? 0,
      impressions: k.impressions ?? 0,
      keywordCluster: k.keywordCluster || '',
    }));

  const gscSummary = extractGscForRoute(seoData.snapshots, routePath);

  const competitorGapSummary = {
    competitorsCount: competitorOverview?.competitors.length ?? 0,
    missingKeywords: (competitorOverview?.missingKeywords ?? [])
      .slice(0, 12)
      .map((m) => `${m.keyword} (best competitor pos #${m.bestCompetitorPosition ?? '—'})`),
    sharedKeywords: (competitorOverview?.sharedKeywords ?? [])
      .slice(0, 10)
      .map(
        (s) =>
          `${s.keyword} (Marassi #${s.marassiPosition ?? '—'} vs Comp #${
            s.bestCompetitorPosition ?? '—'
          })`
      ),
  };

  const noindexRoutes = new Set(
    seoData.settings.filter((s) => s.noindex).map((s) => s.routePath)
  );
  const availableInternalRoutes = seoData.entityCatalog
    .filter((e) => !noindexRoutes.has(e.routePath))
    .map((e) => ({
      routePath: e.routePath,
      label: e.label,
    }));

  const rawH2s = onPage
    ? parseJsonArray(onPage.h2HeadingsJson)
    : matchedSetting
      ? parseJsonArray(matchedSetting.h2HeadingsJson)
      : [];
  const currentH2s = rawH2s.map((h) => String(h || '').trim()).filter(Boolean);

  return {
    routePath,
    entityType:
      matchedSetting?.entityType || catalogMatch?.entityType || 'page',
    pageLabel: catalogMatch?.label || routePath,
    currentMetaTitle: onPage?.metaTitle || matchedSetting?.metaTitle || '',
    currentMetaDescription:
      onPage?.metaDescription || matchedSetting?.metaDescription || '',
    currentFocusKeywords:
      onPage?.focusKeywords || matchedSetting?.focusKeywords || '',
    currentSecondaryKeywords:
      onPage?.secondaryKeywords || matchedSetting?.secondaryKeywords || '',
    currentH1: onPage?.h1Heading || matchedSetting?.h1Heading || '',
    currentH2s,
    actualContentSummary,
    actualWordCountEstimate,
    verifiedProductSpecs,
    linkedKeywords,
    gscSummary,
    competitorGapSummary,
    availableInternalRoutes,
  };
}

const MODE_LABELS: Record<GeminiSeoToolMode, string> = {
  page_optimization: 'Full Page SEO Audit & Optimization Plan',
  article_writer: 'Full SEO Article Writer (AR / EN)',
  keyword_suggestions: 'Keyword Suggestions (Egypt Construction & Bricks)',
  keyword_clustering: 'Keyword Clustering & Topic Architecture',
  content_brief: 'Content Brief Generator',
  seo_title: 'SEO Title Generator & A/B Variants',
  meta_description: 'Meta Description Generator & CTA Variants',
  content_optimization: 'On-Page Content Optimization',
  internal_links: 'Internal Link Architecture Suggestions',
  faq_suggestions: 'Engineering & Procurement FAQ Suggestions',
  competitor_gap: 'Competitor Content Gap Analysis',
  arabic_optimization: 'Arabic Content Optimization (Egypt Market)',
  english_optimization: 'English B2B Engineering Content Optimization',
  monthly_calendar: 'Monthly SEO Content Calendar (4 Weeks)',
};

const RECOMMENDATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    strategyRationale: { type: Type.STRING },
    guardrailConfirmations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    issuesFound: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          severity: { type: Type.STRING },
          area: { type: Type.STRING },
          issue: { type: Type.STRING },
          recommendation: { type: Type.STRING },
        },
        required: ['severity', 'area', 'issue', 'recommendation'],
      },
    },
    optimizationPlan: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          step: { type: Type.INTEGER },
          priority: { type: Type.STRING },
          actionTitle: { type: Type.STRING },
          details: { type: Type.STRING },
        },
        required: ['step', 'priority', 'actionTitle', 'details'],
      },
    },
    proposedSeoTitle: { type: Type.STRING },
    titleAlternatives: { type: Type.ARRAY, items: { type: Type.STRING } },
    proposedMetaDescription: { type: Type.STRING },
    descriptionAlternatives: { type: Type.ARRAY, items: { type: Type.STRING } },
    proposedH1: { type: Type.STRING },
    proposedH2s: { type: Type.ARRAY, items: { type: Type.STRING } },
    focusKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
    secondaryKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
    arabicContentSection: { type: Type.STRING },
    englishContentSection: { type: Type.STRING },
    contentBriefSummary: { type: Type.STRING },
    keywordSuggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          keyword: { type: Type.STRING },
          language: { type: Type.STRING },
          intent: { type: Type.STRING },
          clusterName: { type: Type.STRING },
          recommendedRoute: { type: Type.STRING },
          rationale: { type: Type.STRING },
          volumeNote: { type: Type.STRING },
        },
        required: [
          'keyword',
          'language',
          'intent',
          'clusterName',
          'recommendedRoute',
          'rationale',
          'volumeNote',
        ],
      },
    },
    keywordClusters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          clusterName: { type: Type.STRING },
          pillarTopic: { type: Type.STRING },
          targetRoute: { type: Type.STRING },
          primaryKeyword: { type: Type.STRING },
          supportingKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
          searchIntent: { type: Type.STRING },
        },
        required: [
          'clusterName',
          'pillarTopic',
          'targetRoute',
          'primaryKeyword',
          'supportingKeywords',
          'searchIntent',
        ],
      },
    },
    internalLinks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sourceRoute: { type: Type.STRING },
          targetRoute: { type: Type.STRING },
          anchorText: { type: Type.STRING },
          placementSection: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: [
          'sourceRoute',
          'targetRoute',
          'anchorText',
          'placementSection',
          'reason',
        ],
      },
    },
    faqs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
          language: { type: Type.STRING },
        },
        required: ['question', 'answer', 'language'],
      },
    },
    competitorGapInsights: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topicOrKeyword: { type: Type.STRING },
          opportunity: { type: Type.STRING },
          recommendedAction: { type: Type.STRING },
        },
        required: ['topicOrKeyword', 'opportunity', 'recommendedAction'],
      },
    },
    articleDraft: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        title: { type: Type.STRING },
        metaTitle: { type: Type.STRING },
        metaDescription: { type: Type.STRING },
        searchIntent: { type: Type.STRING },
        primaryKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
        secondaryKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
        h1: { type: Type.STRING },
        headingsOutline: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              level: { type: Type.STRING },
              heading: { type: Type.STRING },
              keyPoints: { type: Type.STRING },
            },
            required: ['level', 'heading', 'keyPoints'],
          },
        },
        articleBody: { type: Type.STRING },
        internalLinks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              sourceRoute: { type: Type.STRING },
              targetRoute: { type: Type.STRING },
              anchorText: { type: Type.STRING },
              placementSection: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
            required: [
              'sourceRoute',
              'targetRoute',
              'anchorText',
              'placementSection',
              'reason',
            ],
          },
        },
        faqs: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              answer: { type: Type.STRING },
              language: { type: Type.STRING },
            },
            required: ['question', 'answer', 'language'],
          },
        },
      },
    },
    monthlyCalendar: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          week: { type: Type.INTEGER },
          publishWindow: { type: Type.STRING },
          title: { type: Type.STRING },
          language: { type: Type.STRING },
          contentType: { type: Type.STRING },
          targetRoute: { type: Type.STRING },
          primaryKeyword: { type: Type.STRING },
          secondaryKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
          searchIntent: { type: Type.STRING },
          goal: { type: Type.STRING },
        },
        required: [
          'week',
          'publishWindow',
          'title',
          'language',
          'contentType',
          'targetRoute',
          'primaryKeyword',
          'secondaryKeywords',
          'searchIntent',
          'goal',
        ],
      },
    },
    proposedSchemaJsonLd: { type: Type.STRING },
  },
  required: [
    'summary',
    'strategyRationale',
    'guardrailConfirmations',
    'issuesFound',
    'optimizationPlan',
    'proposedSeoTitle',
    'titleAlternatives',
    'proposedMetaDescription',
    'descriptionAlternatives',
    'proposedH1',
    'proposedH2s',
    'focusKeywords',
    'secondaryKeywords',
    'arabicContentSection',
    'englishContentSection',
    'contentBriefSummary',
    'keywordSuggestions',
    'keywordClusters',
    'internalLinks',
    'faqs',
    'competitorGapInsights',
    'monthlyCalendar',
    'proposedSchemaJsonLd',
  ],
};

function sanitizeInternalLinks(
  links: unknown,
  allowedRoutes: Set<string>,
  fallbackSource: string
) {
  if (!Array.isArray(links)) return [];
  return links
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      let target = String(obj.targetRoute || '/').trim();
      if (!target.startsWith('/')) target = `/${target}`;
      if (!allowedRoutes.has(target) && !target.startsWith('/products/')) {
        target = '/';
      }
      const source = String(obj.sourceRoute || fallbackSource).trim() || fallbackSource;
      const anchorText = String(obj.anchorText || '').trim();
      if (!anchorText) return null;
      return {
        sourceRoute: source,
        targetRoute: target,
        anchorText,
        placementSection: String(obj.placementSection || 'Body Section').trim(),
        reason: String(obj.reason || '').trim(),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
}

export async function generateGeminiSeoRecommendation(params: {
  mode: GeminiSeoToolMode;
  routePath?: string;
  language?: 'ar' | 'en' | 'bilingual';
  topicOrKeyword?: string;
  focusNotes?: string;
  draftContentToOptimize?: string;
}): Promise<{
  context: GeminiPageContextSummary;
  recommendation: GeminiSeoRecommendationPayload;
}> {
  const ai = createGeminiClient();
  const mode = params.mode || 'page_optimization';
  const language = params.language || 'bilingual';
  const context = await buildGeminiPageContext(params.routePath);

  const systemInstruction = `You are the dedicated Enterprise SEO Strategist & Technical Copywriter for **Marassi Brick Egypt (شركة مراسي للطوب الإسمنتي الآلي)** — a manufacturer and direct factory supplier of automated cement bricks, hollow concrete blocks, interlock pavers, and pre-cast curbstones in Egypt (El Saff Industrial Zone, serving Greater Cairo, Giza, 6th of October, New Capital, Alexandria, New Alamein, and the North Coast).

MANDATORY QUALITY & TRUTHFULNESS GUARDRAILS (VIOLATION IS STRICTLY FORBIDDEN):
1. NEVER invent certifications, ISO numbers, HBRC certificates, or factory quality awards unless explicitly listed in the Verified Quality Standards context.
2. NEVER invent lab test results, water absorption numbers, fire ratings, or compressive strengths. Quote ONLY exact verified figures from VERIFIED PRODUCT SPECS (dimensionsMm, strengthMpa, weightKg, piecesPerSqm).
3. NEVER invent technical specifications or unverified EGP unit prices.
4. NEVER fabricate search volume numbers, CPC, or keyword difficulty scores. In keywordSuggestions[].volumeNote, state either the real synced GSC impressions/clicks from context OR "Unverified volume (GSC/provider data not connected)".
5. NEVER duplicate existing published meta titles, meta descriptions, or copy verbatim. Improve them with fresh, engineering-grade differentiation.
6. NEVER stuff keywords. Use natural, authoritative Egyptian Arabic construction vocabulary (مقاسات، إجهاد كسر، توريد من المصنع، طوب مصمت، طوب مفرغ، انترلوك، بردورة) and clean B2B English civil-engineering copy.
7. NEVER write generic fluff or thin automated copy. Every paragraph must serve real Egyptian contractors, structural engineers, procurement managers, or project owners.
8. For internalLinks, ONLY reference real existing site routes from AVAILABLE INTERNAL ROUTES.
9. Never propose auto-publishing; all outputs are structured for human editorial review and approval.

TASK MODE: ${MODE_LABELS[mode]} (${mode})
ACTIVE OUTPUT LANGUAGE PREFERENCE: ${
    language === 'ar'
      ? 'Arabic primary (العربية المصرية/الفصحى الهندسية)'
      : language === 'en'
        ? 'English B2B primary'
        : 'Bilingual (High-clarity Arabic + B2B English technical accuracy)'
  }`;

  const gscBlock = context.gscSummary.available
    ? `SYNCED GOOGLE SEARCH CONSOLE DATA (${context.gscSummary.siteUrl} | ${context.gscSummary.dateWindow}):
- Page/Site Clicks: ${context.gscSummary.pageClicks ?? 0} | Impressions: ${context.gscSummary.pageImpressions ?? 0} | CTR: ${context.gscSummary.pageCtr ?? 0}% | Avg Position: ${context.gscSummary.pagePosition ?? '—'}
- Top Queries: ${context.gscSummary.topMatchingQueries
        .map(
          (q) =>
            `"${q.query}" (clicks:${q.clicks}, impr:${q.impressions}, ctr:${q.ctr}%, pos:${q.position})`
        )
        .join(' | ')}`
    : 'SYNCED GOOGLE SEARCH CONSOLE DATA: Not synced yet — rely on site content, tracked keywords, and competitor gaps without inventing GSC numbers or search volumes.';

  const competitorBlock =
    context.competitorGapSummary.competitorsCount > 0
      ? `COMPETITOR GAP DATA (${context.competitorGapSummary.competitorsCount} competitors tracked):
- Missing Keywords (Competitors rank, Marassi absent): ${context.competitorGapSummary.missingKeywords.join(' ; ') || 'None recorded'}
- Shared Keywords: ${context.competitorGapSummary.sharedKeywords.join(' ; ') || 'None recorded'}`
      : 'COMPETITOR GAP DATA: No competitors tracked yet — provide organic Egyptian market positioning gaps without inventing competitor domains or stats.';

  const modeDirectives: Record<GeminiSeoToolMode, string> = {
    page_optimization:
      'Perform a comprehensive Page SEO Audit for the selected route: list concrete issuesFound based on current SEO settings, page content, keywords, and GSC metrics; build a numbered optimizationPlan; propose a fresh SEO Title (45-62 chars), Meta Description (125-160 chars), H1, H2s, focusKeywords, secondaryKeywords, improved Arabic & English copy sections, internalLinks, FAQs, and valid Schema.org JSON-LD.',
    article_writer:
      'Write a full, publication-ready SEO Article in articleDraft! Include a compelling Article Title, Search Intent classification, Primary & Secondary Keywords, full H1/H2/H3 outline with keyPoints, rich multi-section articleBody in the requested language (deep technical/engineering value for Egypt projects without inventing specs/certs), internalLinks to real Marassi routes, Meta Title, Meta Description, FAQs, and Article Schema.org JSON-LD.',
    keyword_suggestions:
      'Generate 10-15 high-intent keywordSuggestions tailored to Marassi Brick Egypt across Arabic and English, grouped with search intent and target routes. NEVER invent numeric search volumes.',
    keyword_clustering:
      'Organize Marassi target terms and new opportunities into 4-6 semantic keywordClusters mapped cleanly to real routes or proposed content pillars to avoid keyword cannibalization.',
    content_brief:
      'Produce an actionable editorial Content Brief in contentBriefSummary plus structured H1, H2s, focus/secondary keywords, internalLinks, and FAQs for the selected topic or route.',
    seo_title:
      'Generate an optimal proposedSeoTitle (45-62 chars) plus 5 diverse titleAlternatives tailored to Egyptian buyers & contractors, diagnosing issues with the current title.',
    meta_description:
      'Generate an optimal proposedMetaDescription (125-160 chars) plus 5 diverse descriptionAlternatives with clear B2B engineering & factory supply CTAs (no fake prices).',
    content_optimization:
      'Diagnose current page content gaps in issuesFound and provide upgraded, high-value Arabic and English copy in arabicContentSection and englishContentSection plus improved H1/H2s.',
    internal_links:
      'Recommend 5-8 strategic internalLinks strictly between AVAILABLE INTERNAL ROUTES with natural descriptive anchorText and exact placementSection.',
    faq_suggestions:
      'Create 6-8 practical technical & procurement faqs in Arabic and/or English answering real Egyptian contractor/consultant questions using ONLY verified specs, plus matching FAQPage Schema JSON-LD.',
    competitor_gap:
      'Analyze the competitor gap context and Egyptian building-materials landscape in competitorGapInsights and optimizationPlan without inventing competitor brands or traffic numbers.',
    arabic_optimization:
      'Specialize in Arabic Content Optimization (العربية): craft natural Egyptian construction & masonry copy in arabicContentSection, Arabic SEO Title, Arabic Meta Description, Arabic H1/H2s, and Arabic FAQs.',
    english_optimization:
      'Specialize in English Content Optimization: craft authoritative B2B civil-engineering & procurement copy in englishContentSection, English SEO Title, English Meta Description, English H1/H2s, and English FAQs.',
    monthly_calendar:
      'Build an actionable 4-week Monthly Content Calendar (8-12 entries) in monthlyCalendar spanning articles, product page upgrades, FAQ expansions, and technical guides targeting Cairo, North Coast, and Egypt mega-projects.',
  };

  const userPrompt = `MODE DIRECTIVE: ${modeDirectives[mode]}

SELECTED TARGET ROUTE: ${context.routePath} (${context.pageLabel}, type: ${context.entityType})
${params.topicOrKeyword ? `TOPIC / TARGET KEYWORD: ${params.topicOrKeyword}` : ''}
${params.focusNotes ? `ADMIN NOTES / GOALS: ${params.focusNotes}` : ''}
${
  params.draftContentToOptimize
    ? `EXISTING DRAFT COPY PROVIDED FOR OPTIMIZATION:\n${params.draftContentToOptimize.slice(0, 4000)}`
    : ''
}

CURRENT PUBLISHED / DRAFT SEO SETTINGS ON "${context.routePath}":
- Meta Title: ${context.currentMetaTitle || '(missing)'}
- Meta Description: ${context.currentMetaDescription || '(missing)'}
- Focus Keywords: ${context.currentFocusKeywords || '(none)'}
- Secondary Keywords: ${context.currentSecondaryKeywords || '(none)'}
- H1: ${context.currentH1 || '(none)'}
- H2s: ${context.currentH2s.join(' | ') || '(none)'}

ACTUAL PAGE CONTENT & VERIFIED FACTS:
${context.actualContentSummary}

VERIFIED PRODUCT SPECS IN DB (QUOTE ONLY THESE EXACT NUMBERS):
${context.verifiedProductSpecs
  .map(
    (p) =>
      `- /products/${p.slug}: ${p.nameAr} (${p.nameEn}) | ${p.dimensionsMm} | ${p.strengthMpa} | ${p.weightKg} kg | ${p.piecesPerSqm}/m²`
  )
  .join('\n')}

LINKED KEYWORDS IN SEO MANAGER:
${
  context.linkedKeywords.length > 0
    ? context.linkedKeywords
        .map(
          (k) =>
            `- "${k.keyword}" [${k.language}] (${k.isPrimary ? 'Primary' : 'Secondary'}, cluster:${
              k.keywordCluster || '—'
            }, rank:${k.currentRank ?? '—'}, clicks:${k.clicks}, impr:${k.impressions})`
        )
        .join('\n')
    : 'None linked to this route yet.'
}

${gscBlock}

${competitorBlock}

AVAILABLE INTERNAL ROUTES (ONLY USE THESE ROUTES FOR internalLinks):
${context.availableInternalRoutes.map((r) => `- ${r.routePath} (${r.label})`).join('\n')}

Return well-structured JSON matching the schema. Fill arrays relevant to the requested mode richly; unused arrays may be empty arrays [] and articleDraft should be null unless mode is article_writer or content_brief.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: RECOMMENDATION_SCHEMA,
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new GeminiSeoAssistantError(
        'Gemini returned an empty response.',
        502,
        'EMPTY_MODEL_RESPONSE'
      );
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const allowedRoutes = new Set(
      context.availableInternalRoutes.map((r) => r.routePath)
    );
    allowedRoutes.add('/');
    allowedRoutes.add('/about');

    let formattedSchema = String(parsed.proposedSchemaJsonLd || '').trim();
    if (formattedSchema) {
      try {
        formattedSchema = JSON.stringify(JSON.parse(formattedSchema), null, 2);
      } catch {
        // leave plain string if model returned partial text, UI remains editable
      }
    }

    const rawArticle =
      parsed.articleDraft && typeof parsed.articleDraft === 'object'
        ? (parsed.articleDraft as Record<string, unknown>)
        : null;

    const recommendation: GeminiSeoRecommendationPayload = {
      summary: String(parsed.summary || '').trim(),
      strategyRationale: String(parsed.strategyRationale || '').trim(),
      guardrailConfirmations: Array.isArray(parsed.guardrailConfirmations)
        ? parsed.guardrailConfirmations.map((g) => String(g))
        : [],
      issuesFound: Array.isArray(parsed.issuesFound)
        ? parsed.issuesFound.map((i: Record<string, unknown>) => ({
            severity: (['critical', 'high', 'medium', 'low'].includes(
              String(i.severity)
            )
              ? String(i.severity)
              : 'medium') as 'critical' | 'high' | 'medium' | 'low',
            area: String(i.area || 'SEO').trim(),
            issue: String(i.issue || '').trim(),
            recommendation: String(i.recommendation || '').trim(),
          }))
        : [],
      optimizationPlan: Array.isArray(parsed.optimizationPlan)
        ? parsed.optimizationPlan.map((step: Record<string, unknown>, idx) => ({
            step: Number(step.step) || idx + 1,
            priority: (['high', 'medium', 'low'].includes(String(step.priority))
              ? String(step.priority)
              : 'medium') as 'high' | 'medium' | 'low',
            actionTitle: String(step.actionTitle || '').trim(),
            details: String(step.details || '').trim(),
          }))
        : [],
      proposedSeoTitle: String(parsed.proposedSeoTitle || '').trim(),
      titleAlternatives: Array.isArray(parsed.titleAlternatives)
        ? parsed.titleAlternatives.map((t) => String(t).trim()).filter(Boolean)
        : [],
      proposedMetaDescription: String(parsed.proposedMetaDescription || '').trim(),
      descriptionAlternatives: Array.isArray(parsed.descriptionAlternatives)
        ? parsed.descriptionAlternatives.map((d) => String(d).trim()).filter(Boolean)
        : [],
      proposedH1: String(parsed.proposedH1 || '').trim(),
      proposedH2s: Array.isArray(parsed.proposedH2s)
        ? parsed.proposedH2s.map((h) => String(h).trim()).filter(Boolean)
        : [],
      focusKeywords: Array.isArray(parsed.focusKeywords)
        ? parsed.focusKeywords.map((k) => String(k).trim()).filter(Boolean)
        : [],
      secondaryKeywords: Array.isArray(parsed.secondaryKeywords)
        ? parsed.secondaryKeywords.map((k) => String(k).trim()).filter(Boolean)
        : [],
      arabicContentSection: String(parsed.arabicContentSection || '').trim(),
      englishContentSection: String(parsed.englishContentSection || '').trim(),
      contentBriefSummary: String(parsed.contentBriefSummary || '').trim(),
      keywordSuggestions: Array.isArray(parsed.keywordSuggestions)
        ? parsed.keywordSuggestions.map((k: Record<string, unknown>) => ({
            keyword: String(k.keyword || '').trim(),
            language: String(k.language) === 'en' ? 'en' : 'ar',
            intent: (['informational', 'commercial', 'transactional', 'navigational'].includes(
              String(k.intent)
            )
              ? String(k.intent)
              : 'commercial') as
              | 'informational'
              | 'commercial'
              | 'transactional'
              | 'navigational',
            clusterName: String(k.clusterName || '').trim(),
            recommendedRoute: String(k.recommendedRoute || context.routePath).trim(),
            rationale: String(k.rationale || '').trim(),
            volumeNote:
              String(k.volumeNote || '').trim() ||
              'Unverified volume (GSC/provider data not connected)',
          }))
        : [],
      keywordClusters: Array.isArray(parsed.keywordClusters)
        ? parsed.keywordClusters.map((c: Record<string, unknown>) => ({
            clusterName: String(c.clusterName || '').trim(),
            pillarTopic: String(c.pillarTopic || '').trim(),
            targetRoute: String(c.targetRoute || '/').trim(),
            primaryKeyword: String(c.primaryKeyword || '').trim(),
            supportingKeywords: Array.isArray(c.supportingKeywords)
              ? c.supportingKeywords.map((s) => String(s).trim()).filter(Boolean)
              : [],
            searchIntent: String(c.searchIntent || 'Commercial').trim(),
          }))
        : [],
      internalLinks: sanitizeInternalLinks(
        parsed.internalLinks,
        allowedRoutes,
        context.routePath
      ),
      faqs: Array.isArray(parsed.faqs)
        ? parsed.faqs.map((f: Record<string, unknown>) => ({
            question: String(f.question || '').trim(),
            answer: String(f.answer || '').trim(),
            language: String(f.language) === 'en' ? 'en' : 'ar',
          }))
        : [],
      competitorGapInsights: Array.isArray(parsed.competitorGapInsights)
        ? parsed.competitorGapInsights.map((g: Record<string, unknown>) => ({
            topicOrKeyword: String(g.topicOrKeyword || '').trim(),
            opportunity: String(g.opportunity || '').trim(),
            recommendedAction: String(g.recommendedAction || '').trim(),
          }))
        : [],
      articleDraft: rawArticle
        ? {
            title: String(rawArticle.title || '').trim(),
            metaTitle: String(rawArticle.metaTitle || '').trim(),
            metaDescription: String(rawArticle.metaDescription || '').trim(),
            searchIntent: String(rawArticle.searchIntent || 'Informational').trim(),
            primaryKeywords: Array.isArray(rawArticle.primaryKeywords)
              ? rawArticle.primaryKeywords.map((k) => String(k).trim()).filter(Boolean)
              : [],
            secondaryKeywords: Array.isArray(rawArticle.secondaryKeywords)
              ? rawArticle.secondaryKeywords.map((k) => String(k).trim()).filter(Boolean)
              : [],
            h1: String(rawArticle.h1 || '').trim(),
            headingsOutline: Array.isArray(rawArticle.headingsOutline)
              ? rawArticle.headingsOutline.map((o: Record<string, unknown>) => ({
                  level: String(o.level) === 'H3' ? 'H3' : 'H2',
                  heading: String(o.heading || '').trim(),
                  keyPoints: String(o.keyPoints || '').trim(),
                }))
              : [],
            articleBody: String(rawArticle.articleBody || '').trim(),
            internalLinks: sanitizeInternalLinks(
              rawArticle.internalLinks,
              allowedRoutes,
              context.routePath
            ),
            faqs: Array.isArray(rawArticle.faqs)
              ? rawArticle.faqs.map((f: Record<string, unknown>) => ({
                  question: String(f.question || '').trim(),
                  answer: String(f.answer || '').trim(),
                  language: String(f.language) === 'en' ? 'en' : 'ar',
                }))
              : [],
          }
        : null,
      monthlyCalendar: Array.isArray(parsed.monthlyCalendar)
        ? parsed.monthlyCalendar.map((c: Record<string, unknown>, idx) => ({
            week: Number(c.week) || Math.floor(idx / 3) + 1,
            publishWindow: String(c.publishWindow || `Week ${Math.floor(idx / 3) + 1}`).trim(),
            title: String(c.title || '').trim(),
            language:
              String(c.language) === 'en'
                ? 'en'
                : String(c.language) === 'ar'
                  ? 'ar'
                  : 'bilingual',
            contentType: (['Article', 'Product Page Update', 'Landing Page', 'FAQ Expansion', 'Technical Guide'].includes(
              String(c.contentType)
            )
              ? String(c.contentType)
              : 'Article') as
              | 'Article'
              | 'Product Page Update'
              | 'Landing Page'
              | 'FAQ Expansion'
              | 'Technical Guide',
            targetRoute: String(c.targetRoute || '/').trim(),
            primaryKeyword: String(c.primaryKeyword || '').trim(),
            secondaryKeywords: Array.isArray(c.secondaryKeywords)
              ? c.secondaryKeywords.map((s) => String(s).trim()).filter(Boolean)
              : [],
            searchIntent: String(c.searchIntent || 'Commercial').trim(),
            goal: String(c.goal || '').trim(),
          }))
        : [],
      proposedSchemaJsonLd: formattedSchema,
    };

    return { context, recommendation };
  } catch (err) {
    if (err instanceof GeminiSeoAssistantError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    const statusRaw =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : 500;
    const statusCode =
      Number.isFinite(statusRaw) && statusRaw >= 400 && statusRaw < 600
        ? statusRaw
        : 502;
    throw new GeminiSeoAssistantError(
      msg || 'Failed to generate SEO recommendations via Gemini API.',
      statusCode,
      'UPSTREAM_GEMINI_ERROR'
    );
  }
}
