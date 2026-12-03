import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  HardDrive,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { googleSignInWithDrive, hasDriveAccessToken } from '../../lib/firebase';
import { uploadBlobToDrive } from '../../lib/googleDrive';
import { logDriveActivityToFirestore } from '../../lib/driveFirestoreLog';
import { quotesToSheetRows } from '../../lib/marassiSheetSync';
import type { DbLeadQuote } from '../../types/marassi';
import {
  ConfirmModal,
  formatDateShort,
  QUOTE_STATUSES,
  QuoteStatusBadge,
  type AuthFetchFn,
} from './AdminUi';
import { QuickSheetsExportModal } from './QuickSheetsExportModal';

interface TeamMember {
  uid: string;
  email: string;
  displayName: string;
  role: string;
}

interface QuotesModuleProps {
  authFetch: AuthFetchFn;
  userRole: string;
  initialStatusFilter?: string;
  inspectQuoteId?: number | null;
  onClearInspectId?: () => void;
  onStatsChanged: () => void;
}

const PAGE_SIZE = 10;

export function QuotesModule({
  authFetch,
  userRole,
  initialStatusFilter = 'All',
  inspectQuoteId = null,
  onClearInspectId,
  onStatsChanged,
}: QuotesModuleProps) {
  const [quotes, setQuotes] = useState<DbLeadQuote[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [page, setPage] = useState(1);

  const [activeQuote, setActiveQuote] = useState<DbLeadQuote | null>(null);
  const [repSearch, setRepSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DbLeadQuote | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDriveExport, setConfirmDriveExport] = useState(false);
  const [exportingDrive, setExportingDrive] = useState(false);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [driveStatus, setDriveStatus] = useState('');
  const [driveError, setDriveError] = useState('');

  const canDelete = userRole === 'Super Admin' || userRole === 'Administrator';
  const canAssignOrEditInfo = userRole !== 'Sales Employee';

  const loadQuotes = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await authFetch('/api/admin/leads');
      if (res.ok) {
        const list: DbLeadQuote[] = await res.json();
        setQuotes(list);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadQuotes().catch(() => {});
    if (canAssignOrEditInfo) {
      authFetch('/api/admin/sales-team')
        .then((r) => (r.ok ? r.json() : []))
        .then(setTeam)
        .catch(() => {});
    }

    // Real-time auto-refresh every 15 seconds
    const timer = setInterval(() => {
      loadQuotes(true).catch(() => {});
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (initialStatusFilter) {
      setStatusFilter(initialStatusFilter);
    }
  }, [initialStatusFilter]);

  useEffect(() => {
    if (inspectQuoteId && quotes.length > 0) {
      const found = quotes.find((q) => q.id === inspectQuoteId);
      if (found) {
        setActiveQuote(found);
        onClearInspectId?.();
      }
    }
  }, [inspectQuoteId, quotes, onClearInspectId]);

  const now = Date.now();
  const filtered = quotes.filter((q) => {
    const matchStatus = statusFilter === 'All' || q.status === statusFilter;
    const text = search.trim().toLowerCase();
    const matchSearch =
      !text ||
      q.customerName.toLowerCase().includes(text) ||
      q.companyName.toLowerCase().includes(text) ||
      q.phoneOrEmail.toLowerCase().includes(text) ||
      q.projectLocation.toLowerCase().includes(text);

    let matchDate = true;
    if (dateFilter !== 'all') {
      const created = new Date(q.createdAt).getTime();
      const diffHours = (now - created) / (1000 * 60 * 60);
      if (dateFilter === 'today') matchDate = diffHours <= 24;
      if (dateFilter === '7d') matchDate = diffHours <= 24 * 7;
      if (dateFilter === '30d') matchDate = diffHours <= 24 * 30;
    }

    return matchStatus && matchSearch && matchDate;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeQuote) return;
    setSaving(true);
    try {
      const payload = canAssignOrEditInfo
        ? {
            customerName: activeQuote.customerName,
            companyName: activeQuote.companyName,
            phoneOrEmail: activeQuote.phoneOrEmail,
            email: activeQuote.email,
            projectLocation: activeQuote.projectLocation,
            status: activeQuote.status,
            assignedToUid: activeQuote.assignedToUid,
            assignedToName: activeQuote.assignedToName,
            notes: activeQuote.notes,
          }
        : {
            status: activeQuote.status,
            notes: activeQuote.notes,
          };

      const res = await authFetch(`/api/admin/leads/${activeQuote.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setActiveQuote(null);
        await loadQuotes();
        onStatsChanged();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/admin/leads/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setDeleteTarget(null);
        await loadQuotes();
        onStatsChanged();
      }
    } finally {
      setDeleting(false);
    }
  };

  const buildQuotesCsv = () => {
    const headers = [
      'ID',
      'Customer Name',
      'Company',
      'Contact',
      'Location',
      'Product',
      'Quantity',
      'Estimated Value (EGP)',
      'Status',
      'Assigned To',
      'Created Date',
    ];
    const rows = filtered.map((q) => [
      q.id,
      q.customerName,
      q.companyName,
      q.phoneOrEmail,
      q.projectLocation,
      q.productName || q.projectType,
      q.estimatedQuantity,
      q.estimatedTotalPrice,
      q.status,
      q.assignedToName || 'Unassigned',
      q.createdAt,
    ]);
    return [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
  };

  const handleExportCsv = () => {
    const csv = buildQuotesCsv();
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marassi-quote-requests-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRequestDriveExport = async () => {
    setDriveError('');
    setDriveStatus('');
    if (!hasDriveAccessToken()) {
      try {
        const res = await googleSignInWithDrive();
        if (!res.accessToken) {
          setDriveError('Google Drive permission was not granted.');
          return;
        }
      } catch (err: unknown) {
        setDriveError(
          err instanceof Error ? err.message : 'Google Drive connection cancelled.'
        );
        return;
      }
    }
    setConfirmDriveExport(true);
  };

  const handleConfirmDriveExport = async () => {
    setExportingDrive(true);
    setDriveError('');
    setDriveStatus('');
    try {
      const filename = `marassi-quote-requests-${new Date().toISOString().slice(0, 10)}.csv`;
      const blob = new Blob([`\uFEFF${buildQuotesCsv()}`], {
        type: 'text/csv;charset=utf-8;',
      });
      const uploaded = await uploadBlobToDrive({
        name: filename,
        mimeType: 'text/csv',
        blob,
      });
      await logDriveActivityToFirestore({
        action: 'export_quotes',
        fileName: uploaded.name,
        driveFileId: uploaded.id,
        mimeType: 'text/csv',
        details: `Exported ${filtered.length} quote request(s) to Google Drive`,
      }).catch(() => {});
      setDriveStatus(`Exported "${uploaded.name}" (${filtered.length} rows) to Google Drive.`);
      setConfirmDriveExport(false);
    } catch (err: unknown) {
      setDriveError(
        err instanceof Error ? err.message : 'Failed to export quote requests to Google Drive.'
      );
    } finally {
      setExportingDrive(false);
    }
  };

  const filteredReps = team.filter((m) => {
    const t = repSearch.trim().toLowerCase();
    return (
      !t ||
      m.displayName.toLowerCase().includes(t) ||
      m.email.toLowerCase().includes(t)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Quote Requests</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live quotation pipeline with automatic 15-second sync and customer deduplication.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadQuotes()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] disabled:opacity-40 text-white rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#C59B27]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleRequestDriveExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] disabled:opacity-40 text-slate-700 rounded-md cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5 text-[#C59B27]" />
            <span>Save to Drive</span>
          </button>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => setSheetsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-emerald-700 disabled:opacity-40 text-slate-700 rounded-md cursor-pointer"
          >
            <Table2 className="w-3.5 h-3.5 text-emerald-700" />
            <span>Sync to Sheets</span>
          </button>
        </div>
      </div>

      {driveError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
          {driveError}
        </div>
      )}
      {driveStatus && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-md flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{driveStatus}</span>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {['All', ...QUOTE_STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value as 'all' | 'today' | '7d' | '30d');
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
          >
            <option value="all">All dates</option>
            <option value="today">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>

          <div className="relative min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or phone..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Loading quote requests...
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-12 text-center space-y-1">
            <div className="text-sm font-medium text-slate-700">
              No quote requests match your filter
            </div>
            <p className="text-xs text-slate-500">
              Real customer quote submissions appear automatically when submitted on the public website.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Product & Volume</th>
                  <th className="py-3 px-4">Assigned To</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginated.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{q.customerName}</div>
                      {q.companyName && (
                        <div className="text-[11px] text-slate-500">{q.companyName}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700 tabular-nums">
                      <div>{q.phoneOrEmail}</div>
                      {q.projectLocation && (
                        <div className="text-[11px] text-slate-400">{q.projectLocation}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">
                        {q.productName || q.projectType}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {q.estimatedQuantity > 0
                          ? `${q.estimatedQuantity.toLocaleString()} units`
                          : q.calculatedAreaSqm > 0
                            ? `${q.calculatedAreaSqm} m²`
                            : 'General Inquiry'}
                        {q.estimatedTotalPrice > 0 &&
                          ` · ${q.estimatedTotalPrice.toLocaleString()} EGP`}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {q.assignedToName ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2942]">
                          <UserCheck className="w-3.5 h-3.5 text-[#C59B27]" />
                          {q.assignedToName}
                        </span>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <QuoteStatusBadge status={q.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateShort(q.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setActiveQuote(q)}
                        className="px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-100 rounded cursor-pointer mr-1"
                      >
                        Manage
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(q)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 bg-white border border-slate-200 rounded disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 bg-white border border-slate-200 rounded disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quote Detail & Assignment Drawer */}
      {activeQuote && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#0F2942]">
                  Quote Request #{activeQuote.id}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Submitted {formatDateShort(activeQuote.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveQuote(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveDetails}
              className="flex-1 overflow-y-auto p-6 space-y-5"
            >
              {/* Summary Card */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                <div className="font-semibold text-[#0F2942]">
                  {activeQuote.productName || activeQuote.projectType}
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div>
                    <div className="text-slate-400">Area</div>
                    <div className="font-semibold text-slate-800 tabular-nums">
                      {activeQuote.calculatedAreaSqm || 0} m²
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Quantity</div>
                    <div className="font-semibold text-slate-800 tabular-nums">
                      {(activeQuote.estimatedQuantity || 0).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Est. Value</div>
                    <div className="font-semibold text-slate-800 tabular-nums">
                      {(activeQuote.estimatedTotalPrice || 0).toLocaleString()} EGP
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    disabled={!canAssignOrEditInfo}
                    value={activeQuote.customerName}
                    onChange={(e) =>
                      setActiveQuote({ ...activeQuote, customerName: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs disabled:bg-slate-50 outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Company
                  </label>
                  <input
                    type="text"
                    disabled={!canAssignOrEditInfo}
                    value={activeQuote.companyName || ''}
                    onChange={(e) =>
                      setActiveQuote({ ...activeQuote, companyName: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs disabled:bg-slate-50 outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Phone / Contact
                  </label>
                  <input
                    type="text"
                    disabled={!canAssignOrEditInfo}
                    value={activeQuote.phoneOrEmail}
                    onChange={(e) =>
                      setActiveQuote({ ...activeQuote, phoneOrEmail: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs disabled:bg-slate-50 outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Project Location
                  </label>
                  <input
                    type="text"
                    disabled={!canAssignOrEditInfo}
                    value={activeQuote.projectLocation || ''}
                    onChange={(e) =>
                      setActiveQuote({
                        ...activeQuote,
                        projectLocation: e.target.value,
                      })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs disabled:bg-slate-50 outline-none focus:border-[#0F2942]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Quote Status
                </label>
                <select
                  value={activeQuote.status}
                  onChange={(e) =>
                    setActiveQuote({ ...activeQuote, status: e.target.value })
                  }
                  className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs bg-white outline-none"
                >
                  {QUOTE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {canAssignOrEditInfo && (
                <div className="space-y-2 p-3.5 border border-slate-200 rounded-lg">
                  <label className="block text-xs font-medium text-slate-700">
                    Assign to Sales Representative
                  </label>
                  <input
                    type="text"
                    value={repSearch}
                    onChange={(e) => setRepSearch(e.target.value)}
                    placeholder="Filter team member..."
                    className="w-full border border-slate-200 rounded px-2.5 py-1.5 text-xs outline-none focus:border-[#0F2942]"
                  />
                  <select
                    value={activeQuote.assignedToUid || ''}
                    onChange={(e) => {
                      const uid = e.target.value;
                      const member = team.find((t) => t.uid === uid);
                      setActiveQuote({
                        ...activeQuote,
                        assignedToUid: uid,
                        assignedToName: member
                          ? `${member.displayName} (${member.role})`
                          : '',
                      });
                    }}
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs bg-white outline-none"
                  >
                    <option value="">Unassigned</option>
                    {filteredReps.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} — {m.role} ({m.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Internal Notes & Follow-Up Log
                </label>
                <textarea
                  rows={4}
                  value={activeQuote.notes || ''}
                  onChange={(e) =>
                    setActiveQuote({ ...activeQuote, notes: e.target.value })
                  }
                  placeholder="Enter delivery requirements, quoted discount, or call follow-up..."
                  className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveQuote(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#163A5C] rounded-md disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Quote Request"
        message={`Are you sure you want to delete the quote request from "${deleteTarget?.customerName}"?`}
        confirmLabel="Delete Request"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={confirmDriveExport}
        title="Export Quote Requests to Google Drive?"
        message={`Upload "marassi-quote-requests-${new Date().toISOString().slice(0, 10)}.csv" containing ${filtered.length} quote request(s) to your Google Drive?`}
        confirmLabel="Save CSV to Drive"
        danger={false}
        loading={exportingDrive}
        onConfirm={handleConfirmDriveExport}
        onCancel={() => setConfirmDriveExport(false)}
      />

      <QuickSheetsExportModal
        open={sheetsModalOpen}
        datasetLabel="Quote Requests"
        syncTarget="quotes"
        defaultSpreadsheetTitle={`Marassi Brick — Quote Requests (${new Date().toISOString().slice(0, 10)})`}
        defaultTabName="Quote Requests"
        rows={quotesToSheetRows(filtered)}
        onClose={() => setSheetsModalOpen(false)}
        onSuccess={(msg) => setDriveStatus(msg)}
      />
    </div>
  );
}
