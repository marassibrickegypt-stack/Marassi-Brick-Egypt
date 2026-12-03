import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Download,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getDriveAccessToken } from '../../lib/firebase';
import type {
  DbSeoKeyword,
  ExternalSeoProviderId,
  RankMovementCategory,
  RankPositionType,
  RankTrackedKeywordRow,
  RankTrackingOverviewPayload,
} from '../../types/marassi';
import { formatDateTimeShort, type AuthFetchFn } from './AdminUi';

interface SeoRankTrackingTabProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  keywords: DbSeoKeyword[];
  selectedGscSite: string;
  hasGoogleToken: boolean;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

type SegmentTab =
  | 'all'
  | 'improved'
  | 'declined'
  | 'entered_top10'
  | 'exited_top10'
  | 'alerts'
  | 'providers';

export function SeoRankTrackingTab({
  authFetch,
  canEdit,
  keywords,
  selectedGscSite,
  hasGoogleToken,
  onStatus,
  onError,
}: SeoRankTrackingTabProps) {
  const [data, setData] = useState<RankTrackingOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [segment, setSegment] = useState<SegmentTab>('all');

  // Filters
  const [search, setSearch] = useState('');
  const [language, setLanguage] = useState('all');
  const [country, setCountry] = useState('ALL');
  const [city, setCity] = useState('all');
  const [cluster, setCluster] = useState('all');
  const [positionType, setPositionType] = useState('all');
  const [periodDays, setPeriodDays] = useState<number>(28);

  // Sync & Actions
  const [syncingGsc, setSyncingGsc] = useState(false);
  const [syncingProvider, setSyncingProvider] = useState(false);
  const [activeRankProvider, setActiveRankProvider] = useState<'serpapi' | 'dataforseo'>('serpapi');
  const [providerCity, setProviderCity] = useState('Cairo');
  const [providerCountry, setProviderCountry] = useState('EG');

  // Manual / Verified Snapshot Modal
  const [snapModalOpen, setSnapModalOpen] = useState(false);
  const [snapKeyword, setSnapKeyword] = useState('');
  const [snapRank, setSnapRank] = useState('');
  const [snapCity, setSnapCity] = useState('');
  const [snapCountry, setSnapCountry] = useState('EG');
  const [snapPosType, setSnapPosType] = useState<RankPositionType>('manual');
  const [snapProvider, setSnapProvider] = useState('Manual Verified Check');
  const [snapDate, setSnapDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingSnap, setSavingSnap] = useState(false);

  // Alert Rule Form
  const [dropThreshold, setDropThreshold] = useState(3);
  const [alertTop10Exit, setAlertTop10Exit] = useState(true);
  const [alertOutOfIndex, setAlertOutOfIndex] = useState(true);
  const [alertEnabled, setAlertEnabled] = useState(true);
  const [savingRule, setSavingRule] = useState(false);

  // External Provider Key Input
  const [keyDrafts, setKeyDrafts] = useState<Record<string, { apiKey: string; login: string }>>({
    dataforseo: { apiKey: '', login: '' },
    serpapi: { apiKey: '', login: '' },
    semrush: { apiKey: '', login: '' },
    ahrefs: { apiKey: '', login: '' },
  });
  const [savingProviderKey, setSavingProviderKey] = useState<string | null>(null);

  // Keyword Detail History Drawer
  const [selectedRow, setSelectedRow] = useState<RankTrackedKeywordRow | null>(null);

  const loadRankTracking = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (language !== 'all') params.set('language', language);
      if (country !== 'ALL') params.set('country', country);
      if (city !== 'all') params.set('city', city);
      if (cluster !== 'all') params.set('cluster', cluster);
      if (positionType !== 'all') params.set('positionType', positionType);
      params.set('periodDays', String(periodDays));
      if (search.trim()) params.set('search', search.trim());

      const res = await authFetch(`/api/admin/seo/rank-tracking?${params.toString()}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to load Rank Tracking data.');
      const payload = body as RankTrackingOverviewPayload;
      setData(payload);
      setDropThreshold(payload.alertRule.dropThreshold);
      setAlertTop10Exit(payload.alertRule.alertOnTop10Exit);
      setAlertOutOfIndex(payload.alertRule.alertOnOutOfIndex);
      setAlertEnabled(payload.alertRule.enabled);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load rank tracking.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, city, cluster, country, language, onError, periodDays, positionType, search]);

  useEffect(() => {
    void loadRankTracking();
  }, [loadRankTracking]);

  const handleSyncGscPositions = async () => {
    const token = getDriveAccessToken();
    if (!token || !hasGoogleToken) {
      onError('Connect Google OAuth first in Overview or Integrations Center.');
      return;
    }
    setSyncingGsc(true);
    try {
      const res = await authFetch('/api/admin/seo/rank-tracking/sync-gsc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Google-Access-Token': token,
        },
        body: JSON.stringify({
          siteUrl: selectedGscSite,
          dateRange: periodDays <= 7 ? '7d' : periodDays >= 60 ? '90d' : '28d',
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'GSC rank sync failed.');
      onStatus(
        `Synced ${body.recordedCount} GSC historical average positions (${body.alertsTriggeredCount} alert(s) triggered).`
      );
      await loadRankTracking();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to sync GSC positions.');
    } finally {
      setSyncingGsc(false);
    }
  };

  const handleSyncExternalSerp = async () => {
    setSyncingProvider(true);
    try {
      const res = await authFetch('/api/admin/seo/rank-tracking/sync-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: activeRankProvider,
          country: providerCountry,
          city: providerCity,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'External rank sync failed.');
      onStatus(
        `Synced ${body.recordedCount} exact localized rank(s) via ${activeRankProvider} (${providerCountry}${providerCity ? ` · ${providerCity}` : ''}).`
      );
      await loadRankTracking();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'External SERP sync failed.');
    } finally {
      setSyncingProvider(false);
    }
  };

  const handleRecordSnapshot = async () => {
    const kwText = snapKeyword.trim();
    const pos = Number(snapRank);
    if (!kwText || !Number.isFinite(pos) || pos < 0) {
      onError('Enter a valid keyword and numeric rank position.');
      return;
    }
    setSavingSnap(true);
    try {
      const matched = keywords.find(
        (k) => k.keyword.trim().toLowerCase() === kwText.toLowerCase()
      );
      const res = await authFetch('/api/admin/seo/rank-tracking/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keywordId: matched?.id ?? null,
          keyword: kwText,
          rankPosition: pos,
          country: snapCountry.trim().toUpperCase() || 'EG',
          city: snapCity.trim(),
          positionType: snapPosType,
          provider: snapProvider.trim() || 'Manual Verified Check',
          recordedDate: snapDate,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to record snapshot.');
      onStatus(
        `Recorded rank snapshot for "${kwText}" (${body.alertsTriggeredCount} alert(s) generated).`
      );
      setSnapModalOpen(false);
      setSnapKeyword('');
      setSnapRank('');
      await loadRankTracking();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save snapshot.');
    } finally {
      setSavingSnap(false);
    }
  };

  const handleSaveAlertRule = async () => {
    setSavingRule(true);
    try {
      const res = await authFetch('/api/admin/seo/rank-tracking/alerts/rules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dropThreshold,
          alertOnTop10Exit: alertTop10Exit,
          alertOnOutOfIndex: alertOutOfIndex,
          enabled: alertEnabled,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to save alert rules.');
      onStatus('Rank drop alert rules saved.');
      await loadRankTracking();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save alert rule.');
    } finally {
      setSavingRule(false);
    }
  };

  const handleUpdateAlertStatus = async (
    id: number,
    status: 'acknowledged' | 'resolved'
  ) => {
    try {
      const res = await authFetch(`/api/admin/seo/rank-tracking/alerts/${id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to update alert status.');
      onStatus(`Alert marked ${status}.`);
      await loadRankTracking();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update alert.');
    }
  };

  const handleSaveProviderKey = async (
    provider: ExternalSeoProviderId,
    clearKey = false
  ) => {
    setSavingProviderKey(provider);
    try {
      const draft = keyDrafts[provider] || { apiKey: '', login: '' };
      const res = await authFetch('/api/admin/seo/external-providers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey: clearKey ? '' : draft.apiKey,
          accountLogin: draft.login,
          clearKey,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to update provider credentials.');
      onStatus(
        clearKey
          ? `Removed credentials for ${provider.toUpperCase()}.`
          : `Encrypted & stored API credentials for ${provider.toUpperCase()} on server.`
      );
      setKeyDrafts((prev) => ({
        ...prev,
        [provider]: { apiKey: '', login: prev[provider]?.login || '' },
      }));
      await loadRankTracking();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save API credentials.');
    } finally {
      setSavingProviderKey(null);
    }
  };

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (language !== 'all') params.set('language', language);
      if (country !== 'ALL') params.set('country', country);
      if (city !== 'all') params.set('city', city);
      if (cluster !== 'all') params.set('cluster', cluster);
      if (positionType !== 'all') params.set('positionType', positionType);
      params.set('periodDays', String(periodDays));
      if (search.trim()) params.set('search', search.trim());

      const res = await authFetch(`/api/admin/seo/rank-tracking/export?${params.toString()}`);
      if (!res.ok) throw new Error('CSV export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'marassi-rank-tracking.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export CSV.');
    }
  };

  const activeRows: RankTrackedKeywordRow[] = !data
    ? []
    : segment === 'improved'
      ? data.improved
      : segment === 'declined'
        ? data.declined
        : segment === 'entered_top10'
          ? data.enteredTop10
          : segment === 'exited_top10'
            ? data.exitedTop10
            : data.rows;

  const movementLabel = (cat: RankMovementCategory) => {
    switch (cat) {
      case 'entered_top10':
        return 'Entered Top 10';
      case 'exited_top10':
        return 'Exited Top 10';
      case 'improved':
        return 'Improved';
      case 'declined':
        return 'Declined';
      case 'new_ranked':
        return 'New Rank';
      default:
        return 'Unchanged';
    }
  };

  return (
    <div className="space-y-5">
      {/* Critical Distinction Notice: GSC Avg Position vs Localized SERP Rank */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 text-xs text-amber-900">
          <div className="font-semibold flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-amber-700" />
            <span>
              Methodology Notice: GSC Historical Average Position vs. Exact Localized SERP Rank
            </span>
          </div>
          <p className="text-amber-800 leading-relaxed">
            Google Search Console metrics represent an{' '}
            <strong>aggregated historical average position</strong> across user locations, devices,
            and search personalization — never a single fixed rank for every searcher. For exact
            daily country/city SERP positions (e.g., Cairo, Giza, Al-Saff), connect SerpApi or
            DataForSEO under External Rank Providers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canEdit && (
            <>
              <button
                type="button"
                disabled={syncingGsc}
                onClick={handleSyncGscPositions}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-amber-300 text-amber-900 rounded-md hover:bg-amber-100/60 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingGsc ? 'animate-spin' : ''}`} />
                <span>{syncingGsc ? 'Syncing GSC...' : 'Sync GSC Avg Positions'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSnapModalOpen(true)}
                className="px-3 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md hover:bg-[#173a5e] cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Snapshot</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Grid */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Tracked Keywords</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {data.summary.totalTracked}
            </div>
            <div className="text-[10px] text-slate-400">{data.summary.rankedCount} ranked</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Top 10 Keywords</div>
            <div className="text-xl font-bold text-[#0F2942] tabular-nums mt-0.5">
              {data.summary.top10Count}
            </div>
            <div className="text-[10px] text-emerald-700">
              +{data.summary.enteredTop10Count} entered
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Improved</div>
            <div className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {data.summary.improvedCount}
            </div>
            <div className="text-[10px] text-slate-400">vs prev period</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Declined</div>
            <div className="text-xl font-bold text-rose-700 tabular-nums mt-0.5">
              {data.summary.declinedCount}
            </div>
            <div className="text-[10px] text-rose-600">
              -{data.summary.exitedTop10Count} exited Top 10
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">GSC Avg Position</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {data.summary.avgGscPosition !== null ? `#${data.summary.avgGscPosition}` : '—'}
            </div>
            <div className="text-[10px] text-slate-400">Aggregated GSC</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Exact SERP Avg</div>
            <div className="text-xl font-bold text-indigo-700 tabular-nums mt-0.5">
              {data.summary.avgExactPosition !== null ? `#${data.summary.avgExactPosition}` : '—'}
            </div>
            <div className="text-[10px] text-slate-400">Geo-specific API</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Open Drop Alerts</div>
            <div
              className={`text-xl font-bold tabular-nums mt-0.5 ${
                data.summary.openAlertsCount > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {data.summary.openAlertsCount}
            </div>
            <div className="text-[10px] text-slate-400">
              Threshold &ge; {data.alertRule.dropThreshold} pos
            </div>
          </div>
        </div>
      )}

      {/* Historical Ranking Chart */}
      {data && data.historySeries.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Historical Ranking Trajectory ({data.periodComparison.previousLabel} vs{' '}
                {data.periodComparison.currentLabel})
              </h3>
              <p className="text-[11px] text-slate-500">
                Lower position number (#1) is better. GSC Average Position and Localized Exact SERP
                Rank are plotted on separate series.
              </p>
            </div>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.historySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis reversed domain={[1, 'auto']} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="avgGscPosition"
                  name="GSC Avg Position (Aggregated)"
                  stroke="#0F2942"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="avgExactPosition"
                  name="Localized Exact Rank (Geo SERP)"
                  stroke="#059669"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Segment Switcher + Classification Filters */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All Tracked (${data?.summary.totalTracked ?? 0})` },
                { id: 'improved', label: `Improved (${data?.summary.improvedCount ?? 0})` },
                { id: 'declined', label: `Declined (${data?.summary.declinedCount ?? 0})` },
                { id: 'entered_top10', label: `Entered Top 10 (${data?.summary.enteredTop10Count ?? 0})` },
                { id: 'exited_top10', label: `Exited Top 10 (${data?.summary.exitedTop10Count ?? 0})` },
                { id: 'alerts', label: `Drop Alerts (${data?.summary.openAlertsCount ?? 0})` },
                { id: 'providers', label: 'External Rank Providers' },
              ] as Array<{ id: SegmentTab; label: string }>
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSegment(s.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  segment === s.id
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <select
            value={periodDays}
            onChange={(e) => setPeriodDays(Number(e.target.value))}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value={7}>Compare: Last 7d vs Prev 7d</option>
            <option value={14}>Compare: Last 14d vs Prev 14d</option>
            <option value={28}>Compare: Last 28d vs Prev 28d</option>
            <option value={90}>Compare: Last 90d vs Prev 90d</option>
          </select>
        </div>

        {/* Filter Bar for Keyword Table */}
        {segment !== 'alerts' && segment !== 'providers' && (
          <div className="p-3.5 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter keyword or target URL..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="all">Language: All</option>
              <option value="ar">Arabic (ar)</option>
              <option value="en">English (en)</option>
            </select>

            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">Country: All</option>
              {(data?.facets.countries || ['EG']).map((c) => (
                <option key={c} value={c}>
                  Country: {c}
                </option>
              ))}
            </select>

            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="all">City: All</option>
              {(data?.facets.cities || []).map((c) => (
                <option key={c} value={c}>
                  City: {c}
                </option>
              ))}
            </select>

            <select
              value={positionType}
              onChange={(e) => setPositionType(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="all">Source Type: All</option>
              <option value="gsc_avg">GSC Average Position</option>
              <option value="external_exact">Localized Exact SERP</option>
              <option value="manual">Manual Verified Check</option>
            </select>
          </div>
        )}

        {/* TABLE VIEW FOR KEYWORD RANKINGS */}
        {segment !== 'alerts' && segment !== 'providers' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Keyword</th>
                  <th className="px-3 py-2.5 font-medium">Geo / Lang</th>
                  <th className="px-3 py-2.5 font-medium">Position Type</th>
                  <th className="px-3 py-2.5 font-medium text-right">Current</th>
                  <th className="px-3 py-2.5 font-medium text-right">Previous</th>
                  <th className="px-3 py-2.5 font-medium text-right">Delta</th>
                  <th className="px-3 py-2.5 font-medium">Movement</th>
                  <th className="px-3 py-2.5 font-medium text-right">Clicks / Impr.</th>
                  <th className="px-3 py-2.5 font-medium">Target URL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Loading rank tracking data...
                    </td>
                  </tr>
                ) : activeRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      No keywords match your selected filters or movement category.
                    </td>
                  </tr>
                ) : (
                  activeRows.map((row) => {
                    const isPositive = row.delta !== null && row.delta > 0;
                    const isNegative = row.delta !== null && row.delta < 0;
                    return (
                      <tr
                        key={row.keywordId}
                        onClick={() => setSelectedRow(row)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          <div>{row.keyword}</div>
                          <div className="text-[10px] text-slate-400">{row.keywordCluster}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          <span className="uppercase">{row.language}</span> · {row.country}
                          {row.city ? ` · ${row.city}` : ''}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                              row.positionType === 'external_exact'
                                ? 'bg-indigo-50 text-indigo-700'
                                : row.positionType === 'gsc_avg'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {row.positionType === 'gsc_avg'
                              ? 'GSC Avg Pos'
                              : row.positionType === 'external_exact'
                                ? 'Exact SERP'
                                : 'Manual Verified'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-slate-900">
                          {row.currentPosition !== null ? `#${row.currentPosition}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">
                          {row.previousPosition !== null ? `#${row.previousPosition}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                          {row.delta === null ? (
                            <span className="text-slate-400">—</span>
                          ) : isPositive ? (
                            <span className="text-emerald-700 inline-flex items-center gap-0.5">
                              <ArrowUpRight className="w-3.5 h-3.5" />+{row.delta}
                            </span>
                          ) : isNegative ? (
                            <span className="text-rose-700 inline-flex items-center gap-0.5">
                              <ArrowDownRight className="w-3.5 h-3.5" />
                              {row.delta}
                            </span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                              row.enteredTop10
                                ? 'bg-emerald-100 text-emerald-800'
                                : row.exitedTop10
                                  ? 'bg-rose-100 text-rose-800'
                                  : row.movementCategory === 'improved'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : row.movementCategory === 'declined'
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {movementLabel(row.movementCategory)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                          {row.clicks.toLocaleString()} / {row.impressions.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                          {row.targetRoute}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* DROP ALERTS & THRESHOLD RULES */}
        {segment === 'alerts' && data && (
          <div className="p-5 space-y-5">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Bell className="w-4 h-4 text-[#0F2942]" />
                <span>Automated Rank Drop Alert Configuration</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">
                    Alert when position drops by (&ge; spots)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={dropThreshold}
                    disabled={!canEdit}
                    onChange={(e) => setDropThreshold(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white"
                  />
                </div>
                <label className="flex items-center gap-2 text-slate-700 py-2">
                  <input
                    type="checkbox"
                    checked={alertTop10Exit}
                    disabled={!canEdit}
                    onChange={(e) => setAlertTop10Exit(e.target.checked)}
                  />
                  <span>Alert on Top 10 Exit</span>
                </label>
                <label className="flex items-center gap-2 text-slate-700 py-2">
                  <input
                    type="checkbox"
                    checked={alertOutOfIndex}
                    disabled={!canEdit}
                    onChange={(e) => setAlertOutOfIndex(e.target.checked)}
                  />
                  <span>Alert if Ranking Lost</span>
                </label>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={alertEnabled}
                      disabled={!canEdit}
                      onChange={(e) => setAlertEnabled(e.target.checked)}
                    />
                    <span>Enabled</span>
                  </label>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={savingRule}
                      onClick={handleSaveAlertRule}
                      className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
                    >
                      {savingRule ? 'Saving...' : 'Save Rule'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-800">
                Triggered Rank Movement Alerts ({data.alerts.length})
              </h4>
              {data.alerts.length === 0 ? (
                <div className="p-6 border border-dashed border-slate-200 rounded-md text-center text-xs text-slate-400">
                  No rank drop or Top 10 exit alerts triggered yet. Alerts automatically fire when new
                  snapshots drop &ge; {data.alertRule.dropThreshold} positions or exit Top 10.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                  {data.alerts.map((al) => (
                    <div
                      key={al.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          {al.alertType === 'entered_top10' ? (
                            <TrendingUp className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <TrendingDown className="w-4 h-4 text-rose-600" />
                          )}
                          <span className="font-semibold text-slate-900">{al.keyword}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                              al.severity === 'critical'
                                ? 'bg-rose-100 text-rose-800'
                                : al.severity === 'warning'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {al.alertType.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            ({al.language.toUpperCase()} · {al.country}
                            {al.city ? ` · ${al.city}` : ''})
                          </span>
                        </div>
                        <div className="text-slate-600 tabular-nums">
                          Position changed: #{al.oldPosition || '—'} &rarr; #{al.newPosition || 'Out'} (Δ{' '}
                          {al.delta > 0 ? `+${al.delta}` : al.delta}) · {formatDateTimeShort(al.createdAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                            al.status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : al.status === 'acknowledged'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {al.status}
                        </span>
                        {canEdit && al.status !== 'resolved' && (
                          <>
                            {al.status === 'open' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateAlertStatus(al.id, 'acknowledged')}
                                className="px-2.5 py-1 text-[11px] bg-white border border-slate-300 rounded cursor-pointer hover:bg-slate-50"
                              >
                                Acknowledge
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleUpdateAlertStatus(al.id, 'resolved')}
                              className="px-2.5 py-1 text-[11px] bg-[#0F2942] text-white rounded cursor-pointer"
                            >
                              Resolve
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* EXTERNAL RANK & SEO DATA PROVIDERS */}
        {segment === 'providers' && data && (
          <div className="p-5 space-y-5">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Run Exact Location-Specific Rank Check (Country / City)</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Pull real daily SERP positions for Egyptian governorates/cities using your encrypted
                  DataForSEO or SerpApi key.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={activeRankProvider}
                  onChange={(e) => setActiveRankProvider(e.target.value as 'serpapi' | 'dataforseo')}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  <option value="serpapi">SerpApi</option>
                  <option value="dataforseo">DataForSEO</option>
                </select>
                <input
                  type="text"
                  value={providerCountry}
                  onChange={(e) => setProviderCountry(e.target.value)}
                  placeholder="EG"
                  className="w-16 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white uppercase"
                />
                <input
                  type="text"
                  value={providerCity}
                  onChange={(e) => setProviderCity(e.target.value)}
                  placeholder="City (e.g. Cairo, Giza)"
                  className="w-40 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                />
                {canEdit && (
                  <button
                    type="button"
                    disabled={syncingProvider}
                    onClick={handleSyncExternalSerp}
                    className="px-3.5 py-1.5 bg-[#0F2942] text-white font-medium rounded-md cursor-pointer disabled:opacity-50"
                  >
                    {syncingProvider ? 'Querying SERP...' : 'Run Geo Rank Sync'}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.externalProviders.map((prov) => {
                const draft = keyDrafts[prov.provider] || { apiKey: '', login: '' };
                return (
                  <div
                    key={prov.provider}
                    className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{prov.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Capabilities:{' '}
                          {[
                            prov.supportsRankTracking && 'Daily Geo Rank',
                            prov.supportsCompetitors && 'Competitor Gap',
                            prov.supportsBacklinks && 'Backlinks / DA',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          prov.status === 'connected'
                            ? 'bg-emerald-50 text-emerald-700'
                            : prov.status === 'error'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {prov.configured ? `Configured (${prov.apiKeyHint})` : 'Not Configured'}
                      </span>
                    </div>

                    {prov.lastError && (
                      <div className="p-2 bg-rose-50 border border-rose-200 rounded text-[11px] text-rose-700">
                        {prov.lastError}
                      </div>
                    )}

                    {canEdit && (
                      <div className="space-y-2 text-xs">
                        {prov.provider === 'dataforseo' && (
                          <input
                            type="text"
                            value={draft.login}
                            onChange={(e) =>
                              setKeyDrafts((prev) => ({
                                ...prev,
                                [prov.provider]: { ...draft, login: e.target.value },
                              }))
                            }
                            placeholder={
                              prov.accountLoginHint
                                ? `Login (${prov.accountLoginHint})`
                                : 'DataForSEO account email/login'
                            }
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-md"
                          />
                        )}
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="password"
                              value={draft.apiKey}
                              onChange={(e) =>
                                setKeyDrafts((prev) => ({
                                  ...prev,
                                  [prov.provider]: { ...draft, apiKey: e.target.value },
                                }))
                              }
                              placeholder={`Paste ${prov.provider.toUpperCase()} API key (stored encrypted)`}
                              className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md font-mono text-[11px]"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={savingProviderKey === prov.provider || !draft.apiKey.trim()}
                            onClick={() => handleSaveProviderKey(prov.provider, false)}
                            className="px-3 py-1.5 bg-[#0F2942] text-white rounded-md font-medium cursor-pointer disabled:opacity-50"
                          >
                            Save Key
                          </button>
                          {prov.configured && (
                            <button
                              type="button"
                              disabled={savingProviderKey === prov.provider}
                              onClick={() => handleSaveProviderKey(prov.provider, true)}
                              className="px-2.5 py-1.5 bg-white border border-rose-200 text-rose-700 rounded-md cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Selected Keyword Rank History Modal */}
      {selectedRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Ranking History: {selectedRow.keyword}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {selectedRow.targetRoute} · Source:{' '}
                  {selectedRow.positionType === 'gsc_avg'
                    ? 'Google Search Console Historical Average Position'
                    : selectedRow.provider}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-5 space-y-4">
              {selectedRow.history.length > 0 ? (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={selectedRow.history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis reversed domain={[1, 'auto']} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="position"
                        name="Position"
                        stroke="#0F2942"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="p-6 border border-dashed border-slate-200 rounded text-center text-xs text-slate-400">
                  No historical ranking snapshots recorded yet for this keyword.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual Snapshot Recording Modal */}
      {snapModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Record Verified Rank Snapshot
              </h3>
              <button
                type="button"
                onClick={() => setSnapModalOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Target Keyword
                </label>
                <input
                  list="rank-kw-options"
                  value={snapKeyword}
                  onChange={(e) => setSnapKeyword(e.target.value)}
                  placeholder="Select or type tracked keyword..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
                <datalist id="rank-kw-options">
                  {keywords.map((k) => (
                    <option key={k.id} value={k.keyword} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Observed Position (#)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step="0.1"
                    value={snapRank}
                    onChange={(e) => setSnapRank(e.target.value)}
                    placeholder="e.g. 6"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={snapDate}
                    onChange={(e) => setSnapDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Country
                  </label>
                  <input
                    type="text"
                    value={snapCountry}
                    onChange={(e) => setSnapCountry(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={snapCity}
                    onChange={(e) => setSnapCity(e.target.value)}
                    placeholder="Cairo / Giza"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Position Type
                  </label>
                  <select
                    value={snapPosType}
                    onChange={(e) => setSnapPosType(e.target.value as RankPositionType)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="manual">Manual Verified</option>
                    <option value="external_exact">Exact Geo SERP</option>
                    <option value="gsc_avg">GSC Avg Pos</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Provider / Verification Source
                </label>
                <input
                  type="text"
                  value={snapProvider}
                  onChange={(e) => setSnapProvider(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSnapModalOpen(false)}
                className="px-3.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingSnap}
                onClick={handleRecordSnapshot}
                className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {savingSnap ? 'Saving...' : 'Save Snapshot & Check Alerts'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
