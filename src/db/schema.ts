import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Admin & RBAC Users linked to Firebase Auth UID
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default('').notNull(),
  role: text('role').default('Sales Employee').notNull(), // 'Super Admin' | 'Administrator' | 'Sales Manager' | 'Sales Employee'
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Site Sections (CMS for Slides 01–07)
export const siteSections = pgTable('site_sections', {
  id: serial('id').primaryKey(),
  slideNumber: text('slide_number').notNull().unique(), // '01' .. '07'
  slug: text('slug').notNull().unique(),
  eyebrowText: text('eyebrow_text').notNull(),
  eyebrowTextAr: text('eyebrow_text_ar').notNull(),
  headline: text('headline').notNull(),
  headlineAr: text('headline_ar').notNull(),
  subheadline: text('subheadline').notNull(),
  subheadlineAr: text('subheadline_ar').notNull(),
  accentNote: text('accent_note').default('').notNull(),
  accentNoteAr: text('accent_note_ar').default('').notNull(),
  ctaText: text('cta_text').default('').notNull(),
  ctaTextAr: text('cta_text_ar').default('').notNull(),
  ctaTarget: text('cta_target').default('#catalog').notNull(),
  mediaUrl: text('media_url').default('').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Products (Cement Brick & Interlock Catalog)
export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameAr: text('name_ar').notNull(),
  category: text('category').notNull(), // 'Hollow Block' | 'Solid Brick' | 'Interlock Paver' | 'Curbstone'
  dimensionsMm: text('dimensions_mm').notNull(),
  compressiveStrengthMpa: doublePrecision('compressive_strength_mpa').notNull(),
  weightKg: doublePrecision('weight_kg').notNull(),
  piecesPerSqm: doublePrecision('pieces_per_sqm').notNull(),
  pricePerUnit: doublePrecision('price_per_unit').notNull(),
  pricePerThousand: doublePrecision('price_per_thousand').notNull(),
  unitType: text('unit_type').default('per_1000').notNull(), // 'per_1000' | 'per_sqm' | 'per_piece'
  cadSvgConfig: text('cad_svg_config').default('').notNull(),
  imageUrl: text('image_url').notNull(),
  description: text('description').default('').notNull(),
  descriptionAr: text('description_ar').default('').notNull(),
  applications: text('applications').default('').notNull(),
  applicationsAr: text('applications_ar').default('').notNull(),
  technicalSpecs: text('technical_specs').default('').notNull(),
  seoTitle: text('seo_title').default('').notNull(),
  seoDescription: text('seo_description').default('').notNull(),
  stockStatus: text('stock_status').default('In Stock').notNull(), // 'In Stock' | 'Made to Order' | 'Low Stock'
  sortOrder: integer('sort_order').default(0).notNull(),
  isFeatured: boolean('is_featured').default(false).notNull(),
  isPublished: boolean('is_published').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Projects (Completed Works Showcase)
export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  titleAr: text('title_ar').notNull(),
  clientName: text('client_name').notNull(),
  location: text('location').notNull(),
  locationAr: text('location_ar').notNull(),
  areaSqm: integer('area_sqm').default(0).notNull(),
  bricksSupplied: text('bricks_supplied').notNull(),
  completionDate: text('completion_date').notNull(),
  coverImageUrl: text('cover_image_url').notNull(),
  galleryImages: text('gallery_images').default('[]').notNull(),
  description: text('description').notNull(),
  descriptionAr: text('description_ar').notNull(),
  isPublished: boolean('is_published').default(true).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Licenses (ISO & Quality Certifications)
export const licenses = pgTable('licenses', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  titleAr: text('title_ar').notNull(),
  issuingAuthority: text('issuing_authority').notNull(),
  certificateNumber: text('certificate_number').notNull(),
  issueDate: text('issue_date').notNull(),
  expiryDate: text('expiry_date').notNull(),
  documentUrl: text('document_url').default('').notNull(),
  metricBadge: text('metric_badge').default('').notNull(),
  description: text('description').default('').notNull(),
  descriptionAr: text('description_ar').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Customers (Deduplicated CRM Profiles)
export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  companyName: text('company_name').default('').notNull(),
  phone: text('phone').default('').notNull(),
  email: text('email').default('').notNull(),
  location: text('location').default('').notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 7. Leads & Quotes (CRM & Calculator Inquiries)
export const leadsQuotes = pgTable('leads_quotes', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').references(() => customers.id, {
    onDelete: 'set null',
  }),
  customerName: text('customer_name').notNull(),
  companyName: text('company_name').default('').notNull(),
  phoneOrEmail: text('phone_or_email').notNull(),
  email: text('email').default('').notNull(),
  projectLocation: text('project_location').default('').notNull(),
  projectType: text('project_type').default('Commercial / Residential').notNull(),
  selectedProductId: integer('selected_product_id').references(() => products.id, {
    onDelete: 'set null',
  }),
  calculatedAreaSqm: doublePrecision('calculated_area_sqm').default(0).notNull(),
  estimatedQuantity: integer('estimated_quantity').default(0).notNull(),
  estimatedTotalPrice: doublePrecision('estimated_total_price').default(0).notNull(),
  status: text('status').default('New').notNull(), // 'New' | 'Contacted' | 'Quotation Sent' | 'Negotiation' | 'Won' | 'Lost'
  assignedToUid: text('assigned_to_uid').default('').notNull(),
  assignedToName: text('assigned_to_name').default('').notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 8. Analytics Events (First-Party Visitor & UX Telemetry)
export const analyticsEvents = pgTable('analytics_events', {
  id: serial('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  visitorHash: text('visitor_hash').notNull(),
  eventType: text('event_type').notNull(),
  slideIndex: integer('slide_index').default(1).notNull(),
  productId: integer('product_id').references(() => products.id, {
    onDelete: 'set null',
  }),
  deviceType: text('device_type').default('Desktop').notNull(),
  browser: text('browser').default('Chrome').notNull(),
  country: text('country').default('Egypt').notNull(),
  city: text('city').default('Cairo').notNull(),
  referrer: text('referrer').default('Direct').notNull(),
  durationMs: integer('duration_ms').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. SEO Settings (Page, Product, Project & Article On-Page SEO + Draft/Publish/Rollback)
export const seoSettings = pgTable('seo_settings', {
  id: serial('id').primaryKey(),
  routePath: text('route_path').notNull().unique(),
  entityType: text('entity_type').default('page').notNull(), // 'page' | 'product' | 'project' | 'article'
  entitySlug: text('entity_slug').default('').notNull(),
  metaTitle: text('meta_title').notNull(),
  metaDescription: text('meta_description').notNull(),
  focusKeywords: text('focus_keywords').default('').notNull(),
  secondaryKeywords: text('secondary_keywords').default('').notNull(),
  ogTitle: text('og_title').default('').notNull(),
  ogDescription: text('og_description').default('').notNull(),
  ogType: text('og_type').default('website').notNull(),
  ogImageUrl: text('og_image_url').default('').notNull(),
  twitterCard: text('twitter_card').default('summary_large_image').notNull(),
  twitterTitle: text('twitter_title').default('').notNull(),
  twitterDescription: text('twitter_description').default('').notNull(),
  twitterImageUrl: text('twitter_image_url').default('').notNull(),
  imageAltText: text('image_alt_text').default('').notNull(),
  h1Heading: text('h1_heading').default('').notNull(),
  h2HeadingsJson: text('h2_headings_json').default('[]').notNull(),
  internalLinksJson: text('internal_links_json').default('[]').notNull(),
  breadcrumbsJson: text('breadcrumbs_json').default('[]').notNull(),
  hreflangJson: text('hreflang_json').default('[]').notNull(),
  canonicalUrl: text('canonical_url').default('').notNull(),
  schemaJsonLd: text('schema_json_ld').default('').notNull(),
  robotsTxt: text('robots_txt').default('').notNull(),
  ga4MeasurementId: text('ga4_measurement_id').default('').notNull(),
  gscPropertyUrl: text('gsc_property_url').default('').notNull(),
  noindex: boolean('noindex').default(false).notNull(),
  status: text('status').default('published').notNull(), // 'published' | 'draft'
  draftPayloadJson: text('draft_payload_json'),
  previousPublishedJson: text('previous_published_json'),
  revisionHistoryJson: text('revision_history_json').default('[]').notNull(),
  publishedAt: timestamp('published_at'),
  publishedBy: text('published_by').default('').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 10. SEO Keywords (Keyword & Search Performance Tracker + Strategy Clusters)
export const seoKeywords = pgTable('seo_keywords', {
  id: serial('id').primaryKey(),
  keyword: text('keyword').notNull(),
  language: text('language').default('ar').notNull(), // 'ar' | 'en'
  country: text('country').default('EG').notNull(),
  city: text('city').default('').notNull(),
  searchIntent: text('search_intent').default('Commercial').notNull(),
  keywordCluster: text('keyword_cluster').default('Core Brand & Manufacturing').notNull(),
  isPrimary: boolean('is_primary').default(false).notNull(),
  secondaryKeywords: text('secondary_keywords').default('').notNull(),
  targetRoute: text('target_route').default('/').notNull(),
  monthlyVolume: integer('monthly_volume').default(0).notNull(),
  keywordDifficulty: integer('keyword_difficulty'), // nullable: only set when verified source exists
  currentRank: integer('current_rank').default(0).notNull(),
  previousRank: integer('previous_rank').default(0).notNull(),
  clicks: integer('clicks').default(0).notNull(),
  impressions: integer('impressions').default(0).notNull(),
  ctr: doublePrecision('ctr').default(0).notNull(),
  dataSource: text('data_source').default('Manual').notNull(),
  positionHistoryJson: text('position_history_json').default('[]').notNull(),
  lastSyncedAt: timestamp('last_synced_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10b. SEO Redirects Manager (301 / 302 / 410 URL Redirects)
export const seoRedirects = pgTable('seo_redirects', {
  id: serial('id').primaryKey(),
  sourcePath: text('source_path').notNull().unique(),
  targetUrl: text('target_url').notNull(),
  statusCode: integer('status_code').default(301).notNull(),
  hitsCount: integer('hits_count').default(0).notNull(),
  lastHitAt: timestamp('last_hit_at'),
  isActive: boolean('is_active').default(true).notNull(),
  notes: text('notes').default('').notNull(),
  createdBy: text('created_by').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 10c. SEO Technical Audit History Runs
export const seoAuditRuns = pgTable('seo_audit_runs', {
  id: serial('id').primaryKey(),
  triggeredBy: text('triggered_by').notNull(),
  overallScore: integer('overall_score').notNull(),
  passedCount: integer('passed_count').notNull(),
  warningCount: integer('warning_count').notNull(),
  failedCount: integer('failed_count').notNull(),
  resultsJson: text('results_json').notNull(),
  aiSummary: text('ai_summary').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10d. SEO Google Search Console & GA4 Persisted Sync Snapshots
export const seoSyncSnapshots = pgTable('seo_sync_snapshots', {
  id: serial('id').primaryKey(),
  source: text('source').notNull(), // 'gsc' | 'ga4'
  propertyIdentifier: text('property_identifier').notNull(),
  dateRange: text('date_range').notNull(),
  metricsJson: text('metrics_json').notNull(),
  syncedBy: text('synced_by').notNull(),
  syncedAt: timestamp('synced_at').defaultNow().notNull(),
});

// 10e. Real HTTP SEO Crawler Runs (Queue, Rate Limit, Pause/Resume & Summary)
export const seoCrawlRuns = pgTable('seo_crawl_runs', {
  id: serial('id').primaryKey(),
  triggeredBy: text('triggered_by').notNull(),
  baseUrl: text('base_url').notNull(),
  status: text('status').default('running').notNull(), // 'running' | 'paused' | 'completed' | 'cancelled' | 'failed'
  maxPages: integer('max_pages').default(40).notNull(),
  crawlDelayMs: integer('crawl_delay_ms').default(300).notNull(),
  checkExternalLinks: boolean('check_external_links').default(true).notNull(),
  pagesCrawled: integer('pages_crawled').default(0).notNull(),
  pagesDiscovered: integer('pages_discovered').default(0).notNull(),
  criticalCount: integer('critical_count').default(0).notNull(),
  highCount: integer('high_count').default(0).notNull(),
  mediumCount: integer('medium_count').default(0).notNull(),
  lowCount: integer('low_count').default(0).notNull(),
  robotsRespected: boolean('robots_respected').default(true).notNull(),
  sitemapUrlsCount: integer('sitemap_urls_count').default(0).notNull(),
  queueJson: text('queue_json').default('[]').notNull(),
  visitedJson: text('visited_json').default('[]').notNull(),
  avgTtfbMs: integer('avg_ttfb_ms').default(0).notNull(),
  avgLoadMs: integer('avg_load_ms').default(0).notNull(),
  notes: text('notes').default('').notNull(),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  pausedAt: timestamp('paused_at'),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10f. Real HTTP Crawled Pages Telemetry & Extracted On-Page Data
export const seoCrawlPages = pgTable('seo_crawl_pages', {
  id: serial('id').primaryKey(),
  crawlRunId: integer('crawl_run_id')
    .notNull()
    .references(() => seoCrawlRuns.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  path: text('path').notNull(),
  discoveredFrom: text('discovered_from').default('').notNull(),
  depth: integer('depth').default(0).notNull(),
  statusCode: integer('status_code').default(0).notNull(),
  redirectChainJson: text('redirect_chain_json').default('[]').notNull(),
  redirectHops: integer('redirect_hops').default(0).notNull(),
  finalUrl: text('final_url').default('').notNull(),
  contentType: text('content_type').default('').notNull(),
  htmlSizeBytes: integer('html_size_bytes').default(0).notNull(),
  ttfbMs: integer('ttfb_ms').default(0).notNull(),
  loadTimeMs: integer('load_time_ms').default(0).notNull(),
  metaTitle: text('meta_title').default('').notNull(),
  metaDescription: text('meta_description').default('').notNull(),
  canonicalUrl: text('canonical_url').default('').notNull(),
  robotsMeta: text('robots_meta').default('').notNull(),
  xRobotsTag: text('x_robots_tag').default('').notNull(),
  h1Count: integer('h1_count').default(0).notNull(),
  h1TextsJson: text('h1_texts_json').default('[]').notNull(),
  h2Count: integer('h2_count').default(0).notNull(),
  h2TextsJson: text('h2_texts_json').default('[]').notNull(),
  wordCount: integer('word_count').default(0).notNull(),
  internalLinksCount: integer('internal_links_count').default(0).notNull(),
  externalLinksCount: integer('external_links_count').default(0).notNull(),
  brokenInternalCount: integer('broken_internal_count').default(0).notNull(),
  brokenExternalCount: integer('broken_external_count').default(0).notNull(),
  imagesTotal: integer('images_total').default(0).notNull(),
  imagesMissingAlt: integer('images_missing_alt').default(0).notNull(),
  hasViewportMeta: boolean('has_viewport_meta').default(false).notNull(),
  hasSchemaJsonLd: boolean('has_schema_json_ld').default(false).notNull(),
  schemaValid: boolean('schema_valid').default(false).notNull(),
  schemaTypesJson: text('schema_types_json').default('[]').notNull(),
  isInSitemap: boolean('is_in_sitemap').default(false).notNull(),
  inlinksCount: integer('inlinks_count').default(0).notNull(),
  cwvJson: text('cwv_json').default('{}').notNull(),
  crawledAt: timestamp('crawled_at').defaultNow().notNull(),
});

// 10g. Real SEO Crawl Issues & Fix Workflow
export const seoCrawlIssues = pgTable('seo_crawl_issues', {
  id: serial('id').primaryKey(),
  crawlRunId: integer('crawl_run_id')
    .notNull()
    .references(() => seoCrawlRuns.id, { onDelete: 'cascade' }),
  crawlPageId: integer('crawl_page_id').references(() => seoCrawlPages.id, {
    onDelete: 'cascade',
  }),
  affectedUrl: text('affected_url').notNull(),
  issueType: text('issue_type').notNull(),
  category: text('category').notNull(),
  severity: text('severity').default('medium').notNull(), // 'critical' | 'high' | 'medium' | 'low'
  title: text('title').notNull(),
  description: text('description').notNull(),
  suggestedFix: text('suggested_fix').notNull(),
  evidenceJson: text('evidence_json').default('{}').notNull(),
  fixStatus: text('fix_status').default('open').notNull(), // 'open' | 'fixed' | 'ignored'
  fixedBy: text('fixed_by').default('').notNull(),
  fixedAt: timestamp('fixed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10h. Robots.txt Version History for Safe Restore & Audit Trail
export const seoRobotsVersions = pgTable('seo_robots_versions', {
  id: serial('id').primaryKey(),
  content: text('content').notNull(),
  savedBy: text('saved_by').notNull(),
  note: text('note').default('').notNull(),
  isActive: boolean('is_active').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10i. SEO Google Integrations Registry & Sync State
export const seoIntegrations = pgTable('seo_integrations', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull().unique(), // 'gsc' | 'ga4' | 'pagespeed' | 'gtm'
  status: text('status').default('disconnected').notNull(), // 'connected' | 'disconnected' | 'error' | 'auth_required' | 'not_configured'
  accountEmail: text('account_email').default('').notNull(),
  grantedScopes: text('granted_scopes').default('').notNull(),
  propertyId: text('property_id').default('').notNull(),
  propertyName: text('property_name').default('').notNull(),
  measurementId: text('measurement_id').default('').notNull(), // G-...
  containerId: text('container_id').default('').notNull(), // GTM-...
  trackingMode: text('tracking_mode').default('ga4_only').notNull(), // 'ga4_only' | 'gtm_only' | 'ga4_and_gtm'
  syncSchedule: text('sync_schedule').default('daily').notNull(), // 'daily' | 'manual'
  encryptedSecret: text('encrypted_secret').default('').notNull(), // AES-256-GCM encrypted server-only credential
  apiStatus: text('api_status').default('not_configured').notNull(), // 'healthy' | 'quota_exceeded' | 'auth_required' | 'error' | 'not_configured'
  lastError: text('last_error').default('').notNull(),
  lastSyncAt: timestamp('last_sync_at'),
  nextSyncAt: timestamp('next_sync_at'),
  configJson: text('config_json').default('{}').notNull(),
  updatedBy: text('updated_by').default('system').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 10j. SEO Integration Sync & Error Audit Logs
export const seoIntegrationLogs = pgTable('seo_integration_logs', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull(),
  eventType: text('event_type').notNull(), // 'connect' | 'disconnect' | 'sync' | 'schedule' | 'config' | 'error' | 'inspect' | 'pagespeed'
  status: text('status').default('success').notNull(), // 'success' | 'warning' | 'error'
  message: text('message').notNull(),
  detailsJson: text('details_json').default('{}').notNull(),
  actorEmail: text('actor_email').default('system').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10k. Google PageSpeed Insights Historical Runs (Mobile & Desktop + Core Web Vitals)
export const seoPageSpeedRuns = pgTable('seo_pagespeed_runs', {
  id: serial('id').primaryKey(),
  targetUrl: text('target_url').notNull(),
  mobilePerformance: integer('mobile_performance'),
  desktopPerformance: integer('desktop_performance'),
  seoScore: integer('seo_score'),
  accessibilityScore: integer('accessibility_score'),
  bestPracticesScore: integer('best_practices_score'),
  mobileLcpMs: integer('mobile_lcp_ms'),
  mobileInpMs: integer('mobile_inp_ms'),
  mobileCls: doublePrecision('mobile_cls'),
  desktopLcpMs: integer('desktop_lcp_ms'),
  desktopInpMs: integer('desktop_inp_ms'),
  desktopCls: doublePrecision('desktop_cls'),
  status: text('status').default('completed').notNull(),
  errorMessage: text('error_message').default('').notNull(),
  rawSummaryJson: text('raw_summary_json').default('{}').notNull(),
  triggeredBy: text('triggered_by').default('system').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10l. Historical Rank Tracking Snapshots (Period Comparison, GSC Avg vs Exact Location SERP)
export const seoRankSnapshots = pgTable('seo_rank_snapshots', {
  id: serial('id').primaryKey(),
  keywordId: integer('keyword_id').references(() => seoKeywords.id, {
    onDelete: 'set null',
  }),
  keyword: text('keyword').notNull(),
  targetRoute: text('target_route').default('/').notNull(),
  language: text('language').default('ar').notNull(), // 'ar' | 'en'
  country: text('country').default('EG').notNull(),
  city: text('city').default('').notNull(),
  rankPosition: doublePrecision('rank_position').notNull(), // 0 means unranked (>100 / not found)
  previousPosition: doublePrecision('previous_position'),
  positionType: text('position_type').default('gsc_avg').notNull(), // 'gsc_avg' | 'external_exact' | 'manual'
  provider: text('provider').default('Google Search Console').notNull(),
  clicks: integer('clicks').default(0).notNull(),
  impressions: integer('impressions').default(0).notNull(),
  ctr: doublePrecision('ctr').default(0).notNull(),
  recordedDate: text('recorded_date').notNull(), // YYYY-MM-DD
  recordedBy: text('recorded_by').default('system').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10m. Rank Tracking Drop Alert Rules
export const seoRankAlertRules = pgTable('seo_rank_alert_rules', {
  id: serial('id').primaryKey(),
  name: text('name').default('Default Drop Alert').notNull(),
  dropThreshold: integer('drop_threshold').default(3).notNull(),
  alertOnTop10Exit: boolean('alert_on_top10_exit').default(true).notNull(),
  alertOnOutOfIndex: boolean('alert_on_out_of_index').default(true).notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  updatedBy: text('updated_by').default('system').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 10n. Rank Tracking Alert Events (Drops, Top 10 Entries/Exits)
export const seoRankAlerts = pgTable('seo_rank_alerts', {
  id: serial('id').primaryKey(),
  keywordId: integer('keyword_id').references(() => seoKeywords.id, {
    onDelete: 'set null',
  }),
  keyword: text('keyword').notNull(),
  alertType: text('alert_type').notNull(), // 'dropped' | 'exited_top10' | 'entered_top10' | 'lost_ranking'
  severity: text('severity').default('warning').notNull(), // 'critical' | 'warning' | 'info'
  oldPosition: doublePrecision('old_position').notNull(),
  newPosition: doublePrecision('new_position').notNull(),
  delta: doublePrecision('delta').notNull(), // positive = improved, negative = dropped
  positionType: text('position_type').default('gsc_avg').notNull(),
  language: text('language').default('ar').notNull(),
  country: text('country').default('EG').notNull(),
  city: text('city').default('').notNull(),
  status: text('status').default('open').notNull(), // 'open' | 'acknowledged' | 'resolved'
  acknowledgedBy: text('acknowledged_by').default('').notNull(),
  acknowledgedAt: timestamp('acknowledged_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10o. Competitor Analysis Registry (Empty by default — never seeded with fake data)
export const seoCompetitors = pgTable('seo_competitors', {
  id: serial('id').primaryKey(),
  domain: text('domain').notNull().unique(),
  companyName: text('company_name').notNull(),
  website: text('website').notNull(),
  country: text('country').default('EG').notNull(),
  notes: text('notes').default('').notNull(),
  trackingStatus: text('tracking_status').default('active').notNull(), // 'active' | 'paused' | 'archived'
  providerMetricsJson: text('provider_metrics_json').default('{}').notNull(),
  contentAnalysisJson: text('content_analysis_json').default('{}').notNull(),
  lastAnalyzedAt: timestamp('last_analyzed_at'),
  createdBy: text('created_by').default('system').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10p. Competitor Keyword & Landing Page Observations (Provider API or Verified Import Only)
export const seoCompetitorKeywords = pgTable('seo_competitor_keywords', {
  id: serial('id').primaryKey(),
  competitorId: integer('competitor_id')
    .notNull()
    .references(() => seoCompetitors.id, { onDelete: 'cascade' }),
  keyword: text('keyword').notNull(),
  language: text('language').default('ar').notNull(),
  country: text('country').default('EG').notNull(),
  position: integer('position').notNull(),
  searchVolume: integer('search_volume'), // nullable: only set when verified provider supplies it
  keywordDifficulty: integer('keyword_difficulty'), // nullable
  competitorUrl: text('competitor_url').default('').notNull(),
  estimatedTraffic: integer('estimated_traffic'), // nullable
  dataSource: text('data_source').default('Manual Import').notNull(),
  capturedAt: timestamp('captured_at').defaultNow().notNull(),
});

// 10q. Backlinks Manager (Empty by default — Marassi own backlinks & competitor comparison links)
export const seoBacklinks = pgTable('seo_backlinks', {
  id: serial('id').primaryKey(),
  competitorId: integer('competitor_id').references(() => seoCompetitors.id, {
    onDelete: 'cascade',
  }), // NULL = Marassi Brick backlink; non-null = competitor backlink
  referringDomain: text('referring_domain').notNull(),
  backlinkUrl: text('backlink_url').notNull(),
  anchorText: text('anchor_text').default('').notNull(),
  targetUrl: text('target_url').notNull(),
  linkType: text('link_type').default('dofollow').notNull(), // 'dofollow' | 'nofollow' | 'sponsored' | 'ugc'
  firstSeen: text('first_seen').default('').notNull(), // YYYY-MM-DD
  lastSeen: text('last_seen').default('').notNull(), // YYYY-MM-DD
  linkStatus: text('link_status').default('active').notNull(), // 'active' | 'lost' | 'broken' | 'pending'
  domainAuthority: integer('domain_authority'), // nullable: ONLY populated from verified provider (Ahrefs/Semrush/DataForSEO)
  dataSource: text('data_source').default('Manual').notNull(),
  notes: text('notes').default('').notNull(),
  createdBy: text('created_by').default('system').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. Global Site Config & Website Content Settings
export const siteConfig = pgTable('site_config', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  phoneDisplay: text('phone_display').notNull(),
  whatsappNumber: text('whatsapp_number').default('+201002692059').notNull(),
  email: text('email').notNull(),
  addressEn: text('address_en').notNull(),
  addressAr: text('address_ar').notNull(),
  yearsExperience: text('years_experience').notNull(),
  projectsCount: text('projects_count').notNull(),
  clientsCount: text('clients_count').notNull(),
  dailyCapacity: text('daily_capacity').notNull(),
  whyChooseUsEn: text('why_choose_us_en').default('').notNull(),
  whyChooseUsAr: text('why_choose_us_ar').default('').notNull(),
  socialLinksJson: text('social_links_json').default('{}').notNull(),
  footerTextEn: text('footer_text_en').default('').notNull(),
  footerTextAr: text('footer_text_ar').default('').notNull(),
  logoUrl: text('logo_url')
    .default('/assets/aistudio/579221155_822958743939159_5183128984658417474_n_8c0ea655.jpg')
    .notNull(),
  defaultLanguage: text('default_language').default('ar').notNull(),
  defaultSeoTitle: text('default_seo_title').default('').notNull(),
  defaultSeoDescription: text('default_seo_description').default('').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 12. Centralized Media Library
export const mediaAssets = pgTable('media_assets', {
  id: serial('id').primaryKey(),
  filename: text('filename').notNull(),
  folder: text('folder').default('General').notNull(), // 'Products' | 'Projects' | 'Banners' | 'Brand' | 'General'
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').default(0).notNull(),
  url: text('url').notNull(),
  dataBase64: text('data_base64').default('').notNull(),
  uploadedBy: text('uploaded_by').default('system').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Audit / Recent Activity Logs
export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  actorEmail: text('actor_email').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityLabel: text('entity_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. Admin-Only Delivery Pricing Zones (Never exposed publicly)
export const deliveryRates = pgTable('delivery_rates', {
  id: serial('id').primaryKey(),
  zoneNameAr: text('zone_name_ar').notNull(),
  zoneNameEn: text('zone_name_en').notNull(),
  governorateAr: text('governorate_ar').default('').notNull(),
  governorateEn: text('governorate_en').default('').notNull(),
  vehicleTypeAr: text('vehicle_type_ar').default('شاحنة مرسيدس / تريلا').notNull(),
  vehicleTypeEn: text('vehicle_type_en').default('Mercedes Heavy Truck').notNull(),
  pricingMode: text('pricing_mode').default('per_trip').notNull(), // 'per_trip' | 'per_1000' | 'per_sqm' | 'per_ton'
  rateEgp: doublePrecision('rate_egp').default(0).notNull(),
  unloadingFeeEgp: doublePrecision('unloading_fee_egp').default(0).notNull(),
  maxUnitsPerTrip: integer('max_units_per_trip').default(10000).notNull(),
  maxTonsPerTrip: doublePrecision('max_tons_per_trip').default(30).notNull(),
  estimatedTimeAr: text('estimated_time_ar').default('نفس اليوم / 24 ساعة').notNull(),
  estimatedTimeEn: text('estimated_time_en').default('Same day / 24h').notNull(),
  notes: text('notes').default('').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 15. Gemini SEO Assistant Saved Drafts, Articles, Calendars & Approval Logs
export const seoAiItems = pgTable('seo_ai_items', {
  id: serial('id').primaryKey(),
  toolMode: text('tool_mode').notNull(),
  targetRoute: text('target_route').default('/').notNull(),
  language: text('language').default('ar').notNull(), // 'ar' | 'en' | 'bilingual'
  title: text('title').default('').notNull(),
  status: text('status').default('generated').notNull(), // 'generated' | 'draft' | 'approved' | 'published'
  contextSnapshotJson: text('context_snapshot_json').default('{}').notNull(),
  payloadJson: text('payload_json').default('{}').notNull(),
  createdBy: text('created_by').default('system').notNull(),
  approvedBy: text('approved_by').default('').notNull(),
  approvedAt: timestamp('approved_at'),
  publishedAt: timestamp('published_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const productsRelations = relations(products, ({ many }) => ({
  leads: many(leadsQuotes),
  events: many(analyticsEvents),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  leads: many(leadsQuotes),
}));

export const leadsQuotesRelations = relations(leadsQuotes, ({ one }) => ({
  product: one(products, {
    fields: [leadsQuotes.selectedProductId],
    references: [products.id],
  }),
  customer: one(customers, {
    fields: [leadsQuotes.customerId],
    references: [customers.id],
  }),
}));

export const analyticsEventsRelations = relations(analyticsEvents, ({ one }) => ({
  product: one(products, {
    fields: [analyticsEvents.productId],
    references: [products.id],
  }),
}));
