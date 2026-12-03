import { useEffect, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { productsToSheetRows } from '../../lib/marassiSheetSync';
import type { DbProduct } from '../../types/marassi';
import { ConfirmModal, MediaPickerModal, type AuthFetchFn } from './AdminUi';
import { QuickSheetsExportModal } from './QuickSheetsExportModal';

interface ProductsModuleProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  openCreateTrigger?: number;
  onDataChanged: () => Promise<void>;
}

const CATEGORIES = ['All', 'Solid Brick', 'Hollow Block', 'Interlock Paver', 'Curbstone'];
const PAGE_SIZE = 8;

function emptyProductForm(): Partial<DbProduct> {
  return {
    slug: '',
    name: '',
    nameAr: '',
    category: 'Solid Brick',
    dimensionsMm: '250 × 120 × 60 mm',
    compressiveStrengthMpa: 12,
    weightKg: 3.1,
    piecesPerSqm: 56,
    pricePerUnit: 2.15,
    pricePerThousand: 2150,
    unitType: 'per_1000',
    cadSvgConfig: 'solid-250-120-60',
    imageUrl: '/images/solid-cement-bricks.jpg',
    description: '',
    descriptionAr: '',
    applications: '',
    applicationsAr: '',
    technicalSpecs: '',
    seoTitle: '',
    seoDescription: '',
    stockStatus: 'In Stock',
    sortOrder: 10,
    isFeatured: false,
    isPublished: true,
  };
}

