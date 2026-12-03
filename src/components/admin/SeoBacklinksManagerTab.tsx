import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  ExternalLink,
  Globe,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BacklinkLinkStatus,
  BacklinkLinkType,
  BacklinksOverviewPayload,
  DbSeoBacklink,
  DbSeoCompetitor,
} from '../../types/marassi';
import { ConfirmModal, type AuthFetchFn } from './AdminUi';

interface SeoBacklinksManagerTabProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export function SeoBacklinksManagerTab({
  authFetch,
  canEdit,
  onStatus,
  onError,
}: SeoBacklinksManagerTabProps) {
  const [data, setData] = useState<BacklinksOverviewPayload | null>(null);
  const [competitors, setCompetitors] = useState<DbSeoCompetitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'backlinks' | 'domains'>('backlinks');

  // Filters
  const [search, setSearch] = useState('');
  const [linkTypeFilter, setLinkTypeFilter] = useState('all');
  const [linkStatusFilter, setLinkStatusFilter] = useState('all');
  const [competitorScope, setCompetitorScope] = useState<string>(''); // '' = Marassi, id = competitor

  // Provider Sync
  const [syncProvider, setSyncProvider] = useState<'ahrefs' | 'semrush'>('ahrefs');
  const [syncingProvider, setSyncingProvider] = useState(false);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBl, setEditingBl] = useState<DbSeoBacklink | null>(null);
  const [formBacklinkUrl, setFormBacklinkUrl] = useState('');
  const [formRefDomain, setFormRefDomain] = useState('');
  const [formAnchor, setFormAnchor] = useState('');
  const [formTargetUrl, setFormTargetUrl] = useState('/');
  const [formType, setFormType] = useState<BacklinkLinkType>('dofollow');
  const [formStatus, setFormStatus] = useState<BacklinkLinkStatus>('active');
  const [formFirstSeen, setFormFirstSeen] = useState(() => new Date().toISOString().slice(0, 10));
  const [formLastSeen, setFormLastSeen] = useState(() => new Date().toISOString().slice(0, 10));
  const [formDa, setFormDa] = useState('');
  const [formSource, setFormSource] = useState('Manual');
  const [formNotes, setFormNotes] = useState('');
  const [savingBl, setSavingBl] = useState(false);

  // CSV Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<DbSeoBacklink | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadBacklinks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (linkTypeFilter !== 'all') params.set('linkType', linkTypeFilter);
      if (linkStatusFilter !== 'all') params.set('linkStatus', linkStatusFilter);
      if (competitorScope) params.set('competitorId', competitorScope);
      if (search.trim()) params.set('search', search.trim());

      const [blRes, compRes] = await Promise.all([
        authFetch(`/api/admin/seo/backlinks?${params.toString()}`),
        authFetch('/api/admin/seo/competitors'),
      ]);
      const blBody = await blRes.json().catch(() => ({}));
      if (!blRes.ok) throw new Error(blBody.error || 'Failed to load backlinks.');
      setData(blBody as BacklinksOverviewPayload);

      if (compRes.ok) {
        const compBody = await compRes.json().catch(() => ({}));
        setCompetitors(compBody.competitors || []);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load backlinks.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, competitorScope, linkStatusFilter, linkTypeFilter, onError, search]);

  useEffect(() => {
    void loadBacklinks();
  }, [loadBacklinks]);

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingBl(null);
    setFormBacklinkUrl('');
    setFormRefDomain('');
    setFormAnchor('');
    setFormTargetUrl('/');
    setFormType('dofollow');
    setFormStatus('active');
    setFormFirstSeen(today);
    setFormLastSeen(today);
    setFormDa('');
    setFormSource('Manual');
    setFormNotes('');
    setModalOpen(true);
  };

  const openEditModal = (bl: DbSeoBacklink) => {
    setEditingBl(bl);
    setFormBacklinkUrl(bl.backlinkUrl);
    setFormRefDomain(bl.referringDomain);
    setFormAnchor(bl.anchorText);
    setFormTargetUrl(bl.targetUrl);
    setFormType((bl.linkType as BacklinkLinkType) || 'dofollow');
    setFormStatus((bl.linkStatus as BacklinkLinkStatus) || 'active');
    setFormFirstSeen(bl.firstSeen || '');
    setFormLastSeen(bl.lastSeen || '');
    setFormDa(bl.domainAuthority !== null ? String(bl.domainAuthority) : '');
    setFormSource(bl.dataSource || 'Manual');
    setFormNotes(bl.notes || '');
    setModalOpen(true);
  };

  const handleSaveBacklink = async () => {
    if (!formBacklinkUrl.trim()) {
      onError('Backlink URL is required.');
      return;
    }
    setSavingBl(true);
    try {
      const url = editingBl
        ? `/api/admin/seo/backlinks/${editingBl.id}`
        : '/api/admin/seo/backlinks';
      const method = editingBl ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          competitorId: competitorScope ? Number(competitorScope) : null,
          backlinkUrl: formBacklinkUrl.trim(),
          referringDomain: formRefDomain.trim(),
          anchorText: formAnchor.trim(),
          targetUrl: formTargetUrl.trim() || '/',
          linkType: formType,
          linkStatus: formStatus,
          firstSeen: formFirstSeen.trim(),
          lastSeen: formLastSeen.trim(),
          domainAuthority: formDa.trim() ? Number(formDa.trim()) : null,
          dataSource: formSource,
          notes: formNotes.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to save backlink.');
      onStatus(editingBl ? 'Backlink updated.' : 'Backlink added.');
      setModalOpen(false);
      await loadBacklinks();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save backlink.');
    } finally {
      setSavingBl(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/admin/seo/backlinks/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to delete backlink.');
      onStatus(`Removed backlink from ${deleteTarget.referringDomain}.`);
      setDeleteTarget(null);
      await loadBacklinks();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete backlink.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSyncProvider = async () => {
    setSyncingProvider(true);
    try {
      const res = await authFetch('/api/admin/seo/backlinks/sync-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: syncProvider,
          competitorId: competitorScope ? Number(competitorScope) : null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Backlinks provider sync failed.');
      onStatus(
        `Synced ${body.fetchedCount} backlinks from ${syncProvider.toUpperCase()} (+${body.insertedCount} new, ~${body.updatedCount} updated).`
      );
      await loadBacklinks();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Backlink provider sync failed.');
    } finally {
      setSyncingProvider(false);
    }
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) return;
    setImportingCsv(true);
    try {
      const res = await authFetch('/api/admin/seo/backlinks/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csvText,
          competitorId: competitorScope ? Number(competitorScope) : null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to import backlinks CSV.');
      onStatus(
        `Imported backlinks: +${body.insertedCount} inserted, ~${body.updatedCount} updated (${body.skippedCount} skipped).`
      );
      setImportOpen(false);
      setCsvText('');
      await loadBacklinks();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to import CSV.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const qs = competitorScope ? `?competitorId=${competitorScope}` : '';
      const res = await authFetch(`/api/admin/seo/backlinks/export${qs}`);
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'marassi-backlinks.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to export backlinks CSV.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Provider Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Backlinks Manager &amp; Referring Domains
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track Referring Domains, Backlink URLs, Anchor Text, Link Type, First/Last Seen, Status,
            and Referring Domain Authority (populated strictly when Ahrefs / Semrush / DataForSEO is
            connected or verified export is imported).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <div className="inline-flex rounded-md border border-slate-300 overflow-hidden bg-white">
                <select
                  value={syncProvider}
                  onChange={(e) => setSyncProvider(e.target.value as 'ahrefs' | 'semrush')}
                  className="px-2 py-1.5 text-xs bg-white border-r border-slate-200"
                >
                  <option value="ahrefs">Ahrefs</option>
                  <option value="semrush">Semrush</option>
                </select>
                <button
                  type="button"
                  disabled={syncingProvider}
                  onClick={handleSyncProvider}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingProvider ? 'animate-spin' : ''}`} />
                  <span>Sync Provider</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import CSV</span>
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
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md hover:bg-[#173a5e] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Backlink</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Total Backlinks</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {data.summary.totalBacklinks}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Referring Domains</div>
            <div className="text-xl font-bold text-[#0F2942] tabular-nums mt-0.5">
              {data.summary.referringDomainsCount}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Dofollow / Nofollow</div>
            <div className="text-base font-bold text-slate-900 tabular-nums mt-1">
              {data.summary.dofollowCount} / {data.summary.nofollowCount}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Active Links</div>
            <div className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {data.summary.activeCount}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Lost / Broken</div>
            <div className="text-xl font-bold text-rose-700 tabular-nums mt-0.5">
              {data.summary.lostCount + data.summary.brokenCount}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3.5">
            <div className="text-[11px] text-slate-500">Avg Verified DA/DR</div>
            <div className="text-xl font-bold text-indigo-700 tabular-nums mt-0.5">
              {data.summary.avgDomainAuthority !== null ? data.summary.avgDomainAuthority : '—'}
            </div>
            <div className="text-[10px] text-slate-400">
              {data.summary.verifiedDaCount > 0 ? `${data.summary.verifiedDaCount} verified` : 'API required'}
            </div>
          </div>
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('backlinks')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'backlinks'
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Backlink URLs ({data?.backlinks.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('domains')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'domains'
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Referring Domains ({data?.referringDomains.length ?? 0})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search domain, anchor, URL..."
                className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-md bg-white w-52"
              />
            </div>

            <select
              value={competitorScope}
              onChange={(e) => setCompetitorScope(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="">Target: Marassi Brick</option>
              {competitors.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  Competitor: {c.companyName}
                </option>
              ))}
            </select>

            <select
              value={linkTypeFilter}
              onChange={(e) => setLinkTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="all">Type: All</option>
              <option value="dofollow">dofollow</option>
              <option value="nofollow">nofollow</option>
              <option value="sponsored">sponsored</option>
              <option value="ugc">ugc</option>
            </select>

            <select
              value={linkStatusFilter}
              onChange={(e) => setLinkStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="all">Status: All</option>
              <option value="active">active</option>
              <option value="lost">lost</option>
              <option value="broken">broken</option>
              <option value="pending">pending</option>
            </select>
          </div>
        </div>

        {/* BACKLINKS LIST VIEW */}
        {viewMode === 'backlinks' && (
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading backlinks...</div>
            ) : !data || data.backlinks.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <Link2 className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-xs font-semibold text-slate-700">No backlinks recorded yet</div>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  No fabricated placeholder backlinks are shown. Add verified backlinks manually,
                  import a CSV report, or connect Ahrefs/Semrush in External Providers to sync real
                  referring domains.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Referring Domain &amp; Backlink URL</th>
                    <th className="px-3 py-2.5 font-medium">Anchor Text</th>
                    <th className="px-3 py-2.5 font-medium">Target URL</th>
                    <th className="px-3 py-2.5 font-medium">Type</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium text-right">Domain Auth.</th>
                    <th className="px-3 py-2.5 font-medium">First / Last Seen</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.backlinks.map((bl) => (
                    <tr key={bl.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{bl.referringDomain}</div>
                        <a
                          href={bl.backlinkUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[10px] font-mono text-indigo-700 hover:underline inline-flex items-center gap-1 max-w-[240px] truncate"
                        >
                          <span>{bl.backlinkUrl}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 max-w-[160px] truncate">
                        {bl.anchorText || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 max-w-[160px] truncate">
                        {bl.targetUrl}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                            bl.linkType === 'dofollow'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {bl.linkType}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-medium uppercase ${
                            bl.linkStatus === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : bl.linkStatus === 'pending'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {bl.linkStatus}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                        {bl.domainAuthority !== null ? (
                          <span className="text-indigo-700">{bl.domainAuthority}</span>
                        ) : (
                          <span className="text-[10px] font-normal text-slate-400">API Required</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-500 tabular-nums">
                        {bl.firstSeen || '—'} &rarr; {bl.lastSeen || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {canEdit && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(bl)}
                              className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(bl)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* REFERRING DOMAINS SUMMARY VIEW */}
        {viewMode === 'domains' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Referring Domain</th>
                  <th className="px-3 py-2.5 font-medium text-right">Backlinks</th>
                  <th className="px-3 py-2.5 font-medium text-right">Dofollow</th>
                  <th className="px-3 py-2.5 font-medium text-right">Active / Lost</th>
                  <th className="px-3 py-2.5 font-medium text-right">Domain Authority</th>
                  <th className="px-3 py-2.5 font-medium">Top Anchors</th>
                  <th className="px-3 py-2.5 font-medium">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!data || data.referringDomains.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No referring domains recorded yet.
                    </td>
                  </tr>
                ) : (
                  data.referringDomains.map((rd) => (
                    <tr key={rd.referringDomain} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {rd.referringDomain}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-bold">
                        {rd.backlinksCount}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">
                        {rd.dofollowCount}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {rd.activeCount} / {rd.lostOrBrokenCount}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {rd.domainAuthority !== null ? rd.domainAuthority : 'API Required'}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">
                        {rd.topAnchors.join(' · ') || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-500 tabular-nums">
                        {rd.lastSeen || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Backlink Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingBl ? 'Edit Backlink' : 'Add Backlink Record'}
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
                    Backlink URL *
                  </label>
                  <input
                    type="text"
                    value={formBacklinkUrl}
                    onChange={(e) => setFormBacklinkUrl(e.target.value)}
                    placeholder="https://directory.example.com/listing"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Referring Domain
                  </label>
                  <input
                    type="text"
                    value={formRefDomain}
                    onChange={(e) => setFormRefDomain(e.target.value)}
                    placeholder="Auto-parsed from Backlink URL"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Anchor Text
                  </label>
                  <input
                    type="text"
                    value={formAnchor}
                    onChange={(e) => setFormAnchor(e.target.value)}
                    placeholder="e.g. مصنع مراسي للطوب الأسمنتي"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Target URL
                  </label>
                  <input
                    type="text"
                    value={formTargetUrl}
                    onChange={(e) => setFormTargetUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Link Type
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as BacklinkLinkType)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="dofollow">dofollow</option>
                    <option value="nofollow">nofollow</option>
                    <option value="sponsored">sponsored</option>
                    <option value="ugc">ugc</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Link Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as BacklinkLinkStatus)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="active">active</option>
                    <option value="lost">lost</option>
                    <option value="broken">broken</option>
                    <option value="pending">pending</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Data Source
                  </label>
                  <select
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="Manual">Manual</option>
                    <option value="Ahrefs">Ahrefs</option>
                    <option value="Semrush">Semrush</option>
                    <option value="DataForSEO">DataForSEO</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Domain Auth.
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formDa}
                    disabled={formSource === 'Manual'}
                    onChange={(e) => setFormDa(e.target.value)}
                    placeholder={formSource === 'Manual' ? 'Verified only' : '0-100'}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    First Seen
                  </label>
                  <input
                    type="date"
                    value={formFirstSeen}
                    onChange={(e) => setFormFirstSeen(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Last Seen
                  </label>
                  <input
                    type="date"
                    value={formLastSeen}
                    onChange={(e) => setFormLastSeen(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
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
                disabled={savingBl}
                onClick={handleSaveBacklink}
                className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {savingBl ? 'Saving...' : editingBl ? 'Save Changes' : 'Add Backlink'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Import Backlinks CSV</h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="text-xs text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600">
                Paste CSV rows (`referring_domain, backlink_url, anchor_text, target_url,
                link_type, first_seen, last_seen, link_status, domain_authority, data_source`).
                Domain Authority is retained only for verified sources (Ahrefs, Semrush, DataForSEO).
              </p>
              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={
                  'referring_domain,backlink_url,anchor_text,target_url,link_type,first_seen,last_seen,link_status,domain_authority,data_source\negyptconstruct.org,https://egyptconstruct.org/suppliers/marassi,Marassi Brick,/,dofollow,2026-01-10,2026-11-01,active,42,Ahrefs'
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-[11px]"
              />
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-3.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importingCsv || !csvText.trim()}
                onClick={handleImportCsv}
                className="px-4 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer disabled:opacity-50"
              >
                {importingCsv ? 'Importing...' : 'Import Backlinks'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete Backlink from "${deleteTarget?.referringDomain}"?`}
        message="This removes the backlink record permanently."
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
