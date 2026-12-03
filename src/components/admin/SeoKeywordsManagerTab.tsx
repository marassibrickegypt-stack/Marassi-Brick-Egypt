import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit3,
  History,
  Link2,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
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
  buildKeywordsCsvExport,
  isVerifiedMetricSource,
  parseKeywordsCsv,
  parsePositionHistory,
  type ParsedKeywordCsvRow,
} from '../../lib/seoIntelligence';
import type {
  DbSeoKeyword,
  KeywordCannibalizationIssue,
  SeoEntityCatalogItem,
} from '../../types/marassi';
import { formatDateTimeShort, type AuthFetchFn } from './AdminUi';

interface SeoKeywordsManagerTabProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  keywords: DbSeoKeyword[];
  entityCatalog: SeoEntityCatalogItem[];
  cannibalizationIssues: KeywordCannibalizationIssue[];
  onDataReload: () => Promise<void>;
  onRequestDeleteKeyword: (kw: DbSeoKeyword) => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const DATA_SOURCE_OPTIONS = [
  'Manual',
  'Marassi Strategy',
  'Google Search Console',
  'Google Keyword Planner',
  'Semrush',
  'Ahrefs',
  'Verified Tool',
  'CSV Import',
];

const INTENT_OPTIONS = [
  'Commercial',
  'Transactional',
  'Local',
  'Informational',
  'Navigational',
];

interface KeywordFormState {
  keyword: string;
  language: 'ar' | 'en';
  country: string;
  city: string;
  searchIntent: string;
  keywordCluster: string;
  isPrimary: boolean;
  secondaryKeywords: string;
  targetRoute: string;
  dataSource: string;
  monthlyVolume: string;
  keywordDifficulty: string;
  currentRank: string;
  impressions: string;
  clicks: string;
  ctr: string;
}

const EMPTY_FORM: KeywordFormState = {
  keyword: '',
  language: 'ar',
  country: 'EG',
  city: '',
  searchIntent: 'Commercial',
  keywordCluster: 'Core Brand & Manufacturing',
  isPrimary: true,
  secondaryKeywords: '',
  targetRoute: '/',
  dataSource: 'Manual',
  monthlyVolume: '',
  keywordDifficulty: '',
  currentRank: '0',
  impressions: '0',
  clicks: '0',
  ctr: '0',
};

