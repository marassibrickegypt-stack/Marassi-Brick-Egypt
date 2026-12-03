import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Globe,
  History,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
} from 'lucide-react';
import type {
  CrawlComparisonDelta,
  CrawlIssueFixStatus,
  DbSeoAuditRun,
  DbSeoCrawlIssue,
  DbSeoCrawlPage,
  DbSeoCrawlRun,
  PageCwvTelemetry,
  SeoAuditResult,
} from '../../types/marassi';
import { formatDateTimeShort, type AuthFetchFn } from './AdminUi';

interface SeoTechnicalAuditTabProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  legacyAudit: SeoAuditResult | null;
  legacyAuditHistory: DbSeoAuditRun[];
  onRunLegacyAudit: () => Promise<void>;
  legacyAuditRunning: boolean;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
  onCrawlFinished?: () => Promise<void>;
}

interface CrawlRunDetailsPayload {
  run: DbSeoCrawlRun;
  previousRun: DbSeoCrawlRun | null;
  comparisonDelta: CrawlComparisonDelta | null;
  pages: {
    items: DbSeoCrawlPage[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
  issues: {
    items: DbSeoCrawlIssue[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    categoryCounts: Record<string, number>;
  };
}

function formatDelta(val: number | undefined, invertGood = false): string {
  if (val === undefined || val === 0) return '0 vs prev';
  const sign = val > 0 ? `+${val}` : String(val);
  if (invertGood) {
    return val < 0 ? `${sign} improved` : `${sign} vs prev`;
  }
  return `${sign} vs prev`;
}

export function SeoTechnicalAuditTab({
  authFetch,
  canEdit,
  legacyAudit,
  legacyAuditHistory,
  onRunLegacyAudit,
  legacyAuditRunning,
  onStatus,
  onError,
  onCrawlFinished,
}: SeoTechnicalAuditTabProps) {
  const [runs, setRuns] = useState<DbSeoCrawlRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [details, setDetails] = useState<CrawlRunDetailsPayload | null>(null);
  const [loadingRuns, setLoadingRuns] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Crawl Launch Config
  const [targetBaseUrl, setTargetBaseUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'https://marassibrickegypt.com'
  );
  const [maxPages, setMaxPages] = useState(50);
  const [crawlDelayMs, setCrawlDelayMs] = useState(300);
  const [checkExternalLinks, setCheckExternalLinks] = useState(true);
  const [startingCrawl, setStartingCrawl] = useState(false);
  const [cooldownPrompt, setCooldownPrompt] = useState<{
    message: string;
    remainingSec: number;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'json' | null>(null);

  // Sub-views & Pagination/Filter state
  const [subView, setSubView] = useState<'issues' | 'pages' | 'legacy'>('issues');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [fixStatusFilter, setFixStatusFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [issuesPage, setIssuesPage] = useState(1);
  const [pagesPage, setPagesPage] = useState(1);
  const [expandedPageId, setExpandedPageId] = useState<number | null>(null);
  const [updatingIssueId, setUpdatingIssueId] = useState<number | null>(null);

  const loadRuns = useCallback(async () => {
    setLoadingRuns(true);
    try {
      const res = await authFetch('/api/admin/seo/crawler/runs?limit=20');
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Failed to load crawler audit runs.');
      }
      const list: DbSeoCrawlRun[] = Array.isArray(body.runs) ? body.runs : [];
      setRuns(list);
      setSelectedRunId((prev) => {
        if (prev && list.some((r) => r.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to load crawl history.');
    } finally {
      setLoadingRuns(false);
    }
  }, [authFetch, onError]);

  const loadRunDetails = useCallback(
    async (runId: number, silent = false) => {
      if (!silent) setLoadingDetails(true);
      try {
        const qs = new URLSearchParams({
          pagesPage: String(pagesPage),
          pagesLimit: '15',
          issuesPage: String(issuesPage),
          issuesLimit: '20',
          severity: severityFilter,
          category: categoryFilter,
          fixStatus: fixStatusFilter,
          search: searchQuery,
        });
        const res = await authFetch(`/api/admin/seo/crawler/runs/${runId}?${qs.toString()}`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || 'Failed to load crawl audit details.');
        }
        setDetails(body as CrawlRunDetailsPayload);
      } catch (err: unknown) {
        if (!silent) {
          onError(err instanceof Error ? err.message : 'Failed to fetch crawl details.');
        }
      } finally {
        if (!silent) setLoadingDetails(false);
      }
    },
    [
      authFetch,
      categoryFilter,
      fixStatusFilter,
      issuesPage,
      onError,
      pagesPage,
      searchQuery,
      severityFilter,
    ]
  );

  useEffect(() => {
    loadRuns().catch(() => {});
  }, [loadRuns]);

  useEffect(() => {
    if (selectedRunId) {
      loadRunDetails(selectedRunId).catch(() => {});
    } else {
      setDetails(null);
    }
  }, [selectedRunId, loadRunDetails]);

  // Live polling when selected or active run is 'running'
  const activeRunStatus = details?.run?.status || runs.find((r) => r.id === selectedRunId)?.status;
  useEffect(() => {
    if (!selectedRunId || activeRunStatus !== 'running') return;
    const timer = setInterval(() => {
      loadRuns().catch(() => {});
      loadRunDetails(selectedRunId, true).catch(() => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [selectedRunId, activeRunStatus, loadRuns, loadRunDetails]);

  const handleStartCrawl = async (forceCooldownOverride = false) => {
    if (!canEdit) return;
    setStartingCrawl(true);
    setCooldownPrompt(null);
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/crawler/start', {
        method: 'POST',
        body: JSON.stringify({
          baseUrl: targetBaseUrl.trim(),
          maxPages,
          crawlDelayMs,
          checkExternalLinks,
          includePageSpeedApi: true,
          forceCooldownOverride,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) {
        setCooldownPrompt({
          message: body.error || 'Crawl cooldown active.',
          remainingSec: Number(body.cooldownRemainingSec || 60),
        });
        return;
      }
      if (!res.ok) {
        throw new Error(body.error || 'Failed to launch HTTP crawler.');
      }
      const created = body as DbSeoCrawlRun;
      onStatus(`Started real HTTP SEO crawl (Run #${created.id}). Inspecting pages now...`);
      setSelectedRunId(created.id);
      setIssuesPage(1);
      setPagesPage(1);
      await loadRuns();
      await loadRunDetails(created.id, true);
      if (onCrawlFinished) await onCrawlFinished();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to start crawler.');
    } finally {
      setStartingCrawl(false);
    }
  };

  const handleRunControl = async (action: 'pause' | 'resume' | 'cancel') => {
    if (!selectedRunId || !canEdit) return;
    setActionBusy(true);
    onError('');
    try {
      const res = await authFetch(`/api/admin/seo/crawler/runs/${selectedRunId}/${action}`, {
        method: 'POST',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Failed to ${action} crawl.`);
      onStatus(`Crawl Run #${selectedRunId} ${action === 'cancel' ? 'stopped' : `${action}d`}.`);
      await loadRuns();
      await loadRunDetails(selectedRunId, true);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : `Failed to ${action} crawl.`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateIssueStatus = async (
    issue: DbSeoCrawlIssue,
    nextStatus: CrawlIssueFixStatus
  ) => {
    if (!canEdit) return;
    setUpdatingIssueId(issue.id);
    onError('');
    try {
      const res = await authFetch(`/api/admin/seo/crawler/issues/${issue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fixStatus: nextStatus }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to update issue status.');
      if (selectedRunId) {
        await loadRunDetails(selectedRunId, true);
      }
      onStatus(
        nextStatus === 'fixed'
          ? `Marked "${issue.issueType}" on ${issue.affectedUrl} as fixed.`
          : `Updated issue status to ${nextStatus}.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to update issue.');
    } finally {
      setUpdatingIssueId(null);
    }
  };

  const handleExportReport = async (format: 'csv' | 'json') => {
    if (!selectedRunId) return;
    setExportingFormat(format);
    onError('');
    try {
      const res = await authFetch(
        `/api/admin/seo/crawler/runs/${selectedRunId}/export?format=${format}`
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to export crawl report.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `marassi-seo-crawl-run-${selectedRunId}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onStatus(`Exported Run #${selectedRunId} audit report (${format.toUpperCase()}).`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportingFormat(null);
    }
  };

  const activeRun = details?.run ?? runs.find((r) => r.id === selectedRunId) ?? null;
  const delta = details?.comparisonDelta ?? null;
  const categoriesList = useMemo(() => {
    const counts = details?.issues?.categoryCounts || {};
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [details]);

  return (
    <div className="space-y-6">
      {/* Real HTTP Crawler Control Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#0F2942]" />
              <span>Real HTTP Technical SEO Crawler</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Fetches live rendered HTML pages over HTTP, respects robots.txt &amp; crawl delay,
              traces redirects, and executes all 22 enterprise technical SEO diagnostics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedRunId && (
              <>
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportReport('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingFormat === 'csv' ? 'Exporting...' : 'Export CSV'}</span>
                </button>
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExportReport('json')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingFormat === 'json' ? 'Exporting...' : 'Export JSON'}</span>
                </button>
              </>
            )}

            {canEdit && activeRun?.status === 'running' && (
              <>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleRunControl('pause')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-50 border border-amber-300 text-amber-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleRunControl('cancel')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-rose-50 border border-rose-300 text-rose-700 rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              </>
            )}

            {canEdit && activeRun?.status === 'paused' && (
              <>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleRunControl('resume')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume Crawl</span>
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleRunControl('cancel')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-rose-300 text-rose-700 rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              </>
            )}

            {canEdit && activeRun?.status !== 'running' && (
              <button
                type="button"
                disabled={startingCrawl}
                onClick={() => handleStartCrawl(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${startingCrawl ? 'animate-spin' : ''}`} />
                <span>{startingCrawl ? 'Starting Crawl...' : 'Start Real Website Crawl'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Crawler Options Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-slate-100 items-end">
          <div className="sm:col-span-5 space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Target Origin (Protected routes /admin &amp; /api excluded automatically)
            </label>
            <input
              type="text"
              value={targetBaseUrl}
              onChange={(e) => setTargetBaseUrl(e.target.value)}
              disabled={!canEdit || activeRun?.status === 'running'}
              dir="ltr"
              className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Max Pages (1–100)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={maxPages}
              onChange={(e) => setMaxPages(Math.max(1, Math.min(100, Number(e.target.value) || 50)))}
              disabled={!canEdit || activeRun?.status === 'running'}
              className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Rate Limit Delay (ms)
            </label>
            <input
              type="number"
              min={150}
              max={5000}
              step={50}
              value={crawlDelayMs}
              onChange={(e) =>
                setCrawlDelayMs(Math.max(150, Math.min(5000, Number(e.target.value) || 300)))
              }
              disabled={!canEdit || activeRun?.status === 'running'}
              className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
            />
          </div>
          <div className="sm:col-span-3 flex items-center h-8">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={checkExternalLinks}
                onChange={(e) => setCheckExternalLinks(e.target.checked)}
                disabled={!canEdit || activeRun?.status === 'running'}
                className="rounded border-slate-300 text-[#0F2942]"
              />
              <span>Verify External Links (SSRF-safe)</span>
            </label>
          </div>
        </div>

        {/* Cooldown Guard Confirmation */}
        {cooldownPrompt && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-md flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{cooldownPrompt.message}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCooldownPrompt(null)}
                className="px-2.5 py-1 text-xs bg-white border border-amber-300 rounded text-slate-700 cursor-pointer"
              >
                Wait
              </button>
              <button
                type="button"
                disabled={startingCrawl}
                onClick={() => handleStartCrawl(true)}
                className="px-2.5 py-1 text-xs font-medium bg-[#0F2942] text-white rounded cursor-pointer"
              >
                Run Anyway (Override Cooldown)
              </button>
            </div>
          </div>
        )}

        {/* Live Crawl Progress Bar if running or paused */}
        {activeRun && (activeRun.status === 'running' || activeRun.status === 'paused') && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-800">
                Run #{activeRun.id} ·{' '}
                {activeRun.status === 'running' ? 'Crawling live HTTP pages' : 'Crawl paused (queue saved in PostgreSQL)'}
              </span>
              <span className="font-mono tabular-nums text-slate-600">
                {activeRun.pagesCrawled} crawled · {activeRun.pagesDiscovered} discovered · max{' '}
                {activeRun.maxPages}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-200 rounded overflow-hidden">
              <div
                className="h-full bg-[#0F2942] transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (activeRun.pagesCrawled / Math.max(1, activeRun.maxPages)) * 100
                    )
                  )}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 6-Metric Summary Strip (Flat hairline grid, tabular-nums, zero fake data) */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Pages Crawled</div>
          <div className="text-2xl font-bold text-[#0F2942] tabular-nums">
            {activeRun ? activeRun.pagesCrawled : '—'}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {delta
              ? formatDelta(delta.pagesCrawledDelta)
              : activeRun
                ? `${activeRun.sitemapUrlsCount} in sitemap`
                : 'No crawl recorded'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Critical Errors</div>
          <div
            className={`text-2xl font-bold tabular-nums ${
              activeRun && activeRun.criticalCount > 0 ? 'text-rose-700' : 'text-slate-900'
            }`}
          >
            {activeRun ? activeRun.criticalCount : '—'}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {delta ? formatDelta(delta.criticalDelta, true) : '404 / 5xx / Missing Title'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">High Errors</div>
          <div
            className={`text-2xl font-bold tabular-nums ${
              activeRun && activeRun.highCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {activeRun ? activeRun.highCount : '—'}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {delta ? formatDelta(delta.highDelta, true) : 'Orphans / Redirect chains'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Medium Improvements</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {activeRun ? activeRun.mediumCount : '—'}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {delta ? formatDelta(delta.mediumDelta, true) : 'Alt / Schema / Canonical'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Low Improvements</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {activeRun ? activeRun.lowCount : '—'}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {delta ? formatDelta(delta.lowDelta, true) : 'Meta length / H2 / Speed'}
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Last Crawl &amp; Speed</div>
          <div className="text-xs font-semibold text-slate-900 pt-1 tabular-nums">
            {activeRun
              ? formatDateTimeShort(activeRun.completedAt || activeRun.startedAt)
              : '—'}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {activeRun
              ? `Avg TTFB ${activeRun.avgTtfbMs} ms · Load ${activeRun.avgLoadMs} ms`
              : 'Run crawl to measure TTFB'}
          </div>
        </div>
      </div>

      {/* Crawl Run History & Previous Comparison Selector */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-slate-800 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#0F2942]" />
            <span>Crawl Audit Run:</span>
          </span>
          {runs.length === 0 ? (
            <span className="text-slate-400">
              {loadingRuns ? 'Loading crawl history...' : 'No real HTTP crawl runs yet.'}
            </span>
          ) : (
            <select
              value={selectedRunId ?? ''}
              onChange={(e) => {
                setSelectedRunId(Number(e.target.value));
                setIssuesPage(1);
                setPagesPage(1);
              }}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono"
            >
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  Run #{r.id} ({r.status}) · {r.pagesCrawled} pages · C:{r.criticalCount} H:
                  {r.highCount} M:{r.mediumCount} L:{r.lowCount} ·{' '}
                  {formatDateTimeShort(r.startedAt)}
                </option>
              ))}
            </select>
          )}
        </div>

        {details?.previousRun && delta && (
          <div className="text-[11px] text-slate-600 tabular-nums">
            Comparing against Run #{details.previousRun.id} ({formatDateTimeShort(delta.previousCrawledAt)}):
            {' '}Pages {formatDelta(delta.pagesCrawledDelta)} · Critical{' '}
            {formatDelta(delta.criticalDelta, true)} · High {formatDelta(delta.highDelta, true)} · Avg
            TTFB {delta.avgTtfbDeltaMs > 0 ? `+${delta.avgTtfbDeltaMs}` : delta.avgTtfbDeltaMs} ms
          </div>
        )}
      </div>

      {/* Empty State before first real crawl */}
      {!loadingRuns && runs.length === 0 && subView !== 'legacy' ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <Globe className="w-8 h-8 text-[#0F2942] mx-auto opacity-80" />
          <h3 className="text-sm font-semibold text-slate-900">
            No Live HTTP Crawl Executed Yet
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            This audit workspace only reports genuine results measured from real HTTP requests and
            parsed HTML responses. Click &quot;Start Real Website Crawl&quot; above to inspect live
            routes, redirects, broken links, canonicals, sitemaps, schema, and Core Web Vitals.
          </p>
          <div className="pt-1 flex items-center justify-center gap-3">
            {canEdit && (
              <button
                type="button"
                disabled={startingCrawl}
                onClick={() => handleStartCrawl(true)}
                className="px-4 py-2 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer"
              >
                Start First Real Crawl
              </button>
            )}
            <button
              type="button"
              onClick={() => setSubView('legacy')}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md cursor-pointer"
            >
              View DB Config Snapshot
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Sub-view Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setSubView('issues')}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  subView === 'issues'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Issues Workbench ({details?.issues.total ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setSubView('pages')}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  subView === 'pages'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Crawled Pages Inspector ({details?.pages.total ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setSubView('legacy')}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  subView === 'legacy'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                DB Config Snapshot
              </button>
            </div>

            {subView !== 'legacy' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchQuery(searchInput.trim());
                  setIssuesPage(1);
                  setPagesPage(1);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Filter URL, title, or issue..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-56"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded-md cursor-pointer"
                >
                  Apply
                </button>
              </form>
            )}
          </div>

          {/* SUB-VIEW 1: ISSUES WORKBENCH */}
          {subView === 'issues' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              {/* Filter Bar */}
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {['all', 'critical', 'high', 'medium', 'low'].map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => {
                        setSeverityFilter(sev);
                        setIssuesPage(1);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer capitalize ${
                        severityFilter === sev
                          ? 'bg-[#0F2942] text-white border-[#0F2942]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {sev === 'all' ? 'All Priorities' : sev}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setIssuesPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="all">All 22 Check Categories</option>
                    {categoriesList.map(([cat, cnt]) => (
                      <option key={cat} value={cat}>
                        {cat} ({cnt})
                      </option>
                    ))}
                  </select>

                  <select
                    value={fixStatusFilter}
                    onChange={(e) => {
                      setFixStatusFilter(e.target.value);
                      setIssuesPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="all">All Statuses</option>
                    <option value="open">Open Only</option>
                    <option value="fixed">Marked as Fixed</option>
                    <option value="ignored">Ignored</option>
                  </select>
                </div>
              </div>

              {loadingDetails && !details ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Loading crawl audit issues...
                </div>
              ) : !details || details.issues.items.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No issues match the selected filters for Run #{selectedRunId}.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {details.issues.items.map((iss) => {
                    const sevColor =
                      iss.severity === 'critical'
                        ? 'text-rose-700'
                        : iss.severity === 'high'
                          ? 'text-amber-700'
                          : iss.severity === 'medium'
                            ? 'text-sky-700'
                            : 'text-slate-600';
                    const isFixed = iss.fixStatus === 'fixed';
                    return (
                      <div
                        key={iss.id}
                        className={`p-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 ${
                          isFixed ? 'bg-slate-50/70 opacity-80' : 'bg-white'
                        }`}
                      >
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={`font-bold uppercase tracking-wider text-[11px] ${sevColor}`}>
                              {iss.severity}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-semibold text-slate-900">{iss.title}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-mono text-[#0F2942] break-all">
                              {iss.affectedUrl}
                            </span>
                            <span>·</span>
                            <span>{iss.issueType}</span>
                            <span>·</span>
                            <span>{iss.category}</span>
                            <span>·</span>
                            <span
                              className={
                                isFixed
                                  ? 'text-emerald-700 font-semibold'
                                  : iss.fixStatus === 'ignored'
                                    ? 'text-slate-500 font-medium'
                                    : 'text-slate-700 font-medium'
                              }
                            >
                              Status: {iss.fixStatus.toUpperCase()}
                              {isFixed && iss.fixedBy ? ` (${iss.fixedBy})` : ''}
                            </span>
                          </div>

                          <p className="text-xs text-slate-600">{iss.description}</p>
                          <div className="text-xs text-slate-800 pt-0.5">
                            <span className="font-semibold text-[#0F2942]">Suggested Fix: </span>
                            <span>{iss.suggestedFix}</span>
                          </div>
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-2 shrink-0">
                            {isFixed ? (
                              <button
                                type="button"
                                disabled={updatingIssueId === iss.id}
                                onClick={() => handleUpdateIssueStatus(iss, 'open')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md whitespace-nowrap cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reopen</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={updatingIssueId === iss.id}
                                onClick={() => handleUpdateIssueStatus(iss, 'fixed')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-md whitespace-nowrap cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {updatingIssueId === iss.id ? 'Saving...' : 'Mark as Fixed'}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Issues Pagination */}
              {details && details.issues.totalPages > 1 && (
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span className="tabular-nums">
                    Page {details.issues.page} of {details.issues.totalPages} ·{' '}
                    {details.issues.total} issues
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={details.issues.page <= 1}
                      onClick={() => setIssuesPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      disabled={details.issues.page >= details.issues.totalPages}
                      onClick={() =>
                        setIssuesPage((p) => Math.min(details.issues.totalPages, p + 1))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUB-VIEW 2: CRAWLED PAGES INSPECTOR */}
          {subView === 'pages' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Path &amp; Title</th>
                      <th className="px-3 py-2.5 font-medium">HTTP</th>
                      <th className="px-3 py-2.5 font-medium text-right">TTFB / Load</th>
                      <th className="px-3 py-2.5 font-medium text-right">H1 / H2</th>
                      <th className="px-3 py-2.5 font-medium text-right">Inlinks</th>
                      <th className="px-3 py-2.5 font-medium text-right">Alt Miss</th>
                      <th className="px-3 py-2.5 font-medium">Sitemap / Schema / Mobile</th>
                      <th className="px-3 py-2.5 font-medium text-right">CWV Telemetry</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {!details || details.pages.items.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                          No crawled pages matched your query.
                        </td>
                      </tr>
                    ) : (
                      details.pages.items.map((p) => {
                        let cwv: PageCwvTelemetry | null = null;
                        try {
                          cwv = JSON.parse(p.cwvJson) as PageCwvTelemetry;
                        } catch {
                          cwv = null;
                        }
                        const isExpanded = expandedPageId === p.id;
                        const statusColor =
                          p.statusCode >= 500 || p.statusCode === 0
                            ? 'text-rose-700 font-bold'
                            : p.statusCode >= 400
                              ? 'text-rose-600 font-bold'
                              : p.statusCode >= 300 || p.redirectHops > 0
                                ? 'text-amber-700 font-semibold'
                                : 'text-emerald-700 font-semibold';

                        return (
                          <Fragment key={p.id}>
                            <tr className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 max-w-[260px]">
                                <div className="font-mono text-[11px] font-medium text-[#0F2942] truncate">
                                  {p.path}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {p.metaTitle || '(missing title)'}
                                </div>
                              </td>
                              <td className={`px-3 py-2.5 tabular-nums font-mono ${statusColor}`}>
                                {p.statusCode || 'ERR'}
                                {p.redirectHops > 0 && (
                                  <span className="text-[10px] text-amber-700 ml-1">
                                    ({p.redirectHops}r)
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums font-mono text-slate-700 whitespace-nowrap">
                                {p.ttfbMs} / {p.loadTimeMs} ms
                              </td>
                              <td className="px-3 py-2.5 text-right tabular-nums font-mono text-slate-700">
                                {p.h1Count} / {p.h2Count}
                              </td>
                              <td
                                className={`px-3 py-2.5 text-right tabular-nums font-mono ${
                                  p.path !== '/' && p.inlinksCount === 0
                                    ? 'text-amber-700 font-bold'
                                    : 'text-slate-700'
                                }`}
                              >
                                {p.inlinksCount}
                              </td>
                              <td
                                className={`px-3 py-2.5 text-right tabular-nums font-mono ${
                                  p.imagesMissingAlt > 0 ? 'text-amber-700 font-bold' : 'text-slate-600'
                                }`}
                              >
                                {p.imagesMissingAlt}/{p.imagesTotal}
                              </td>
                              <td className="px-3 py-2.5 text-[11px] text-slate-600 whitespace-nowrap">
                                {p.isInSitemap ? 'SM:Yes' : 'SM:No'} ·{' '}
                                {p.schemaValid ? 'LD:OK' : p.hasSchemaJsonLd ? 'LD:Err' : 'LD:No'} ·{' '}
                                {p.hasViewportMeta ? 'Mob:OK' : 'Mob:No'}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedPageId(isExpanded ? null : p.id)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-white border border-slate-200 hover:border-[#0F2942] rounded cursor-pointer"
                                >
                                  <span>Inspect</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${p.id}-exp`} className="bg-slate-50/90">
                                <td colSpan={8} className="px-4 py-3 text-xs">
                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
                                    <div className="space-y-1">
                                      <div className="font-semibold text-slate-800">
                                        DOM &amp; Indexing Signals
                                      </div>
                                      <div className="text-slate-600 font-mono break-all">
                                        Canonical: {p.canonicalUrl || '—'}
                                      </div>
                                      <div className="text-slate-600">
                                        Robots: {p.robotsMeta || p.xRobotsTag || 'index, follow'} ·
                                        Words: {p.wordCount}
                                      </div>
                                      <div className="text-slate-600">
                                        Discovered From: <span className="font-mono">{p.discoveredFrom}</span> (depth{' '}
                                        {p.depth})
                                      </div>
                                    </div>
                                    <div className="space-y-1">
                                      <div className="font-semibold text-slate-800">
                                        Measured CWV &amp; Payload Signals
                                      </div>
                                      <div className="text-slate-600 tabular-nums">
                                        HTML Payload: {cwv?.htmlSizeKb ?? 0} KB · Compression:{' '}
                                        {cwv?.compressionEncoding || 'none'}
                                      </div>
                                      <div className="text-slate-600 tabular-nums">
                                        Blocking Scripts: {cwv?.renderBlockingScripts ?? 0} · Blocking CSS:{' '}
                                        {cwv?.renderBlockingStylesheets ?? 0}
                                      </div>
                                      <div className="text-slate-600 tabular-nums">
                                        Hero Preload: {cwv?.heroPreloadPresent ? 'Yes' : 'No'} · Imgs w/o
                                        Dimensions: {cwv?.imagesMissingDimensions ?? 0}
                                      </div>
                                    </div>
                                    <div className="space-y-1">
                                      <div className="font-semibold text-slate-800">
                                        Link Graph &amp; Optional Google PSI
                                      </div>
                                      <div className="text-slate-600 tabular-nums">
                                        Broken Internal Links: {p.brokenInternalCount} · Broken External:{' '}
                                        {p.brokenExternalCount}
                                      </div>
                                      {cwv?.psiPerformanceScore !== undefined &&
                                      cwv?.psiPerformanceScore !== null ? (
                                        <div className="text-emerald-800 font-mono tabular-nums">
                                          Google PSI Score: {cwv.psiPerformanceScore}/100 · LCP{' '}
                                          {cwv.psiLcpMs}ms · CLS {cwv.psiCls} · INP {cwv.psiInpMs}ms
                                        </div>
                                      ) : (
                                        <div className="text-slate-400">
                                          Google PSI: Local/private URL or not queried
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {details && details.pages.totalPages > 1 && (
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span className="tabular-nums">
                    Page {details.pages.page} of {details.pages.totalPages} · {details.pages.total}{' '}
                    pages
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={details.pages.page <= 1}
                      onClick={() => setPagesPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      disabled={details.pages.page >= details.pages.totalPages}
                      onClick={() =>
                        setPagesPage((p) => Math.min(details.pages.totalPages, p + 1))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUB-VIEW 3: LEGACY DB CONFIG SNAPSHOT (kept non-destructively for config quick-check) */}
          {subView === 'legacy' && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Legacy Database Config Quick-Check (Non-Crawler)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Evaluates metadata rows stored in PostgreSQL directly. Use the Real HTTP Crawler
                    tab for genuine live-rendered audits.
                  </p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    disabled={legacyAuditRunning}
                    onClick={onRunLegacyAudit}
                    className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded-md cursor-pointer disabled:opacity-50"
                  >
                    {legacyAuditRunning ? 'Running DB Check...' : 'Run DB Config Check'}
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {(legacyAudit?.checks ?? []).map((chk) => (
                  <div
                    key={chk.id}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-slate-900">{chk.label}</span>
                      <span className="text-slate-400 mx-2">·</span>
                      <span className="text-slate-500">{chk.detail}</span>
                    </div>
                    <span className="text-[11px] font-semibold uppercase text-slate-600">
                      {chk.status || (chk.passed ? 'pass' : 'fail')}
                    </span>
                  </div>
                ))}
              </div>

              {legacyAuditHistory.length > 0 && (
                <div className="text-xs text-slate-500 pt-2">
                  Saved DB Snapshots: {legacyAuditHistory.length} runs recorded.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
