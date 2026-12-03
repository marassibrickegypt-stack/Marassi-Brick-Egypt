import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  auth,
  getFriendlyAuthErrorMessage,
  googleSignInWithDrive,
  hasDriveAccessToken,
  subscribeDriveTokenState,
} from '../../lib/firebase';
import {
  createDriveFolder,
  deleteDriveFile,
  downloadDriveFileAsDataUrl,
  DRIVE_FOLDER_MIME,
  DriveAuthRequiredError,
  listDriveFiles,
  renameDriveFile,
  uploadBlobToDrive,
  type DriveFileItem,
} from '../../lib/googleDrive';
import {
  deleteDriveActivityLog,
  logDriveActivityToFirestore,
  subscribeDriveActivityLogs,
  type DriveActivityEntry,
} from '../../lib/driveFirestoreLog';
import {
  ConfirmModal,
  formatBytes,
  formatDateShort,
  GoogleSignInButton,
  type AuthFetchFn,
} from './AdminUi';

interface GoogleDrivePanelProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  defaultTargetFolder?: string;
  pickerMode?: boolean;
  onImportedUrl?: (url: string) => void;
  onLibraryChanged?: () => void;
}

interface Crumb {
  id: string;
  name: string;
}

type PendingMutation =
  | { type: 'upload'; file: File }
  | { type: 'create_folder'; name: string }
  | { type: 'rename'; file: DriveFileItem; newName: string }
  | { type: 'delete'; file: DriveFileItem }
  | { type: 'delete_log'; log: DriveActivityEntry };

