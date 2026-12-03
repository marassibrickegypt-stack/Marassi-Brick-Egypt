import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Globe,
  Layers,
  Link2,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getDriveAccessToken,
  getFriendlyAuthErrorMessage,
  googleSignInWithSeo,
  subscribeDriveTokenState,
} from '../../lib/firebase';
import {
  buildEntityCatalog,
  detectKeywordCannibalization,
  extractOnPagePayloadFromRow,
} from '../../lib/seoIntelligence';
import type {
  DbActivityLog,
  DbProduct,
  DbSeoAuditRun,
  DbSeoCrawlRun,
  DbSeoKeyword,
  DbSeoRedirect,
  DbSeoSetting,
  DbSeoSyncSnapshot,
  Ga4MetricsSnapshot,
  GscMetricsSnapshot,
  KeywordCannibalizationIssue,
  SeoAiDraftPayload,
  SeoAuditResult,
  SeoEntityCatalogItem,
  SeoOnPagePayload,
} from '../../types/marassi';
import {
  ConfirmModal,
  GoogleSignInButton,
  formatDateTimeShort,
  type AuthFetchFn,
} from './AdminUi';
import { SeoBacklinksManagerTab } from './SeoBacklinksManagerTab';
import { SeoCompetitorAnalysisTab } from './SeoCompetitorAnalysisTab';
import { SeoGeminiAssistantTab } from './SeoGeminiAssistantTab';
import { SeoIntegrationsCenterTab } from './SeoIntegrationsCenterTab';
import { SeoKeywordsManagerTab } from './SeoKeywordsManagerTab';
import { SeoOnPageStudioTab } from './SeoOnPageStudioTab';
import { SeoRankTrackingTab } from './SeoRankTrackingTab';
import { SeoRobotsSitemapControl } from './SeoRobotsSitemapControl';
import { SeoTechnicalAuditTab } from './SeoTechnicalAuditTab';

interface SeoCommandCenterModuleProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  onDataUpdated: () => Promise<void>;
}

type SeoTabId =
  | 'overview'
  | 'integrations'
  | 'gemini-assistant'
  | 'pages'
  | 'keywords'
  | 'rank-tracking'
  | 'competitors'
  | 'backlinks'
  | 'crawl'
  | 'audits';

const SEO_TABS: Array<{ id: SeoTabId; label: string }> = [
  { id: 'overview', label: 'Overview & Google Connect' },
  { id: 'integrations', label: 'Integrations Center' },
  { id: 'gemini-assistant', label: 'Gemini SEO Assistant' },
  { id: 'pages', label: 'Pages & SERP Studio' },
  { id: 'keywords', label: 'Keywords Manager' },
  { id: 'rank-tracking', label: 'Rank Tracking & Alerts' },
  { id: 'competitors', label: 'Competitor Analysis' },
  { id: 'backlinks', label: 'Backlinks Manager' },
  { id: 'crawl', label: 'Redirects & Crawl' },
  { id: 'audits', label: 'Technical Audits' },
];