export function ProductsModule({
  authFetch,
  canEdit,
  openCreateTrigger = 0,
  onDataChanged,
}: ProductsModuleProps) {
  const [products, setProducts] = useState<DbProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [page, setPage] = useState(1);

  const [editing, setEditing] = useState<Partial<DbProduct> | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [mediaOpen, setMediaOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DbProduct | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/products');
      if (res.ok) {
        setProducts(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts().catch(() => {});
  }, []);

  useEffect(() => {
    if (openCreateTrigger > 0 && canEdit) {
      setEditing(emptyProductForm());
    }
  }, [openCreateTrigger, canEdit]);

  const filtered = products.filter((p) => {
    const matchCat = categoryFilter === 'All' || p.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.nameAr.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      p.dimensionsMm.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name?.trim()) {
      setErrorMsg('Product name (English) is required.');
      return;
    }
    setErrorMsg('');
    setSaving(true);
    try {
      const generatedSlug =
        editing.slug?.trim() ||
        editing.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') ||
        `product-${Date.now()}`;

      const payload = {
        slug: generatedSlug,
        name: editing.name.trim(),
        nameAr: (editing.nameAr || editing.name).trim(),
        category: editing.category || 'Solid Brick',
        dimensionsMm: editing.dimensionsMm || '250 × 120 × 60 mm',
        compressiveStrengthMpa: Number(editing.compressiveStrengthMpa) || 0,
        weightKg: Number(editing.weightKg) || 0,
        piecesPerSqm: Number(editing.piecesPerSqm) || 1,
        pricePerUnit: Number(editing.pricePerUnit) || 0,
        pricePerThousand: Number(editing.pricePerThousand) || 0,
        unitType: editing.unitType || 'per_1000',
        cadSvgConfig: editing.cadSvgConfig || 'solid-250-120-60',
        imageUrl: editing.imageUrl || '/images/solid-cement-bricks.jpg',
        description: editing.description || '',
        descriptionAr: editing.descriptionAr || '',
        applications: editing.applications || '',
        applicationsAr: editing.applicationsAr || '',
        technicalSpecs: editing.technicalSpecs || '',
        seoTitle: editing.seoTitle || '',
        seoDescription: editing.seoDescription || '',
        stockStatus: editing.stockStatus || 'In Stock',
        sortOrder: Number(editing.sortOrder) || 0,
        isFeatured: Boolean(editing.isFeatured),
        isPublished: editing.isPublished !== false,
      };

      const res = await authFetch(
        editing.id ? `/api/admin/products/${editing.id}` : '/api/admin/products',
        {
          method: editing.id ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to save product.');
      }
      setEditing(null);
      await loadProducts();
      await onDataChanged();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (product: DbProduct) => {
    const res = await authFetch(`/api/admin/products/${product.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isPublished: !product.isPublished }),
    });
    if (res.ok) {
      await loadProducts();
      await onDataChanged();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/admin/products/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setDeleteTarget(null);
        await loadProducts();
        await onDataChanged();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Products</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage cement bricks, hollow blocks, interlock pavers, and curbstones. Only published products appear on the public website.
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
              onClick={() => {
                setErrorMsg('');
                setEditing(emptyProductForm());
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search products..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Loading products...
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-12 text-center space-y-1">
            <div className="text-sm font-medium text-slate-700">No products found</div>
            <p className="text-xs text-slate-500">
              Try clearing your filter or add a new concrete product specification.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Dimensions</th>
                  <th className="py-3 px-4">Pricing</th>
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Visibility</th>
                  {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginated.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.imageUrl || '/images/solid-cement-bricks.jpg'}
                          alt={p.name}
                          className="w-11 h-8 rounded object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate max-w-[220px]">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                            {p.nameAr}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{p.category}</td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">
                      {p.dimensionsMm}
                      <div className="text-[11px] text-slate-400">
                        {p.compressiveStrengthMpa} MPa · {p.piecesPerSqm}/m²
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 tabular-nums">
                      {p.pricePerThousand.toLocaleString()} EGP
                      <div className="text-[11px] text-slate-400 font-normal">
                        {p.unitType === 'per_sqm'
                          ? 'per m²'
                          : p.unitType === 'per_piece'
                            ? `${p.pricePerUnit} EGP / piece`
                            : 'per 1,000'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">
                      #{p.sortOrder}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => handleTogglePublish(p)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer disabled:cursor-default ${
                          p.isPublished
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {p.isPublished ? (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Published</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Unpublished</span>
                          </>
                        )}
                      </button>
                    </td>
                    {canEdit && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg('');
                            setEditing(p);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-100 rounded cursor-pointer mr-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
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
                className="p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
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
                className="p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Drawer Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F2942]">
                {editing.id ? `Edit Product: ${editing.name}` : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
                  {errorMsg}
                </div>
              )}

              {/* Image Selection */}
              <div className="flex items-center gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <img
                  src={editing.imageUrl || '/images/solid-cement-bricks.jpg'}
                  alt="Product preview"
                  className="w-24 h-16 rounded object-cover border border-slate-200 bg-white"
                />
                <div className="flex-1 space-y-2">
                  <div className="text-xs font-medium text-slate-700">Product Image</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMediaOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#0F2942]" />
                      <span>Upload / Choose Image</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Product Name (EN) *
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.name || ''}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Product Name (AR)
                  </label>
                  <input
                    dir="rtl"
                    type="text"
                    value={editing.nameAr || ''}
                    onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })}
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    value={editing.category || 'Solid Brick'}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none bg-white"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Dimensions (mm)
                  </label>
                  <input
                    type="text"
                    value={editing.dimensionsMm || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, dimensionsMm: e.target.value })
                    }
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Pricing Unit
                  </label>
                  <select
                    value={editing.unitType || 'per_1000'}
                    onChange={(e) => setEditing({ ...editing, unitType: e.target.value })}
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none bg-white"
                  >
                    <option value="per_1000">Per 1,000 units</option>
                    <option value="per_sqm">Per m²</option>
                    <option value="per_piece">Per piece</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Price (Per 1,000 / m²)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editing.pricePerThousand ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, pricePerThousand: Number(e.target.value) })
                    }
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Unit Price (EGP)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editing.pricePerUnit ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, pricePerUnit: Number(e.target.value) })
                    }
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Compressive Strength (MPa)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.compressiveStrengthMpa ?? 12}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        compressiveStrengthMpa: Number(e.target.value),
                      })
                    }
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Pieces / m²
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.piecesPerSqm ?? 56}
                    onChange={(e) =>
                      setEditing({ ...editing, piecesPerSqm: Number(e.target.value) })
                    }
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Weight (kg / unit)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.weightKg ?? 3.1}
                    onChange={(e) =>
                      setEditing({ ...editing, weightKg: Number(e.target.value) })
                    }
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Display Sort Order
                  </label>
                  <input
                    type="number"
                    value={editing.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditing({ ...editing, sortOrder: Number(e.target.value) })
                    }
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Publish Status
                  </label>
                  <label className="flex items-center gap-2 pt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editing.isPublished !== false}
                      onChange={(e) =>
                        setEditing({ ...editing, isPublished: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    <span className="text-xs text-slate-700">
                      Published on public website
                    </span>
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Description (EN)
                </label>
                <textarea
                  rows={2}
                  value={editing.description || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, description: e.target.value })
                  }
                  className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Description (AR)
                </label>
                <textarea
                  dir="rtl"
                  rows={2}
                  value={editing.descriptionAr || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, descriptionAr: e.target.value })
                  }
                  className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Technical Specifications (Absorption, Tolerance, Standards)
                </label>
                <textarea
                  rows={2}
                  value={editing.technicalSpecs || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, technicalSpecs: e.target.value })
                  }
                  placeholder="e.g. ECP 203 / ASTM C90 compliant, Water absorption < 5.8%, Tolerance ±1.5mm"
                  className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-[#0F2942]">
                  Product SEO Settings
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    SEO Title
                  </label>
                  <input
                    type="text"
                    value={editing.seoTitle || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, seoTitle: e.target.value })
                    }
                    placeholder="Custom search engine title"
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    SEO Meta Description
                  </label>
                  <textarea
                    rows={2}
                    value={editing.seoDescription || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, seoDescription: e.target.value })
                    }
                    placeholder="Concise search snippet description..."
                    className="w-full border border-slate-300 focus:border-[#0F2942] rounded-md px-3 py-2 text-xs outline-none"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#163A5C] rounded-md disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MediaPickerModal
        open={mediaOpen}
        defaultFolder="Products"
        authFetch={authFetch}
        onSelect={(url) => {
          setEditing((prev) => (prev ? { ...prev, imageUrl: url } : prev));
          setMediaOpen(false);
        }}
        onClose={() => setMediaOpen(false)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This action removes it permanently from the database.`}
        confirmLabel="Delete Product"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <QuickSheetsExportModal
        open={sheetsModalOpen}
        datasetLabel="Product Catalog"
        syncTarget="products"
        defaultSpreadsheetTitle={`Marassi Brick — Product Catalog (${new Date().toISOString().slice(0, 10)})`}
        defaultTabName="Product Catalog"
        rows={productsToSheetRows(filtered)}
        onClose={() => setSheetsModalOpen(false)}
      />
    </div>
  );
}
