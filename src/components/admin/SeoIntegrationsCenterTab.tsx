import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Gauge,
  Globe,
  RefreshCw,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Unplug,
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
import type {
  IntegrationProviderId,
  PageSpeedRunResult,
  SeoIntegrationsOverviewPayload,
  TagVerificationReport,
  TrackingMode,
} from '../../types/marassi';
import {
  GoogleSignInButton,
  formatDateTimeShort,
  type AuthFetchFn,
} from './AdminUi';

interface SeoIntegrationsCenterTabProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
  onDataUpdated: () => Promise<void>;
}

type GscSubTab = 'queries' | 'pages' | 'country' | 'device' | 'appearance' | 'inspect';

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'connected':
    case 'healthy':
    case 'success':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'quota_exceeded':
    case 'auth_required':
    case 'warning':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'error':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function scoreColorClass(score: number | null): string {
  if (score === null) return 'text-slate-400';
  if (score >= 90) return 'text-emerald-700';
  if (score >= 50) return 'text-amber-700';
  return 'text-rose-700';
}

export function SeoIntegrationsCenterTab({
  authFetch,
  canEdit,
  onStatus,
  onError,
  onDataUpdated,
}: SeoIntegrationsCenterTabProps) {
  const [payload, setPayload] = useState<SeoIntegrationsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(() =>
    Boolean(getDriveAccessToken())
  );

  // Properties fetched live on OAuth connect
  const [gscSites, setGscSites] = useState<
    Array<{ siteUrl: string; permissionLevel: string }>
  >([]);
  const [ga4Properties, setGa4Properties] = useState<
    Array<{ propertyId: string; displayName: string; accountName: string }>
  >([]);

  // Editable settings form state
  const [gscPropertyUrl, setGscPropertyUrl] = useState('');
  const [gscSchedule, setGscSchedule] = useState<'daily' | 'manual'>('daily');
  const [ga4PropertyId, setGa4PropertyId] = useState('');
  const [ga4PropertyName, setGa4PropertyName] = useState('');
  const [ga4MeasurementId, setGa4MeasurementId] = useState('G-L7QY655X25');
  const [ga4Schedule, setGa4Schedule] = useState<'daily' | 'manual'>('daily');
  const [gtmContainerId, setGtmContainerId] = useState('');
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('ga4_only');
  const [psiTargetUrl, setPsiTargetUrl] = useState('');
  const [psiSchedule, setPsiSchedule] = useState<'daily' | 'manual'>('daily');
  const [psiApiKeyInput, setPsiApiKeyInput] = useState('');

  // Filters & interactive controls
  const [dateRange, setDateRange] = useState<'7d' | '28d' | '90d'>('28d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [gscSubTab, setGscSubTab] = useState<GscSubTab>('queries');
  const [inspectUrl, setInspectUrl] = useState('');
  const [inspectResult, setInspectResult] = useState<Record<string, unknown> | null>(
    null
  );

  // Busy states
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncingProvider, setSyncingProvider] = useState<string | null>(null);
  const [runningPsi, setRunningPsi] = useState(false);
  const [verifyingTags, setVerifyingTags] = useState(false);
  const [tagReport, setTagReport] = useState<TagVerificationReport | null>(null);
  const [clearingLogs, setClearingLogs] = useState(false);

  useEffect(() => {
    const unsub = subscribeDriveTokenState((has) => setHasGoogleToken(has));
    return () => unsub();
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/seo/integrations');
      const body = (await res.json().catch(() => ({}))) as SeoIntegrationsOverviewPayload & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Failed to load SEO Integrations Center.');
      }
      setPayload(body);
      const { gsc, ga4, pagespeed, gtm } = body.integrations;
      setGscPropertyUrl(gsc.propertyId || '');
      setGscSchedule(gsc.syncSchedule || 'daily');
      setGa4PropertyId(ga4.propertyId || '');
      setGa4PropertyName(ga4.propertyName || '');
      setGa4MeasurementId(gtm.measurementId || ga4.measurementId || 'G-L7QY655X25');
      setGa4Schedule(ga4.syncSchedule || 'daily');
      setGtmContainerId(gtm.containerId || '');
      setTrackingMode(gtm.trackingMode || 'ga4_only');
      setPsiTargetUrl(pagespeed.targetUrl || `${body.envFlags.appUrl}/`);
      setPsiSchedule(pagespeed.syncSchedule || 'daily');
      if (!inspectUrl) {
        setInspectUrl(`${body.envFlags.appUrl}/`);
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to load integrations.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, inspectUrl, onError]);

  useEffect(() => {
    loadOverview().catch(() => {});
  }, [loadOverview]);

  const authGoogleFetch = useCallback(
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

  // When session already has an active Google token, list properties dynamically
  const probePropertiesIfConnected = useCallback(async () => {
    if (!canEdit || !getDriveAccessToken()) return;
    try {
      const [sRes, gRes] = await Promise.all([
        authGoogleFetch('/api/admin/seo/google/sites'),
        authGoogleFetch('/api/admin/seo/google/ga4-properties'),
      ]);
      if (sRes.ok) {
        const b = await sRes.json();
        setGscSites(b.sites || []);
      }
      if (gRes.ok) {
        const b = await gRes.json();
        setGa4Properties(b.properties || []);
      }
    } catch {
      // handled when user explicitly triggers connect/sync
    }
  }, [authGoogleFetch, canEdit]);

  useEffect(() => {
    if (hasGoogleToken && canEdit) {
      probePropertiesIfConnected().catch(() => {});
    }
  }, [hasGoogleToken, canEdit, probePropertiesIfConnected]);

  const handleConnectGoogle = async () => {
    if (!canEdit) return;
    setConnecting(true);
    onError('');
    onStatus('');
    try {
      const { accessToken } = await googleSignInWithSeo();
      if (!accessToken) {
        throw new Error(
          'Google sign-in completed, but no OAuth access token was issued. Approve Search Console & Analytics scopes.'
        );
      }
      const res = await authFetch('/api/admin/seo/integrations/connect', {
        method: 'POST',
        headers: {
          'X-Google-Access-Token': accessToken,
        },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Failed to verify Google OAuth scopes.');
      }
      setGscSites(body.gscSites || []);
      setGa4Properties(body.ga4Properties || []);
      onStatus(
        `Google OAuth verified for ${body.verification?.email || 'your account'} — ${
          (body.gscSites || []).length
        } Search Console properties & ${(body.ga4Properties || []).length} GA4 properties found.`
      );
      await loadOverview();
    } catch (err: unknown) {
      const friendly = getFriendlyAuthErrorMessage(err);
      onError(friendly.message || (err instanceof Error ? err.message : 'OAuth connect failed.'));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async (provider: 'gsc' | 'ga4' | 'all') => {
    if (!canEdit) return;
    setDisconnecting(provider);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/integrations/disconnect', {
        method: 'POST',
        body: JSON.stringify({ provider }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Disconnect failed.');
      onStatus(`Disconnected ${provider === 'all' ? 'Google OAuth providers' : provider.toUpperCase()}.`);
      await loadOverview();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to disconnect.');
    } finally {
      setDisconnecting(null);
    }
  };

  const handleSaveSettings = async (clearPsiKey = false) => {
    if (!canEdit) return;
    const cleanGa4 = ga4MeasurementId.trim().toUpperCase();
    const cleanGtm = gtmContainerId.trim().toUpperCase();

    if (cleanGa4 && !/^G-[A-Z0-9]{4,20}$/i.test(cleanGa4)) {
      onError('GA4 Measurement ID must begin with "G-" (do not enter GTM- here).');
      return;
    }
    if (cleanGtm && !/^GTM-[A-Z0-9]{4,20}$/i.test(cleanGtm)) {
      onError('GTM Container ID must begin with "GTM-" (do not enter G- here).');
      return;
    }
    if (trackingMode !== 'ga4_only' && !cleanGtm) {
      onError('Enter a valid GTM Container ID (GTM-...) before enabling GTM tracking mode.');
      return;
    }

    setSavingSettings(true);
    onError('');
    onStatus('');
    try {
      const selectedPropObj = ga4Properties.find((p) => p.propertyId === ga4PropertyId);
      const res = await authFetch('/api/admin/seo/integrations/settings', {
        method: 'PUT',
        body: JSON.stringify({
          gscPropertyUrl,
          gscSchedule,
          ga4PropertyId,
          ga4PropertyName: selectedPropObj?.displayName || ga4PropertyName,
          ga4MeasurementId: cleanGa4,
          ga4Schedule,
          gtmContainerId: cleanGtm,
          trackingMode,
          psiTargetUrl,
          psiSchedule,
          psiApiKey: psiApiKeyInput.trim() || undefined,
          clearPsiApiKey: clearPsiKey,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to save integration settings.');
      setPsiApiKeyInput('');
      onStatus('SEO integration settings & tracking governance saved cleanly.');
      await loadOverview();
      await onDataUpdated();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncProvider = async (
    provider: 'gsc' | 'ga4' | 'pagespeed' | 'all'
  ) => {
    if (!canEdit) return;
    setSyncingProvider(provider);
    onError('');
    onStatus('');
    try {
      const token = getDriveAccessToken();
      if ((provider === 'gsc' || provider === 'ga4') && !token) {
        throw new Error(
          'Google OAuth sign-in is required before syncing Search Console or GA4. Click "Sign in with Google".'
        );
      }
      const res = await authFetch('/api/admin/seo/integrations/sync-now', {
        method: 'POST',
        headers: token ? { 'X-Google-Access-Token': token } : undefined,
        body: JSON.stringify({
          provider,
          siteUrl: gscPropertyUrl,
          propertyId: ga4PropertyId,
          propertyName: ga4PropertyName,
          targetUrl: psiTargetUrl,
          dateRange,
          startDate: customStart || undefined,
          endDate: customEnd || undefined,
          bypassCache: true,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Sync request failed.');

      const results = (body.results || {}) as Record<
        string,
        { ok: boolean; message: string }
      >;
      const failures = Object.entries(results)
        .filter(([, r]) => !r.ok)
        .map(([k, r]) => `${k.toUpperCase()}: ${r.message}`);

      if (failures.length > 0 && failures.length === Object.keys(results).length) {
        onError(failures.join(' | '));
      } else if (failures.length > 0) {
        onStatus(`Partial sync finished. Notices: ${failures.join(' | ')}`);
      } else {
        onStatus(`Live sync succeeded (${provider.toUpperCase()}).`);
      }
      await loadOverview();
      await onDataUpdated();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Sync failed.');
      await loadOverview().catch(() => {});
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleRunPageSpeedNow = async () => {
    if (!canEdit) return;
    setRunningPsi(true);
    onError('');
    onStatus('');
    try {
      const res = await authFetch('/api/admin/seo/integrations/pagespeed/run', {
        method: 'POST',
        body: JSON.stringify({
          targetUrl: psiTargetUrl.trim(),
          bypassCache: true,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        run?: PageSpeedRunResult;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'PageSpeed Insights test failed.');
      }
      onStatus(
        `PageSpeed Insights completed: Mobile ${body.run?.mobilePerformance ?? '—'}/100 · Desktop ${body.run?.desktopPerformance ?? '—'}/100 · SEO ${body.run?.seoScore ?? '—'}/100.`
      );
      await loadOverview();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'PageSpeed Insights failed.');
      await loadOverview().catch(() => {});
    } finally {
      setRunningPsi(false);
    }
  };

  const handleInspectUrl = async () => {
    if (!gscPropertyUrl.trim()) {
      onError('Select or save a Search Console Property before inspecting URLs.');
      return;
    }
    setSyncingProvider('inspect');
    onError('');
    try {
      const res = await authGoogleFetch('/api/admin/seo/google/inspect-url', {
        method: 'POST',
        body: JSON.stringify({
          siteUrl: gscPropertyUrl.trim(),
          inspectionUrl: inspectUrl.trim() || `${window.location.origin}/`,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'URL Inspection failed.');
      setInspectResult(body.inspectionResult || body);
    } catch (err: unknown) {
      onError(
        err instanceof Error && err.message === 'GOOGLE_OAUTH_REQUIRED'
          ? 'Sign in with Google first to use URL Inspection API.'
          : err instanceof Error
            ? err.message
            : 'URL Inspection failed.'
      );
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleVerifyLiveTags = async () => {
    setVerifyingTags(true);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/integrations/verify-tags?path=/');
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Tag verification failed.');
      setTagReport(body as TagVerificationReport);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to verify tags.');
    } finally {
      setVerifyingTags(false);
    }
  };

  const handleClearLogs = async () => {
    if (!canEdit) return;
    setClearingLogs(true);
    try {
      const res = await authFetch('/api/admin/seo/integrations/logs/clear', {
        method: 'POST',
      });
      if (res.ok) {
        await loadOverview();
      }
    } finally {
      setClearingLogs(false);
    }
  };

  if (loading && !payload) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-500">
        Loading SEO Integrations Center...
      </div>
    );
  }

  const integrations = payload?.integrations;
  const gsc = payload?.latestGsc;
  const ga4 = payload?.latestGa4;
  const latestPsi =
    payload?.pageSpeedHistory.find((r) => r.status === 'completed') ??
    payload?.pageSpeedHistory[0] ??
    null;

  const providerCards: Array<{
    id: IntegrationProviderId;
    title: string;
    subtitle: string;
    propertyLabel: string;
  }> = [
    {
      id: 'gsc',
      title: 'Google Search Console',
      subtitle: 'Search Analytics, Indexing & Sitemaps',
      propertyLabel: integrations?.gsc.propertyId || 'No property selected',
    },
    {
      id: 'ga4',
      title: 'Google Analytics 4',
      subtitle: 'Organic Sessions, Conversions & Events',
      propertyLabel: integrations?.ga4.propertyId
        ? `${integrations.ga4.propertyName || 'Property'} (${integrations.ga4.propertyId})`
        : 'No GA4 property selected',
    },
    {
      id: 'pagespeed',
      title: 'Google PageSpeed Insights',
      subtitle: 'Mobile & Desktop Lighthouse + Core Web Vitals',
      propertyLabel: integrations?.pagespeed.targetUrl || 'Not configured',
    },
    {
      id: 'gtm',
      title: 'Google Tag Manager & GA4 Tags',
      subtitle: 'Container Injection & Duplicate Prevention',
      propertyLabel:
        integrations?.gtm.trackingMode === 'gtm_only'
          ? `GTM Only (${integrations.gtm.containerId || '—'})`
          : integrations?.gtm.trackingMode === 'ga4_and_gtm'
            ? `${integrations.gtm.measurementId} + ${integrations.gtm.containerId}`
            : `GA4 Direct (${integrations?.gtm.measurementId || 'G-L7QY655X25'})`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top OAuth & Sync Control Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0F2942]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Official Google Integrations Center (OAuth 2.0 + Server API Proxy)
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            OAuth access tokens stay strictly in browser session memory; no raw credentials
            are stored in localStorage. Optional server API keys use AES-256-GCM encryption.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canEdit && (
            <>
              <GoogleSignInButton
                onClick={handleConnectGoogle}
                disabled={connecting}
                label={
                  connecting
                    ? 'Connecting...'
                    : hasGoogleToken
                      ? 'Re-Authorize Google OAuth'
                      : 'Connect Google Account'
                }
                className="!py-1.5 !px-3 !text-xs"
              />
              {(integrations?.gsc.status === 'connected' ||
                integrations?.ga4.status === 'connected') && (
                <button
                  type="button"
                  onClick={() => handleDisconnect('all')}
                  disabled={disconnecting === 'all'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer disabled:opacity-50"
                >
                  <Unplug className="w-3.5 h-3.5" />
                  <span>{disconnecting === 'all' ? 'Disconnecting...' : 'Disconnect'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSyncProvider('all')}
                disabled={Boolean(syncingProvider)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingProvider === 'all' ? 'animate-spin' : ''}`}
                />
                <span>{syncingProvider === 'all' ? 'Syncing All...' : 'Sync All Now'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4 Provider Connection & API Health Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {providerCards.map((card) => {
          const st = integrations?.[card.id];
          return (
            <div
              key={card.id}
              className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{card.title}</div>
                    <div className="text-[11px] text-slate-500">{card.subtitle}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold uppercase border rounded ${statusBadgeClass(
                      st?.status || 'disconnected'
                    )}`}
                  >
                    {st?.status || 'disconnected'}
                  </span>
                </div>

                <div className="text-[11px] space-y-1 pt-1 border-t border-slate-100">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Account:</span>
                    <span className="text-slate-700 font-medium truncate">
                      {st?.accountEmail || (card.id === 'pagespeed' || card.id === 'gtm' ? 'Server Engine' : 'Not connected')}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Target / Property:</span>
                    <span className="text-slate-800 font-medium truncate max-w-[165px]" title={card.propertyLabel}>
                      {card.propertyLabel}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">API Status:</span>
                    <span
                      className={`font-semibold ${
                        st?.apiStatus === 'healthy'
                          ? 'text-emerald-700'
                          : st?.apiStatus === 'quota_exceeded'
                            ? 'text-amber-700'
                            : st?.apiStatus === 'error'
                              ? 'text-rose-700'
                              : 'text-slate-500'
                      }`}
                    >
                      {st?.apiStatus || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Last Sync:</span>
                    <span className="text-slate-700 tabular-nums">
                      {st?.lastSyncAt ? formatDateTimeShort(st.lastSyncAt) : 'Never'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Schedule:</span>
                    <span className="text-slate-700 uppercase font-medium">
                      {st?.syncSchedule || 'manual'}
                    </span>
                  </div>
                </div>

                {st?.lastError && (
                  <div className="p-2 bg-rose-50 border border-rose-200 rounded text-[11px] text-rose-700 break-words">
                    {st.lastError}
                  </div>
                )}
              </div>

              {canEdit && card.id !== 'gtm' && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      card.id === 'pagespeed'
                        ? handleRunPageSpeedNow()
                        : handleSyncProvider(card.id as 'gsc' | 'ga4')
                    }
                    disabled={
                      syncingProvider === card.id ||
                      (card.id === 'pagespeed' && runningPsi)
                    }
                    className="flex-1 px-2.5 py-1.5 text-[11px] font-medium bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 rounded cursor-pointer disabled:opacity-50"
                  >
                    {syncingProvider === card.id || (card.id === 'pagespeed' && runningPsi)
                      ? 'Running...'
                      : 'Sync Now'}
                  </button>
                  {(card.id === 'gsc' || card.id === 'ga4') &&
                    st?.status === 'connected' && (
                      <button
                        type="button"
                        onClick={() => handleDisconnect(card.id as 'gsc' | 'ga4')}
                        disabled={disconnecting === card.id}
                        className="px-2.5 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 border border-rose-200 rounded cursor-pointer"
                      >
                        Disconnect
                      </button>
                    )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* SECTION 1: GOOGLE SEARCH CONSOLE FULL ANALYTICS & URL INSPECTION */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Search className="w-4 h-4 text-[#0F2942]" />
              <span>1. Google Search Console (Queries, Pages, Country, Device &amp; Indexing)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect your Google account and select a verified property to sync Search
              Analytics and run URL Inspection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as '7d' | '28d' | '90d')}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="7d">Last 7 Days</option>
              <option value="28d">Last 28 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2 py-1 text-xs border border-slate-300 rounded-md"
              title="Optional Custom Start Date"
            />
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2 py-1 text-xs border border-slate-300 rounded-md"
              title="Optional Custom End Date"
            />
            <select
              value={gscSchedule}
              onChange={(e) => setGscSchedule(e.target.value as 'daily' | 'manual')}
              disabled={!canEdit}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="daily">Daily Sync</option>
              <option value="manual">Manual Only</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {gscSites.length > 0 ? (
            <select
              value={gscPropertyUrl}
              onChange={(e) => setGscPropertyUrl(e.target.value)}
              disabled={!canEdit}
              className="flex-1 min-w-[240px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="">-- Select Verified Search Console Property --</option>
              {gscSites.map((s) => (
                <option key={s.siteUrl} value={s.siteUrl}>
                  {s.siteUrl} ({s.permissionLevel})
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={gscPropertyUrl}
              onChange={(e) => setGscPropertyUrl(e.target.value)}
              disabled={!canEdit}
              placeholder="sc-domain:marassibrickegypt.com or https://marassibrickegypt.com/"
              className="flex-1 min-w-[240px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            />
          )}
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => handleSyncProvider('gsc')}
                disabled={syncingProvider === 'gsc'}
                className="px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {syncingProvider === 'gsc' ? 'Syncing GSC...' : 'Sync Search Console'}
              </button>
              <button
                type="button"
                onClick={() => handleSaveSettings(false)}
                disabled={savingSettings}
                className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-slate-400 text-slate-700 rounded-md cursor-pointer"
              >
                Save Property &amp; Schedule
              </button>
            </>
          )}
        </div>

        {!gsc ? (
          <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-md text-center space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">
              No Search Console Data Synced Yet
            </div>
            <p className="text-xs text-slate-500">
              Connect your Google account and click &ldquo;Sync Search Console&rdquo; to load
              real Clicks, Impressions, CTR, Average Position, Countries, Devices, and
              Search Appearance.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-[11px] text-slate-500">Total Clicks</div>
                <div className="text-xl font-bold text-[#0F2942] tabular-nums">
                  {gsc.totals.clicks.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-[11px] text-slate-500">Total Impressions</div>
                <div className="text-xl font-bold text-slate-900 tabular-nums">
                  {gsc.totals.impressions.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-[11px] text-slate-500">Average CTR</div>
                <div className="text-xl font-bold text-emerald-700 tabular-nums">
                  {gsc.totals.ctr}%
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-[11px] text-slate-500">Average Position</div>
                <div className="text-xl font-bold text-slate-900 tabular-nums">
                  {gsc.totals.position}
                </div>
              </div>
            </div>

            {gsc.dailySeries.length > 0 && (
              <div className="h-56 w-full border border-slate-100 rounded-md p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={gsc.dailySeries}>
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
            )}

            {/* Sub-views */}
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
              {(
                [
                  { id: 'queries', label: `Search Queries (${gsc.topQueries.length})` },
                  { id: 'pages', label: `Search Pages (${gsc.topPages.length})` },
                  { id: 'country', label: `Country (${gsc.countries?.length || 0})` },
                  { id: 'device', label: `Device (${gsc.devices?.length || 0})` },
                  {
                    id: 'appearance',
                    label: `Search Appearance (${gsc.searchAppearance?.length || 0})`,
                  },
                  { id: 'inspect', label: 'URL Inspection API' },
                ] as Array<{ id: GscSubTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGscSubTab(tab.id)}
                  className={`px-3 py-2 text-xs font-medium border-b-2 cursor-pointer ${
                    gscSubTab === tab.id
                      ? 'border-[#0F2942] text-[#0F2942]'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {gscSubTab !== 'inspect' ? (
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-xs text-start">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-start font-semibold">
                        {gscSubTab === 'queries'
                          ? 'Query'
                          : gscSubTab === 'pages'
                            ? 'Page URL'
                            : gscSubTab === 'country'
                              ? 'Country'
                              : gscSubTab === 'device'
                                ? 'Device'
                                : 'Search Appearance'}
                      </th>
                      <th className="py-2 px-3 text-end font-semibold">Clicks</th>
                      <th className="py-2 px-3 text-end font-semibold">Impressions</th>
                      <th className="py-2 px-3 text-end font-semibold">CTR</th>
                      <th className="py-2 px-3 text-end font-semibold">Avg Position</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const rows =
                        gscSubTab === 'queries'
                          ? gsc.topQueries.map((r) => ({ label: r.query, ...r }))
                          : gscSubTab === 'pages'
                            ? gsc.topPages.map((r) => ({ label: r.page, ...r }))
                            : gscSubTab === 'country'
                              ? (gsc.countries || []).map((r) => ({
                                  label: r.country,
                                  ...r,
                                }))
                              : gscSubTab === 'device'
                                ? (gsc.devices || []).map((r) => ({
                                    label: r.device,
                                    ...r,
                                  }))
                                : (gsc.searchAppearance || []).map((r) => ({
                                    label: r.appearance,
                                    ...r,
                                  }));

                      if (rows.length === 0) {
                        return (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-6 text-center text-slate-400 text-xs"
                            >
                              No rows returned by Search Console for this dimension.
                            </td>
                          </tr>
                        );
                      }

                      return rows.map((row, idx) => (
                        <tr key={`${row.label}-${idx}`} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-medium text-slate-900 break-all">
                            {row.label || '—'}
                          </td>
                          <td className="py-2 px-3 text-end tabular-nums">
                            {row.clicks.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-end tabular-nums">
                            {row.impressions.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-end tabular-nums">{row.ctr}%</td>
                          <td className="py-2 px-3 text-end tabular-nums">
                            {row.position}
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-md">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={inspectUrl}
                    onChange={(e) => setInspectUrl(e.target.value)}
                    placeholder="https://marassibrickegypt.com/"
                    className="flex-1 min-w-[240px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleInspectUrl}
                      disabled={syncingProvider === 'inspect'}
                      className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
                    >
                      {syncingProvider === 'inspect'
                        ? 'Inspecting...'
                        : 'Inspect Indexing Status'}
                    </button>
                  )}
                </div>
                {inspectResult && (
                  <pre
                    dir="ltr"
                    className="p-3 bg-white border border-slate-200 rounded text-[11px] font-mono overflow-x-auto max-h-60"
                  >
                    {JSON.stringify(inspectResult, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 2: GOOGLE ANALYTICS 4 (ORGANIC & CONVERSION ATTRIBUTION) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#0F2942]" />
              <span>2. Google Analytics 4 (Organic Sessions, Landing Pages &amp; Lead Events)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tracks Organic Sessions, Organic Users, Engagement Rate, and attributes
              quote_request, whatsapp_click, and phone_click events to organic traffic.
            </p>
          </div>

          <select
            value={ga4Schedule}
            onChange={(e) => setGa4Schedule(e.target.value as 'daily' | 'manual')}
            disabled={!canEdit}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="daily">Daily Sync</option>
            <option value="manual">Manual Only</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {ga4Properties.length > 0 ? (
            <select
              value={ga4PropertyId}
              onChange={(e) => {
                setGa4PropertyId(e.target.value);
                const found = ga4Properties.find((p) => p.propertyId === e.target.value);
                if (found) setGa4PropertyName(found.displayName);
              }}
              disabled={!canEdit}
              className="flex-1 min-w-[240px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="">-- Select GA4 Property --</option>
              {ga4Properties.map((p) => (
                <option key={p.propertyId} value={p.propertyId}>
                  {p.displayName} ({p.propertyId}) — {p.accountName}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={ga4PropertyId}
              onChange={(e) => setGa4PropertyId(e.target.value)}
              disabled={!canEdit}
              placeholder="Numeric GA4 Property ID (e.g. 412345678)"
              className="flex-1 min-w-[240px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            />
          )}
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => handleSyncProvider('ga4')}
                disabled={syncingProvider === 'ga4'}
                className="px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {syncingProvider === 'ga4' ? 'Syncing GA4...' : 'Sync GA4 Data'}
              </button>
              <button
                type="button"
                onClick={() => handleSaveSettings(false)}
                disabled={savingSettings}
                className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-slate-400 text-slate-700 rounded-md cursor-pointer"
              >
                Save Property
              </button>
            </>
          )}
        </div>

        {!ga4 ? (
          <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-md text-center space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">
              No GA4 Analytics Data Synced Yet
            </div>
            <p className="text-xs text-slate-500">
              Sign in with Google, select your numeric GA4 Property ID, and run &ldquo;Sync
              GA4 Data&rdquo; to inspect Organic Sessions, Organic Users, Landing Pages,
              and Conversion Events.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-[11px] text-slate-500">Organic Sessions</div>
                <div className="text-xl font-bold text-[#0F2942] tabular-nums">
                  {(ga4.organicTotals?.sessions ?? 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-400">
                  Total Site: {ga4.totals.sessions.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-[11px] text-slate-500">Organic Users</div>
                <div className="text-xl font-bold text-slate-900 tabular-nums">
                  {(ga4.organicTotals?.activeUsers ?? 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-400">
                  Total Users: {ga4.totals.activeUsers.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-[11px] text-slate-500">Organic Engagement Rate</div>
                <div className="text-xl font-bold text-emerald-700 tabular-nums">
                  {ga4.organicTotals?.engagementRate ?? ga4.totals.engagementRate}%
                </div>
                <div className="text-[10px] text-slate-400">
                  Site Avg: {ga4.totals.engagementRate}%
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-[11px] text-slate-500">Conversions (Organic / Total)</div>
                <div className="text-xl font-bold text-slate-900 tabular-nums">
                  {(ga4.organicTotals?.conversions ?? 0).toLocaleString()}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    / {ga4.totals.conversions.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Conversion Events Tied to Organic Traffic */}
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                  Conversion Events (Organic vs Total Traffic)
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50/50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-start font-medium">Event Name</th>
                      <th className="py-2 px-3 text-end font-medium">Organic</th>
                      <th className="py-2 px-3 text-end font-medium">Total</th>
                      <th className="py-2 px-3 text-end font-medium">Top Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(ga4.conversionEvents || []).map((ev) => (
                      <tr key={ev.eventName}>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-900">
                          {ev.eventName}
                        </td>
                        <td className="py-2 px-3 text-end font-semibold text-emerald-700 tabular-nums">
                          {ev.organicCount.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-end tabular-nums">
                          {ev.totalCount.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-end text-slate-500">
                          {ev.primaryChannel || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Organic Landing Pages */}
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                  Organic Landing Pages
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50/50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-start font-medium">Landing Page</th>
                      <th className="py-2 px-3 text-end font-medium">Sessions</th>
                      <th className="py-2 px-3 text-end font-medium">Eng. Rate</th>
                      <th className="py-2 px-3 text-end font-medium">Conv.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ga4.organicLandingPages.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-5 text-center text-slate-400">
                          No organic landing page sessions in this window.
                        </td>
                      </tr>
                    ) : (
                      ga4.organicLandingPages.slice(0, 10).map((pg) => (
                        <tr key={pg.pagePath}>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-800 break-all">
                            {pg.pagePath}
                          </td>
                          <td className="py-2 px-3 text-end tabular-nums">
                            {pg.sessions.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-end tabular-nums">
                            {pg.engagementRate}%
                          </td>
                          <td className="py-2 px-3 text-end tabular-nums">
                            {pg.conversions.toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 3: GOOGLE PAGESPEED INSIGHTS API (MOBILE + DESKTOP + CWV) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#0F2942]" />
              <span>3. Google PageSpeed Insights API (Mobile &amp; Desktop Live Check)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Queries official Google PageSpeed Insights v5 API for Lighthouse Performance,
              SEO, Accessibility, Best Practices, LCP, INP, and CLS.
            </p>
          </div>
          <select
            value={psiSchedule}
            onChange={(e) => setPsiSchedule(e.target.value as 'daily' | 'manual')}
            disabled={!canEdit}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="daily">Daily Scheduled Check</option>
            <option value="manual">On-Demand Only</option>
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5 space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Public Target URL (Must be publicly accessible HTTPS)
            </label>
            <input
              type="url"
              value={psiTargetUrl}
              onChange={(e) => setPsiTargetUrl(e.target.value)}
              disabled={!canEdit}
              placeholder="https://marassibrickegypt.com/"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            />
          </div>
          <div className="lg:col-span-4 space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Optional PageSpeed API Key (AES-256-GCM Server Encrypted){' '}
              {integrations?.pagespeed.hasServerApiKey && (
                <span className="text-emerald-700 font-semibold">
                  [{integrations.pagespeed.serverApiKeyHint}]
                </span>
              )}
            </label>
            <input
              type="password"
              value={psiApiKeyInput}
              onChange={(e) => setPsiApiKeyInput(e.target.value)}
              disabled={!canEdit}
              placeholder={
                integrations?.pagespeed.hasServerApiKey
                  ? 'Enter new key to rotate (leave blank to keep)'
                  : 'Optional AIza... key for higher quota'
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            />
          </div>
          {canEdit && (
            <div className="lg:col-span-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRunPageSpeedNow}
                disabled={runningPsi}
                className="flex-1 px-3.5 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {runningPsi ? 'Auditing...' : 'Run PageSpeed Now'}
              </button>
              <button
                type="button"
                onClick={() => handleSaveSettings(false)}
                disabled={savingSettings}
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md cursor-pointer"
              >
                Save
              </button>
            </div>
          )}
        </div>

        {latestPsi ? (
          <div className="space-y-4">
            {latestPsi.status === 'error' ? (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    Latest PageSpeed API Call Failed ({latestPsi.targetUrl})
                  </div>
                  <div className="mt-0.5">{latestPsi.errorMessage}</div>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                    <div className="text-[11px] text-slate-500">Mobile Performance</div>
                    <div
                      className={`text-2xl font-bold tabular-nums ${scoreColorClass(
                        latestPsi.mobilePerformance
                      )}`}
                    >
                      {latestPsi.mobilePerformance ?? '—'}
                    </div>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                    <div className="text-[11px] text-slate-500">Desktop Performance</div>
                    <div
                      className={`text-2xl font-bold tabular-nums ${scoreColorClass(
                        latestPsi.desktopPerformance
                      )}`}
                    >
                      {latestPsi.desktopPerformance ?? '—'}
                    </div>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                    <div className="text-[11px] text-slate-500">Lighthouse SEO</div>
                    <div
                      className={`text-2xl font-bold tabular-nums ${scoreColorClass(
                        latestPsi.seoScore
                      )}`}
                    >
                      {latestPsi.seoScore ?? '—'}
                    </div>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                    <div className="text-[11px] text-slate-500">Accessibility</div>
                    <div
                      className={`text-2xl font-bold tabular-nums ${scoreColorClass(
                        latestPsi.accessibilityScore
                      )}`}
                    >
                      {latestPsi.accessibilityScore ?? '—'}
                    </div>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                    <div className="text-[11px] text-slate-500">Best Practices</div>
                    <div
                      className={`text-2xl font-bold tabular-nums ${scoreColorClass(
                        latestPsi.bestPracticesScore
                      )}`}
                    >
                      {latestPsi.bestPracticesScore ?? '—'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 border border-slate-200 rounded-md flex items-center justify-between">
                    <span className="text-slate-500">Largest Contentful Paint (LCP)</span>
                    <span className="font-mono font-semibold text-slate-900">
                      M:{' '}
                      {latestPsi.mobileLcpMs !== null
                        ? `${(latestPsi.mobileLcpMs / 1000).toFixed(2)}s`
                        : '—'}{' '}
                      · D:{' '}
                      {latestPsi.desktopLcpMs !== null
                        ? `${(latestPsi.desktopLcpMs / 1000).toFixed(2)}s`
                        : '—'}
                    </span>
                  </div>
                  <div className="p-3 border border-slate-200 rounded-md flex items-center justify-between">
                    <span className="text-slate-500">Interaction to Next Paint (INP)</span>
                    <span className="font-mono font-semibold text-slate-900">
                      M: {latestPsi.mobileInpMs !== null ? `${latestPsi.mobileInpMs}ms` : '—'}{' '}
                      · D:{' '}
                      {latestPsi.desktopInpMs !== null ? `${latestPsi.desktopInpMs}ms` : '—'}
                    </span>
                  </div>
                  <div className="p-3 border border-slate-200 rounded-md flex items-center justify-between">
                    <span className="text-slate-500">Cumulative Layout Shift (CLS)</span>
                    <span className="font-mono font-semibold text-slate-900">
                      M: {latestPsi.mobileCls ?? '—'} · D: {latestPsi.desktopCls ?? '—'}
                    </span>
                  </div>
                </div>
              </>
            )}

            {(payload?.pageSpeedHistory.length || 0) > 0 && (
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-start font-medium">Run Time</th>
                      <th className="py-2 px-3 text-start font-medium">URL</th>
                      <th className="py-2 px-3 text-end font-medium">Mobile</th>
                      <th className="py-2 px-3 text-end font-medium">Desktop</th>
                      <th className="py-2 px-3 text-end font-medium">SEO</th>
                      <th className="py-2 px-3 text-end font-medium">LCP (M)</th>
                      <th className="py-2 px-3 text-end font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payload?.pageSpeedHistory.map((run) => (
                      <tr key={run.id}>
                        <td className="py-2 px-3 text-slate-500 tabular-nums">
                          {formatDateTimeShort(run.createdAt)}
                        </td>
                        <td className="py-2 px-3 text-slate-800 font-mono text-[11px] break-all">
                          {run.targetUrl}
                        </td>
                        <td className="py-2 px-3 text-end font-semibold tabular-nums">
                          {run.mobilePerformance ?? '—'}
                        </td>
                        <td className="py-2 px-3 text-end font-semibold tabular-nums">
                          {run.desktopPerformance ?? '—'}
                        </td>
                        <td className="py-2 px-3 text-end tabular-nums">
                          {run.seoScore ?? '—'}
                        </td>
                        <td className="py-2 px-3 text-end tabular-nums">
                          {run.mobileLcpMs !== null
                            ? `${(run.mobileLcpMs / 1000).toFixed(2)}s`
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-end">
                          <span
                            className={`px-2 py-0.5 text-[10px] border rounded ${statusBadgeClass(
                              run.status === 'completed' ? 'healthy' : 'error'
                            )}`}
                          >
                            {run.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="p-5 bg-slate-50 border border-dashed border-slate-300 rounded-md text-center text-xs text-slate-500">
            Click &ldquo;Run PageSpeed Now&rdquo; to execute a real Mobile + Desktop
            Lighthouse &amp; Core Web Vitals check.
          </div>
        )}
      </div>

      {/* SECTION 4: GOOGLE TAG MANAGER & GA4 STRICT GOVERNANCE */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#0F2942]" />
              <span>4. Google Tag Manager (GTM-) &amp; GA4 (G-) Governance</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enforces strict ID separation (`G-` vs `GTM-`), prevents double installation,
              and deduplicates `quote_request`, `whatsapp_click`, and `phone_click` conversion
              events.
            </p>
          </div>
          <button
            type="button"
            onClick={handleVerifyLiveTags}
            disabled={verifyingTags}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 rounded-md cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#0F2942]" />
            <span>{verifyingTags ? 'Inspecting HTML...' : 'Verify Rendered Tags'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              GA4 Measurement ID (`G-...` only)
            </label>
            <input
              type="text"
              dir="ltr"
              value={ga4MeasurementId}
              onChange={(e) => setGa4MeasurementId(e.target.value)}
              disabled={!canEdit}
              placeholder="G-L7QY655X25"
              className={`w-full px-3 py-2 text-xs font-mono border rounded-md ${
                ga4MeasurementId && !/^G-[A-Z0-9]{4,20}$/i.test(ga4MeasurementId.trim())
                  ? 'border-rose-400 bg-rose-50'
                  : 'border-slate-300 bg-white'
              }`}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              GTM Container ID (`GTM-...` only)
            </label>
            <input
              type="text"
              dir="ltr"
              value={gtmContainerId}
              onChange={(e) => setGtmContainerId(e.target.value)}
              disabled={!canEdit}
              placeholder="GTM-XXXXXXX"
              className={`w-full px-3 py-2 text-xs font-mono border rounded-md ${
                gtmContainerId && !/^GTM-[A-Z0-9]{4,20}$/i.test(gtmContainerId.trim())
                  ? 'border-rose-400 bg-rose-50'
                  : 'border-slate-300 bg-white'
              }`}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Injection Mode (Anti-Duplicate Control)
            </label>
            <select
              value={trackingMode}
              onChange={(e) => setTrackingMode(e.target.value as TrackingMode)}
              disabled={!canEdit}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="ga4_only">GA4 Direct Only (gtag.js — Single Tag)</option>
              <option value="gtm_only">
                GTM Container Only (Removes direct gtag.js so GTM manages GA4)
              </option>
              <option value="ga4_and_gtm">
                GA4 + GTM Deduplicated (gtag + GTM container with event_id guard)
              </option>
            </select>
          </div>
        </div>

        {canEdit && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => handleSaveSettings(false)}
              disabled={savingSettings}
              className="px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer disabled:opacity-50"
            >
              {savingSettings ? 'Saving Tag Governance...' : 'Save Tag Governance'}
            </button>
          </div>
        )}

        {tagReport && (
          <div
            className={`p-3.5 border rounded-md text-xs space-y-2 ${
              tagReport.valid
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {tagReport.valid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              )}
              <span>
                Live HTML Tag Audit ({tagReport.checkedUrl}) — Mode: {tagReport.trackingMode}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div>gtag.js scripts: {tagReport.gtagScriptCount}</div>
              <div>gtag(&apos;config&apos;): {tagReport.gtagConfigCount}</div>
              <div>GTM scripts: {tagReport.gtmScriptCount}</div>
              <div>GTM noscript: {tagReport.gtmNoscriptCount}</div>
            </div>
            {tagReport.warnings.length > 0 && (
              <ul className="list-disc ps-5 text-[11px]">
                {tagReport.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* SECTION 5: INTEGRATION SYNC & ERROR LOGS */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#C59B27]" />
            <span>5. Integration API &amp; Sync Logs</span>
          </h3>
          {canEdit && (payload?.logs.length || 0) > 0 && (
            <button
              type="button"
              onClick={handleClearLogs}
              disabled={clearingLogs}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-rose-700 border border-slate-200 rounded cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear Logs</span>
            </button>
          )}
        </div>

        {(payload?.logs.length || 0) === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            No integration events recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {payload?.logs.map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 flex-1 min-w-[220px]">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase bg-slate-100 text-slate-700 rounded">
                      {log.provider}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase border rounded ${statusBadgeClass(
                        log.status
                      )}`}
                    >
                      {log.status}
                    </span>
                    <span className="font-medium text-slate-900">{log.message}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {log.eventType} · {log.actorEmail}
                  </div>
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{formatDateTimeShort(log.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
