import { useEffect, useState } from 'react';
import {
  Check,
  Folder,
  HardDrive,
  Image as ImageIcon,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { googleSignInWithDrive, hasDriveAccessToken } from '../../lib/firebase';
import { uploadBlobToDrive } from '../../lib/googleDrive';
import { logDriveActivityToFirestore } from '../../lib/driveFirestoreLog';
import type { DbMediaAsset } from '../../types/marassi';
import {
  ConfirmModal,
  fileToBase64,
  formatBytes,
  formatDateShort,
  type AuthFetchFn,
} from './AdminUi';
import { GoogleDrivePanel } from './GoogleDrivePanel';

interface MediaLibraryModuleProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
}

const FOLDERS = ['All', 'Products', 'Projects', 'Banners', 'Brand', 'General'];

export function MediaLibraryModule({ authFetch, canEdit }: MediaLibraryModuleProps) {
  const [assets, setAssets] = useState<DbMediaAsset[]>([]);
  const [activeTab, setActiveTab] = useState<'library' | 'drive'>('library');
  const [loading, setLoading] = useState(true);
  const [folder, setFolder] = useState('All');
  const [uploadFolder, setUploadFolder] = useState('Products');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [previewAsset, setPreviewAsset] = useState<DbMediaAsset | null>(null);
  const [driveBackupTarget, setDriveBackupTarget] = useState<DbMediaAsset | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    asset: DbMediaAsset;
    usedIn: string[];
    forceRequired: boolean;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    loadAssets().catch(() => {});
  }, []);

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
          folder: uploadFolder,
          mimeType: file.type || 'image/jpeg',
          dataBase64: b64,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Upload failed.');
      }
      await loadAssets();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploading(false);
    }
  };

  const requestDelete = (asset: DbMediaAsset) => {
    const usedIn = asset.usedIn || [];
    setDeleteTarget({
      asset,
      usedIn,
      forceRequired: usedIn.length > 0,
    });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const url = deleteTarget.forceRequired
        ? `/api/admin/media/${deleteTarget.asset.id}?force=true`
        : `/api/admin/media/${deleteTarget.asset.id}`;
      const res = await authFetch(url, { method: 'DELETE' });
      if (res.status === 409) {
        const body = await res.json();
        setDeleteTarget({
          asset: deleteTarget.asset,
          usedIn: body.usedIn || [],
          forceRequired: true,
        });
        return;
      }
      if (res.ok) {
        setDeleteTarget(null);
        await loadAssets();
      }
    } finally {
      setDeleting(false);
    }
  };

  const filtered = assets.filter((a) => {
    const matchFolder = folder === 'All' || a.folder === folder;
    const q = search.trim().toLowerCase();
    const matchSearch = !q || a.filename.toLowerCase().includes(q);
    return matchFolder && matchSearch;
  });

  const handleRequestDriveBackup = async (asset: DbMediaAsset) => {
    setErrorMsg('');
    setStatusMsg('');
    if (!hasDriveAccessToken()) {
      try {
        const res = await googleSignInWithDrive();
        if (!res.accessToken) {
          setErrorMsg('Please sign in with Google to authorize Google Drive upload.');
          return;
        }
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Google Drive authorization cancelled.'
        );
        return;
      }
    }
    setDriveBackupTarget(asset);
  };

  const handleConfirmDriveBackup = async () => {
    if (!driveBackupTarget) return;
    setBackingUp(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const resp = await fetch(driveBackupTarget.url);
      if (!resp.ok) throw new Error('Unable to read media asset bytes.');
      const blob = await resp.blob();
      const uploaded = await uploadBlobToDrive({
        name: driveBackupTarget.filename,
        mimeType: driveBackupTarget.mimeType || blob.type || 'image/jpeg',
        blob,
      });
      await logDriveActivityToFirestore({
        action: 'upload_asset',
        fileName: uploaded.name,
        driveFileId: uploaded.id,
        mimeType: uploaded.mimeType,
        details: 'Backed up asset from Marassi Media Library to Google Drive',
      }).catch(() => {});
      setStatusMsg(`Saved "${uploaded.name}" to Google Drive.`);
      setDriveBackupTarget(null);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to back up file to Google Drive.'
      );
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Media Library & Google Drive</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Centralized asset repository organized by folder, synced with Google Drive for imports and backups.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                activeTab === 'library'
                  ? 'bg-[#0F2942] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Marassi Library</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('drive')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                activeTab === 'drive'
                  ? 'bg-[#0F2942] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>Google Drive</span>
            </button>
          </div>

          {canEdit && activeTab === 'library' && (
            <div className="flex items-center gap-2">
              <select
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
              >
                {FOLDERS.filter((f) => f !== 'All').map((f) => (
                  <option key={f} value={f}>
                    Folder: {f}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#C59B27]" />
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
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
          {errorMsg}
        </div>
      )}

      {statusMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-md flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {activeTab === 'drive' ? (
        <GoogleDrivePanel
          authFetch={authFetch}
          canEdit={canEdit}
          defaultTargetFolder={uploadFolder}
          onLibraryChanged={() => {
            loadAssets().catch(() => {});
          }}
        />
      ) : (
        <>

      {/* Folders & Search */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {FOLDERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                folder === f
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Folder className="w-3 h-3" />
              <span>{f}</span>
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search filename..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
          />
        </div>
      </div>

      {/* Assets Grid */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
          Loading media files...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-1">
          <ImageIcon className="w-6 h-6 text-slate-400 mx-auto mb-2" />
          <div className="text-sm font-medium text-slate-700">No images in this folder</div>
          <p className="text-xs text-slate-500">
            Upload product photography, project covers, or banners above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((asset) => {
            const inUseCount = asset.usedIn?.length || 0;
            return (
              <div
                key={asset.id}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => setPreviewAsset(asset)}
                  className="aspect-[16/10] bg-slate-100 overflow-hidden cursor-pointer relative group"
                >
                  <img
                    src={asset.url}
                    alt={asset.filename}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                  {inUseCount > 0 && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#0F2942]/90 text-white text-[10px] font-medium">
                      In use ({inUseCount})
                    </span>
                  )}
                </button>

                <div className="p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {asset.filename}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>
                      {asset.folder} · {formatBytes(asset.sizeBytes)}
                    </span>
                    <span>{formatDateShort(asset.createdAt)}</span>
                  </div>

                  {canEdit && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewAsset(asset)}
                        className="text-[11px] font-medium text-[#0F2942] hover:text-[#C59B27] cursor-pointer"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestDriveBackup(asset)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#0F2942] cursor-pointer"
                      >
                        <HardDrive className="w-3 h-3 text-[#C59B27]" />
                        <span>Save to Drive</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDelete(asset)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewAsset && (
        <div
          onClick={() => setPreviewAsset(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-2xl w-full bg-white rounded-lg overflow-hidden shadow-2xl border border-slate-200"
          >
            <img
              src={previewAsset.url}
              alt={previewAsset.filename}
              className="w-full max-h-[65vh] object-contain bg-slate-950"
            />
            <div className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{previewAsset.filename}</div>
                <div className="text-slate-500">
                  {previewAsset.folder} · {formatBytes(previewAsset.sizeBytes)} · Uploaded{' '}
                  {formatDateShort(previewAsset.createdAt)}
                </div>
                {previewAsset.usedIn && previewAsset.usedIn.length > 0 && (
                  <div className="text-[11px] text-[#0F2942] mt-1">
                    Referenced by: {previewAsset.usedIn.join(', ')}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="px-3.5 py-1.5 bg-[#0F2942] text-white rounded-md cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reference-Protected Delete Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.forceRequired
            ? 'Image Currently Used on Published Content'
            : 'Delete Image'
        }
        message={
          deleteTarget?.forceRequired
            ? `"${deleteTarget.asset.filename}" is currently referenced by published website items. Deleting it will leave broken visuals unless replaced.`
            : `Are you sure you want to permanently delete "${deleteTarget?.asset.filename}"?`
        }
        confirmLabel={deleteTarget?.forceRequired ? 'Force Delete Anyway' : 'Delete Image'}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      >
        {deleteTarget?.usedIn && deleteTarget.usedIn.length > 0 && (
          <ul className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900 space-y-1">
            {deleteTarget.usedIn.map((ref) => (
              <li key={ref}>• {ref}</li>
            ))}
          </ul>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={Boolean(driveBackupTarget)}
        title="Upload Asset to Google Drive?"
        message={`Upload "${driveBackupTarget?.filename}" (${formatBytes(driveBackupTarget?.sizeBytes || 0)}) from Marassi Media Library to your Google Drive?`}
        confirmLabel="Upload to Google Drive"
        danger={false}
        loading={backingUp}
        onConfirm={handleConfirmDriveBackup}
        onCancel={() => setDriveBackupTarget(null)}
      />
        </>
      )}
    </div>
  );
}
