import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Edit3, Plus, Search, Table2, X } from 'lucide-react';
import { customersToSheetRows } from '../../lib/marassiSheetSync';
import type { DbCustomer, DbLeadQuote } from '../../types/marassi';
import { formatDateShort, QuoteStatusBadge, type AuthFetchFn } from './AdminUi';
import { QuickSheetsExportModal } from './QuickSheetsExportModal';

interface CustomersModuleProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  onInspectQuote: (quoteId: number) => void;
}

export function CustomersModule({
  authFetch,
  canEdit,
  onInspectQuote,
}: CustomersModuleProps) {
  const [customers, setCustomers] = useState<DbCustomer[]>([]);
  const [quotes, setQuotes] = useState<DbLeadQuote[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<DbCustomer | null>(null);
  const [editing, setEditing] = useState<Partial<DbCustomer> | null>(null);
  const [saving, setSaving] = useState(false);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [custRes, leadsRes] = await Promise.all([
        authFetch('/api/admin/customers'),
        authFetch('/api/admin/leads'),
      ]);
      if (custRes.ok) setCustomers(await custRes.json());
      if (leadsRes.ok) setQuotes(await leadsRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name?.trim()) return;
    setSaving(true);
    try {
      const res = await authFetch(
        editing.id ? `/api/admin/customers/${editing.id}` : '/api/admin/customers',
        {
          method: editing.id ? 'PUT' : 'POST',
          body: JSON.stringify({
            name: editing.name.trim(),
            companyName: editing.companyName || '',
            phone: editing.phone || '',
            email: editing.email || '',
            location: editing.location || '',
            notes: editing.notes || '',
          }),
        }
      );
      if (res.ok) {
        setEditing(null);
        await loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.companyName.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.location.toLowerCase().includes(q)
    );
  });

  const customerQuotes = selectedCustomer
    ? quotes.filter((q) => q.customerId === selectedCustomer.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customers</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically deduplicated customer directory built from real quotation inquiries and direct sales entries.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => setSheetsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-emerald-700 disabled:opacity-40 text-slate-700 rounded-md cursor-pointer"
          >
            <Table2 className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export to Sheets</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() =>
                setEditing({
                  name: '',
                  companyName: '',
                  phone: '',
                  email: '',
                  location: '',
                  notes: '',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>Add Customer</span>
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex items-center justify-between gap-4">
        <div className="text-xs text-slate-500">
          Total profiles: <strong className="text-slate-900">{customers.length}</strong>
        </div>
        <div className="relative min-w-[240px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, company or phone..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Loading customers...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-1">
            <Building2 className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <div className="text-sm font-medium text-slate-700">No customers yet</div>
            <p className="text-xs text-slate-500">
              Customer profiles are created automatically when visitors submit quote requests.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Customer / Company</th>
                  <th className="py-3 px-4">Phone & Email</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Quotes</th>
                  <th className="py-3 px-4">Last Activity</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{c.name}</div>
                      {c.companyName && (
                        <div className="text-[11px] text-slate-500">{c.companyName}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700 tabular-nums">
                      <div>{c.phone || '—'}</div>
                      {c.email && (
                        <div className="text-[11px] text-slate-400">{c.email}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{c.location || '—'}</td>
                    <td className="py-3 px-4 font-semibold text-[#0F2942] tabular-nums">
                      {c.quoteCount ?? 0}
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {formatDateShort(c.lastQuoteAt || c.updatedAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(c)}
                        className="px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-100 rounded cursor-pointer mr-1"
                      >
                        History
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditing(c)}
                          className="p-1 text-slate-500 hover:text-[#0F2942] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer History Drawer */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#0F2942]">
                  {selectedCustomer.name}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {selectedCustomer.companyName || selectedCustomer.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <div className="text-slate-400">Phone</div>
                  <div className="font-medium text-slate-800">{selectedCustomer.phone || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-400">Email</div>
                  <div className="font-medium text-slate-800">{selectedCustomer.email || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-400">Location</div>
                  <div className="font-medium text-slate-800">{selectedCustomer.location || '—'}</div>
                </div>
                <div>
                  <div className="text-slate-400">Total Requests</div>
                  <div className="font-semibold text-[#0F2942]">{customerQuotes.length}</div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">
                  Associated Quote Requests
                </div>
                {customerQuotes.length === 0 ? (
                  <p className="text-xs text-slate-500">No quote requests linked yet.</p>
                ) : (
                  customerQuotes.map((q) => (
                    <div
                      key={q.id}
                      className="p-3.5 border border-slate-200 rounded-lg space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {q.productName || q.projectType}
                        </span>
                        <QuoteStatusBadge status={q.status} />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{formatDateShort(q.createdAt)}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const qid = q.id;
                            setSelectedCustomer(null);
                            onInspectQuote(qid);
                          }}
                          className="font-medium text-[#0F2942] hover:text-[#C59B27] cursor-pointer"
                        >
                          Open Quote →
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F2942]">
                {editing.id ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Customer Name *</label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Company Name</label>
                <input
                  type="text"
                  value={editing.companyName || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, companyName: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={editing.phone || ''}
                    onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    value={editing.email || ''}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 outline-none focus:border-[#0F2942]"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Location</label>
                <input
                  type="text"
                  value={editing.location || ''}
                  onChange={(e) => setEditing({ ...editing, location: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 outline-none focus:border-[#0F2942]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  value={editing.notes || ''}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 outline-none focus:border-[#0F2942]"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Customer'}
              </button>
            </div>
          </form>
        </div>
      )}

      <QuickSheetsExportModal
        open={sheetsModalOpen}
        datasetLabel="Customers"
        syncTarget="customers"
        defaultSpreadsheetTitle={`Marassi Brick — Customers (${new Date().toISOString().slice(0, 10)})`}
        defaultTabName="Customers"
        rows={customersToSheetRows(filtered)}
        onClose={() => setSheetsModalOpen(false)}
      />
    </div>
  );
}