export function SeoCommandCenterModule({
  authFetch,
  canEdit,
  onDataUpdated,
}: SeoCommandCenterModuleProps) {
  const [activeTab, setActiveTab] = useState<SeoTabId>('overview');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Core PostgreSQL SEO state
  const [settings, setSettings] = useState<DbSeoSetting[]>([]);
  const [keywords, setKeywords] = useState<DbSeoKeyword[]>([]);
  const [redirects, setRedirects] = useState<DbSeoRedirect[]>([]);
  const [audit, setAudit] = useState<SeoAuditResult | null>(null);
  const [auditHistory, setAuditHistory] = useState<DbSeoAuditRun[]>([]);
  const [snapshots, setSnapshots] = useState<DbSeoSyncSnapshot[]>([]);
  const [seoLogs, setSeoLogs] = useState<DbActivityLog[]>([]);
  const [products, setProducts] = useState<DbProduct[]>([]);
  const [entityCatalog, setEntityCatalog] = useState<SeoEntityCatalogItem[]>([]);
  const [cannibalizationIssues, setCannibalizationIssues] = useState<
    KeywordCannibalizationIssue[]
  >([]);

  // Google OAuth in-memory token state
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(() =>
    Boolean(getDriveAccessToken())
  );
  const [googleConnecting, setGoogleConnecting] = useState(false);
  const [gscSites, setGscSites] = useState<
    Array<{ siteUrl: string; permissionLevel: string }>
  >([]);
  const [selectedGscSite, setSelectedGscSite] = useState('');
  const [ga4Properties, setGa4Properties] = useState<
    Array<{ propertyId: string; displayName: string; accountName: string }>
  >([]);
  const [selectedGa4PropId, setSelectedGa4PropId] = useState('');
  const [googleDateRange, setGoogleDateRange] = useState<'7d' | '28d' | '90d'>('28d');
  const [syncingGsc, setSyncingGsc] = useState(false);
  const [syncingGa4, setSyncingGa4] = useState(false);

  // Page & Keyword selection / deletion state
  const [selectedRouteId, setSelectedRouteId] = useState<number | null>(null);
  const [deleteRouteTarget, setDeleteRouteTarget] = useState<DbSeoSetting | null>(null);
  const [deleteKwTarget, setDeleteKwTarget] = useState<DbSeoKeyword | null>(null);

  // Gemini AI Draft Review Modal
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiTargetLang, setAiTargetLang] = useState<'bilingual' | 'ar' | 'en'>('bilingual');
  const [aiNotes, setAiNotes] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiSavingDraft, setAiSavingDraft] = useState(false);
  const [aiDraft, setAiDraft] = useState<SeoAiDraftPayload | null>(null);
  const [aiCompareDraft, setAiCompareDraft] = useState<SeoOnPagePayload | null>(null);

  // Redirects & Crawl state
  const [newRedirSource, setNewRedirSource] = useState('');
  const [newRedirTarget, setNewRedirTarget] = useState('/');
  const [newRedirCode, setNewRedirCode] = useState<number>(301);
  const [newRedirNotes, setNewRedirNotes] = useState('');
  const [addingRedir, setAddingRedir] = useState(false);
  const [deleteRedirTarget, setDeleteRedirTarget] = useState<DbSeoRedirect | null>(null);
  const [inspectUrlInput, setInspectUrlInput] = useState('');
  const [inspectingUrl, setInspectingUrl] = useState(false);
  const [inspectResult, setInspectResult] = useState<Record<string, unknown> | null>(null);
  const [submittingSitemap, setSubmittingSitemap] = useState(false);

  // Real Crawler + Legacy Audit state
  const [latestCrawlRun, setLatestCrawlRun] = useState<DbSeoCrawlRun | null>(null);
  const [auditRunning, setAuditRunning] = useState(false);
  const [confirmDeleting, setConfirmDeleting] = useState(false);

  useEffect(() => {
    const unsub = subscribeDriveTokenState((has) => {
      setHasGoogleToken(has);
    });
    return () => unsub();
  }, []);

  const loadAllSeoData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [seoRes, auditRes, logsRes, productsRes, crawlRes] = await Promise.all([
        authFetch('/api/admin/seo'),
        authFetch('/api/admin/seo/audit'),
        authFetch('/api/admin/activity-logs?entityTypes=seo&limit=25'),
        authFetch('/api/admin/products'),
        authFetch('/api/admin/seo/crawler/runs?limit=1'),
      ]);

      if (!seoRes.ok) {
        const body = await seoRes.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load SEO configuration.');
      }

      const seoBody = await seoRes.json();
      const loadedSettings: DbSeoSetting[] = seoBody.settings || [];
      const loadedKeywords: DbSeoKeyword[] = seoBody.keywords || [];
      const loadedProducts: DbProduct[] = productsRes.ok
        ? await productsRes.json()
        : [];

      setSettings(loadedSettings);
      setKeywords(loadedKeywords);
      setRedirects(seoBody.redirects || []);
      setAuditHistory(seoBody.auditHistory || []);
      setSnapshots(seoBody.snapshots || []);
      setProducts(loadedProducts);
      setEntityCatalog(
        Array.isArray(seoBody.entityCatalog)
          ? seoBody.entityCatalog
          : buildEntityCatalog({
              settings: loadedSettings,
              products: loadedProducts,
              projects: [],
            })
      );
      setCannibalizationIssues(
        Array.isArray(seoBody.cannibalizationIssues)
          ? seoBody.cannibalizationIssues
          : detectKeywordCannibalization(loadedKeywords, loadedSettings)
      );

      const root =
        loadedSettings.find((s) => s.routePath === '/') ?? loadedSettings[0];
      if (root && root.gscPropertyUrl && !selectedGscSite) {
        setSelectedGscSite(root.gscPropertyUrl);
      }

      setSelectedRouteId((prevId) => {
        const match = loadedSettings.find((s) => s.id === prevId) ?? root;
        return match ? match.id : null;
      });

      if (auditRes.ok) {
        setAudit(await auditRes.json());
      }
      if (logsRes.ok) {
        setSeoLogs(await logsRes.json());
      }
      if (crawlRes.ok) {
        const crawlBody = await crawlRes.json().catch(() => ({}));
        setLatestCrawlRun(Array.isArray(crawlBody.runs) ? crawlBody.runs[0] ?? null : null);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load SEO workspace.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, selectedGscSite]);

  useEffect(() => {
    loadAllSeoData().catch(() => {});
  }, [loadAllSeoData]);

  const googleFetch = useCallback(
    async (url: string, opts: RequestInit = {}) => {
      const token = getDriveAccessToken();
      if (!token) {
        throw new Error('GOOGLE_OAUTH_REQUIRED');
      }
      return authFetch(url, {
        ...opts,
        headers: {
          ...(opts.headers || {}),
          'X-Google-Access-Token': token,
        },
      });
    },
    [authFetch]
  );

  const loadGoogleProperties = useCallback(async () => {
    if (!canEdit || !getDriveAccessToken()) return;
    try {
      const [sitesRes, gaRes] = await Promise.all([
        googleFetch('/api/admin/seo/google/sites'),
        googleFetch('/api/admin/seo/google/ga4-properties'),
      ]);
      if (sitesRes.ok) {
        const sitesBody = await sitesRes.json();
        const sitesList = sitesBody.sites || [];
        setGscSites(sitesList);
        if (sitesList.length > 0 && !selectedGscSite) {
          setSelectedGscSite(sitesList[0].siteUrl);
        }
      }
      if (gaRes.ok) {
        const gaBody = await gaRes.json();
        const propsList = gaBody.properties || [];
        setGa4Properties(propsList);
        if (propsList.length > 0 && !selectedGa4PropId) {
          setSelectedGa4PropId(propsList[0].propertyId);
        }
      }
    } catch {
      // handled when user explicitly triggers sync
    }
  }, [canEdit, googleFetch, selectedGa4PropId, selectedGscSite]);

  useEffect(() => {
    if (hasGoogleToken && canEdit) {
      loadGoogleProperties().catch(() => {});
    }
  }, [hasGoogleToken, canEdit, loadGoogleProperties]);

  const handleConnectGoogleSeo = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setGoogleConnecting(true);
    try {
      const { accessToken } = await googleSignInWithSeo();
      if (!accessToken) {
        setErrorMsg(
          'Google sign-in completed, but no OAuth access token was issued. Please try again and accept Search Console & Analytics permissions.'
        );
        return;
      }
      setStatusMsg(
        'Google Search Console & GA4 OAuth connected (in-memory session token active).'
      );
      await loadGoogleProperties();
    } catch (err: unknown) {
      const friendly = getFriendlyAuthErrorMessage(err);
      setErrorMsg(friendly.message);
    } finally {
      setGoogleConnecting(false);
    }
  };

  const handleSyncGsc = async () => {
    if (!selectedGscSite.trim()) {
      setErrorMsg('Please select or enter a Google Search Console site URL.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    setSyncingGsc(true);
    try {
      const res = await googleFetch('/api/admin/seo/google/gsc-sync', {
        method: 'POST',
        body: JSON.stringify({
          siteUrl: selectedGscSite.trim(),
          dateRange: googleDateRange,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401 && body.code === 'GOOGLE_OAUTH_REQUIRED') {
        throw new Error(
          'Google OAuth session expired or lacks Search Console scope. Click "Sign in with Google" to reconnect.'
        );
      }
      if (!res.ok) {
        throw new Error(body.error || 'Search Console sync failed.');
      }
      setStatusMsg(
        `Synced Search Console (${selectedGscSite}) — ${body.report?.totals?.clicks ?? 0} clicks & ${body.keywordSync?.updatedCount ?? 0} keywords updated.`
      );
      await loadAllSeoData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Search Console sync failed.');
    } finally {
      setSyncingGsc(false);
    }
  };

  const handleSyncGa4 = async () => {
    if (!selectedGa4PropId.trim()) {
      setErrorMsg('Please select or enter a GA4 Numeric Property ID.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    setSyncingGa4(true);
    try {
      const propObj = ga4Properties.find((p) => p.propertyId === selectedGa4PropId);
      const res = await googleFetch('/api/admin/seo/google/ga4-sync', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: selectedGa4PropId.trim(),
          propertyName: propObj?.displayName || `GA4 ${selectedGa4PropId}`,
          dateRange: googleDateRange,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401 && body.code === 'GOOGLE_OAUTH_REQUIRED') {
        throw new Error(
          'Google OAuth session expired or lacks Analytics Read scope. Click "Sign in with Google" to reconnect.'
        );
      }
      if (!res.ok) {
        throw new Error(body.error || 'GA4 sync failed.');
      }
      setStatusMsg(
        `Synced GA4 Property (${body.report?.propertyName || selectedGa4PropId}) — ${body.report?.totals?.activeUsers ?? 0} active users recorded.`
      );
      await loadAllSeoData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'GA4 sync failed.');
    } finally {
      setSyncingGa4(false);
    }
  };

  // Derived snapshots
  const latestGsc = useMemo<GscMetricsSnapshot | null>(() => {
    const row = snapshots.find((s) => s.source === 'gsc');
    if (!row) return null;
    try {
      return JSON.parse(row.metricsJson) as GscMetricsSnapshot;
    } catch {
      return null;
    }
  }, [snapshots]);

  const latestGscRow = useMemo(
    () => snapshots.find((s) => s.source === 'gsc') ?? null,
    [snapshots]
  );

  const latestGa4 = useMemo<Ga4MetricsSnapshot | null>(() => {
    const row = snapshots.find((s) => s.source === 'ga4');
    if (!row) return null;
    try {
      return JSON.parse(row.metricsJson) as Ga4MetricsSnapshot;
    } catch {
      return null;
    }
  }, [snapshots]);

  const latestGa4Row = useMemo(
    () => snapshots.find((s) => s.source === 'ga4') ?? null,
    [snapshots]
  );

  const selectedRoute = useMemo(
    () => settings.find((s) => s.id === selectedRouteId) ?? settings[0],
    [selectedRouteId, settings]
  );

  const rootSeo = useMemo(
    () => settings.find((s) => s.routePath === '/') ?? settings[0],
    [settings]
  );

  const handleGenerateAiDraft = async () => {
    if (!selectedRoute || !canEdit) return;
    setAiGenerating(true);
    setErrorMsg('');
    try {
      const res = await authFetch('/api/admin/seo/ai-generate', {
        method: 'POST',
        body: JSON.stringify({
          routePath: selectedRoute.routePath,
          targetLanguage: aiTargetLang,
          notes: aiNotes,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Failed to generate AI SEO draft.');
      }
      setAiDraft(body);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setAiGenerating(false);
    }
  };

  const applyAiDraftToEditor = async (publishImmediately: boolean) => {
    if (!aiDraft || !selectedRoute) return;
    setAiSavingDraft(true);
    setErrorMsg('');
    try {
      const baseDraft = aiCompareDraft ?? extractOnPagePayloadFromRow(selectedRoute);
      const endpoint = publishImmediately
        ? `/api/admin/seo/${selectedRoute.id}/publish`
        : `/api/admin/seo/${selectedRoute.id}/draft`;
      const res = await authFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          ...baseDraft,
          metaTitle: aiDraft.metaTitle,
          metaDescription: aiDraft.metaDescription,
          focusKeywords: aiDraft.focusKeywords,
          schemaJsonLd: aiDraft.schemaJsonLd,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Failed to apply AI SEO proposal.');
      }
      setAiModalOpen(false);
      setAiDraft(null);
      setStatusMsg(
        publishImmediately
          ? `Applied & published Gemini AI SEO optimization for "${selectedRoute.routePath}".`
          : `Saved Gemini AI proposal as draft for "${selectedRoute.routePath}". Review in On-Page Studio before publishing.`
      );
      await loadAllSeoData();
      if (publishImmediately) {
        await onDataUpdated();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to apply AI draft.');
    } finally {
      setAiSavingDraft(false);
    }
  };

  const handleAddRedirect = async () => {
    if (!newRedirSource.trim() || !canEdit) return;
    setAddingRedir(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await authFetch('/api/admin/seo/redirects', {
        method: 'POST',
        body: JSON.stringify({
          sourcePath: newRedirSource.trim(),
          targetUrl: newRedirTarget.trim(),
          statusCode: newRedirCode,
          notes: newRedirNotes.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to add redirect rule.');
      setNewRedirSource('');
      setNewRedirNotes('');
      setStatusMsg(`Redirect "${body.sourcePath}" is now active.`);
      await loadAllSeoData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create redirect.');
    } finally {
      setAddingRedir(false);
    }
  };

  const handleToggleRedirect = async (rule: DbSeoRedirect) => {
    if (!canEdit) return;
    try {
      const res = await authFetch(`/api/admin/seo/redirects/${rule.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      if (!res.ok) throw new Error('Failed to toggle redirect.');
      await loadAllSeoData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update redirect.');
    }
  };

  const handleInspectUrl = async () => {
    const siteUrl = selectedGscSite.trim() || rootSeo?.gscPropertyUrl?.trim();
    const targetUrl =
      inspectUrlInput.trim() ||
      `${window.location.origin}${selectedRoute?.routePath || '/'}`;
    if (!siteUrl) {
      setErrorMsg('Select or sync a Google Search Console property first.');
      return;
    }
    setInspectingUrl(true);
    setErrorMsg('');
    try {
      const res = await googleFetch('/api/admin/seo/google/inspect-url', {
        method: 'POST',
        body: JSON.stringify({ siteUrl, inspectionUrl: targetUrl }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'URL inspection failed.');
      setInspectResult(body.inspectionResult || body);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error && err.message === 'GOOGLE_OAUTH_REQUIRED'
          ? 'Sign in with Google to run Search Console URL Inspection.'
          : err instanceof Error
            ? err.message
            : 'URL inspection failed.'
      );
    } finally {
      setInspectingUrl(false);
    }
  };

  const handleSubmitSitemap = async () => {
    const siteUrl = selectedGscSite.trim() || rootSeo?.gscPropertyUrl?.trim();
    if (!siteUrl) {
      setErrorMsg('Select a Google Search Console property before submitting sitemap.');
      return;
    }
    setSubmittingSitemap(true);
    setErrorMsg('');
    try {
      const feedpath = `${window.location.origin}/sitemap.xml`;
      const res = await googleFetch('/api/admin/seo/google/submit-sitemap', {
        method: 'POST',
        body: JSON.stringify({ siteUrl, feedpath }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to submit sitemap.');
      setStatusMsg(`Submitted ${feedpath} to Google Search Console.`);
      await loadAllSeoData();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error && err.message === 'GOOGLE_OAUTH_REQUIRED'
          ? 'Sign in with Google first to submit sitemap.'
          : err instanceof Error
            ? err.message
            : 'Sitemap submission failed.'
      );
    } finally {
      setSubmittingSitemap(false);
    }
  };

  const handleRunAudit = async () => {
    if (!canEdit) return;
    setAuditRunning(true);
    setErrorMsg('');
    try {
      const res = await authFetch('/api/admin/seo/audit/run', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Audit failed.');
      setAudit(body);
      setStatusMsg(`Technical SEO audit completed — Score ${body.score}/100 saved.`);
      await loadAllSeoData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run SEO audit.');
    } finally {
      setAuditRunning(false);
    }
  };

  const handleConfirmDelete = async () => {
    setConfirmDeleting(true);
    setErrorMsg('');
    try {
      if (deleteRouteTarget) {
        const res = await authFetch(`/api/admin/seo/${deleteRouteTarget.id}`, {
          method: 'DELETE',
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Failed to delete route.');
        setDeleteRouteTarget(null);
      } else if (deleteKwTarget) {
        const res = await authFetch(`/api/admin/seo/keywords/${deleteKwTarget.id}`, {
          method: 'DELETE',
        });
        if (!res.ok) throw new Error('Failed to delete keyword.');
        setDeleteKwTarget(null);
      } else if (deleteRedirTarget) {
        const res = await authFetch(`/api/admin/seo/redirects/${deleteRedirTarget.id}`, {
          method: 'DELETE',
        });
        if (!res.ok) throw new Error('Failed to delete redirect.');
        setDeleteRedirTarget(null);
      }
      await loadAllSeoData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete operation failed.');
    } finally {
      setConfirmDeleting(false);
    }
  };

  const indexableRoutesCount = useMemo(
    () => settings.filter((s) => !s.noindex && !s.routePath.includes('#')).length,
    [settings]
  );

  const previewOrigin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://marassibrickegypt.com';

  if (loading && settings.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500">
        Loading Enterprise SEO Command Center...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900">SEO Command Center</h1>
            <span className="px-2 py-0.5 text-[11px] font-medium bg-[#0F2942] text-white rounded">
              SSR + Schema + Google OAuth
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Server-side meta &amp; JSON-LD injection, Search Console &amp; GA4 OAuth sync,
            301 redirects, and Gemini AI optimization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('audits')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#0F2942]" />
            <span>HTTP Crawler Audit</span>
          </button>

          {canEdit && !hasGoogleToken && (
            <GoogleSignInButton
              onClick={handleConnectGoogleSeo}
              disabled={googleConnecting}
              label={googleConnecting ? 'Connecting Google...' : 'Sign in with Google'}
              className="!py-1.5 !px-3 !text-xs"
            />
          )}

          {canEdit && hasGoogleToken && (
            <button
              type="button"
              onClick={handleConnectGoogleSeo}
              disabled={googleConnecting}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md hover:bg-emerald-100 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Google OAuth Connected</span>
            </button>
          )}
        </div>
      </div>

      {/* Role Notice Banner */}
      {!canEdit && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-md flex items-center gap-2.5 text-xs text-amber-800">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            Read-Only Mode (Sales Manager): You may inspect SEO health scores, SERP
            metadata, keyword rankings, and synced reports. Contact an Administrator or
            Super Admin to publish changes.
          </span>
        </div>
      )}

      {/* Alerts */}
      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-md flex items-center justify-between gap-3 text-xs text-rose-700">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md flex items-center justify-between gap-3 text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{statusMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMsg('')}
            className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
        {SEO_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#0F2942] text-[#0F2942] font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & GOOGLE CONNECT */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
              <div className="text-xs font-medium text-slate-500">
                Real HTTP Crawl Health
              </div>
              {latestCrawlRun ? (
                <>
                  <div className="flex items-baseline justify-between">
                    <div className="text-2xl font-bold text-[#0F2942] tabular-nums">
                      {latestCrawlRun.pagesCrawled}
                      <span className="text-xs font-normal text-slate-500 ms-1.5">
                        pages crawled
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-bold uppercase ${
                        latestCrawlRun.criticalCount > 0
                          ? 'text-rose-700'
                          : latestCrawlRun.highCount > 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {latestCrawlRun.criticalCount} Crit · {latestCrawlRun.highCount} High
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Avg TTFB {latestCrawlRun.avgTtfbMs} ms ·{' '}
                    {formatDateTimeShort(
                      latestCrawlRun.completedAt || latestCrawlRun.startedAt
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums">—</div>
                  <div className="text-[11px] text-slate-500">
                    No live crawl run yet · Open Technical Audits tab
                  </div>
                </>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1.5">
              <div className="text-xs font-medium text-slate-500">
                Indexable URLs &amp; Redirects
              </div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">
                {indexableRoutesCount + products.filter((p) => p.isPublished).length}
              </div>
              <div className="text-[11px] text-slate-500">
                {indexableRoutesCount} routes +{' '}
                {products.filter((p) => p.isPublished).length} products ·{' '}
                {redirects.filter((r) => r.isActive).length} active redirects
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1.5">
              <div className="text-xs font-medium text-slate-500">
                GSC Clicks / Impressions
              </div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">
                {latestGsc ? latestGsc.totals.clicks.toLocaleString() : '—'}
                <span className="text-xs font-normal text-slate-400 ms-2">
                  / {latestGsc ? latestGsc.totals.impressions.toLocaleString() : '—'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                {latestGscRow
                  ? `CTR ${latestGsc?.totals.ctr}% · Pos ${latestGsc?.totals.position}`
                  : 'Sync Search Console below'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1.5">
              <div className="text-xs font-medium text-slate-500">
                GA4 Users &amp; Conversions
              </div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums">
                {latestGa4 ? latestGa4.totals.activeUsers.toLocaleString() : '—'}
                <span className="text-xs font-normal text-emerald-700 ms-2">
                  ({latestGa4 ? latestGa4.totals.conversions : 0} conv)
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                {latestGa4Row
                  ? `Synced ${formatDateTimeShort(latestGa4Row.syncedAt)}`
                  : `Tag ${rootSeo?.ga4MeasurementId || 'G-L7QY655X25'} active`}
              </div>
            </div>
          </div>

          {/* Google Search Console & GA4 OAuth Control Panel */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Google Search Console &amp; GA4 Live OAuth Sync
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  OAuth access tokens stay strictly in browser memory; synced metrics
                  snapshots are stored in PostgreSQL for team review.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={googleDateRange}
                  onChange={(e) =>
                    setGoogleDateRange(e.target.value as '7d' | '28d' | '90d')
                  }
                  disabled={!canEdit}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="7d">Last 7 days</option>
                  <option value="28d">Last 28 days</option>
                  <option value="90d">Last 90 days</option>
                </select>
              </div>
            </div>

            {!hasGoogleToken && canEdit ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-800">
                    Connect Google Account for Search Console &amp; GA4 Data
                  </div>
                  <p className="text-xs text-slate-500">
                    Authorize read/manage scopes for your verified property (`{rootSeo?.gscPropertyUrl || 'sc-domain:marassibrickegypt.com'}`).
                  </p>
                </div>
                <GoogleSignInButton
                  onClick={handleConnectGoogleSeo}
                  disabled={googleConnecting}
                  label={googleConnecting ? 'Authorizing...' : 'Sign in with Google'}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* GSC Box */}
                <div className="p-4 border border-slate-200 rounded-md bg-slate-50/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F2942]">
                      Google Search Console Property
                    </span>
                    {latestGscRow && (
                      <span className="text-[11px] text-slate-500">
                        Last sync: {formatDateTimeShort(latestGscRow.syncedAt)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {gscSites.length > 0 ? (
                      <select
                        value={selectedGscSite}
                        onChange={(e) => setSelectedGscSite(e.target.value)}
                        disabled={!canEdit}
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        {gscSites.map((s) => (
                          <option key={s.siteUrl} value={s.siteUrl}>
                            {s.siteUrl} ({s.permissionLevel})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={selectedGscSite}
                        onChange={(e) => setSelectedGscSite(e.target.value)}
                        disabled={!canEdit}
                        placeholder="https://marassibrickegypt.com/ or sc-domain:..."
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={handleSyncGsc}
                        disabled={syncingGsc}
                        className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
                      >
                        {syncingGsc ? 'Syncing...' : 'Sync GSC'}
                      </button>
                    )}
                  </div>
                </div>

                {/* GA4 Box */}
                <div className="p-4 border border-slate-200 rounded-md bg-slate-50/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F2942]">
                      Google Analytics 4 Property
                    </span>
                    {latestGa4Row && (
                      <span className="text-[11px] text-slate-500">
                        Last sync: {formatDateTimeShort(latestGa4Row.syncedAt)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ga4Properties.length > 0 ? (
                      <select
                        value={selectedGa4PropId}
                        onChange={(e) => setSelectedGa4PropId(e.target.value)}
                        disabled={!canEdit}
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        {ga4Properties.map((p) => (
                          <option key={p.propertyId} value={p.propertyId}>
                            {p.displayName} ({p.propertyId})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={selectedGa4PropId}
                        onChange={(e) => setSelectedGa4PropId(e.target.value)}
                        disabled={!canEdit}
                        placeholder="Numeric GA4 Property ID (e.g. 412345678)"
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={handleSyncGa4}
                        disabled={syncingGa4}
                        className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
                      >
                        {syncingGa4 ? 'Syncing...' : 'Sync GA4'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* GSC Daily Performance Chart + Tables */}
          {latestGsc && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Organic Impressions &amp; Clicks ({latestGsc.startDate} –{' '}
                    {latestGsc.endDate})
                  </h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    Avg Position: {latestGsc.totals.position}
                  </span>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={latestGsc.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="impressions"
                        stroke="#94A3B8"
                        fill="#E2E8F0"
                        name="Impressions"
                      />
                      <Area
                        type="monotone"
                        dataKey="clicks"
                        stroke="#0F2942"
                        fill="#C59B27"
                        fillOpacity={0.35}
                        name="Clicks"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Top Search Queries (GSC)
                </h3>
                <div className="overflow-x-auto max-h-64">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 text-left">
                        <th className="py-2 font-medium">Query</th>
                        <th className="py-2 font-medium text-right">Clicks</th>
                        <th className="py-2 font-medium text-right">Impr</th>
                        <th className="py-2 font-medium text-right">Pos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {latestGsc.topQueries.slice(0, 10).map((q) => (
                        <tr key={q.query}>
                          <td className="py-2 font-medium text-slate-800">{q.query}</td>
                          <td className="py-2 text-right tabular-nums">{q.clicks}</td>
                          <td className="py-2 text-right tabular-nums text-slate-500">
                            {q.impressions}
                          </td>
                          <td className="py-2 text-right tabular-nums text-[#0F2942] font-semibold">
                            {q.position}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* GA4 Organic Channels & Landing Pages Snapshot */}
          {latestGa4 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  GA4 Organic Landing Pages
                </h3>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-left">
                      <th className="py-2 font-medium">Landing Page</th>
                      <th className="py-2 font-medium text-right">Sessions</th>
                      <th className="py-2 font-medium text-right">Engagement</th>
                      <th className="py-2 font-medium text-right">Conv</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {latestGa4.organicLandingPages.slice(0, 8).map((lp) => (
                      <tr key={lp.pagePath}>
                        <td className="py-2 font-mono text-[11px] text-slate-800 truncate max-w-[220px]">
                          {lp.pagePath}
                        </td>
                        <td className="py-2 text-right tabular-nums">{lp.sessions}</td>
                        <td className="py-2 text-right tabular-nums">
                          {lp.engagementRate}%
                        </td>
                        <td className="py-2 text-right tabular-nums font-semibold text-emerald-700">
                          {lp.conversions}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  GA4 Acquisition Channels ({latestGa4.dateRange})
                </h3>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-left">
                      <th className="py-2 font-medium">Channel Group</th>
                      <th className="py-2 font-medium text-right">Sessions</th>
                      <th className="py-2 font-medium text-right">Active Users</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {latestGa4.channels.map((ch) => (
                      <tr key={ch.channel}>
                        <td className="py-2 font-medium text-slate-800">{ch.channel}</td>
                        <td className="py-2 text-right tabular-nums">{ch.sessions}</td>
                        <td className="py-2 text-right tabular-nums text-slate-600">
                          {ch.activeUsers}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ON-PAGE SEO STUDIO */}
      {activeTab === 'pages' && (
        <SeoOnPageStudioTab
          authFetch={authFetch}
          canEdit={canEdit}
          settings={settings}
          entityCatalog={entityCatalog}
          selectedRouteId={selectedRoute?.id ?? null}
          onSelectRouteId={setSelectedRouteId}
          onDataReload={loadAllSeoData}
          onPublishBroadcast={onDataUpdated}
          onOpenAiOptimizer={(route, currentDraft) => {
            setSelectedRouteId(route.id);
            setAiCompareDraft(currentDraft);
            setAiDraft(null);
            setAiModalOpen(true);
          }}
          onRequestDeleteRoute={(route) => setDeleteRouteTarget(route)}
          onStatus={setStatusMsg}
          onError={setErrorMsg}
        />
      )}

      {/* TAB 2B: GEMINI SEO ASSISTANT */}
      {activeTab === 'gemini-assistant' && (
        <SeoGeminiAssistantTab
          authFetch={authFetch}
          canEdit={canEdit}
          entityCatalog={entityCatalog}
          onDataReload={async () => {
            await loadAllSeoData();
            await onDataUpdated();
          }}
          onStatus={setStatusMsg}
          onError={setErrorMsg}
        />
      )}

      {/* TAB 3: KEYWORDS MANAGER */}
      {activeTab === 'keywords' && (
        <SeoKeywordsManagerTab
          authFetch={authFetch}
          canEdit={canEdit}
          keywords={keywords}
          entityCatalog={entityCatalog}
          cannibalizationIssues={cannibalizationIssues}
          onDataReload={loadAllSeoData}
          onRequestDeleteKeyword={(kw) => setDeleteKwTarget(kw)}
          onStatus={setStatusMsg}
          onError={setErrorMsg}
        />
      )}

      {/* TAB 3B: RANK TRACKING & DROP ALERTS */}
      {activeTab === 'rank-tracking' && (
        <SeoRankTrackingTab
          authFetch={authFetch}
          canEdit={canEdit}
          keywords={keywords}
          selectedGscSite={selectedGscSite}
          hasGoogleToken={hasGoogleToken}
          onStatus={setStatusMsg}
          onError={setErrorMsg}
        />
      )}

      {/* TAB 3C: COMPETITOR ANALYSIS & KEYWORD GAP */}
      {activeTab === 'competitors' && (
        <SeoCompetitorAnalysisTab
          authFetch={authFetch}
          canEdit={canEdit}
          settings={settings}
          onStatus={setStatusMsg}
          onError={setErrorMsg}
        />
      )}

      {/* TAB 3D: BACKLINKS MANAGER */}
      {activeTab === 'backlinks' && (
        <SeoBacklinksManagerTab
          authFetch={authFetch}
          canEdit={canEdit}
          onStatus={setStatusMsg}
          onError={setErrorMsg}
        />
      )}

      {/* TAB 4: REDIRECTS & CRAWL CONTROL */}
      {activeTab === 'crawl' && (
        <div className="space-y-6">
          {/* Redirects Manager */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#0F2942]" />
                  <span>301 / 302 / 410 URL Redirects Manager</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Preserves search equity when slugs change or legacy URLs are retired.
                  Loop &amp; protected-path checks are enforced automatically.
                </p>
              </div>
            </div>

            {canEdit && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
                <input
                  type="text"
                  value={newRedirSource}
                  onChange={(e) => setNewRedirSource(e.target.value)}
                  placeholder="/old-product-url"
                  className="sm:col-span-3 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono"
                />
                <input
                  type="text"
                  value={newRedirTarget}
                  onChange={(e) => setNewRedirTarget(e.target.value)}
                  disabled={newRedirCode === 410}
                  placeholder="/products/solid-standard"
                  className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono disabled:bg-slate-100"
                />
                <select
                  value={newRedirCode}
                  onChange={(e) => setNewRedirCode(Number(e.target.value))}
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value={301}>301 Permanent</option>
                  <option value={302}>302 Temporary</option>
                  <option value={410}>410 Gone</option>
                </select>
                <input
                  type="text"
                  value={newRedirNotes}
                  onChange={(e) => setNewRedirNotes(e.target.value)}
                  placeholder="Note (optional)"
                  className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                />
                <button
                  type="button"
                  disabled={addingRedir || !newRedirSource.trim()}
                  onClick={handleAddRedirect}
                  className="sm:col-span-1 px-3 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
                >
                  {addingRedir ? '...' : 'Add'}
                </button>
              </div>
            )}

            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Source Path</th>
                    <th className="px-4 py-2.5 font-medium">Destination</th>
                    <th className="px-4 py-2.5 font-medium">Code</th>
                    <th className="px-4 py-2.5 font-medium text-right">Hits</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    {canEdit && <th className="px-4 py-2.5 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {redirects.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit ? 6 : 5}
                        className="px-4 py-8 text-center text-slate-400"
                      >
                        No custom redirect rules configured yet.
                      </td>
                    </tr>
                  ) : (
                    redirects.map((rule) => (
                      <tr key={rule.id}>
                        <td className="px-4 py-2.5 font-mono text-[11px] font-medium text-slate-800">
                          {rule.sourcePath}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                            <span>{rule.statusCode === 410 ? '410 Gone' : rule.targetUrl}</span>
                          </span>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums font-semibold">
                          {rule.statusCode}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {rule.hitsCount}
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => handleToggleRedirect(rule)}
                            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                              rule.isActive
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            } ${canEdit ? 'cursor-pointer' : ''}`}
                          >
                            {rule.isActive ? 'Active' : 'Paused'}
                          </button>
                        </td>
                        {canEdit && (
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setDeleteRedirTarget(rule)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Safe Robots.txt Governance & Verified XML Sitemap Inspector */}
          <SeoRobotsSitemapControl
            authFetch={authFetch}
            canEdit={canEdit}
            previewOrigin={previewOrigin}
            submittingSitemap={submittingSitemap}
            onSubmitSitemap={handleSubmitSitemap}
            onStatus={setStatusMsg}
            onError={setErrorMsg}
          />

          {/* GSC URL Inspection */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Google Search Console Live URL Inspector
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Verify Google&apos;s live indexing verdict, canonical choice, and crawl
                state for any URL.
              </p>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={inspectUrlInput}
                onChange={(e) => setInspectUrlInput(e.target.value)}
                placeholder={`${previewOrigin}/products/solid-standard`}
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono"
              />
              {canEdit && (
                <button
                  type="button"
                  disabled={inspectingUrl}
                  onClick={handleInspectUrl}
                  className="px-3.5 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
                >
                  {inspectingUrl ? 'Inspecting...' : 'Inspect URL'}
                </button>
              )}
            </div>

            {inspectResult ? (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2 text-xs">
                {(() => {
                  const idx = (
                    inspectResult as {
                      indexStatusResult?: Record<string, string>;
                    }
                  ).indexStatusResult;
                  if (!idx) {
                    return (
                      <pre className="text-[11px] overflow-x-auto">
                        {JSON.stringify(inspectResult, null, 2)}
                      </pre>
                    );
                  }
                  return (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <div className="text-slate-400">Verdict</div>
                        <div className="font-semibold text-slate-900">
                          {idx.verdict || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Coverage</div>
                        <div className="font-semibold text-slate-900">
                          {idx.coverageState || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Robots.txt</div>
                        <div>{idx.robotsTxtState || '—'}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Last Crawl</div>
                        <div>{idx.lastCrawlTime || '—'}</div>
                      </div>
                      <div className="col-span-2">
                        <div className="text-slate-400">Google Canonical</div>
                        <div className="font-mono text-[11px] break-all">
                          {idx.googleCanonical || '—'}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="p-5 border border-dashed border-slate-200 rounded-md text-center text-xs text-slate-400">
                Enter a full URL above and click &quot;Inspect URL&quot; after
                connecting Google OAuth.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: TECHNICAL AUDITS & HISTORY (REAL HTTP CRAWLER + CHANGE LOG) */}
      {activeTab === 'audits' && (
        <div className="space-y-6">
          <SeoTechnicalAuditTab
            authFetch={authFetch}
            canEdit={canEdit}
            legacyAudit={audit}
            legacyAuditHistory={auditHistory}
            onRunLegacyAudit={handleRunAudit}
            legacyAuditRunning={auditRunning}
            onStatus={setStatusMsg}
            onError={setErrorMsg}
            onCrawlFinished={loadAllSeoData}
          />

          {/* SEO Activity Logs */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#C59B27]" />
              <span>SEO Audit &amp; Change Log</span>
            </h3>
            {seoLogs.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No SEO changes logged yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {seoLogs.map((log) => (
                  <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900">{log.action}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeShort(log.createdAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {log.entityLabel} ·{' '}
                      <span className="text-slate-400">{log.actorEmail}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: GOOGLE INTEGRATIONS CENTER (GSC, GA4, PAGESPEED, GTM) */}
      {activeTab === 'integrations' && (
        <SeoIntegrationsCenterTab
          authFetch={authFetch}
          canEdit={canEdit}
          onStatus={setStatusMsg}
          onError={setErrorMsg}
          onDataUpdated={onDataUpdated}
        />
      )}

      {/* Gemini AI SEO Review & Side-by-Side Diff Modal */}
      {aiModalOpen && selectedRoute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C59B27]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Gemini AI SEO Optimizer — Review &amp; Diff ({selectedRoute.routePath})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Language Focus
                  </label>
                  <select
                    value={aiTargetLang}
                    onChange={(e) =>
                      setAiTargetLang(
                        e.target.value as 'bilingual' | 'ar' | 'en'
                      )
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="bilingual">Arabic Primary + English Terms</option>
                    <option value="ar">Arabic Only</option>
                    <option value="en">English Primary</option>
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Optimization Goal / Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={aiNotes}
                    onChange={(e) => setAiNotes(e.target.value)}
                    placeholder="Focus on North Coast mega-projects and factory direct supply..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <button
                  type="button"
                  disabled={aiGenerating}
                  onClick={handleGenerateAiDraft}
                  className="px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
                >
                  {aiGenerating ? 'Generating Draft...' : 'Generate Proposal'}
                </button>
              </div>

              {aiDraft && (
                <div className="space-y-4 pt-2 border-t border-slate-200">
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-900">
                    <span className="font-semibold">AI Strategy Rationale: </span>
                    {aiDraft.rationale}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                      <div className="font-semibold text-slate-600 uppercase tracking-wider text-[11px]">
                        Current Metadata
                      </div>
                      {(() => {
                        const baseline =
                          aiCompareDraft ?? extractOnPagePayloadFromRow(selectedRoute);
                        return (
                          <>
                            <div>
                              <span className="text-slate-400">Title: </span>
                              <span className="text-slate-800">
                                {baseline.metaTitle || '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">Description: </span>
                              <span className="text-slate-800">
                                {baseline.metaDescription || '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">Keywords: </span>
                              <span className="text-slate-800">
                                {baseline.focusKeywords || '—'}
                              </span>
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    <div className="p-3.5 bg-emerald-50/40 border border-emerald-200 rounded-md space-y-2">
                      <div className="font-semibold text-emerald-800 uppercase tracking-wider text-[11px]">
                        Gemini AI Proposal
                      </div>
                      <div>
                        <span className="text-emerald-700">Title ({aiDraft.metaTitle.length}c): </span>
                        <span className="font-medium text-slate-900">
                          {aiDraft.metaTitle}
                        </span>
                      </div>
                      <div>
                        <span className="text-emerald-700">
                          Description ({aiDraft.metaDescription.length}c):{' '}
                        </span>
                        <span className="text-slate-900">{aiDraft.metaDescription}</span>
                      </div>
                      <div>
                        <span className="text-emerald-700">Keywords: </span>
                        <span className="text-slate-900">{aiDraft.focusKeywords}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#0F2942]" />
                      <span>Proposed Schema.org JSON-LD</span>
                    </div>
                    <pre
                      dir="ltr"
                      className="p-3 bg-slate-50 border border-slate-200 rounded-md text-[11px] font-mono overflow-x-auto max-h-48"
                    >
                      {aiDraft.schemaJsonLd}
                    </pre>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              {aiDraft && (
                <>
                  <button
                    type="button"
                    disabled={aiSavingDraft}
                    onClick={() => applyAiDraftToEditor(false)}
                    className="px-3.5 py-1.5 text-xs font-medium bg-white border border-[#0F2942] text-[#0F2942] rounded-md cursor-pointer disabled:opacity-50"
                  >
                    {aiSavingDraft ? 'Saving...' : 'Save as Draft'}
                  </button>
                  <button
                    type="button"
                    disabled={aiSavingDraft}
                    onClick={() => applyAiDraftToEditor(true)}
                    className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
                  >
                    {aiSavingDraft ? 'Publishing...' : 'Apply & Publish Now'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteRouteTarget || deleteKwTarget || deleteRedirTarget)}
        title={
          deleteRouteTarget
            ? `Delete SEO Route "${deleteRouteTarget.routePath}"?`
            : deleteKwTarget
              ? `Remove Keyword "${deleteKwTarget.keyword}"?`
              : `Delete Redirect "${deleteRedirTarget?.sourcePath}"?`
        }
        message="This item will be permanently removed from PostgreSQL."
        confirmLabel="Delete"
        danger={true}
        loading={confirmDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteRouteTarget(null);
          setDeleteKwTarget(null);
          setDeleteRedirTarget(null);
        }}
      />
    </div>
  );
}