export function SeoKeywordsManagerTab({
  authFetch,
  canEdit,
  keywords,
  entityCatalog,
  cannibalizationIssues,
  onDataReload,
  onRequestDeleteKeyword,
  onStatus,
  onError,
}: SeoKeywordsManagerTabProps) {
  // Multi-criteria Search & Filter state
  const [searchText, setSearchText] = useState('');
  const [filterLang, setFilterLang] = useState<'all' | 'ar' | 'en'>('all');
  const [filterCountry, setFilterCountry] = useState('all');
  const [filterCity, setFilterCity] = useState('');
  const [filterIntent, setFilterIntent] = useState('all');
  const [filterCluster, setFilterCluster] = useState('all');
  const [filterPrimary, setFilterPrimary] = useState<'all' | 'primary' | 'secondary'>(
    'all'
  );
  const [filterRoute, setFilterRoute] = useState('all');
  const [filterSource, setFilterSource] = useState('all');

  // Add / Edit Keyword Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingKw, setEditingKw] = useState<DbSeoKeyword | null>(null);
  const [formState, setFormState] = useState<KeywordFormState>(EMPTY_FORM);
  const [savingKw, setSavingKw] = useState(false);

  // Import CSV Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [csvInputText, setCsvInputText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  // Cannibalization Drawer / Banner
  const [showCannibalPanel, setShowCannibalPanel] = useState(false);

  // Position History Modal
  const [historyKw, setHistoryKw] = useState<DbSeoKeyword | null>(null);

  const uniqueClusters = useMemo(
    () =>
      Array.from(
        new Set(keywords.map((k) => k.keywordCluster || 'Core Brand & Manufacturing'))
      ),
    [keywords]
  );

  const uniqueCountries = useMemo(
    () => Array.from(new Set(keywords.map((k) => k.country || 'EG'))),
    [keywords]
  );

  const uniqueRoutes = useMemo(() => {
    const routes = new Set<string>([
      ...entityCatalog.map((c) => c.routePath),
      ...keywords.map((k) => k.targetRoute),
    ]);
    return Array.from(routes);
  }, [entityCatalog, keywords]);

  const filteredKeywords = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const cFilter = filterCity.trim().toLowerCase();
    return keywords.filter((kw) => {
      if (filterLang !== 'all' && (kw.language || 'ar') !== filterLang) return false;
      if (filterCountry !== 'all' && (kw.country || 'EG') !== filterCountry) return false;
      if (filterIntent !== 'all' && kw.searchIntent !== filterIntent) return false;
      if (
        filterCluster !== 'all' &&
        (kw.keywordCluster || 'Core Brand & Manufacturing') !== filterCluster
      ) {
        return false;
      }
      if (filterPrimary === 'primary' && !kw.isPrimary) return false;
      if (filterPrimary === 'secondary' && kw.isPrimary) return false;
      if (filterRoute !== 'all' && kw.targetRoute !== filterRoute) return false;
      if (filterSource !== 'all' && (kw.dataSource || 'Manual') !== filterSource) {
        return false;
      }
      if (cFilter && !(kw.city || '').toLowerCase().includes(cFilter)) return false;
      if (q) {
        const haystack = [
          kw.keyword,
          kw.secondaryKeywords || '',
          kw.targetRoute,
          kw.city || '',
          kw.keywordCluster || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    keywords,
    searchText,
    filterLang,
    filterCountry,
    filterCity,
    filterIntent,
    filterCluster,
    filterPrimary,
    filterRoute,
    filterSource,
  ]);

  const csvPreview = useMemo<{ rows: ParsedKeywordCsvRow[]; skippedCount: number }>(() => {
    if (!csvInputText.trim()) return { rows: [], skippedCount: 0 };
    return parseKeywordsCsv(csvInputText);
  }, [csvInputText]);

  const openAddModal = () => {
    setEditingKw(null);
    setFormState(EMPTY_FORM);
    setFormModalOpen(true);
  };

  const openEditModal = (kw: DbSeoKeyword) => {
    setEditingKw(kw);
    const verified = isVerifiedMetricSource(kw.dataSource);
    setFormState({
      keyword: kw.keyword,
      language: kw.language === 'en' ? 'en' : 'ar',
      country: kw.country || 'EG',
      city: kw.city || '',
      searchIntent: kw.searchIntent || 'Commercial',
      keywordCluster: kw.keywordCluster || 'Core Brand & Manufacturing',
      isPrimary: Boolean(kw.isPrimary),
      secondaryKeywords: kw.secondaryKeywords || '',
      targetRoute: kw.targetRoute || '/',
      dataSource: kw.dataSource || 'Manual',
      monthlyVolume: verified && kw.monthlyVolume > 0 ? String(kw.monthlyVolume) : '',
      keywordDifficulty:
        verified && kw.keywordDifficulty !== null && kw.keywordDifficulty !== undefined
          ? String(kw.keywordDifficulty)
          : '',
      currentRank: String(kw.currentRank || 0),
      impressions: String(kw.impressions ?? 0),
      clicks: String(kw.clicks ?? 0),
      ctr: String(kw.ctr ?? 0),
    });
    setFormModalOpen(true);
  };

  const handleSaveKeyword = async () => {
    if (!canEdit || !formState.keyword.trim()) return;
    setSavingKw(true);
    onError('');
    onStatus('');
    try {
      const verified = isVerifiedMetricSource(formState.dataSource);
      const payload = {
        keyword: formState.keyword.trim(),
        language: formState.language,
        country: formState.country.trim().toUpperCase() || 'EG',
        city: formState.city.trim(),
        searchIntent: formState.searchIntent,
        keywordCluster: formState.keywordCluster.trim() || 'Core Brand & Manufacturing',
        isPrimary: formState.isPrimary,
        secondaryKeywords: formState.secondaryKeywords.trim(),
        targetRoute: formState.targetRoute.trim() || '/',
        dataSource: formState.dataSource,
        monthlyVolume: verified ? Number(formState.monthlyVolume) || 0 : 0,
        keywordDifficulty:
          verified && formState.keywordDifficulty.trim() !== ''
            ? Number(formState.keywordDifficulty)
            : null,
        currentRank: Number(formState.currentRank) || 0,
        impressions: Number(formState.impressions) || 0,
        clicks: Number(formState.clicks) || 0,
        ctr: Number(formState.ctr) || 0,
      };

      const url = editingKw
        ? `/api/admin/seo/keywords/${editingKw.id}`
        : '/api/admin/seo/keywords';
      const method = editingKw ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to save keyword.');
      setFormModalOpen(false);
      onStatus(
        editingKw
          ? `Updated keyword "${body.keyword}".`
          : `Added keyword "${body.keyword}" to tracker.`
      );
      await onDataReload();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to save keyword.');
    } finally {
      setSavingKw(false);
    }
  };

  const handleInlineBindRoute = async (kw: DbSeoKeyword, nextRoute: string) => {
    if (!canEdit || nextRoute === kw.targetRoute) return;
    onError('');
    try {
      const res = await authFetch(`/api/admin/seo/keywords/${kw.id}`, {
        method: 'PUT',
        body: JSON.stringify({ targetRoute: nextRoute }),
      });
      if (!res.ok) throw new Error('Failed to bind target route.');
      onStatus(`Bound "${kw.keyword}" to "${nextRoute}".`);
      await onDataReload();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to bind keyword route.');
    }
  };

  const handleUpdateRank = async (kw: DbSeoKeyword, nextRank: number) => {
    if (!canEdit) return;
    onError('');
    try {
      const res = await authFetch(`/api/admin/seo/keywords/${kw.id}`, {
        method: 'PUT',
        body: JSON.stringify({ currentRank: nextRank }),
      });
      if (!res.ok) throw new Error('Failed to update position.');
      await onDataReload();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to update position.');
    }
  };

  const handleExportCsv = async () => {
    onError('');
    try {
      const res = await authFetch('/api/admin/seo/keywords/export-csv');
      let csvContent = '';
      if (res.ok) {
        csvContent = await res.text();
      } else {
        csvContent = buildKeywordsCsvExport(filteredKeywords);
      }
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'marassi-seo-keywords.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onStatus(`Exported ${keywords.length} tracked keywords to CSV.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const handleImportCsvSubmit = async () => {
    if (!canEdit || csvPreview.rows.length === 0) return;
    setImportingCsv(true);
    onError('');
    onStatus('');
    try {
      const res = await authFetch('/api/admin/seo/keywords/import-csv', {
        method: 'POST',
        body: JSON.stringify({ rows: csvPreview.rows }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'CSV import failed.');
      setImportModalOpen(false);
      setCsvInputText('');
      onStatus(
        `CSV import complete: ${body.insertedCount} inserted, ${body.updatedCount} updated.`
      );
      await onDataReload();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setImportingCsv(false);
    }
  };

  const verifiedSourceActive = isVerifiedMetricSource(formState.dataSource);

  const historySeries = useMemo(() => {
    if (!historyKw) return [];
    return parsePositionHistory(historyKw.positionHistoryJson);
  }, [historyKw]);

  return (
    <div className="space-y-5">
      {/* Cannibalization Alert Banner */}
      {cannibalizationIssues.length > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>
                  Keyword Cannibalization Detected ({cannibalizationIssues.length}{' '}
                  conflicts):
                </strong>{' '}
                Multiple pages compete for identical or heavily overlapping target queries.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowCannibalPanel((v) => !v)}
              className="px-3 py-1 text-xs font-medium bg-white border border-amber-300 text-amber-900 rounded cursor-pointer hover:bg-amber-100"
            >
              {showCannibalPanel ? 'Hide Details' : 'Inspect Conflicts'}
            </button>
          </div>

          {showCannibalPanel && (
            <div className="space-y-2 pt-2 border-t border-amber-200">
              {cannibalizationIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="p-3 bg-white border border-amber-200 rounded-md text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">{issue.keyword}</div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded ${
                        issue.severity === 'high'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {issue.severity} risk
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {issue.routes.map((rt, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded font-mono text-[11px] text-slate-700"
                      >
                        {rt.routePath} ({rt.source})
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-600">{issue.recommendation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Cluster Classification Pills & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Enterprise Keywords Manager ({keywords.length} total)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Arabic &amp; English Marassi clusters, page binding, cannibalization audit,
              and verified GSC / CSV metrics only (zero fabricated Search Volume or KD).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import CSV</span>
                </button>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Keyword</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Cluster Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setFilterCluster('all')}
            className={`px-2.5 py-1 text-[11px] rounded-md border cursor-pointer ${
              filterCluster === 'all'
                ? 'bg-[#0F2942] text-white border-[#0F2942]'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All Clusters ({keywords.length})
          </button>
          {uniqueClusters.map((cl) => {
            const count = keywords.filter(
              (k) => (k.keywordCluster || 'Core Brand & Manufacturing') === cl
            ).length;
            return (
              <button
                key={cl}
                type="button"
                onClick={() => setFilterCluster(cl)}
                className={`px-2.5 py-1 text-[11px] rounded-md border cursor-pointer ${
                  filterCluster === cl
                    ? 'bg-[#0F2942] text-white border-[#0F2942]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cl} ({count})
              </button>
            );
          })}
        </div>

        {/* Multi-Criteria Filter Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 pt-2 border-t border-slate-200">
          <div className="relative sm:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search keyword, cluster, URL..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            />
          </div>
          <select
            value={filterLang}
            onChange={(e) => setFilterLang(e.target.value as 'all' | 'ar' | 'en')}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="all">Lang: All</option>
            <option value="ar">Arabic (ar)</option>
            <option value="en">English (en)</option>
          </select>
          <select
            value={filterCountry}
            onChange={(e) => setFilterCountry(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="all">Country: All</option>
            {uniqueCountries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={filterCity}
            onChange={(e) => setFilterCity(e.target.value)}
            placeholder="City filter..."
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          />
          <select
            value={filterIntent}
            onChange={(e) => setFilterIntent(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="all">Intent: All</option>
            {INTENT_OPTIONS.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
          <select
            value={filterPrimary}
            onChange={(e) =>
              setFilterPrimary(e.target.value as 'all' | 'primary' | 'secondary')
            }
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="all">Tier: All</option>
            <option value="primary">Primary Only</option>
            <option value="secondary">Secondary Only</option>
          </select>
          <select
            value={filterRoute}
            onChange={(e) => setFilterRoute(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono"
          >
            <option value="all">Page: All</option>
            {uniqueRoutes.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div>
            Showing <strong>{filteredKeywords.length}</strong> of {keywords.length} keywords
          </div>
          <div className="flex items-center gap-2">
            <span>Source:</span>
            <select
              value={filterSource}
              onChange={(e) => setFilterSource(e.target.value)}
              className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded"
            >
              <option value="all">All Sources</option>
              {DATA_SOURCE_OPTIONS.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Keywords Data Table (All 17 Fields) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
              <tr>
                <th className="px-3 py-2.5 font-medium">Keyword &amp; Variants</th>
                <th className="px-3 py-2.5 font-medium">Locale</th>
                <th className="px-3 py-2.5 font-medium">Cluster &amp; Intent</th>
                <th className="px-3 py-2.5 font-medium">Bound Target Page</th>
                <th className="px-3 py-2.5 font-medium text-right">Volume / KD</th>
                <th className="px-3 py-2.5 font-medium text-right">Pos</th>
                <th className="px-3 py-2.5 font-medium text-right">GSC Impr / Clicks / CTR</th>
                <th className="px-3 py-2.5 font-medium">Source &amp; Updated</th>
                <th className="px-3 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredKeywords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No keywords match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredKeywords.map((kw) => {
                  const verified = isVerifiedMetricSource(kw.dataSource);
                  const prev = kw.previousRank || 0;
                  const delta =
                    prev > 0 && kw.currentRank > 0 ? prev - kw.currentRank : 0;
                  const conflict = cannibalizationIssues.some((ci) =>
                    ci.routes.some(
                      (r) =>
                        r.keywordText.toLowerCase() === kw.keyword.toLowerCase() ||
                        ci.keyword.includes(kw.keyword)
                    )
                  );

                  return (
                    <tr key={kw.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-3 py-3 space-y-1 max-w-[230px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900">
                            {kw.keyword}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] rounded font-medium ${
                              kw.isPrimary
                                ? 'bg-[#0F2942] text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {kw.isPrimary ? 'Primary' : 'Secondary'}
                          </span>
                          {conflict && (
                            <span
                              className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800"
                              title="Potential cannibalization conflict"
                            >
                              Conflict
                            </span>
                          )}
                        </div>
                        {kw.secondaryKeywords && (
                          <div className="text-[11px] text-slate-500 truncate">
                            {kw.secondaryKeywords}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 text-[11px] text-slate-700 whitespace-nowrap">
                        <div>
                          <span className="uppercase font-semibold">
                            {kw.language || 'ar'}
                          </span>{' '}
                          · {kw.country || 'EG'}
                        </div>
                        {kw.city && (
                          <div className="text-slate-500">{kw.city}</div>
                        )}
                      </td>

                      <td className="px-3 py-3 space-y-1">
                        <div className="text-[11px] font-medium text-slate-800">
                          {kw.keywordCluster || 'Core Brand & Manufacturing'}
                        </div>
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px]">
                          {kw.searchIntent}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        {canEdit ? (
                          <div className="flex items-center gap-1">
                            <Link2 className="w-3 h-3 text-slate-400 shrink-0" />
                            <select
                              value={kw.targetRoute}
                              onChange={(e) => handleInlineBindRoute(kw, e.target.value)}
                              className="px-2 py-1 text-[11px] font-mono bg-white border border-slate-200 rounded max-w-[180px]"
                            >
                              {!uniqueRoutes.includes(kw.targetRoute) && (
                                <option value={kw.targetRoute}>{kw.targetRoute}</option>
                              )}
                              {uniqueRoutes.map((rt) => (
                                <option key={rt} value={rt}>
                                  {rt}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <span className="font-mono text-[11px] text-slate-600">
                            {kw.targetRoute}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {verified && kw.monthlyVolume > 0
                            ? kw.monthlyVolume.toLocaleString()
                            : '—'}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          KD:{' '}
                          {verified &&
                          kw.keywordDifficulty !== null &&
                          kw.keywordDifficulty !== undefined
                            ? `${kw.keywordDifficulty}%`
                            : '—'}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canEdit ? (
                            <input
                              type="number"
                              min={0}
                              max={1000}
                              defaultValue={kw.currentRank}
                              onBlur={(e) => {
                                const val = Number(e.target.value);
                                if (Number.isFinite(val) && val !== kw.currentRank) {
                                  handleUpdateRank(kw, val);
                                }
                              }}
                              className="w-12 px-1.5 py-0.5 text-right border border-slate-200 rounded bg-white text-xs font-semibold"
                            />
                          ) : (
                            <span className="font-semibold">
                              #{kw.currentRank || '—'}
                            </span>
                          )}
                          {delta > 0 && (
                            <span className="inline-flex items-center text-[10px] text-emerald-600">
                              <TrendingUp className="w-3 h-3" />+{delta}
                            </span>
                          )}
                          {delta < 0 && (
                            <span className="inline-flex items-center text-[10px] text-rose-600">
                              <TrendingDown className="w-3 h-3" />
                              {delta}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        <div className="text-slate-800">
                          {(kw.impressions ?? 0).toLocaleString()} / {kw.clicks ?? 0}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          CTR {(kw.ctr ?? 0).toFixed(1)}%
                        </div>
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="text-[11px] font-medium text-slate-700">
                          {kw.dataSource || 'Manual'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatDateTimeShort(kw.updatedAt || kw.lastSyncedAt)}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setHistoryKw(kw)}
                            className="p-1 text-slate-400 hover:text-[#0F2942] cursor-pointer"
                            title="Position History"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(kw)}
                                className="p-1 text-slate-400 hover:text-[#0F2942] cursor-pointer"
                                title="Edit keyword"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestDeleteKeyword(kw)}
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Delete keyword"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADD / EDIT 17-FIELD KEYWORD MODAL */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingKw ? `Edit Keyword: ${editingKw.keyword}` : 'Add Target Keyword'}
              </h3>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-xs flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="font-medium text-slate-700">Keyword *</label>
                  <input
                    type="text"
                    value={formState.keyword}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, keyword: e.target.value }))
                    }
                    placeholder="مصنع طوب إسمنتي"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-slate-700">Language</label>
                  <select
                    value={formState.language}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        language: e.target.value === 'en' ? 'en' : 'ar',
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  >
                    <option value="ar">Arabic (ar)</option>
                    <option value="en">English (en)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-medium text-slate-700">Country Code</label>
                  <input
                    type="text"
                    value={formState.country}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, country: e.target.value }))
                    }
                    dir="ltr"
                    placeholder="EG"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-slate-700">City</label>
                  <input
                    type="text"
                    value={formState.city}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, city: e.target.value }))
                    }
                    placeholder="الصف / القاهرة / الساحل الشمالي"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-slate-700">Search Intent</label>
                  <select
                    value={formState.searchIntent}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, searchIntent: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  >
                    {INTENT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-medium text-slate-700">Keyword Cluster</label>
                  <input
                    type="text"
                    value={formState.keywordCluster}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, keywordCluster: e.target.value }))
                    }
                    placeholder="Product & Manufacturing (AR)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-slate-700">Target URL</label>
                  <select
                    value={formState.targetRoute}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, targetRoute: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  >
                    {uniqueRoutes.map((rt) => (
                      <option key={rt} value={rt}>
                        {rt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formState.isPrimary}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, isPrimary: e.target.checked }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Primary Keyword (Main target for selected page)</span>
                </label>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700">
                  Secondary Keywords (comma-separated variations)
                </label>
                <input
                  type="text"
                  value={formState.secondaryKeywords}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, secondaryKeywords: e.target.value }))
                  }
                  placeholder="مصنع طوب أسمنتي آلي, طوب خرساني مصمت"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700">Data Source</label>
                    <select
                      value={formState.dataSource}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, dataSource: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    >
                      {DATA_SOURCE_OPTIONS.map((src) => (
                        <option key={src} value={src}>
                          {src}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700">
                      Search Volume {!verifiedSourceActive && '(Verified Only)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!verifiedSourceActive}
                      value={verifiedSourceActive ? formState.monthlyVolume : ''}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, monthlyVolume: e.target.value }))
                      }
                      placeholder={verifiedSourceActive ? 'e.g. 480' : 'Locked (unverified)'}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded disabled:bg-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700">
                      Keyword Difficulty {!verifiedSourceActive && '(Verified Only)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      disabled={!verifiedSourceActive}
                      value={verifiedSourceActive ? formState.keywordDifficulty : ''}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          keywordDifficulty: e.target.value,
                        }))
                      }
                      placeholder={verifiedSourceActive ? '0–100' : 'Locked (unverified)'}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded disabled:bg-slate-100"
                    />
                  </div>
                </div>

                {!verifiedSourceActive && (
                  <p className="text-[11px] text-slate-500">
                    Search Volume and Keyword Difficulty are disabled for unverified
                    sources to guarantee zero fabricated metrics. Switch Data Source to
                    Google Keyword Planner, Google Search Console, Semrush, or Ahrefs to
                    enter verified numbers.
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700">Current Position</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={formState.currentRank}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, currentRank: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700">Impressions</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.impressions}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, impressions: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700">Clicks</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.clicks}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, clicks: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700">CTR (%)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={formState.ctr}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, ctr: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingKw || !formState.keyword.trim()}
                onClick={handleSaveKeyword}
                className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {savingKw ? 'Saving...' : editingKw ? 'Update Keyword' : 'Add Keyword'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IMPORT CSV MODAL */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#0F2942]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Import Keywords CSV
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setCsvInputText(await file.text());
                    }
                  }}
                  className="text-xs text-slate-600"
                />
                <button
                  type="button"
                  onClick={() =>
                    setCsvInputText(
                      `Keyword,Language,Country,City,Search Intent,Keyword Cluster,Primary Keyword,Secondary Keywords,Target URL,Current Position,Impressions,Clicks,CTR,Search Volume,Keyword Difficulty,Data Source\nطوب اسمنتي الساحل الشمالي,ar,EG,الساحل الشمالي,Local,Local & Regional SEO (EG),Yes,توريد طوب الساحل,/,0,0,0,0,,,Manual`
                    )
                  }
                  className="text-[11px] font-medium text-[#0F2942] hover:underline cursor-pointer"
                >
                  Load Sample CSV Template
                </button>
              </div>

              <textarea
                rows={6}
                value={csvInputText}
                onChange={(e) => setCsvInputText(e.target.value)}
                dir="ltr"
                placeholder="Paste CSV rows here (supports Google Search Console / Keyword Planner / Marassi export columns)..."
                className="w-full px-3 py-2 text-[11px] font-mono bg-slate-50 border border-slate-300 rounded-md"
              />

              {csvInputText.trim() && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      Parsed Preview: {csvPreview.rows.length} valid keywords
                      {csvPreview.skippedCount > 0
                        ? ` (${csvPreview.skippedCount} skipped)`
                        : ''}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Unverified Search Volume / KD values are automatically stripped.
                    </span>
                  </div>
                  <div className="max-h-40 overflow-y-auto">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 text-left">
                          <th className="py-1">Keyword</th>
                          <th className="py-1">Lang/Country</th>
                          <th className="py-1">Intent</th>
                          <th className="py-1">Target URL</th>
                          <th className="py-1">Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {csvPreview.rows.slice(0, 10).map((r, i) => (
                          <tr key={i}>
                            <td className="py-1 font-medium">{r.keyword}</td>
                            <td className="py-1">
                              {r.language} / {r.country}
                            </td>
                            <td className="py-1">{r.searchIntent}</td>
                            <td className="py-1 font-mono">{r.targetRoute}</td>
                            <td className="py-1">{r.dataSource}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importingCsv || csvPreview.rows.length === 0}
                onClick={handleImportCsvSubmit}
                className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {importingCsv
                  ? 'Importing...'
                  : `Import ${csvPreview.rows.length} Keywords`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POSITION HISTORY MODAL */}
      {historyKw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#0F2942]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Ranking Position History: {historyKw.keyword}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryKw(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              {historySeries.length === 0 ? (
                <div className="py-10 text-center text-slate-500 border border-dashed border-slate-200 rounded-md px-4">
                  No verified position history snapshots have been recorded for this
                  keyword yet. Position trends appear here automatically once Search
                  Console is synced or verified ranking checkpoints are recorded.
                </div>
              ) : (
                <>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={historySeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                        <YAxis reversed domain={[1, 'auto']} tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="position"
                          stroke="#0F2942"
                          fill="#C59B27"
                          fillOpacity={0.3}
                          name="Position (#)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 text-left">
                        <th className="py-2">Date</th>
                        <th className="py-2 text-right">Position</th>
                        <th className="py-2 text-right">Clicks</th>
                        <th className="py-2 text-right">Impressions</th>
                        <th className="py-2">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {historySeries.map((pt, idx) => (
                        <tr key={idx}>
                          <td className="py-2 font-mono">{pt.date}</td>
                          <td className="py-2 text-right font-semibold text-[#0F2942]">
                            #{pt.position}
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {pt.clicks ?? '—'}
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {pt.impressions ?? '—'}
                          </td>
                          <td className="py-2 text-slate-600">{pt.source}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
