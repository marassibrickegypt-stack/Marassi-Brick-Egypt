import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileSearch,
  Globe,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CompetitorAnalysisOverviewPayload,
  CompetitorTrackingStatus,
  DbSeoCompetitor,
  DbSeoSetting,
} from '../../types/marassi';
import { ConfirmModal, formatDateTimeShort, type AuthFetchFn } from './AdminUi';

interface SeoCompetitorAnalysisTabProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  settings: DbSeoSetting[];
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

type CompSubTab = 'registry' | 'keyword_gap' | 'landing_pages' | 'content' | 'comparison';

export function SeoCompetitorAnalysisTab({
  authFetch,
  canEdit,
  settings,
  onStatus,
  onError,
}: SeoCompetitorAnalysisTabProps) {
  const [data, setData] = useState<CompetitorAnalysisOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<CompSubTab>('registry');
  const [selectedCompId, setSelectedCompId] = useState<number | null>(null);

  // Gap filters
  const [gapTypeFilter, setGapTypeFilter] = useState<'all' | 'missing' | 'shared' | 'marassi_unique'>('all');
  const [gapSearch, setGapSearch] = useState('');

  // Add/Edit Competitor Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingComp, setEditingComp] = useState<DbSeoCompetitor | null>(null);
  const [formDomain, setFormDomain] = useState('');
  const [formCompanyName, setFormCompanyName] = useState('');
  const [formWebsite, setFormWebsite] = useState('');
  const [formCountry, setFormCountry] = useState('EG');
  const [formStatus, setFormStatus] = useState<CompetitorTrackingStatus>('active');
  const [formNotes, setFormNotes] = useState('');
  const [savingComp, setSavingComp] = useState(false);

  // Import Competitor Keywords CSV Modal
  const [importTargetComp, setImportTargetComp] = useState<DbSeoCompetitor | null>(null);
  const [importCsvText, setImportCsvText] = useState('');
  const [importingKws, setImportingKws] = useState(false);

  // Live Content Analysis controls
  const [analyzingId, setAnalyzingId] = useState<number | null>(null);
  const [analyzeUrlOverride, setAnalyzeUrlOverride] = useState('');
  const [marassiRouteCompare, setMarassiRouteCompare] = useState('/');
  const [syncingCompId, setSyncingCompId] = useState<number | null>(null);
  const [syncProviderChoice, setSyncProviderChoice] = useState<'semrush' | 'ahrefs'>('semrush');

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<DbSeoCompetitor | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCompetitors = useCallback(async () => {
    setLoading(true);
    try {
      const qs = selectedCompId ? `?competitorId=${selectedCompId}` : '';
      const res = await authFetch(`/api/admin/seo/competitors${qs}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to load competitor analysis.');
      setData(body as CompetitorAnalysisOverviewPayload);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load competitors.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, onError, selectedCompId]);

  useEffect(() => {
    void loadCompetitors();
  }, [loadCompetitors]);

  const openCreateModal = () => {
    setEditingComp(null);
    setFormDomain('');
    setFormCompanyName('');
    setFormWebsite('');
    setFormCountry('EG');
    setFormStatus('active');
    setFormNotes('');
    setModalOpen(true);
  };

  const openEditModal = (c: DbSeoCompetitor) => {
    setEditingComp(c);
    setFormDomain(c.domain);
    setFormCompanyName(c.companyName);
    setFormWebsite(c.website);
    setFormCountry(c.country || 'EG');
    setFormStatus((c.trackingStatus as CompetitorTrackingStatus) || 'active');
    setFormNotes(c.notes || '');
    setModalOpen(true);
  };

  const handleSaveCompetitor = async () => {
    if (!formDomain.trim() || !formCompanyName.trim()) {
      onError('Competitor Domain and Company Name are required.');
      return;
    }
    setSavingComp(true);
    try {
      const url = editingComp
        ? `/api/admin/seo/competitors/${editingComp.id}`
        : '/api/admin/seo/competitors';
      const method = editingComp ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: formDomain.trim(),
          companyName: formCompanyName.trim(),
          website: formWebsite.trim() || `https://${formDomain.trim()}`,
          country: formCountry.trim().toUpperCase() || 'EG',
          trackingStatus: formStatus,
          notes: formNotes.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to save competitor.');
      onStatus(
        editingComp
          ? `Updated competitor "${formCompanyName}".`
          : `Added competitor "${formCompanyName}".`
      );
      setModalOpen(false);
      await loadCompetitors();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save competitor.');
    } finally {
      setSavingComp(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/admin/seo/competitors/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to delete competitor.');
      onStatus(`Removed competitor "${deleteTarget.companyName}".`);
      if (selectedCompId === deleteTarget.id) setSelectedCompId(null);
      setDeleteTarget(null);
      await loadCompetitors();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete competitor.');
    } finally {
      setDeleting(false);
    }
  };

  const handleAnalyzeContent = async (comp: DbSeoCompetitor, customUrl?: string) => {
    setAnalyzingId(comp.id);
    try {
      const res = await authFetch(`/api/admin/seo/competitors/${comp.id}/analyze-content`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: customUrl || analyzeUrlOverride || comp.website,
          marassiRoute: marassiRouteCompare,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Live competitor content analysis failed.');
      onStatus(
        `Analyzed live page for ${comp.domain} (HTTP ${body.analysis?.statusCode}, ${body.analysis?.wordCount} words).`
      );
      setSelectedCompId(comp.id);
      setSubTab('content');
      await loadCompetitors();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Competitor content analysis failed.');
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleSyncProvider = async (comp: DbSeoCompetitor) => {
    setSyncingCompId(comp.id);
    try {
      const res = await authFetch(`/api/admin/seo/competitors/${comp.id}/sync-provider`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: syncProviderChoice }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Provider sync failed.');
      onStatus(
        `Synced ${comp.domain} via ${syncProviderChoice.toUpperCase()}: +${body.insertedCount} / ~${body.updatedCount} keywords.`
      );
      await loadCompetitors();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Competitor provider sync failed.');
    } finally {
      setSyncingCompId(null);
    }
  };

  const handleImportKeywordsCsv = async () => {
    if (!importTargetComp || !importCsvText.trim()) return;
    setImportingKws(true);
    try {
      const res = await authFetch(
        `/api/admin/seo/competitors/${importTargetComp.id}/keywords/import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csvText: importCsvText }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to import competitor keywords.');
      onStatus(
        `Imported ${importTargetComp.domain} keywords: +${body.insertedCount} inserted, ~${body.updatedCount} updated.`
      );
      setImportTargetComp(null);
      setImportCsvText('');
      await loadCompetitors();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportingKws(false);
    }
  };

  const handleExportGapCsv = async () => {
    try {
      const qs = selectedCompId ? `?competitorId=${selectedCompId}` : '';
      const res = await authFetch(`/api/admin/seo/competitors/export${qs}`);
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'marassi-competitor-keyword-gap.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export competitor gap CSV.');
    }
  };

  const filteredGapRows = (data?.gapRows || []).filter((r) => {
    if (gapTypeFilter !== 'all' && r.gapType !== gapTypeFilter) return false;
    if (gapSearch.trim() && !r.keyword.toLowerCase().includes(gapSearch.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  const activeCompForContent =
    (selectedCompId && data?.competitors.find((c) => c.id === selectedCompId)) ||
    data?.competitors[0] ||
    null;

  const hasSemrushOrAhrefs = Boolean(
    data?.externalProviders.some(
      (p) => (p.provider === 'semrush' || p.provider === 'ahrefs') && p.configured
    )
  );

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Competitor Intelligence &amp; Keyword Gap Matrix
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track real market competitors across Egypt concrete block manufacturing. Competitor
            lists start empty (zero fabricated data) and populate via verified CSV imports, live URL
            crawls, or Semrush/Ahrefs API.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data && data.competitors.length > 0 && (
            <select
              value={selectedCompId ?? ''}
              onChange={(e) => setSelectedCompId(e.target.value ? Number(e.target.value) : null)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="">All Competitors ({data.competitors.length})</option>
              {data.competitors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName} ({c.domain})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleExportGapCsv}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Gap CSV</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md hover:bg-[#173a5e] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Competitor</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Row */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Tracked Competitors</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {data.competitors.length}
            </div>
            <div className="text-[10px] text-slate-400">
              {data.competitors.filter((c) => c.trackingStatus === 'active').length} active
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Missing Keywords (Gap)</div>
            <div className="text-xl font-bold text-rose-700 tabular-nums mt-0.5">
              {data.missingKeywords.length}
            </div>
            <div className="text-[10px] text-slate-400">Competitors rank, Marassi absent</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Shared Keywords</div>
            <div className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {data.sharedKeywords.length}
            </div>
            <div className="text-[10px] text-slate-400">Head-to-head overlap</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Competitor Landing Pages</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {data.landingPages.length}
            </div>
            <div className="text-[10px] text-slate-400">Ranking URLs detected</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">External Data Provider</div>
            <div className="text-xs font-semibold text-slate-900 mt-1.5">
              {hasSemrushOrAhrefs ? 'Semrush / Ahrefs Connected' : 'Manual / Live Crawl Mode'}
            </div>
            <div className="text-[10px] text-slate-400">
              {hasSemrushOrAhrefs
                ? 'Ready for automated sync'
                : 'Add key in External Providers'}
            </div>
          </div>
        </div>
      )}

      {/* Sub-Navigation */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'registry', label: 'Competitor List', icon: Globe },
                { id: 'keyword_gap', label: 'Keyword Gap · Shared · Missing', icon: Layers },
                { id: 'landing_pages', label: 'Landing Pages', icon: ExternalLink },
                { id: 'content', label: 'Live Content Analysis', icon: FileSearch },
                { id: 'comparison', label: 'Visibility & Backlink Comparison', icon: BarChart3 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
                    subTab === t.id
                      ? 'bg-[#0F2942] text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 1. COMPETITOR REGISTRY */}
        {subTab === 'registry' && (
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading competitors...</div>
            ) : !data || data.competitors.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <Globe className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-xs font-semibold text-slate-700">
                  No competitors registered yet
                </div>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  This workspace intentionally avoids fabricated or placeholder competitors. Click
                  &quot;Add Competitor&quot; to register a real competitor domain, crawl their live
                  content, or import verified Semrush/Ahrefs keyword exports.
                </p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Competitor</span>
                  </button>
                )}
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Company &amp; Domain</th>
                    <th className="px-3 py-2.5 font-medium">Country</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium text-right">Observed KWs</th>
                    <th className="px-3 py-2.5 font-medium">Last Live Crawl</th>
                    <th className="px-3 py-2.5 font-medium">Notes</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.competitors.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{c.companyName}</div>
                        <a
                          href={c.website}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-indigo-700 hover:underline font-mono inline-flex items-center gap-1"
                        >
                          <span>{c.domain}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{c.country}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            c.trackingStatus === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : c.trackingStatus === 'paused'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {c.trackingStatus}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium">
                        {c.keywordsCount}
                      </td>
                      <td className="px-3 py-3 text-[11px] text-slate-500">
                        {c.lastAnalyzedAt
                          ? `${formatDateTimeShort(c.lastAnalyzedAt)} (${c.contentAnalysis?.wordCount ?? 0}w)`
                          : 'Not crawled yet'}
                      </td>
                      <td className="px-3 py-3 text-slate-500 max-w-[200px] truncate">
                        {c.notes || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                disabled={analyzingId === c.id}
                                onClick={() => handleAnalyzeContent(c)}
                                title="Run real HTTP content analysis"
                                className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                              >
                                {analyzingId === c.id ? 'Analyzing...' : 'Analyze Content'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setImportTargetComp(c);
                                  setImportCsvText('');
                                }}
                                title="Import competitor keywords CSV"
                                className="p-1.5 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5 text-slate-600" />
                              </button>
                              <button
                                type="button"
                                disabled={syncingCompId === c.id}
                                onClick={() => handleSyncProvider(c)}
                                title="Sync via Semrush/Ahrefs API"
                                className="p-1.5 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 text-slate-600 ${
                                    syncingCompId === c.id ? 'animate-spin' : ''
                                  }`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(c)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(c)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* 2. KEYWORD GAP / SHARED / MISSING */}
        {subTab === 'keyword_gap' && (
          <div className="space-y-0">
            <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    { id: 'all', label: `All (${data?.gapRows.length ?? 0})` },
                    { id: 'missing', label: `Missing / Gap (${data?.missingKeywords.length ?? 0})` },
                    { id: 'shared', label: `Shared (${data?.sharedKeywords.length ?? 0})` },
                    { id: 'marassi_unique', label: 'Marassi Leading Only' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGapTypeFilter(g.id)}
                    className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                      gapTypeFilter === g.id
                        ? 'bg-[#0F2942] text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={gapSearch}
                  onChange={(e) => setGapSearch(e.target.value)}
                  placeholder="Search keyword gap..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Keyword</th>
                    <th className="px-3 py-2.5 font-medium">Classification</th>
                    <th className="px-3 py-2.5 font-medium text-right">Marassi Pos.</th>
                    <th className="px-3 py-2.5 font-medium text-right">Best Comp Pos.</th>
                    <th className="px-3 py-2.5 font-medium">Competitor Rankings</th>
                    <th className="px-3 py-2.5 font-medium text-right">Verified Volume</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredGapRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Import verified competitor keyword CSVs or sync Semrush/Ahrefs to populate
                        Keyword Gap comparisons.
                      </td>
                    </tr>
                  ) : (
                    filteredGapRows.map((row) => (
                      <tr key={row.keyword} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          <div>{row.keyword}</div>
                          {row.marassiRoute && (
                            <div className="text-[10px] font-mono text-slate-400">
                              Marassi target: {row.marassiRoute}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                              row.gapType === 'missing'
                                ? 'bg-rose-50 text-rose-700'
                                : row.gapType === 'shared'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {row.gapType === 'missing'
                              ? 'Missing Gap'
                              : row.gapType === 'shared'
                                ? 'Shared'
                                : 'Marassi Only'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold">
                          {row.marassiPosition ? `#${row.marassiPosition}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-indigo-700">
                          {row.bestCompetitorPosition ? `#${row.bestCompetitorPosition}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          {row.competitorPositions.length === 0 ? (
                            <span className="text-slate-400">No competitor ranking</span>
                          ) : (
                            row.competitorPositions.map((cp) => (
                              <span key={cp.competitorId} className="inline-block mr-3">
                                <span className="font-medium text-slate-800">{cp.domain}:</span> #
                                {cp.position}
                              </span>
                            ))
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">
                          {row.searchVolume !== null ? row.searchVolume.toLocaleString() : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. COMPETITOR LANDING PAGES */}
        {subTab === 'landing_pages' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Competitor</th>
                  <th className="px-3 py-2.5 font-medium">Landing Page URL</th>
                  <th className="px-3 py-2.5 font-medium text-right">Keywords</th>
                  <th className="px-3 py-2.5 font-medium text-right">Best Pos.</th>
                  <th className="px-3 py-2.5 font-medium text-right">Avg Pos.</th>
                  <th className="px-3 py-2.5 font-medium">Top Ranking Terms</th>
                  <th className="px-4 py-2.5 font-medium text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!data || data.landingPages.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No competitor landing pages discovered yet. Import competitor keyword URLs or
                      sync from Semrush/Ahrefs.
                    </td>
                  </tr>
                ) : (
                  data.landingPages.map((lp) => {
                    const comp = data.competitors.find((c) => c.id === lp.competitorId);
                    return (
                      <tr key={`${lp.competitorId}-${lp.url}`} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {lp.companyName}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-indigo-700 break-all max-w-xs">
                          {lp.url}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{lp.keywordsCount}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold">
                          #{lp.bestPosition}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">#{lp.avgPosition}</td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          {lp.topKeywords.join(' · ')}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {canEdit && comp && (
                            <button
                              type="button"
                              disabled={analyzingId === comp.id}
                              onClick={() => handleAnalyzeContent(comp, lp.url)}
                              className="px-2.5 py-1 text-[11px] bg-[#0F2942] text-white rounded cursor-pointer disabled:opacity-50"
                            >
                              Analyze Live Page
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 4. LIVE CONTENT ANALYSIS (SIDE-BY-SIDE MARASSI COMPARISON) */}
        {subTab === 'content' && (
          <div className="p-5 space-y-5">
            {!activeCompForContent ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Add a competitor first to analyze their live webpage content structure against
                Marassi Brick.
              </div>
            ) : (
              <>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-1 lg:grid-cols-4 gap-3 items-end text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Competitor</label>
                    <select
                      value={activeCompForContent.id}
                      onChange={(e) => setSelectedCompId(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                    >
                      {data?.competitors.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.companyName} ({c.domain})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Target URL to Fetch (Public HTTPS)
                    </label>
                    <input
                      type="text"
                      value={analyzeUrlOverride || activeCompForContent.website}
                      onChange={(e) => setAnalyzeUrlOverride(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Compare Against Marassi Route
                    </label>
                    <select
                      value={marassiRouteCompare}
                      onChange={(e) => setMarassiRouteCompare(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="/">/ (Home Page)</option>
                      {settings
                        .filter((s) => s.routePath !== '/')
                        .map((s) => (
                          <option key={s.id} value={s.routePath}>
                            {s.routePath}
                          </option>
                        ))}
                    </select>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={analyzingId === activeCompForContent.id}
                      onClick={() => handleAnalyzeContent(activeCompForContent)}
                      className="px-4 py-1.5 bg-[#0F2942] text-white font-medium rounded-md cursor-pointer disabled:opacity-50"
                    >
                      {analyzingId === activeCompForContent.id
                        ? 'Crawling Live URL...'
                        : 'Fetch & Analyze Live Content'}
                    </button>
                  )}
                </div>

                {activeCompForContent.contentAnalysis ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                    <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="font-semibold text-slate-900">
                          {activeCompForContent.companyName} — Live Crawl Telemetry
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-mono">
                          HTTP {activeCompForContent.contentAnalysis.statusCode} ·{' '}
                          {activeCompForContent.contentAnalysis.ttfbMs} ms
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 text-center">
                        <div className="p-2.5 bg-slate-50 rounded">
                          <div className="text-[10px] text-slate-500">Word Count</div>
                          <div className="text-base font-bold text-slate-900 tabular-nums">
                            {activeCompForContent.contentAnalysis.wordCount.toLocaleString()}
                          </div>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded">
                          <div className="text-[10px] text-slate-500">H1 / H2 Tags</div>
                          <div className="text-base font-bold text-slate-900 tabular-nums">
                            {activeCompForContent.contentAnalysis.h1Texts.length} /{' '}
                            {activeCompForContent.contentAnalysis.h2Texts.length}
                          </div>
                        </div>
                        <div className="p-2.5 bg-slate-50 rounded">
                          <div className="text-[10px] text-slate-500">Missing Img Alt</div>
                          <div className="text-base font-bold text-slate-900 tabular-nums">
                            {activeCompForContent.contentAnalysis.imagesMissingAlt} /{' '}
                            {activeCompForContent.contentAnalysis.imagesTotal}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div>
                          <div className="text-[10px] font-semibold uppercase text-slate-400">
                            Meta Title ({activeCompForContent.contentAnalysis.titleLength} chars)
                          </div>
                          <div className="text-slate-900 font-medium">
                            {activeCompForContent.contentAnalysis.title || '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold uppercase text-slate-400">
                            Meta Description (
                            {activeCompForContent.contentAnalysis.descriptionLength} chars)
                          </div>
                          <div className="text-slate-600">
                            {activeCompForContent.contentAnalysis.metaDescription || '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold uppercase text-slate-400">
                            Schema.org JSON-LD Types
                          </div>
                          <div className="text-slate-700 font-mono text-[11px]">
                            {activeCompForContent.contentAnalysis.schemaTypes.join(', ') || 'None detected'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white">
                      <div className="border-b border-slate-100 pb-2 font-semibold text-slate-900">
                        Structure &amp; Side-by-Side Marassi Benchmark (
                        {activeCompForContent.contentAnalysis.comparedMarassiRoute})
                      </div>
                      <div className="space-y-2">
                        <div className="p-2.5 bg-blue-50/50 border border-blue-100 rounded space-y-1">
                          <div className="text-[10px] font-semibold text-blue-900">
                            Marassi Meta Title
                          </div>
                          <div className="text-slate-800">
                            {activeCompForContent.contentAnalysis.marassiTitle || 'Not configured'}
                          </div>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-700">
                          Competitor Headings (H1 &amp; Top H2)
                        </div>
                        <ul className="space-y-1 max-h-48 overflow-y-auto text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded">
                          {activeCompForContent.contentAnalysis.h1Texts.map((h, idx) => (
                            <li key={`h1-${idx}`} className="font-semibold text-slate-900">
                              [H1] {h}
                            </li>
                          ))}
                          {activeCompForContent.contentAnalysis.h2Texts.map((h, idx) => (
                            <li key={`h2-${idx}`}>[H2] {h}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 border border-dashed border-slate-200 rounded-md text-center text-xs text-slate-400">
                    Click &quot;Fetch &amp; Analyze Live Content&quot; above to run a real HTTP
                    inspection of {activeCompForContent.website}.
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 5. ORGANIC VISIBILITY & BACKLINK COMPARISON */}
        {subTab === 'comparison' && data && (
          <div className="p-5 space-y-5">
            {data.comparisonMatrix.length <= 1 ? (
              <div className="p-6 border border-dashed border-slate-200 rounded text-center text-xs text-slate-400">
                Add competitors and sync data or import backlinks to compare organic visibility and
                referring domains against Marassi Brick.
              </div>
            ) : (
              <>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.comparisonMatrix}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="entity" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        dataKey="trackedKeywordsCount"
                        name="Observed Keywords"
                        fill="#0F2942"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="referringDomainsCount"
                        name="Referring Domains"
                        fill="#059669"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="backlinksCount"
                        name="Backlinks"
                        fill="#6366f1"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Domain / Entity</th>
                        <th className="px-3 py-2.5 font-medium text-right">Observed KWs</th>
                        <th className="px-3 py-2.5 font-medium text-right">Shared</th>
                        <th className="px-3 py-2.5 font-medium text-right">Missing Gap</th>
                        <th className="px-3 py-2.5 font-medium text-right">Est. Traffic (API)</th>
                        <th className="px-3 py-2.5 font-medium text-right">Ref. Domains</th>
                        <th className="px-3 py-2.5 font-medium text-right">Backlinks</th>
                        <th className="px-3 py-2.5 font-medium text-right">DR / DA (API)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.comparisonMatrix.map((row) => (
                        <tr
                          key={row.entity}
                          className={row.isMarassi ? 'bg-blue-50/40 font-semibold' : 'hover:bg-slate-50'}
                        >
                          <td className="px-4 py-2.5 text-slate-900">{row.entity}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {row.trackedKeywordsCount}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">
                            {row.sharedWithMarassiCount}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-rose-700">
                            {row.missingFromMarassiCount}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                            {row.providerOrganicTraffic !== null
                              ? row.providerOrganicTraffic.toLocaleString()
                              : 'API Required'}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {row.referringDomainsCount}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {row.backlinksCount}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                            {row.domainRating !== null ? row.domainRating : 'API Required'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Competitor Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingComp ? `Edit Competitor: ${editingComp.domain}` : 'Add Real Competitor'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-xs text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    value={formCompanyName}
                    onChange={(e) => setFormCompanyName(e.target.value)}
                    placeholder="e.g. Misr Cement Blocks"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Domain *
                  </label>
                  <input
                    type="text"
                    value={formDomain}
                    onChange={(e) => setFormDomain(e.target.value)}
                    placeholder="e.g. example-blocks.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Website URL
                  </label>
                  <input
                    type="text"
                    value={formWebsite}
                    onChange={(e) => setFormWebsite(e.target.value)}
                    placeholder="https://example-blocks.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Country
                  </label>
                  <input
                    type="text"
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md uppercase"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Tracking Status
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as CompetitorTrackingStatus)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Geographic footprint, factories, target keywords..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingComp}
                onClick={handleSaveCompetitor}
                className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {savingComp ? 'Saving...' : editingComp ? 'Save Changes' : 'Add Competitor'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Competitor Keywords CSV Modal */}
      {importTargetComp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Import Verified Keywords for {importTargetComp.companyName}
              </h3>
              <button
                type="button"
                onClick={() => setImportTargetComp(null)}
                className="text-xs text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600">
                Paste CSV rows from Semrush, Ahrefs, or DataForSEO (`keyword, position, url,
                search_volume, difficulty, data_source`). Search Volume &amp; Difficulty are only
                kept when Data Source is verified (Semrush / Ahrefs / DataForSEO).
              </p>
              <textarea
                rows={7}
                value={importCsvText}
                onChange={(e) => setImportCsvText(e.target.value)}
                placeholder={
                  'keyword,position,url,search_volume,difficulty,data_source\nطوب إسمنتي آلي,2,https://example.com/bricks,1200,28,Semrush'
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
              />
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportTargetComp(null)}
                className="px-3.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importingKws || !importCsvText.trim()}
                onClick={handleImportKeywordsCsv}
                className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {importingKws ? 'Importing...' : 'Import Competitor Keywords'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete Competitor "${deleteTarget?.companyName}"?`}
        message="This will remove the competitor profile and its imported keyword gap observations."
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
