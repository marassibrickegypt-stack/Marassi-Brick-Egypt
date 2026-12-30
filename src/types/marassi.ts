export type Language = 'ar' | 'en';
export type PublicTheme = 'dark' | 'light';

export type SectionId =
  | 'hero'
  | 'about'
  | 'catalog'
  | 'calculator'
  | 'projects'
  | 'quality'
  | 'contacts';

export interface LocalizedText {
  ar: string;
  en: string;
}

export type ProductCategory = 'brick' | 'block' | 'interlock' | 'curbstone';

export type AdminRole =
  | 'Super Admin'
  | 'Administrator'
  | 'Sales Manager'
  | 'Sales Employee';

export type QuoteStatus =
  | 'New'
  | 'Contacted'
  | 'Quotation Sent'
  | 'Negotiation'
  | 'Won'
  | 'Lost';

export interface ProductItem {
  id: string;
  dbId?: number;
  category: ProductCategory;
  rawCategory?: string;
  catalogNumber?: string;
  name: LocalizedText;
  shortName: LocalizedText;
  dimensionsCm: string;
  priceLabel: LocalizedText;
  unitPriceEgp: number;
  pricePerThousand?: number;
  priceUnit: 'per_1000' | 'per_sqm' | 'per_piece';
  unitsPerSqm: number;
  unitsPerPallet: number;
  weightKg: number;
  strengthMpa: number;
  image: string;
  description: LocalizedText;
  applications: LocalizedText;
  technicalSpecs?: string;
  seoTitle?: string;
  seoDescription?: string;
  stockStatus?: string;
  isFeatured?: boolean;
  isPublished?: boolean;
}

export interface ProjectItem {
  id: string;
  dbId?: number;
  title: LocalizedText;
  clientName?: string;
  location: LocalizedText;
  year: string;
  areaSqm?: number;
  metricValue: string;
  metricUnit: LocalizedText;
  productUsed: LocalizedText;
  summary: LocalizedText;
  image: string;
  galleryImages?: string[];
  isPublished?: boolean;
}

export interface QualityStandard {
  id: string;
  dbId?: number;
  code: string;
  title: LocalizedText;
  metric: string;
  description: LocalizedText;
  issuingAuthority?: string;
  issueDate?: string;
  expiryDate?: string;
}

export interface QuoteDraft {
  productId: string;
  dbProductId?: number;
  productName: string;
  areaSqm: number;
  wastagePercent: number;
  totalUnits: number;
  totalPallets: number;
  totalTons: number;
  estimatedEgp: number;
}

export interface DbSiteSection {
  id: number;
  slideNumber: string;
  slug: string;
  eyebrowText: string;
  eyebrowTextAr: string;
  headline: string;
  headlineAr: string;
  subheadline: string;
  subheadlineAr: string;
  accentNote: string;
  accentNoteAr: string;
  ctaText: string;
  ctaTextAr: string;
  ctaTarget: string;
  mediaUrl: string;
  isActive: boolean;
  updatedAt: string;
}

export interface DbProduct {
  id: number;
  slug: string;
  name: string;
  nameAr: string;
  category: string;
  dimensionsMm: string;
  compressiveStrengthMpa: number;
  weightKg: number;
  piecesPerSqm: number;
  pricePerUnit: number;
  pricePerThousand: number;
  unitType: string;
  cadSvgConfig: string;
  imageUrl: string;
  description: string;
  descriptionAr: string;
  applications: string;
  applicationsAr: string;
  technicalSpecs: string;
  seoTitle: string;
  seoDescription: string;
  stockStatus: string;
  sortOrder: number;
  isFeatured: boolean;
  isPublished: boolean;
  updatedAt: string;
}

