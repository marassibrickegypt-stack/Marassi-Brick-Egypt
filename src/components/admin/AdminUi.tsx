import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  HardDrive,
  Image as ImageIcon,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type { DbMediaAsset, QuoteStatus } from '../../types/marassi';
import { GoogleDrivePanel } from './GoogleDrivePanel';

export const ADMIN_NAVY = '#0F2942';
export const ADMIN_SIDEBAR = '#0F172A';
export const ADMIN_GOLD = '#C59B27';

export type AuthFetchFn = (url: string, opts?: RequestInit) => Promise<Response>;

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateShort(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTimeShort(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function QuoteStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    New: 'bg-blue-50 text-blue-700 border-blue-200',
    Contacted: 'bg-amber-50 text-amber-800 border-amber-200',
    'Quotation Sent': 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Negotiation: 'bg-purple-50 text-purple-700 border-purple-200',
    Won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Lost: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  const cls = map[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${cls}`}
    >
      {status}
    </span>
  );
}

export const QUOTE_STATUSES: QuoteStatus[] = [
  'New',
  'Contacted',
  'Quotation Sent',
  'Negotiation',
  'Won',
  'Lost',
];

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
        <div className="p-5 flex items-start gap-3.5">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              danger ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-700'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 flex-1">
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
            {children}
          </div>
        </div>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-3.5 py-1.5 text-xs font-medium text-white rounded-md cursor-pointer disabled:opacity-50 ${
              danger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#0F2942] hover:bg-[#163A5C]'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function GoogleSignInButton({
  onClick,
  disabled = false,
  label = 'Sign in with Google',
  className = '',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-3 px-4 py-2.5 bg-white hover:bg-[#F8FAFD] active:bg-[#EFF3F8] disabled:opacity-50 text-[#1F1F1F] border border-[#747775] rounded-[4px] text-sm font-medium shadow-2xs transition-colors cursor-pointer ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-[18px] h-[18px] shrink-0 block"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export function MediaPickerModal({
  open,
  defaultFolder = 'General',
  authFetch,
  onSelect,
  onClose,
}: {
  open: boolean;
  defaultFolder?: string;
  authFetch: AuthFetchFn;
  onSelect: (url: string) => void;
  onClose: () => void;
}) {
  const [assets, setAssets] = useState<DbMediaAsset[]>([]);
  const [sourceTab, setSourceTab] = useState<'library' | 'drive'>('library');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('All');
  const [errorMsg, setErrorMsg] = useState('');

  const loadAssets = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/media');
      if (res.ok) {
        setAssets(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadAssets().catch(() => {});
    }
  }, [open]);

  if (!open) return null;

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setUploading(true);
    try {
      const b64 = await fileToBase64(file);
      const res = await authFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          folder: defaultFolder,
          mimeType: file.type || 'image/jpeg',
          dataBase64: b64,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Upload failed');
      }
      setAssets((prev) => [body, ...prev]);
      onSelect(body.url);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploading(false);
    }
  };

  const folders = ['All', 'Products', 'Projects', 'Banners', 'Brand', 'General'];
  const filtered = assets.filter((a) => {
    const matchFolder = folderFilter === 'All' || a.folder === folderFilter;
    const matchSearch =
      !search.trim() || a.filename.toLowerCase().includes(search.toLowerCase());
    return matchFolder && matchSearch;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col max-h-[85vh]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#0F2942]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Select or Upload Image
              </h3>
            </div>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setSourceTab('library')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  sourceTab === 'library'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Marassi Library
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('drive')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  sourceTab === 'drive'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5 text-[#C59B27]" />
                <span>Google Drive</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sourceTab === 'drive' ? (
          <div className="p-5 overflow-y-auto flex-1 bg-slate-50/50">
            <GoogleDrivePanel
              authFetch={authFetch}
              canEdit={true}
              defaultTargetFolder={defaultFolder}
              pickerMode={true}
              onImportedUrl={onSelect}
              onLibraryChanged={() => {
                loadAssets().catch(() => {});
              }}
            />
          </div>
        ) : (
          <>
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {folders.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFolderFilter(f)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      folderFilter === f
                        ? 'bg-[#0F2942] text-white'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search file..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
                  />
                </div>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => handleUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            {errorMsg && (
              <div className="mx-5 mt-3 p-2.5 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
                {errorMsg}
              </div>
            )}

            <div className="p-5 overflow-y-auto flex-1">
              {loading ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Loading media library...
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No matching media files found. Upload a new image above.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                  {filtered.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => onSelect(asset.url)}
                      className="group text-left bg-white border border-slate-200 hover:border-[#C59B27] rounded-md overflow-hidden transition-colors cursor-pointer"
                    >
                      <div className="aspect-[16/10] bg-slate-100 overflow-hidden relative">
                        <img
                          src={asset.url}
                          alt={asset.filename}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                        />
                        <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#0F2942] text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div className="p-2">
                        <div className="text-[11px] font-medium text-slate-800 truncate">
                          {asset.filename}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {asset.folder} · {formatBytes(asset.sizeBytes)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
