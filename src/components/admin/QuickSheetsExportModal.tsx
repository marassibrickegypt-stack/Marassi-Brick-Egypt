import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  getFriendlyAuthErrorMessage,
  googleSignInWithDrive,
  hasDriveAccessToken,
  subscribeDriveTokenState,
} from '../../lib/firebase';
import {
  createSpreadsheet,
  ensureSheetTabExists,
  getSpreadsheetMetadata,
  listGoogleSpreadsheets,
  SheetsAuthRequiredError,
  writeSheetValues,
  type SpreadsheetMetadata,
  type SpreadsheetSummary,
} from '../../lib/googleSheets';
import {
  logDriveActivityToFirestore,
  saveSheetConnectionToFirestore,
  type SheetSyncTarget,
} from '../../lib/driveFirestoreLog';
import { ConfirmModal, formatDateShort, GoogleSignInButton } from './AdminUi';

interface QuickSheetsExportModalProps {
  open: boolean;
  datasetLabel: string;
  syncTarget: SheetSyncTarget;
  defaultSpreadsheetTitle: string;
  defaultTabName: string;
  rows: (string | number | boolean)[][];
  onClose: () => void;
  onSuccess?: (message: string, spreadsheetUrl: string) => void;
}

export function QuickSheetsExportModal({
  open,
  datasetLabel,
  syncTarget,
  defaultSpreadsheetTitle,
  defaultTabName,
  rows,
  onClose,
  onSuccess,
}: QuickSheetsExportModalProps) {
  const [hasToken, setHasToken] = useState(hasDriveAccessToken());
  const [connecting, setConnecting] = useState(false);

  const [spreadsheets, setSpreadsheets] = useState<SpreadsheetSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [newTitle, setNewTitle] = useState(defaultSpreadsheetTitle);
  const [selectedId, setSelectedId] = useState('');
  const [selectedMeta, setSelectedMeta] = useState<SpreadsheetMetadata | null>(null);
  const [targetTabName, setTargetTabName] = useState(defaultTabName);
  const [loadingMeta, setLoadingMeta] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resultUrl, setResultUrl] = useState('');

  useEffect(() => {
    return subscribeDriveTokenState(setHasToken);
  }, []);

  useEffect(() => {
    if (open) {
      setNewTitle(defaultSpreadsheetTitle);
      setTargetTabName(defaultTabName);
      setErrorMsg('');
      setResultUrl('');
      setConfirmOpen(false);
    }
  }, [open, defaultSpreadsheetTitle, defaultTabName]);

  const loadSpreadsheets = useCallback(async () => {
    if (!hasDriveAccessToken()) return;
    setLoadingList(true);
    setErrorMsg('');
    try {
      const list = await listGoogleSpreadsheets('', 20);
      setSpreadsheets(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      if (err instanceof SheetsAuthRequiredError) {
        setHasToken(false);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load Google Sheets list.');
      }
    } finally {
      setLoadingList(false);
    }
  }, [selectedId]);

  useEffect(() => {
    if (open && hasToken) {
      loadSpreadsheets().catch(() => {});
    }
  }, [open, hasToken, loadSpreadsheets]);

  useEffect(() => {
    if (!open || !hasToken || mode !== 'existing' || !selectedId) {
      setSelectedMeta(null);
      return;
    }
    let cancelled = false;
    setLoadingMeta(true);
    getSpreadsheetMetadata(selectedId)
      .then((meta) => {
        if (cancelled) return;
        setSelectedMeta(meta);
        if (meta.sheets.length > 0) {
          const matching = meta.sheets.find(
            (s) => s.title.toLowerCase() === defaultTabName.toLowerCase()
          );
          setTargetTabName(matching ? matching.title : meta.sheets[0].title);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to inspect spreadsheet tabs.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMeta(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, hasToken, mode, selectedId, defaultTabName]);

  if (!open) return null;

  const rowCount = Math.max(0, rows.length - 1);

  const handleGoogleConnect = async () => {
    setConnecting(true);
    setErrorMsg('');
    try {
      const res = await googleSignInWithDrive();
      if (!res.accessToken) {
        setErrorMsg('Google sign-in completed, but Sheets access permission was not returned.');
      } else {
        setHasToken(true);
      }
    } catch (err) {
      setErrorMsg(getFriendlyAuthErrorMessage(err).message);
    } finally {
      setConnecting(false);
    }
  };

  const handleExecuteSync = async () => {
    setSyncing(true);
    setErrorMsg('');
    try {
      let spreadsheetId = '';
      let spreadsheetTitle = '';
      let spreadsheetUrl = '';
      let tabTitle = targetTabName.trim() || defaultTabName;
      let tabSheetId: number | undefined;

      if (mode === 'new') {
        const created = await createSpreadsheet(
          newTitle.trim() || defaultSpreadsheetTitle,
          [tabTitle]
        );
        spreadsheetId = created.spreadsheetId;
        spreadsheetTitle = created.title;
        spreadsheetUrl = created.spreadsheetUrl;
        tabSheetId = created.sheets[0]?.sheetId;
        tabTitle = created.sheets[0]?.title || tabTitle;
      } else {
        if (!selectedId) {
          throw new Error('Please select a target spreadsheet.');
        }
        const meta = selectedMeta || (await getSpreadsheetMetadata(selectedId));
        spreadsheetId = meta.spreadsheetId;
        spreadsheetTitle = meta.title;
        spreadsheetUrl = meta.spreadsheetUrl;
        const tabMeta = await ensureSheetTabExists(spreadsheetId, tabTitle);
        tabTitle = tabMeta.title;
        tabSheetId = tabMeta.sheetId;
      }

      await writeSheetValues({
        spreadsheetId,
        sheetTitle: tabTitle,
        sheetId: tabSheetId,
        rows,
        clearFirst: true,
        styleHeader: true,
      });

      await saveSheetConnectionToFirestore({
        spreadsheetId,
        title: spreadsheetTitle,
        spreadsheetUrl,
        defaultTab: tabTitle,
        syncTarget,
      }).catch(() => {});

      await logDriveActivityToFirestore({
        action: mode === 'new' ? 'create_spreadsheet' : 'export_sheets',
        fileName: `${spreadsheetTitle} (${tabTitle})`,
        driveFileId: spreadsheetId,
        mimeType: 'application/vnd.google-apps.spreadsheet',
        details: `Synced ${rowCount} ${datasetLabel} row(s) to Google Sheets`,
      }).catch(() => {});

      setResultUrl(spreadsheetUrl);
      setConfirmOpen(false);
      onSuccess?.(
        `Synced ${rowCount} ${datasetLabel} row(s) to "${spreadsheetTitle}" (${tabTitle}).`,
        spreadsheetUrl
      );
    } catch (err) {
      if (err instanceof SheetsAuthRequiredError) {
        setHasToken(false);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Google Sheets sync failed.');
      setConfirmOpen(false);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Sync {datasetLabel} to Google Sheets
                </h3>
                <p className="text-[11px] text-slate-500">
                  {rowCount} record(s) prepared for spreadsheet sync
                </p>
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

          <div className="p-5 space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
                {errorMsg}
              </div>
            )}

            {resultUrl ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Google Sheet synchronized successfully ({rowCount} rows).</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={resultUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md"
                  >
                    <span>Open in Google Sheets</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#C59B27]" />
                  </a>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : !hasToken ? (
              <div className="py-4 text-center space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Authorize your Google Workspace account to create or update Google Sheets spreadsheets directly from Marassi Admin OS.
                </p>
                <div className="flex justify-center">
                  <GoogleSignInButton
                    onClick={handleGoogleConnect}
                    disabled={connecting}
                    label={connecting ? 'Connecting...' : 'Sign in with Google'}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('new')}
                    className={`px-3 py-2 text-xs font-medium rounded-md border flex items-center justify-center gap-1.5 cursor-pointer ${
                      mode === 'new'
                        ? 'bg-[#0F2942] text-white border-[#0F2942]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Spreadsheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('existing')}
                    className={`px-3 py-2 text-xs font-medium rounded-md border flex items-center justify-center gap-1.5 cursor-pointer ${
                      mode === 'existing'
                        ? 'bg-[#0F2942] text-white border-[#0F2942]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Existing Spreadsheet</span>
                  </button>
                </div>

                {mode === 'new' ? (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-700">
                        New Spreadsheet Name
                      </label>
                      <input
                        type="text"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-700">
                        Worksheet Tab Name
                      </label>
                      <input
                        type="text"
                        value={targetTabName}
                        onChange={(e) => setTargetTabName(e.target.value)}
                        className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-medium text-slate-700">
                        Select Google Spreadsheet
                      </label>
                      <button
                        type="button"
                        onClick={() => loadSpreadsheets()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F2942] hover:underline cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh</span>
                      </button>
                    </div>
                    {loadingList ? (
                      <div className="text-xs text-slate-500 py-2">
                        Loading your spreadsheets...
                      </div>
                    ) : spreadsheets.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        No existing spreadsheets found. Switch to &ldquo;New Spreadsheet&rdquo; to create one.
                      </div>
                    ) : (
                      <select
                        value={selectedId}
                        onChange={(e) => setSelectedId(e.target.value)}
                        className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white outline-none focus:border-[#0F2942]"
                      >
                        {spreadsheets.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({formatDateShort(s.modifiedTime)})
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-700">
                        Target Worksheet Tab {loadingMeta ? '(Loading tabs...)' : ''}
                      </label>
                      {selectedMeta && selectedMeta.sheets.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-1.5">
                          {selectedMeta.sheets.map((tab) => (
                            <button
                              key={tab.sheetId}
                              type="button"
                              onClick={() => setTargetTabName(tab.title)}
                              className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                                targetTabName === tab.title
                                  ? 'bg-[#0F2942] text-white border-[#0F2942]'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {tab.title}
                            </button>
                          ))}
                        </div>
                      )}
                      <input
                        type="text"
                        value={targetTabName}
                        onChange={(e) => setTargetTabName(e.target.value)}
                        placeholder="Select a tab above or enter a new tab name"
                        className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={mode === 'existing' && (!selectedId || !targetTabName.trim())}
                    onClick={() => setConfirmOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] disabled:opacity-40 text-white rounded-md cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>Review & Sync</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title={
          mode === 'new'
            ? 'Create & Populate Google Sheet?'
            : 'Overwrite Worksheet Tab in Google Sheets?'
        }
        message={
          mode === 'new'
            ? `This will create a new Google Spreadsheet named "${newTitle.trim() || defaultSpreadsheetTitle}" with tab "${targetTabName.trim() || defaultTabName}" and write ${rowCount} ${datasetLabel} row(s).`
            : `This will clear existing data in tab "${targetTabName.trim()}" of "${selectedMeta?.title || 'selected spreadsheet'}" and write ${rowCount} ${datasetLabel} row(s).`
        }
        confirmLabel={mode === 'new' ? 'Create & Sync' : 'Confirm Sync'}
        danger={mode === 'existing'}
        loading={syncing}
        onConfirm={handleExecuteSync}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