export interface DbProject {
  id: number;
  title: string;
  titleAr: string;
  clientName: string;
  location: string;
  locationAr: string;
  areaSqm: number;
  bricksSupplied: string;
  completionDate: string;
  coverImageUrl: string;
  galleryImages: string;
  description: string;
  descriptionAr: string;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface DbLicense {
  id: number;
  title: string;
  titleAr: string;
  issuingAuthority: string;
  certificateNumber: string;
  issueDate: string;
  expiryDate: string;
  documentUrl: string;
  metricBadge: string;
  description: string;
  descriptionAr: string;
  createdAt: string;
}

export interface DbCustomer {
  id: number;
  name: string;
  companyName: string;
  phone: string;
  email: string;
  location: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  quoteCount?: number;
  lastQuoteAt?: string | null;
}

export interface DbLeadQuote {
  id: number;
  customerId: number | null;
  customerName: string;
  companyName: string;
  phoneOrEmail: string;
  email: string;
  projectLocation: string;
  projectType: string;
  selectedProductId: number | null;
  productName?: string;
  calculatedAreaSqm: number;
  estimatedQuantity: number;
  estimatedTotalPrice: number;
  status: string;
  assignedToUid: string;
  assignedToName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SeoInternalLink {
  anchor: string;
  url: string;
}

export interface SeoBreadcrumbItem {
  name: string;
  url: string;
}

export interface SeoHreflangItem {
  lang: string;
  url: string;
}

export interface SeoOnPagePayload {
  metaTitle: string;
  metaDescription: string;
  focusKeywords: string;
  secondaryKeywords: string;
  entityType: 'page' | 'product' | 'project' | 'article';
  entitySlug: string;
  canonicalUrl: string;
  noindex: boolean;
  ogTitle: string;
  ogDescription: string;
  ogType: string;
  ogImageUrl: string;
  twitterCard: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImageUrl: string;
  schemaJsonLd: string;
  imageAltText: string;
  h1Heading: string;
  h2HeadingsJson: string;
  internalLinksJson: string;
  breadcrumbsJson: string;
  hreflangJson: string;
  ga4MeasurementId?: string;
  gscPropertyUrl?: string;
  robotsTxt?: string;
}

export interface SeoRevisionEntry {
  version: number;
  savedAt: string;
  savedBy: string;
  action: 'publish' | 'rollback';
  snapshot: SeoOnPagePayload;
}

export interface DbSeoSetting {
  id: number;
  routePath: string;
  entityType?: 'page' | 'product' | 'project' | 'article' | string;
  entitySlug?: string;
  metaTitle: string;
  metaDescription: string;
  focusKeywords: string;
  secondaryKeywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogType?: string;
  ogImageUrl: string;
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
  canonicalUrl: string;
  schemaJsonLd: string;
  robotsTxt: string;
  ga4MeasurementId: string;
  gscPropertyUrl: string;
  noindex: boolean;
  status?: 'published' | 'draft' | string;
  draftPayloadJson?: string | null;
  previousPublishedJson?: string | null;
  revisionHistoryJson?: string;
  publishedAt?: string | Date | null;
  publishedBy?: string;
  updatedAt: string | Date;
}

export interface KeywordPositionHistoryPoint {
  date: string;
  position: number;
  clicks?: number;
  impressions?: number;
  source: string;
}

export interface DbSeoKeyword {
  id: number;
  keyword: string;
  language?: 'ar' | 'en' | string;
  country?: string;
  city?: string;
  searchIntent: string;
  keywordCluster?: string;
  isPrimary?: boolean;
  secondaryKeywords?: string;
  targetRoute: string;
  monthlyVolume: number;
  keywordDifficulty?: number | null;
  currentRank: number;
  previousRank?: number;
  clicks?: number;
  impressions?: number;
  ctr?: number;
  dataSource?: string;
  positionHistoryJson?: string;
  lastSyncedAt?: string | Date | null;
  updatedAt?: string | Date;
  createdAt: string | Date;
}

export interface SeoOnPageAlert {
  id: string;
  seoId?: number;
  routePath: string;
  type:
    | 'Missing Title'
    | 'Missing Description'
    | 'Duplicate Title'
    | 'Duplicate Description'
    | 'Missing H1'
    | 'Invalid Canonical'
    | 'Missing Alt Text'
    | 'Missing Schema';
  severity: 'error' | 'warning';
  message: string;
}

export interface KeywordCannibalizationIssue {
  id: string;
  keyword: string;
  normalizedKey: string;
  severity: 'high' | 'medium';
  routes: Array<{
    routePath: string;
    source: 'keyword' | 'focus';
    isPrimary?: boolean;
    keywordText: string;
  }>;
  recommendation: string;
}

export interface SeoEntityCatalogItem {
  routePath: string;
  entityType: 'page' | 'product' | 'project' | 'article';
  entitySlug: string;
  label: string;
  hasSeoRecord: boolean;
  seoId?: number;
}

export interface DbSeoRedirect {
  id: number;
  sourcePath: string;
  targetUrl: string;
  statusCode: number;
  hitsCount: number;
  lastHitAt: string | null;
  isActive: boolean;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbSeoAuditRun {
  id: number;
  triggeredBy: string;
  overallScore: number;
  passedCount: number;
  warningCount: number;
  failedCount: number;
  resultsJson: string;
  aiSummary: string;
  createdAt: string;
}

export interface DbSeoSyncSnapshot {
  id: number;
  source: 'gsc' | 'ga4' | string;
  propertyIdentifier: string;
  dateRange: string;
  metricsJson: string;
  syncedBy: string;
  syncedAt: string;
}

export interface DbSiteConfig {
  id: number;
  key: string;
  phoneDisplay: string;
  whatsappNumber: string;
  email: string;
  addressEn: string;
  addressAr: string;
  yearsExperience: string;
  projectsCount: string;
  clientsCount: string;
  dailyCapacity: string;
  whyChooseUsEn: string;
  whyChooseUsAr: string;
  socialLinksJson: string;
  footerTextEn: string;
  footerTextAr: string;
  logoUrl: string;
  defaultLanguage: string;
  defaultSeoTitle: string;
  defaultSeoDescription: string;
  updatedAt: string;
}

export interface DbMediaAsset {
  id: number;
  filename: string;
  folder: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedBy: string;
  createdAt: string;
  usedIn?: string[];
}

export interface DbActivityLog {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityLabel: string;
  createdAt: string;
}

export type DeliveryPricingMode = 'per_trip' | 'per_1000' | 'per_sqm' | 'per_ton';

export interface DbDeliveryRate {
  id: number;
  zoneNameAr: string;
  zoneNameEn: string;
  governorateAr: string;
  governorateEn: string;
  vehicleTypeAr: string;
  vehicleTypeEn: string;
  pricingMode: DeliveryPricingMode | string;
  rateEgp: number;
  unloadingFeeEgp: number;
  maxUnitsPerTrip: number;
  maxTonsPerTrip: number;
  estimatedTimeAr: string;
  estimatedTimeEn: string;
  notes: string;
  sortOrder: number;
  isActive: boolean;
  updatedAt: string;
}

export interface AdminPricingPayload {
  products: DbProduct[];
  deliveryRates: DbDeliveryRate[];
}

export interface PublicSiteDataPayload {
  sections: DbSiteSection[];
  products: DbProduct[];
  projects: DbProject[];
  licenses: DbLicense[];
  seo: DbSeoSetting[];
  config: DbSiteConfig | null;
}

export interface DashboardOverviewPayload {
  kpis: {
    totalQuotes: number;
    newPendingQuotes: number;
    activeProducts: number;
    publishedProjects: number;
  };
  recentQuotes: DbLeadQuote[];
  recentActivity: DbActivityLog[];
}

export interface AnalyticsSummary {
  range: string;
  ga4Connected: boolean;
  ga4MeasurementId: string;
  liveActiveVisitors: number;
  totalSessions: number;
  pageViews: number;
  formSubmissions: number;
  totalEvents: number;
  avgDurationSeconds: number;
  engagementRate: number;
  conversionRate: number;
  leadsCount: number;
  sources: {
    all: number;
    seo: number;
    social: number;
    referral: number;
    direct: number;
    ads: number;
  };
  dailySeries: Array<{
    date: string;
    label: string;
    visits: number;
    submissions: number;
  }>;
  topViewedProducts: Array<{
    productId: number;
    name: string;
    views: number;
  }>;
  slideFunnel: Array<{
    slideIndex: number;
    label: string;
    sessions: number;
    retentionPct: number;
    avgDwellSec: number;
  }>;
  devices: Array<{ name: string; value: number }>;
  cities: Array<{ name: string; value: number }>;
  referrers: Array<{ name: string; value: number }>;
  recentEvents: Array<{
    id: number;
    sessionId: string;
    eventType: string;
    slideIndex: number;
    deviceType: string;
    browser: string;
    city: string;
    durationMs: number;
    createdAt: string;
  }>;
}

export interface SeoAuditCheck {
  id: string;
  label: string;
  passed: boolean;
  status?: 'pass' | 'warn' | 'fail';
  category?: 'Metadata' | 'Structured Data' | 'Crawlability' | 'Products' | 'Telemetry';
  routePath?: string;
  detail: string;
  weight: number;
}

export interface SeoAuditResult {
  score: number;
  checks: SeoAuditCheck[];
  passedCount?: number;
  warningCount?: number;
  failedCount?: number;
  ranAt?: string;
  triggeredBy?: string;
}

export interface SeoAiDraftPayload {
  routePath: string;
  metaTitle: string;
  metaDescription: string;
  focusKeywords: string;
  schemaJsonLd: string;
  rationale: string;
}

export type CrawlIssueSeverity = 'critical' | 'high' | 'medium' | 'low';
export type CrawlIssueFixStatus = 'open' | 'fixed' | 'ignored';
export type CrawlRunStatus = 'running' | 'paused' | 'completed' | 'cancelled' | 'failed';

export interface PageCwvTelemetry {
  ttfbMs: number;
  loadTimeMs: number;
  htmlSizeKb: number;
  renderBlockingScripts: number;
  renderBlockingStylesheets: number;
  heroPreloadPresent: boolean;
  imagesMissingDimensions: number;
  compressionEncoding: string;
  cacheControl: string;
  psiSource?: string;
  psiPerformanceScore?: number | null;
  psiLcpMs?: number | null;
  psiCls?: number | null;
  psiInpMs?: number | null;
  psiFcpMs?: number | null;
}

export interface DbSeoCrawlRun {
  id: number;
  triggeredBy: string;
  baseUrl: string;
  status: CrawlRunStatus | string;
  maxPages: number;
  crawlDelayMs: number;
  checkExternalLinks: boolean;
  pagesCrawled: number;
  pagesDiscovered: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  robotsRespected: boolean;
  sitemapUrlsCount: number;
  avgTtfbMs: number;
  avgLoadMs: number;
  notes: string;
  startedAt: string | Date;
  pausedAt?: string | Date | null;
  completedAt?: string | Date | null;
  createdAt: string | Date;
}

export interface DbSeoCrawlPage {
  id: number;
  crawlRunId: number;
  url: string;
  path: string;
  discoveredFrom: string;
  depth: number;
  statusCode: number;
  redirectChainJson: string;
  redirectHops: number;
  finalUrl: string;
  contentType: string;
  htmlSizeBytes: number;
  ttfbMs: number;
  loadTimeMs: number;
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  robotsMeta: string;
  xRobotsTag: string;
  h1Count: number;
  h1TextsJson: string;
  h2Count: number;
  h2TextsJson: string;
  wordCount: number;
  internalLinksCount: number;
  externalLinksCount: number;
  brokenInternalCount: number;
  brokenExternalCount: number;
  imagesTotal: number;
  imagesMissingAlt: number;
  hasViewportMeta: boolean;
  hasSchemaJsonLd: boolean;
  schemaValid: boolean;
  schemaTypesJson: string;
  isInSitemap: boolean;
  inlinksCount: number;
  cwvJson: string;
  crawledAt: string | Date;
}

export interface DbSeoCrawlIssue {
  id: number;
  crawlRunId: number;
  crawlPageId: number | null;
  affectedUrl: string;
  issueType: string;
  category: string;
  severity: CrawlIssueSeverity | string;
  title: string;
  description: string;
  suggestedFix: string;
  evidenceJson: string;
  fixStatus: CrawlIssueFixStatus | string;
  fixedBy: string;
  fixedAt?: string | Date | null;
  createdAt: string | Date;
}

export interface CrawlComparisonDelta {
  previousRunId: number;
  previousCrawledAt: string;
  pagesCrawledDelta: number;
  criticalDelta: number;
  highDelta: number;
  mediumDelta: number;
  lowDelta: number;
  avgTtfbDeltaMs: number;
}

export interface DbSeoRobotsVersion {
  id: number;
  content: string;
  savedBy: string;
  note: string;
  isActive: boolean;
  createdAt: string | Date;
}

export interface RobotsValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  sitemaps: string[];
  crawlDelaySeconds: number | null;
  blocksAdmin: boolean;
  blocksApi: boolean;
  blocksRoot: boolean;
  testResults: Array<{
    path: string;
    allowed: boolean;
    matchedRule: string;
  }>;
}

export interface SitemapValidationReport {
  valid: boolean;
  totalUrls: number;
  excludedDraftOrNoindex: number;
  excludedUnpublished: number;
  excludedRedirects: number;
  canonicalWarnings: string[];
  entries: Array<{
    loc: string;
    lastmod: string;
    priority: string;
    entityType: string;
  }>;
  xmlPreview: string;
}

export interface GscMetricsSnapshot {
  siteUrl: string;
  startDate: string;
  endDate: string;
  totals: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  };
  topQueries: Array<{
    query: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  topPages: Array<{
    page: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  countries?: Array<{
    country: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  devices?: Array<{
    device: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  searchAppearance?: Array<{
    appearance: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
  dailySeries: Array<{
    date: string;
    clicks: number;
    impressions: number;
  }>;
  sitemaps?: Array<{
    path: string;
    lastSubmitted?: string;
    isPending?: boolean;
    warnings?: string;
    errors?: string;
  }>;
}

export interface Ga4MetricsSnapshot {
  propertyId: string;
  propertyName: string;
  dateRange: string;
  totals: {
    activeUsers: number;
    sessions: number;
    screenPageViews: number;
    conversions: number;
    engagementRate: number;
    avgSessionDurationSec: number;
  };
  organicTotals?: {
    sessions: number;
    activeUsers: number;
    engagementRate: number;
    conversions: number;
    screenPageViews: number;
  };
  organicLandingPages: Array<{
    pagePath: string;
    sessions: number;
    activeUsers: number;
    engagementRate: number;
    conversions: number;
  }>;
  channels: Array<{
    channel: string;
    sessions: number;
    activeUsers: number;
    conversions?: number;
  }>;
  conversionEvents?: Array<{
    eventName: string;
    organicCount: number;
    totalCount: number;
    primaryChannel?: string;
  }>;
  organicSources?: Array<{
    sourceMedium: string;
    sessions: number;
    activeUsers: number;
    conversions: number;
  }>;
}

export type IntegrationProviderId = 'gsc' | 'ga4' | 'pagespeed' | 'gtm';
export type IntegrationConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'error'
  | 'auth_required'
  | 'not_configured';
export type IntegrationApiHealthStatus =
  | 'healthy'
  | 'quota_exceeded'
  | 'auth_required'
  | 'error'
  | 'not_configured';
export type TrackingMode = 'ga4_only' | 'gtm_only' | 'ga4_and_gtm';

export interface SeoIntegrationState {
  provider: IntegrationProviderId;
  status: IntegrationConnectionStatus;
  accountEmail: string;
  grantedScopes: string[];
  propertyId: string;
  propertyName: string;
  measurementId: string;
  containerId: string;
  trackingMode: TrackingMode;
  syncSchedule: 'daily' | 'manual';
  hasServerApiKey: boolean;
  serverApiKeyHint: string;
  apiStatus: IntegrationApiHealthStatus;
  lastError: string;
  lastSyncAt: string | null;
  nextSyncAt: string | null;
  targetUrl?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface SeoIntegrationLogEntry {
  id: number;
  provider: IntegrationProviderId | 'system';
  eventType: string;
  status: 'success' | 'warning' | 'error';
  message: string;
  details: Record<string, unknown>;
  actorEmail: string;
  createdAt: string;
}

export interface PageSpeedRunResult {
  id: number;
  targetUrl: string;
  mobilePerformance: number | null;
  desktopPerformance: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  bestPracticesScore: number | null;
  mobileLcpMs: number | null;
  mobileInpMs: number | null;
  mobileCls: number | null;
  desktopLcpMs: number | null;
  desktopInpMs: number | null;
  desktopCls: number | null;
  status: 'completed' | 'error';
  errorMessage: string;
  rawSummary?: {
    mobileFcpMs?: number | null;
    desktopFcpMs?: number | null;
    mobileTtfbMs?: number | null;
    desktopTtfbMs?: number | null;
    desktopSeoScore?: number | null;
    desktopAccessibilityScore?: number | null;
    desktopBestPracticesScore?: number | null;
    hasEnvApiKey?: boolean;
    apiKeyUsed?: boolean;
  };
  triggeredBy: string;
  createdAt: string;
}

export interface TagVerificationReport {
  checkedUrl: string;
  trackingMode: TrackingMode;
  ga4MeasurementId: string;
  gtmContainerId: string;
  gtagScriptCount: number;
  gtagConfigCount: number;
  gtmScriptCount: number;
  gtmNoscriptCount: number;
  hasDuplicateGtag: boolean;
  hasDuplicateGtm: boolean;
  hasIdMismatch: boolean;
  detectedGa4Ids: string[];
  detectedGtmIds: string[];
  warnings: string[];
  valid: boolean;
}

export interface SeoIntegrationsOverviewPayload {
  integrations: Record<IntegrationProviderId, SeoIntegrationState>;
  logs: SeoIntegrationLogEntry[];
  pageSpeedHistory: PageSpeedRunResult[];
  latestGsc: GscMetricsSnapshot | null;
  latestGa4: Ga4MetricsSnapshot | null;
  envFlags: {
    hasEnvPageSpeedKey: boolean;
    hasEncryptionKeyEnv: boolean;
    appUrl: string;
  };
}

export interface AdminUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  isActive: boolean;
  createdAt: string;
}

export type CommunicationChannelId =
  | 'whatsapp'
  | 'secondaryWhatsapp'
  | 'phone'
  | 'secondaryPhone'
  | 'email'
  | 'maps'
  | 'companyMaps'
  | 'facebook'
  | 'instagram'
  | 'linkedin'
  | 'tiktok'
  | 'youtube'
  | 'x'
  | 'website';

export interface ChannelConfig {
  id: CommunicationChannelId;
  url: string;
  visible: boolean;
  qrVisible?: boolean;
  handle?: string;
}

export interface CustomSocialChannel {
  id: string;
  nameAr: string;
  nameEn: string;
  url: string;
  handle?: string;
  visible: boolean;
  qrVisible?: boolean;
}

export interface QrSettings {
  enabled: boolean;
  showAboutQr: boolean;
  showSocialQrs?: boolean;
  customAboutUrl: string;
  aboutLabelAr: string;
  aboutLabelEn: string;
  sectionTitleAr: string;
  sectionTitleEn: string;
  sectionSubtitleAr: string;
  sectionSubtitleEn: string;
  foregroundColor: string;
}

export type ClientLogoToneHint = 'adaptive-dark' | 'dark-box' | 'original';
export type ClientBannerSpeed = 'slow' | 'medium' | 'fast';

export interface ClientLogoItem {
  id: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  websiteUrl?: string;
  visible: boolean;
  order: number;
  toneHint?: ClientLogoToneHint;
}

export interface ClientLogosBannerConfig {
  enabled: boolean;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  speed: ClientBannerSpeed;
  logos: ClientLogoItem[];
}

export interface SocialAndQrConfig {
  facebook: string;
  instagram: string;
  linkedin: string;
  secondaryPhone: string;
  secondaryWhatsapp: string;
  channels: Record<CommunicationChannelId, ChannelConfig>;
  customChannels: CustomSocialChannel[];
  qr: QrSettings;
  clientLogosBanner?: ClientLogosBannerConfig;
}

// ========================
// SEO Rank Tracking, Competitor Analysis & Backlinks Manager
// ========================
export type RankPositionType = 'gsc_avg' | 'external_exact' | 'manual';
export type RankMovementCategory =
  | 'improved'
  | 'declined'
  | 'unchanged'
  | 'entered_top10'
  | 'exited_top10'
  | 'new_ranked';

export type ExternalSeoProviderId = 'dataforseo' | 'serpapi' | 'semrush' | 'ahrefs';

export interface ExternalSeoProviderStatus {
  provider: ExternalSeoProviderId;
  label: string;
  supportsRankTracking: boolean;
  supportsCompetitors: boolean;
  supportsBacklinks: boolean;
  configured: boolean;
  apiKeyHint: string;
  accountLoginHint?: string; // e.g. DataForSEO login email
  status: 'connected' | 'not_configured' | 'error';
  lastError: string;
  lastSyncAt: string | null;
}

export interface DbSeoRankSnapshot {
  id: number;
  keywordId: number | null;
  keyword: string;
  targetRoute: string;
  language: 'ar' | 'en' | string;
  country: string;
  city: string;
  rankPosition: number;
  previousPosition: number | null;
  positionType: RankPositionType | string;
  provider: string;
  clicks: number;
  impressions: number;
  ctr: number;
  recordedDate: string;
  recordedBy: string;
  createdAt: string | Date;
}

export interface DbSeoRankAlertRule {
  id: number;
  name: string;
  dropThreshold: number;
  alertOnTop10Exit: boolean;
  alertOnOutOfIndex: boolean;
  enabled: boolean;
  updatedBy: string;
  updatedAt: string | Date;
}

export interface DbSeoRankAlert {
  id: number;
  keywordId: number | null;
  keyword: string;
  alertType: 'dropped' | 'exited_top10' | 'entered_top10' | 'lost_ranking' | string;
  severity: 'critical' | 'warning' | 'info' | string;
  oldPosition: number;
  newPosition: number;
  delta: number;
  positionType: RankPositionType | string;
  language: string;
  country: string;
  city: string;
  status: 'open' | 'acknowledged' | 'resolved' | string;
  acknowledgedBy: string;
  acknowledgedAt: string | Date | null;
  createdAt: string | Date;
}

export interface RankTrackedKeywordRow {
  keywordId: number;
  keyword: string;
  language: 'ar' | 'en' | string;
  country: string;
  city: string;
  keywordCluster: string;
  isPrimary: boolean;
  targetRoute: string;
  positionType: RankPositionType;
  provider: string;
  currentPosition: number | null; // Period B / latest position
  previousPosition: number | null; // Period A / comparison position
  delta: number | null; // positive = improved (rank number decreased), negative = dropped
  movementCategory: RankMovementCategory;
  enteredTop10: boolean;
  exitedTop10: boolean;
  clicks: number;
  impressions: number;
  ctr: number;
  lastUpdated: string;
  history: Array<{
    date: string;
    position: number;
    positionType: RankPositionType;
    provider: string;
  }>;
}

export interface RankTrackingOverviewPayload {
  summary: {
    totalTracked: number;
    rankedCount: number;
    top10Count: number;
    improvedCount: number;
    declinedCount: number;
    enteredTop10Count: number;
    exitedTop10Count: number;
    avgGscPosition: number | null;
    avgExactPosition: number | null;
    openAlertsCount: number;
  };
  periodComparison: {
    currentLabel: string;
    previousLabel: string;
    periodDays: number;
  };
  rows: RankTrackedKeywordRow[];
  improved: RankTrackedKeywordRow[];
  declined: RankTrackedKeywordRow[];
  enteredTop10: RankTrackedKeywordRow[];
  exitedTop10: RankTrackedKeywordRow[];
  historySeries: Array<{
    date: string;
    avgGscPosition: number | null;
    avgExactPosition: number | null;
    top10Count: number;
  }>;
  alertRule: DbSeoRankAlertRule;
  alerts: DbSeoRankAlert[];
  externalProviders: ExternalSeoProviderStatus[];
  facets: {
    languages: string[];
    countries: string[];
    cities: string[];
    clusters: string[];
  };
}

export type CompetitorTrackingStatus = 'active' | 'paused' | 'archived';

export interface CompetitorContentAnalysis {
  analyzedUrl: string;
  statusCode: number;
  ttfbMs: number;
  title: string;
  titleLength: number;
  metaDescription: string;
  descriptionLength: number;
  canonicalUrl: string;
  h1Texts: string[];
  h2Texts: string[];
  wordCount: number;
  internalLinksCount: number;
  externalLinksCount: number;
  imagesTotal: number;
  imagesMissingAlt: number;
  schemaTypes: string[];
  hasViewportMeta: boolean;
  comparedMarassiRoute: string;
  marassiTitle?: string;
  marassiDescriptionLength?: number;
  marassiWordCount?: number;
  marassiH2Count?: number;
  analyzedAt: string;
  error?: string;
}

export interface CompetitorProviderMetrics {
  organicKeywordsCount?: number | null;
  estimatedOrganicTraffic?: number | null;
  visibilityScore?: number | null;
  referringDomainsCount?: number | null;
  backlinksCount?: number | null;
  domainRating?: number | null;
  dataSource?: string;
  syncedAt?: string;
}

export interface DbSeoCompetitor {
  id: number;
  domain: string;
  companyName: string;
  website: string;
  country: string;
  notes: string;
  trackingStatus: CompetitorTrackingStatus | string;
  providerMetrics: CompetitorProviderMetrics;
  contentAnalysis: CompetitorContentAnalysis | null;
  keywordsCount: number;
  backlinksCount: number;
  lastAnalyzedAt: string | null;
  createdBy: string;
  updatedAt: string;
  createdAt: string;
}

export interface DbSeoCompetitorKeyword {
  id: number;
  competitorId: number;
  competitorDomain?: string;
  keyword: string;
  language: string;
  country: string;
  position: number;
  searchVolume: number | null;
  keywordDifficulty: number | null;
  competitorUrl: string;
  estimatedTraffic: number | null;
  dataSource: string;
  capturedAt: string;
}

export interface CompetitorKeywordGapRow {
  keyword: string;
  language: string;
  country: string;
  gapType: 'shared' | 'missing' | 'marassi_unique';
  marassiPosition: number | null;
  marassiRoute: string | null;
  competitorPositions: Array<{
    competitorId: number;
    domain: string;
    companyName: string;
    position: number;
    competitorUrl: string;
    searchVolume: number | null;
    dataSource: string;
  }>;
  bestCompetitorPosition: number | null;
  searchVolume: number | null;
}

export interface CompetitorLandingPageSummary {
  competitorId: number;
  domain: string;
  companyName: string;
  url: string;
  keywordsCount: number;
  bestPosition: number;
  avgPosition: number;
  topKeywords: string[];
  dataSource: string;
}

export type BacklinkLinkType = 'dofollow' | 'nofollow' | 'sponsored' | 'ugc';
export type BacklinkLinkStatus = 'active' | 'lost' | 'broken' | 'pending';

export interface DbSeoBacklink {
  id: number;
  competitorId: number | null;
  referringDomain: string;
  backlinkUrl: string;
  anchorText: string;
  targetUrl: string;
  linkType: BacklinkLinkType | string;
  firstSeen: string;
  lastSeen: string;
  linkStatus: BacklinkLinkStatus | string;
  domainAuthority: number | null; // Null unless verified provider supplies it
  dataSource: string;
  notes: string;
  createdBy: string;
  updatedAt: string;
  createdAt: string;
}

export interface ReferringDomainSummary {
  referringDomain: string;
  backlinksCount: number;
  dofollowCount: number;
  nofollowCount: number;
  activeCount: number;
  lostOrBrokenCount: number;
  domainAuthority: number | null;
  firstSeen: string;
  lastSeen: string;
  topAnchors: string[];
  dataSource: string;
}

export interface CompetitorAnalysisOverviewPayload {
  competitors: DbSeoCompetitor[];
  gapRows: CompetitorKeywordGapRow[];
  sharedKeywords: CompetitorKeywordGapRow[];
  missingKeywords: CompetitorKeywordGapRow[];
  landingPages: CompetitorLandingPageSummary[];
  comparisonMatrix: Array<{
    entity: string;
    isMarassi: boolean;
    competitorId: number | null;
    country: string;
    trackingStatus: string;
    trackedKeywordsCount: number;
    sharedWithMarassiCount: number;
    missingFromMarassiCount: number;
    providerOrganicKeywords: number | null;
    providerOrganicTraffic: number | null;
    providerVisibilityScore: number | null;
    referringDomainsCount: number;
    backlinksCount: number;
    domainRating: number | null;
    hasProviderMetrics: boolean;
  }>;
  externalProviders: ExternalSeoProviderStatus[];
}

export interface BacklinksOverviewPayload {
  summary: {
    totalBacklinks: number;
    referringDomainsCount: number;
    dofollowCount: number;
    nofollowCount: number;
    activeCount: number;
    lostCount: number;
    brokenCount: number;
    avgDomainAuthority: number | null; // null if no verified DA exists
    verifiedDaCount: number;
  };
  backlinks: DbSeoBacklink[];
  referringDomains: ReferringDomainSummary[];
  externalProviders: ExternalSeoProviderStatus[];
}

// ========================
// Gemini SEO Assistant Types
// ========================
export type GeminiSeoToolMode =
  | 'page_optimization'
  | 'article_writer'
  | 'keyword_suggestions'
  | 'keyword_clustering'
  | 'content_brief'
  | 'seo_title'
  | 'meta_description'
  | 'content_optimization'
  | 'internal_links'
  | 'faq_suggestions'
  | 'competitor_gap'
  | 'arabic_optimization'
  | 'english_optimization'
  | 'monthly_calendar';

export type GeminiSeoItemStatus = 'generated' | 'draft' | 'approved' | 'published';

export interface GeminiPageContextSummary {
  routePath: string;
  entityType: string;
  pageLabel: string;
  currentMetaTitle: string;
  currentMetaDescription: string;
  currentFocusKeywords: string;
  currentSecondaryKeywords: string;
  currentH1: string;
  currentH2s: string[];
  actualContentSummary: string;
  actualWordCountEstimate: number;
  verifiedProductSpecs: Array<{
    slug: string;
    nameAr: string;
    nameEn: string;
    dimensionsMm: string;
    strengthMpa: string;
    weightKg: number;
    piecesPerSqm: number;
  }>;
  linkedKeywords: Array<{
    keyword: string;
    language: string;
    isPrimary: boolean;
    currentRank: number | null;
    clicks: number;
    impressions: number;
    keywordCluster: string;
  }>;
  gscSummary: {
    available: boolean;
    siteUrl?: string;
    dateWindow?: string;
    pageClicks?: number;
    pageImpressions?: number;
    pageCtr?: number;
    pagePosition?: number;
    topMatchingQueries: Array<{
      query: string;
      clicks: number;
      impressions: number;
      ctr: number;
      position: number;
    }>;
  };
  competitorGapSummary: {
    competitorsCount: number;
    missingKeywords: string[];
    sharedKeywords: string[];
  };
  availableInternalRoutes: Array<{
    routePath: string;
    label: string;
  }>;
}

export interface GeminiSeoIssueDiagnosis {
  severity: 'critical' | 'high' | 'medium' | 'low';
  area: string;
  issue: string;
  recommendation: string;
}

export interface GeminiKeywordSuggestionItem {
  keyword: string;
  language: 'ar' | 'en';
  intent: 'informational' | 'commercial' | 'transactional' | 'navigational';
  clusterName: string;
  recommendedRoute: string;
  rationale: string;
  volumeNote: string; // Explicit note: GSC verified impressions or Unverified (no guessed search volume)
}

export interface GeminiKeywordClusterItem {
  clusterName: string;
  pillarTopic: string;
  targetRoute: string;
  primaryKeyword: string;
  supportingKeywords: string[];
  searchIntent: string;
}

export interface GeminiInternalLinkSuggestion {
  sourceRoute: string;
  targetRoute: string;
  anchorText: string;
  placementSection: string;
  reason: string;
}

export interface GeminiFaqItem {
  question: string;
  answer: string;
  language: 'ar' | 'en';
}

export interface GeminiCalendarEntry {
  week: number;
  publishWindow: string;
  title: string;
  language: 'ar' | 'en' | 'bilingual';
  contentType: 'Article' | 'Product Page Update' | 'Landing Page' | 'FAQ Expansion' | 'Technical Guide';
  targetRoute: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  searchIntent: string;
  goal: string;
}

export interface GeminiArticleDraft {
  title: string;
  metaTitle: string;
  metaDescription: string;
  searchIntent: string;
  primaryKeywords: string[];
  secondaryKeywords: string[];
  h1: string;
  headingsOutline: Array<{
    level: 'H2' | 'H3';
    heading: string;
    keyPoints: string;
  }>;
  articleBody: string;
  internalLinks: GeminiInternalLinkSuggestion[];
  faqs: GeminiFaqItem[];
}

export interface GeminiSeoRecommendationPayload {
  summary: string;
  strategyRationale: string;
  guardrailConfirmations: string[];
  issuesFound: GeminiSeoIssueDiagnosis[];
  optimizationPlan: Array<{
    step: number;
    priority: 'high' | 'medium' | 'low';
    actionTitle: string;
    details: string;
  }>;
  proposedSeoTitle: string;
  titleAlternatives: string[];
  proposedMetaDescription: string;
  descriptionAlternatives: string[];
  proposedH1: string;
  proposedH2s: string[];
  focusKeywords: string[];
  secondaryKeywords: string[];
  arabicContentSection: string;
  englishContentSection: string;
  contentBriefSummary: string;
  keywordSuggestions: GeminiKeywordSuggestionItem[];
  keywordClusters: GeminiKeywordClusterItem[];
  internalLinks: GeminiInternalLinkSuggestion[];
  faqs: GeminiFaqItem[];
  competitorGapInsights: Array<{
    topicOrKeyword: string;
    opportunity: string;
    recommendedAction: string;
  }>;
  articleDraft: GeminiArticleDraft | null;
  monthlyCalendar: GeminiCalendarEntry[];
  proposedSchemaJsonLd: string;
}

export interface DbSeoAiItem {
  id: number;
  toolMode: GeminiSeoToolMode | string;
  targetRoute: string;
  language: 'ar' | 'en' | 'bilingual' | string;
  title: string;
  status: GeminiSeoItemStatus | string;
  contextSnapshot: GeminiPageContextSummary | null;
  payload: GeminiSeoRecommendationPayload;
  createdBy: string;
  approvedBy: string;
  approvedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  createdAt: string;
}