export function GoogleDrivePanel({
  authFetch,
  canEdit,
  defaultTargetFolder = 'General',
  pickerMode = false,
  onImportedUrl,
  onLibraryChanged,
}: GoogleDrivePanelProps) {
  const [hasToken, setHasToken] = useState<boolean>(hasDriveAccessToken());
  const [connecting, setConnecting] = useState(false);

  const [breadcrumbs, setBreadcrumbs] = useState<Crumb[]>([
    { id: 'root', name: 'My Drive' },
  ]);
  const [category, setCategory] = useState<'all' | 'images' | 'documents' | 'folders'>(
    pickerMode ? 'images' : 'all'
  );
  const [search, setSearch] = useState('');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Inline dialogs for folder name / rename before confirmation
  const [newFolderDraft, setNewFolderDraft] = useState('');
  const [showNewFolderBox, setShowNewFolderBox] = useState(false);
  const [renameTarget, setRenameTarget] = useState<DriveFileItem | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);

  // Firestore Drive sync activity log
  const [activityLogs, setActivityLogs] = useState<DriveActivityEntry[]>([]);
  const [logError, setLogError] = useState('');

  const currentFolder = breadcrumbs[breadcrumbs.length - 1];

  useEffect(() => {
    return subscribeDriveTokenState(setHasToken);
  }, []);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return;
    const unsub = subscribeDriveActivityLogs(
      user.uid,
      (items) => {
        setActivityLogs(items);
        setLogError('');
      },
      (err) => {
        setLogError(err.message);
      }
    );
    return () => unsub();
  }, [hasToken]);

  const loadFiles = useCallback(async () => {
    if (!hasDriveAccessToken()) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const result = await listDriveFiles({
        parentId: search.trim() ? undefined : currentFolder.id,
        query: search.trim() || undefined,
        category: search.trim() ? category : category === 'all' ? 'all' : category,
      });
      setFiles(result.files || []);
    } catch (err: unknown) {
      if (err instanceof DriveAuthRequiredError) {
        setHasToken(false);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load Google Drive files.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [category, currentFolder.id, search]);

  useEffect(() => {
    if (hasToken) {
      loadFiles().catch(() => {});
    }
  }, [hasToken, loadFiles]);

  const handleConnectDrive = async () => {
    setErrorMsg('');
    setConnecting(true);
    try {
      const res = await googleSignInWithDrive();
      if (!res.accessToken) {
        setErrorMsg(
          'Google sign-in completed, but no Drive access token was returned. Please grant Google Drive permission.'
        );
      } else {
        setHasToken(true);
      }
    } catch (err: unknown) {
      setErrorMsg(getFriendlyAuthErrorMessage(err).message);
    } finally {
      setConnecting(false);
    }
  };

  const handleImportImage = async (file: DriveFileItem) => {
    setErrorMsg('');
    setStatusMsg('');
    setImportingId(file.id);
    try {
      const downloaded = await downloadDriveFileAsDataUrl(file.id, file.mimeType);
      const res = await authFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          folder: defaultTargetFolder,
          mimeType: downloaded.mimeType,
          dataBase64: downloaded.dataUrl,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to import image into Media Library.');
      }

      await logDriveActivityToFirestore({
        action: 'import_image',
        fileName: file.name,
        driveFileId: file.id,
        mimeType: downloaded.mimeType,
        details: `Imported to Media Library folder "${defaultTargetFolder}"`,
      }).catch(() => {});

      setStatusMsg(`Imported "${file.name}" into Marassi Media Library.`);
      onLibraryChanged?.();
      if (onImportedUrl && body.url) {
        onImportedUrl(body.url);
      }
    } catch (err: unknown) {
      if (err instanceof DriveAuthRequiredError) {
        setHasToken(false);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
      }
    } finally {
      setImportingId(null);
    }
  };

  const executeConfirmedMutation = async () => {
    if (!pendingMutation) return;
    setMutating(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      if (pendingMutation.type === 'upload') {
        const f = pendingMutation.file;
        const created = await uploadBlobToDrive({
          name: f.name,
          mimeType: f.type || 'application/octet-stream',
          blob: f,
          parentId: currentFolder.id,
        });
        await logDriveActivityToFirestore({
          action: 'upload_asset',
          fileName: created.name,
          driveFileId: created.id,
          mimeType: created.mimeType,
          details: `Uploaded to Google Drive (${currentFolder.name})`,
        }).catch(() => {});
        setStatusMsg(`Uploaded "${created.name}" to Google Drive.`);
        await loadFiles();
      } else if (pendingMutation.type === 'create_folder') {
        const created = await createDriveFolder({
          name: pendingMutation.name,
          parentId: currentFolder.id,
        });
        await logDriveActivityToFirestore({
          action: 'create_folder',
          fileName: created.name,
          driveFileId: created.id,
          mimeType: DRIVE_FOLDER_MIME,
          details: `Created folder inside "${currentFolder.name}"`,
        }).catch(() => {});
        setShowNewFolderBox(false);
        setNewFolderDraft('');
        setStatusMsg(`Created folder "${created.name}".`);
        await loadFiles();
      } else if (pendingMutation.type === 'rename') {
        const updated = await renameDriveFile(
          pendingMutation.file.id,
          pendingMutation.newName
        );
        await logDriveActivityToFirestore({
          action: 'rename_file',
          fileName: updated.name,
          driveFileId: updated.id,
          mimeType: updated.mimeType,
          details: `Renamed from "${pendingMutation.file.name}" to "${updated.name}"`,
        }).catch(() => {});
        setRenameTarget(null);
        setRenameDraft('');
        setStatusMsg(`Renamed to "${updated.name}".`);
        await loadFiles();
      } else if (pendingMutation.type === 'delete') {
        const target = pendingMutation.file;
        await deleteDriveFile(target.id);
        await logDriveActivityToFirestore({
          action: 'delete_file',
          fileName: target.name,
          driveFileId: target.id,
          mimeType: target.mimeType,
          details: 'Deleted from Google Drive',
        }).catch(() => {});
        setStatusMsg(`Deleted "${target.name}" from Google Drive.`);
        await loadFiles();
      } else if (pendingMutation.type === 'delete_log') {
        await deleteDriveActivityLog(pendingMutation.log.id);
      }
      setPendingMutation(null);
    } catch (err: unknown) {
      if (err instanceof DriveAuthRequiredError) {
        setHasToken(false);
        setPendingMutation(null);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Google Drive action failed.');
      }
    } finally {
      setMutating(false);
    }
  };

  if (!hasToken) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-4">
        <div className="w-11 h-11 rounded-lg bg-[#0F2942]/5 text-[#0F2942] mx-auto flex items-center justify-center">
          <HardDrive className="w-5 h-5 text-[#C59B27]" />
        </div>
        <div className="max-w-md mx-auto space-y-1.5">
          <h3 className="text-sm font-bold text-[#0F2942]">
            Connect Google Drive
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Sign in with Google to browse your Google Drive folders, import product
            and project photography into Marassi Brick, or back up assets to Drive.
          </p>
        </div>
        {errorMsg && (
          <div className="max-w-md mx-auto p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
            {errorMsg}
          </div>
        )}
        <div className="pt-1">
          <GoogleSignInButton
            onClick={handleConnectDrive}
            disabled={connecting}
            label={connecting ? 'Connecting Google Drive...' : 'Sign in with Google'}
          />
        </div>
      </div>
    );
  }

  const confirmModalCopy = (() => {
    if (!pendingMutation) return null;
    if (pendingMutation.type === 'upload') {
      return {
        title: 'Upload File to Google Drive?',
        message: `Upload "${pendingMutation.file.name}" (${formatBytes(pendingMutation.file.size)}) into "${currentFolder.name}" on your Google Drive?`,
        confirmLabel: 'Upload to Drive',
        danger: false,
      };
    }
    if (pendingMutation.type === 'create_folder') {
      return {
        title: 'Create Google Drive Folder?',
        message: `Create a new folder named "${pendingMutation.name}" inside "${currentFolder.name}" on your Google Drive?`,
        confirmLabel: 'Create Folder',
        danger: false,
      };
    }
    if (pendingMutation.type === 'rename') {
      return {
        title: 'Rename Google Drive Item?',
        message: `Rename "${pendingMutation.file.name}" to "${pendingMutation.newName}" on your Google Drive?`,
        confirmLabel: 'Confirm Rename',
        danger: false,
      };
    }
    if (pendingMutation.type === 'delete') {
      return {
        title: 'Delete File from Google Drive?',
        message: `Are you sure you want to permanently delete "${pendingMutation.file.name}" from Google Drive? This action cannot be undone.`,
        confirmLabel: 'Delete Permanently',
        danger: true,
      };
    }
    return {
      title: 'Remove Sync Activity Entry?',
      message: `Remove "${pendingMutation.log.fileName}" from your Drive Sync Log?`,
      confirmLabel: 'Remove Entry',
      danger: true,
    };
  })();

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Breadcrumbs */}
          <div className="flex items-center gap-1 flex-wrap text-xs">
            {breadcrumbs.map((crumb, idx) => (
              <div key={crumb.id} className="flex items-center gap-1">
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setBreadcrumbs((prev) => prev.slice(0, idx + 1));
                  }}
                  className={`px-2 py-1 rounded font-medium cursor-pointer ${
                    idx === breadcrumbs.length - 1
                      ? 'bg-[#0F2942] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {crumb.name}
                </button>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => loadFiles()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {canEdit && !pickerMode && (
              <>
                <button
                  type="button"
                  onClick={() => setShowNewFolderBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>New Folder</span>
                </button>

                <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>Upload to Drive</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) setPendingMutation({ type: 'upload', file: f });
                    }}
                  />
                </label>
              </>
            )}
          </div>
        </div>

        {/* Category & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['all', 'All Files'],
                ['images', 'Images'],
                ['documents', 'Documents'],
                ['folders', 'Folders'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategory(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  category === key
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Google Drive..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>

        {/* Inline New Folder Box */}
        {showNewFolderBox && (
          <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
            <input
              type="text"
              value={newFolderDraft}
              onChange={(e) => setNewFolderDraft(e.target.value)}
              placeholder="Enter new folder name..."
              className="flex-1 max-w-xs px-3 py-1.5 text-xs border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
            />
            <button
              type="button"
              disabled={!newFolderDraft.trim()}
              onClick={() =>
                setPendingMutation({
                  type: 'create_folder',
                  name: newFolderDraft.trim(),
                })
              }
              className="px-3 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md disabled:opacity-40 cursor-pointer"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNewFolderBox(false);
                setNewFolderDraft('');
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Inline Rename Box */}
        {renameTarget && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-600">
              Rename <strong>{renameTarget.name}</strong>:
            </span>
            <input
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              className="flex-1 max-w-xs px-3 py-1.5 text-xs border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
            />
            <button
              type="button"
              disabled={!renameDraft.trim() || renameDraft.trim() === renameTarget.name}
              onClick={() =>
                setPendingMutation({
                  type: 'rename',
                  file: renameTarget,
                  newName: renameDraft.trim(),
                })
              }
              className="px-3 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded-md disabled:opacity-40 cursor-pointer"
            >
              Apply Rename
            </button>
            <button
              type="button"
              onClick={() => {
                setRenameTarget(null);
                setRenameDraft('');
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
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

      {/* Files Grid */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
          Loading Google Drive files...
        </div>
      ) : files.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-1">
          <HardDrive className="w-6 h-6 text-slate-400 mx-auto mb-2" />
          <div className="text-sm font-medium text-slate-700">No Drive files found</div>
          <p className="text-xs text-slate-500">
            This folder has no matching files, or try clearing the search filter.
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-3.5 ${
            pickerMode
              ? 'grid-cols-2 sm:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4'
          }`}
        >
          {files.map((file) => {
            const isFolder = file.mimeType === DRIVE_FOLDER_MIME;
            const isImage = file.mimeType.startsWith('image/');
            const isImporting = importingId === file.id;

            return (
              <div
                key={file.id}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs flex flex-col justify-between"
              >
                <div
                  onClick={() => {
                    if (isFolder) {
                      setSearch('');
                      setBreadcrumbs((prev) => [
                        ...prev,
                        { id: file.id, name: file.name },
                      ]);
                    }
                  }}
                  className={`aspect-[16/10] bg-slate-50 flex items-center justify-center overflow-hidden relative ${
                    isFolder ? 'cursor-pointer hover:bg-slate-100' : ''
                  }`}
                >
                  {isFolder ? (
                    <Folder className="w-10 h-10 text-[#C59B27]" />
                  ) : isImage && file.thumbnailLink ? (
                    <img
                      src={file.thumbnailLink}
                      alt={file.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : isImage ? (
                    <ImageIcon className="w-9 h-9 text-slate-400" />
                  ) : (
                    <FileText className="w-9 h-9 text-[#0F2942]/60" />
                  )}
                </div>

                <div className="p-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 truncate" title={file.name}>
                    {file.name}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>
                      {isFolder
                        ? 'Folder'
                        : file.size
                          ? formatBytes(Number(file.size))
                          : 'Google Doc'}
                    </span>
                    <span>{formatDateShort(file.modifiedTime)}</span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    {isFolder ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setBreadcrumbs((prev) => [
                            ...prev,
                            { id: file.id, name: file.name },
                          ]);
                        }}
                        className="text-[11px] font-medium text-[#0F2942] hover:text-[#C59B27] cursor-pointer"
                      >
                        Open Folder
                      </button>
                    ) : isImage && canEdit ? (
                      <button
                        type="button"
                        disabled={isImporting}
                        onClick={() => handleImportImage(file)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F2942] hover:text-[#C59B27] disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>
                          {isImporting
                            ? 'Importing...'
                            : pickerMode
                              ? 'Import & Select'
                              : 'Import to Library'}
                        </span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {isImage ? 'Image' : 'Document'}
                      </span>
                    )}

                    <div className="flex items-center gap-2">
                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open in Google Drive"
                          className="text-slate-500 hover:text-[#0F2942]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {canEdit && !pickerMode && (
                        <>
                          <button
                            type="button"
                            title="Rename"
                            onClick={() => {
                              setRenameTarget(file);
                              setRenameDraft(file.name);
                            }}
                            className="text-slate-500 hover:text-[#0F2942] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete from Google Drive"
                            onClick={() => setPendingMutation({ type: 'delete', file })}
                            className="text-rose-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Firestore Sync Activity Log (shown in full Media Library view) */}
      {!pickerMode && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-[#0F2942]">
                Google Drive Sync Activity (Firebase Firestore)
              </h3>
              <p className="text-[11px] text-slate-500">
                Real-time per-user audit trail of Google Drive imports, uploads, and exports.
              </p>
            </div>
          </div>

          {logError && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-800">
              {logError}
            </div>
          )}

          {activityLogs.length === 0 ? (
            <div className="text-xs text-slate-400 py-3">
              No Google Drive sync actions recorded yet for this account.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activityLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">
                      {entry.fileName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {entry.details || entry.action}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-700">
                      {entry.action}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingMutation({ type: 'delete_log', log: entry })}
                      title="Remove log entry"
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {confirmModalCopy && (
        <ConfirmModal
          open={Boolean(pendingMutation)}
          title={confirmModalCopy.title}
          message={confirmModalCopy.message}
          confirmLabel={confirmModalCopy.confirmLabel}
          danger={confirmModalCopy.danger}
          loading={mutating}
          onConfirm={executeConfirmedMutation}
          onCancel={() => setPendingMutation(null)}
        />
      )}
    </div>
  );
}
