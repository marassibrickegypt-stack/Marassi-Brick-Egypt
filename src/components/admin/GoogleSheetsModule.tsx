import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  auth,
  getFriendlyAuthErrorMessage,
  googleSignInWithDrive,
  hasDriveAccessToken,
  subscribeDriveTokenState,
} from '../../lib/firebase';
import {
  appendSheetRows,
  columnIndexToLetter,
  createSpreadsheet,
  extractSpreadsheetId,
  getSpreadsheetMetadata,
  listGoogleSpreadsheets,
  readSheetRange,
  SheetsAuthRequiredError,
  updateSheetCell,
  writeSheetValues,
  type SpreadsheetMetadata,
  type SpreadsheetSummary,
} from '../../lib/googleSheets';
import {
  customersToSheetRows,
  parseCustomerImportRows,
  parseProductImportRows,
  productsToSheetRows,
  quotesToSheetRows,
  type ParsedSheetCustomerRow,
  type ParsedSheetProductRow,
} from '../../lib/marassiSheetSync';
import {
  deleteDriveActivityLog,
  deleteSheetConnection,
  logDriveActivityToFirestore,
  saveSheetConnectionToFirestore,
  subscribeDriveActivityLogs,
  subscribeSheetConnections,
  type DriveActivityEntry,
  type SheetConnectionEntry,
  type SheetSyncTarget,
} from '../../lib/driveFirestoreLog';
import type { DbCustomer, DbLeadQuote, DbProduct } from '../../types/marassi';
import {
  ConfirmModal,
  formatDateShort,
  GoogleSignInButton,
  type AuthFetchFn,
} from './AdminUi';

interface GoogleSheetsModuleProps {
  authFetch: AuthFetchFn;
  canManageCatalog: boolean;
  canEditCustomers: boolean;
  onDataUpdated: () => Promise<void>;
}

type PendingSheetAction =
  | { type: 'create_workbook'; title: string; syncTarget: SheetSyncTarget }
  | { type: 'sync_quotes'; rows: (string | number | boolean)[][]; count: number }
  | { type: 'sync_products'; rows: (string | number | boolean)[][]; count: number }
  | { type: 'sync_customers'; rows: (string | number | boolean)[][]; count: number }
  | { type: 'import_products'; items: ParsedSheetProductRow[] }
  | { type: 'import_customers'; items: ParsedSheetCustomerRow[] }
  | {
      type: 'update_cell';
      rowIndex1Based: number;
      colIndex0Based: number;
      oldValue: string;
      newValue: string;
    }
  | { type: 'append_row'; rowValues: string[] }
  | { type: 'delete_connection'; connection: SheetConnectionEntry }
  | { type: 'delete_log'; log: DriveActivityEntry };

export function GoogleSheetsModule({
  authFetch,
  canManageCatalog,
  canEditCustomers,
  onDataUpdated,
}: GoogleSheetsModuleProps) {
  const [hasToken, setHasToken] = useState<boolean>(hasDriveAccessToken());
  const [connecting, setConnecting] = useState(false);

  const [spreadsheets, setSpreadsheets] = useState<SpreadsheetSummary[]>([]);
  const [searchDrive, setSearchDrive] = useState('');
  const [loadingDriveList, setLoadingDriveList] = useState(false);
  const [manualUrlInput, setManualUrlInput] = useState('');
  const [newWorkbookTitle, setNewWorkbookTitle] = useState(
    `Marassi Brick Operations — ${new Date().toISOString().slice(0, 10)}`
  );

  const [activeMeta, setActiveMeta] = useState<SpreadsheetMetadata | null>(null);
  const [activeTab, setActiveTab] = useState('');
  const [sheetValues, setSheetValues] = useState<string[][]>([]);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [rowSearch, setRowSearch] = useState('');

  // Inline cell editing & row append drafts
  const [editingCell, setEditingCell] = useState<{
    rowIndex1Based: number;
    colIndex0Based: number;
    oldValue: string;
    draftValue: string;
  } | null>(null);
  const [showAppendForm, setShowAppendForm] = useState(false);
  const [appendDraft, setAppendDraft] = useState<string[]>([]);

  // Firestore saved connections & activity logs
  const [savedConnections, setSavedConnections] = useState<SheetConnectionEntry[]>([]);
  const [activityLogs, setActivityLogs] = useState<DriveActivityEntry[]>([]);
  const [firestoreError, setFirestoreError] = useState('');

  const [pendingAction, setPendingAction] = useState<PendingSheetAction | null>(null);
  const [executing, setExecuting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return subscribeDriveTokenState(setHasToken);
  }, []);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return;

    const unsubConn = subscribeSheetConnections(
      user.uid,
      (items) => {
        setSavedConnections(items);
        setFirestoreError('');
      },
      (err) => setFirestoreError(err.message)
    );
    const unsubLogs = subscribeDriveActivityLogs(
      user.uid,
      (items) => {
        setActivityLogs(items);
      },
      (err) => setFirestoreError(err.message)
    );
    return () => {
      unsubConn();
      unsubLogs();
    };
  }, [hasToken]);

  const loadDriveSpreadsheets = useCallback(async () => {
    if (!hasDriveAccessToken()) return;
    setLoadingDriveList(true);
    setErrorMsg('');
    try {
      const files = await listGoogleSpreadsheets(searchDrive, 25);
      setSpreadsheets(files);
    } catch (err) {
      if (err instanceof SheetsAuthRequiredError) {
        setHasToken(false);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load Google Spreadsheets.'
        );
      }
    } finally {
      setLoadingDriveList(false);
    }
  }, [searchDrive]);

  useEffect(() => {
    if (hasToken) {
      loadDriveSpreadsheets().catch(() => {});
    }
  }, [hasToken, loadDriveSpreadsheets]);

  const loadWorksheetValues = useCallback(
    async (spreadsheetId: string, tabTitle: string) => {
      if (!spreadsheetId || !tabTitle) return;
      setLoadingSheet(true);
      setErrorMsg('');
      setEditingCell(null);
      try {
        const values = await readSheetRange(spreadsheetId, tabTitle, 'A1:Z500');
        setSheetValues(values);
      } catch (err) {
        if (err instanceof SheetsAuthRequiredError) {
          setHasToken(false);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to read worksheet data.');
        }
      } finally {
        setLoadingSheet(false);
      }
    },
    []
  );

  const openSpreadsheet = useCallback(
    async (idOrUrl: string, preferredTab?: string, syncTarget: SheetSyncTarget = 'general') => {
      const id = extractSpreadsheetId(idOrUrl);
      if (!id) {
        setErrorMsg('Please enter a valid Google Sheets URL or Spreadsheet ID.');
        return;
      }
      setLoadingSheet(true);
      setErrorMsg('');
      setStatusMsg('');
      try {
        const meta = await getSpreadsheetMetadata(id);
        setActiveMeta(meta);
        const matchedTab =
          (preferredTab &&
            meta.sheets.find((s) => s.title.toLowerCase() === preferredTab.toLowerCase())
              ?.title) ||
          meta.sheets[0]?.title ||
          '';
        setActiveTab(matchedTab);

        if (matchedTab) {
          const values = await readSheetRange(meta.spreadsheetId, matchedTab, 'A1:Z500');
          setSheetValues(values);
        } else {
          setSheetValues([]);
        }

        await saveSheetConnectionToFirestore({
          spreadsheetId: meta.spreadsheetId,
          title: meta.title,
          spreadsheetUrl: meta.spreadsheetUrl,
          defaultTab: matchedTab,
          syncTarget,
        }).catch(() => {});
      } catch (err) {
        if (err instanceof SheetsAuthRequiredError) {
          setHasToken(false);
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to open Google Spreadsheet.'
          );
        }
      } finally {
        setLoadingSheet(false);
      }
    },
    []
  );

  const handleConnectGoogle = async () => {
    setErrorMsg('');
    setConnecting(true);
    try {
      const res = await googleSignInWithDrive();
      if (!res.accessToken) {
        setErrorMsg(
          'Google sign-in completed, but no Workspace access token was returned. Please grant Google Sheets permission.'
        );
      } else {
        setHasToken(true);
      }
    } catch (err) {
      setErrorMsg(getFriendlyAuthErrorMessage(err).message);
    } finally {
      setConnecting(false);
    }
  };

  const prepareSyncQuotes = async () => {
    if (!activeMeta || !activeTab) return;
    setErrorMsg('');
    const res = await authFetch('/api/admin/leads');
    if (!res.ok) {
      setErrorMsg('Failed to fetch Quote Requests from database.');
      return;
    }
    const quotes: DbLeadQuote[] = await res.json();
    setPendingAction({
      type: 'sync_quotes',
      rows: quotesToSheetRows(quotes),
      count: quotes.length,
    });
  };

  const prepareSyncProducts = async () => {
    if (!activeMeta || !activeTab) return;
    setErrorMsg('');
    const res = await authFetch('/api/admin/products');
    if (!res.ok) {
      setErrorMsg('Failed to fetch Product Catalog from database.');
      return;
    }
    const products: DbProduct[] = await res.json();
    setPendingAction({
      type: 'sync_products',
      rows: productsToSheetRows(products),
      count: products.length,
    });
  };

  const prepareSyncCustomers = async () => {
    if (!activeMeta || !activeTab) return;
    setErrorMsg('');
    const res = await authFetch('/api/admin/customers');
    if (!res.ok) {
      setErrorMsg('Failed to fetch Customers from database.');
      return;
    }
    const customers: DbCustomer[] = await res.json();
    setPendingAction({
      type: 'sync_customers',
      rows: customersToSheetRows(customers),
      count: customers.length,
    });
  };

  const prepareImportProducts = async () => {
    if (!canManageCatalog || sheetValues.length < 2) {
      setErrorMsg('Active sheet needs a header row and at least one product data row.');
      return;
    }
    const res = await authFetch('/api/admin/products');
    const existing: DbProduct[] = res.ok ? await res.json() : [];
    const items = parseProductImportRows(sheetValues, existing);
    if (items.length === 0) {
      setErrorMsg(
        'No valid product rows detected. Include at least a "Name (EN)" or "Slug" header column.'
      );
      return;
    }
    setPendingAction({ type: 'import_products', items });
  };

  const prepareImportCustomers = () => {
    if (!canEditCustomers || sheetValues.length < 2) {
      setErrorMsg('Active sheet needs a header row and at least one customer row.');
      return;
    }
    const items = parseCustomerImportRows(sheetValues);
    if (items.length === 0) {
      setErrorMsg(
        'No valid customer rows detected. Include at least a "Name" header column.'
      );
      return;
    }
    setPendingAction({ type: 'import_customers', items });
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    setExecuting(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      if (pendingAction.type === 'create_workbook') {
        const meta = await createSpreadsheet(pendingAction.title, [
          'Quote Requests',
          'Product Catalog',
          'Customers',
        ]);
        setActiveMeta(meta);
        const firstTab = meta.sheets[0]?.title || 'Quote Requests';
        setActiveTab(firstTab);
        setSheetValues([]);
        await saveSheetConnectionToFirestore({
          spreadsheetId: meta.spreadsheetId,
          title: meta.title,
          spreadsheetUrl: meta.spreadsheetUrl,
          defaultTab: firstTab,
          syncTarget: pendingAction.syncTarget,
        }).catch(() => {});
        await logDriveActivityToFirestore({
          action: 'create_spreadsheet',
          fileName: meta.title,
          driveFileId: meta.spreadsheetId,
          mimeType: 'application/vnd.google-apps.spreadsheet',
          details: `Created new Google Spreadsheet with tabs: ${meta.sheets
            .map((s) => s.title)
            .join(', ')}`,
        }).catch(() => {});
        setStatusMsg(`Created spreadsheet "${meta.title}" and linked it below.`);
        loadDriveSpreadsheets().catch(() => {});
      } else if (
        pendingAction.type === 'sync_quotes' ||
        pendingAction.type === 'sync_products' ||
        pendingAction.type === 'sync_customers'
      ) {
        if (!activeMeta || !activeTab) return;
        const tabMeta = activeMeta.sheets.find((s) => s.title === activeTab);
        await writeSheetValues({
          spreadsheetId: activeMeta.spreadsheetId,
          sheetTitle: activeTab,
          sheetId: tabMeta?.sheetId,
          rows: pendingAction.rows,
          clearFirst: true,
          styleHeader: true,
        });
        const label =
          pendingAction.type === 'sync_quotes'
            ? 'quote request(s)'
            : pendingAction.type === 'sync_products'
              ? 'product(s)'
              : 'customer(s)';
        const syncTarget: SheetSyncTarget =
          pendingAction.type === 'sync_quotes'
            ? 'quotes'
            : pendingAction.type === 'sync_products'
              ? 'products'
              : 'customers';

        await saveSheetConnectionToFirestore({
          spreadsheetId: activeMeta.spreadsheetId,
          title: activeMeta.title,
          spreadsheetUrl: activeMeta.spreadsheetUrl,
          defaultTab: activeTab,
          syncTarget,
        }).catch(() => {});

        await logDriveActivityToFirestore({
          action: 'export_sheets',
          fileName: `${activeMeta.title} (${activeTab})`,
          driveFileId: activeMeta.spreadsheetId,
          mimeType: 'application/vnd.google-apps.spreadsheet',
          details: `Synced ${pendingAction.count} ${label} to tab "${activeTab}"`,
        }).catch(() => {});

        setStatusMsg(
          `Synced ${pendingAction.count} ${label} to "${activeMeta.title}" → "${activeTab}".`
        );
        await loadWorksheetValues(activeMeta.spreadsheetId, activeTab);
      } else if (pendingAction.type === 'update_cell') {
        if (!activeMeta || !activeTab) return;
        await updateSheetCell({
          spreadsheetId: activeMeta.spreadsheetId,
          sheetTitle: activeTab,
          rowIndex1Based: pendingAction.rowIndex1Based,
          colIndex0Based: pendingAction.colIndex0Based,
          value: pendingAction.newValue,
        });
        const cellRef = `${columnIndexToLetter(pendingAction.colIndex0Based)}${
          pendingAction.rowIndex1Based
        }`;
        await logDriveActivityToFirestore({
          action: 'update_sheet',
          fileName: `${activeMeta.title} (${activeTab})`,
          driveFileId: activeMeta.spreadsheetId,
          mimeType: 'application/vnd.google-apps.spreadsheet',
          details: `Updated cell ${cellRef} in "${activeTab}"`,
        }).catch(() => {});
        setEditingCell(null);
        setStatusMsg(`Updated cell ${cellRef} in "${activeTab}".`);
        await loadWorksheetValues(activeMeta.spreadsheetId, activeTab);
      } else if (pendingAction.type === 'append_row') {
        if (!activeMeta || !activeTab) return;
        await appendSheetRows({
          spreadsheetId: activeMeta.spreadsheetId,
          sheetTitle: activeTab,
          rows: [pendingAction.rowValues],
        });
        await logDriveActivityToFirestore({
          action: 'update_sheet',
          fileName: `${activeMeta.title} (${activeTab})`,
          driveFileId: activeMeta.spreadsheetId,
          mimeType: 'application/vnd.google-apps.spreadsheet',
          details: `Appended 1 row to "${activeTab}"`,
        }).catch(() => {});
        setShowAppendForm(false);
        setAppendDraft([]);
        setStatusMsg(`Appended new row to "${activeTab}".`);
        await loadWorksheetValues(activeMeta.spreadsheetId, activeTab);
      } else if (pendingAction.type === 'import_products') {
        let updated = 0;
        let created = 0;
        for (const item of pendingAction.items) {
          const url = item.existingProductId
            ? `/api/admin/products/${item.existingProductId}`
            : '/api/admin/products';
          const method = item.existingProductId ? 'PUT' : 'POST';
          const payload = {
            slug: item.slug,
            name: item.name,
            nameAr: item.nameAr,
            category: item.category,
            dimensionsMm: item.dimensionsMm,
            compressiveStrengthMpa: item.compressiveStrengthMpa,
            weightKg: item.weightKg,
            piecesPerSqm: item.piecesPerSqm,
            pricePerUnit: item.pricePerUnit,
            pricePerThousand: item.pricePerThousand,
            unitType: item.unitType,
            stockStatus: item.stockStatus,
            isPublished: item.isPublished,
            ...(item.existingProductId
              ? {}
              : {
                  cadSvgConfig: 'solid-250-120-60',
                  imageUrl: '/images/solid-cement-bricks.jpg',
                  description: '',
                  descriptionAr: '',
                  applications: '',
                  applicationsAr: '',
                  technicalSpecs: '',
                  seoTitle: '',
                  seoDescription: '',
                  sortOrder: 10,
                  isFeatured: false,
                }),
          };
          const res = await authFetch(url, {
            method,
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            if (item.existingProductId) updated += 1;
            else created += 1;
          }
        }
        if (activeMeta) {
          await logDriveActivityToFirestore({
            action: 'import_sheets',
            fileName: `${activeMeta.title} (${activeTab})`,
            driveFileId: activeMeta.spreadsheetId,
            mimeType: 'application/vnd.google-apps.spreadsheet',
            details: `Imported ${updated} updated and ${created} new product(s) from Google Sheets`,
          }).catch(() => {});
        }
        await onDataUpdated();
        setStatusMsg(
          `Imported from Google Sheets: ${updated} product(s) updated, ${created} product(s) created.`
        );
      } else if (pendingAction.type === 'import_customers') {
        let created = 0;
        for (const cust of pendingAction.items) {
          const res = await authFetch('/api/admin/customers', {
            method: 'POST',
            body: JSON.stringify(cust),
          });
          if (res.ok) created += 1;
        }
        if (activeMeta) {
          await logDriveActivityToFirestore({
            action: 'import_sheets',
            fileName: `${activeMeta.title} (${activeTab})`,
            driveFileId: activeMeta.spreadsheetId,
            mimeType: 'application/vnd.google-apps.spreadsheet',
            details: `Imported ${created} customer profile(s) from Google Sheets`,
          }).catch(() => {});
        }
        setStatusMsg(`Imported ${created} customer record(s) into CRM database.`);
      } else if (pendingAction.type === 'delete_connection') {
        await deleteSheetConnection(pendingAction.connection.id);
        setStatusMsg(
          `Removed "${pendingAction.connection.title}" from saved connections.`
        );
      } else if (pendingAction.type === 'delete_log') {
        await deleteDriveActivityLog(pendingAction.log.id);
      }

      setPendingAction(null);
    } catch (err) {
      if (err instanceof SheetsAuthRequiredError) {
        setHasToken(false);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Google Sheets operation failed.');
      setPendingAction(null);
    } finally {
      setExecuting(false);
    }
  };

  const confirmModalCopy = (() => {
    if (!pendingAction) return { title: '', message: '', label: 'Confirm', danger: false };
    switch (pendingAction.type) {
      case 'create_workbook':
        return {
          title: 'Create New Google Spreadsheet?',
          message: `This will create a new Google Sheets workbook named "${pendingAction.title}" with tabs: Quote Requests, Product Catalog, and Customers.`,
          label: 'Create Spreadsheet',
          danger: false,
        };
      case 'sync_quotes':
        return {
          title: 'Sync Quote Requests to Google Sheets?',
          message: `This will replace the current contents of tab "${activeTab}" in "${activeMeta?.title}" with ${pendingAction.count} quote request(s) from Marassi Admin OS.`,
          label: 'Overwrite & Sync Quotes',
          danger: true,
        };
      case 'sync_products':
        return {
          title: 'Sync Product Catalog to Google Sheets?',
          message: `This will replace the current contents of tab "${activeTab}" in "${activeMeta?.title}" with ${pendingAction.count} product(s) from Marassi Admin OS.`,
          label: 'Overwrite & Sync Catalog',
          danger: true,
        };
      case 'sync_customers':
        return {
          title: 'Sync Customers CRM to Google Sheets?',
          message: `This will replace the current contents of tab "${activeTab}" in "${activeMeta?.title}" with ${pendingAction.count} customer record(s).`,
          label: 'Overwrite & Sync Customers',
          danger: true,
        };
      case 'import_products': {
        const updateCount = pendingAction.items.filter((i) => i.existingProductId).length;
        const createCount = pendingAction.items.length - updateCount;
        return {
          title: 'Import Products from Google Sheet?',
          message: `Ready to import ${pendingAction.items.length} row(s) from "${activeTab}": ${updateCount} existing product(s) will be updated and ${createCount} new product(s) will be created in the live catalog.`,
          label: 'Confirm Product Import',
          danger: true,
        };
      }
      case 'import_customers':
        return {
          title: 'Import Customers from Google Sheet?',
          message: `This will create ${pendingAction.items.length} customer record(s) from "${activeTab}" into the Marassi CRM database.`,
          label: 'Import Customers',
          danger: false,
        };
      case 'update_cell': {
        const ref = `${columnIndexToLetter(pendingAction.colIndex0Based)}${
          pendingAction.rowIndex1Based
        }`;
        return {
          title: `Update Cell ${ref} in Google Sheets?`,
          message: `Change cell ${ref} in "${activeTab}" from "${pendingAction.oldValue}" to "${pendingAction.newValue}"?`,
          label: 'Save Cell Change',
          danger: true,
        };
      }
      case 'append_row':
        return {
          title: 'Append Row to Google Sheet?',
          message: `Append 1 new row with ${pendingAction.rowValues.length} column(s) to the bottom of "${activeTab}" in "${activeMeta?.title}"?`,
          label: 'Append Row',
          danger: false,
        };
      case 'delete_connection':
        return {
          title: 'Remove Saved Spreadsheet Link?',
          message: `Remove "${pendingAction.connection.title}" from your quick-access list? (The spreadsheet in Google Drive will not be deleted.)`,
          label: 'Remove Link',
          danger: true,
        };
      case 'delete_log':
        return {
          title: 'Delete Sync Log Entry?',
          message: `Delete audit record "${pendingAction.log.fileName}" from Firestore history?`,
          label: 'Delete Entry',
          danger: true,
        };
    }
  })();

  const headerRow = sheetValues[0] || [];
  const dataRows = sheetValues.slice(1);
  const filteredDataRows = dataRows
    .map((row, idx) => ({ row, sheetRowNumber: idx + 2 }))
    .filter(({ row }) => {
      const q = rowSearch.trim().toLowerCase();
      return !q || row.some((cell) => String(cell).toLowerCase().includes(q));
    });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Google Sheets Sync</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Connect live Google Spreadsheets to sync quote pipelines, product pricing, and customer records in real time.
          </p>
        </div>

        {hasToken && (
          <button
            type="button"
            onClick={() => loadDriveSpreadsheets()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Spreadsheets</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
          {errorMsg}
        </div>
      )}
      {firestoreError && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-xs text-amber-800 rounded-md">
          Firestore log notice: {firestoreError}
        </div>
      )}
      {statusMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-md flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {!hasToken ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-4 shadow-2xs max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
            <FileSpreadsheet className="w-6 h-6 text-emerald-700" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">
              Connect Google Sheets
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Sign in with your Google Workspace account to read, edit, create, and synchronize Marassi Brick spreadsheets directly with Google Sheets.
            </p>
          </div>
          <div className="flex justify-center pt-1">
            <GoogleSignInButton
              onClick={handleConnectGoogle}
              disabled={connecting}
              label={connecting ? 'Connecting...' : 'Sign in with Google'}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Workbook Discovery, Create & Saved Connections */}
          <div className="xl:col-span-4 space-y-5">
            {/* Create New Marassi Workbook */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#C59B27]" />
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  New Operations Workbook
                </h2>
              </div>
              <input
                type="text"
                value={newWorkbookTitle}
                onChange={(e) => setNewWorkbookTitle(e.target.value)}
                placeholder="Spreadsheet title..."
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
              />
              <button
                type="button"
                disabled={!newWorkbookTitle.trim()}
                onClick={() =>
                  setPendingAction({
                    type: 'create_workbook',
                    title: newWorkbookTitle.trim(),
                    syncTarget: 'general',
                  })
                }
                className="w-full py-2 px-3 bg-[#0F2942] hover:bg-[#163A5C] disabled:opacity-40 text-white text-xs font-medium rounded-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#C59B27]" />
                <span>Create Marassi Google Sheet</span>
              </button>
            </div>

            {/* Open by URL / ID */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#0F2942]" />
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Open by Sheet URL or ID
                </h2>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualUrlInput}
                  onChange={(e) => setManualUrlInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 min-w-0 border border-slate-300 rounded-md px-3 py-1.5 text-xs outline-none focus:border-[#0F2942]"
                />
                <button
                  type="button"
                  onClick={() => openSpreadsheet(manualUrlInput)}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-md cursor-pointer shrink-0"
                >
                  Open
                </button>
              </div>
            </div>

            {/* Saved Connections */}
            {savedConnections.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 shadow-2xs">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Saved Quick-Access Sheets
                </h2>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {savedConnections.map((conn) => {
                    const isActive = activeMeta?.spreadsheetId === conn.spreadsheetId;
                    return (
                      <div
                        key={conn.id}
                        className={`p-2.5 rounded-md border flex items-center justify-between gap-2 ${
                          isActive
                            ? 'bg-[#0F2942]/5 border-[#0F2942]'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            openSpreadsheet(
                              conn.spreadsheetId,
                              conn.defaultTab,
                              conn.syncTarget
                            )
                          }
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {conn.title}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            Tab: {conn.defaultTab || 'Default'} · Target: {conn.syncTarget}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingAction({
                              type: 'delete_connection',
                              connection: conn,
                            })
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                          aria-label="Remove saved spreadsheet"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Browse Spreadsheets from Google Drive */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Your Google Spreadsheets
                </h2>
                <span className="text-[11px] text-slate-400">{spreadsheets.length}</span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchDrive}
                  onChange={(e) => setSearchDrive(e.target.value)}
                  placeholder="Filter spreadsheets..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
                />
              </div>

              {loadingDriveList ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Loading spreadsheets from Google Drive...
                </div>
              ) : spreadsheets.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No Google Spreadsheets found. Create one above.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {spreadsheets.map((sheet) => {
                    const isActive = activeMeta?.spreadsheetId === sheet.id;
                    return (
                      <button
                        key={sheet.id}
                        type="button"
                        onClick={() => openSpreadsheet(sheet.id)}
                        className={`w-full text-left p-2.5 rounded-md border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#0F2942] text-white border-[#0F2942]'
                            : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-[#C59B27]' : 'text-emerald-600'
                            }`}
                          />
                          <span className="text-xs font-medium truncate">{sheet.name}</span>
                        </div>
                        <div
                          className={`text-[10px] mt-0.5 pl-5 ${
                            isActive ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          Modified: {formatDateShort(sheet.modifiedTime)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Active Spreadsheet Inspector & Bi-Directional Sync */}
          <div className="xl:col-span-8 space-y-5">
            {!activeMeta ? (
              <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-2 shadow-2xs">
                <Table2 className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-slate-700">
                  Select or Create a Google Spreadsheet
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Choose any spreadsheet on the left to inspect its worksheet tabs, push live Quote Requests, Product Catalog, or Customers, or import price/catalog updates.
                </p>
              </div>
            ) : (
              <>
                {/* Active Workbook Bar + Bi-Directional Sync Actions */}
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#C59B27] uppercase tracking-wider">
                        Connected Google Spreadsheet
                      </div>
                      <h2 className="text-base font-bold text-slate-900 truncate">
                        {activeMeta.title}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => loadWorksheetValues(activeMeta.spreadsheetId, activeTab)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-700 rounded-md cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Reload Tab</span>
                      </button>
                      <a
                        href={activeMeta.spreadsheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md"
                      >
                        <span>Open in Sheets</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#C59B27]" />
                      </a>
                    </div>
                  </div>

                  {/* Worksheet Tabs Selector (from Spreadsheet Metadata) */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Worksheet Tabs ({activeMeta.sheets.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeMeta.sheets.map((tab) => (
                        <button
                          key={tab.sheetId}
                          type="button"
                          onClick={() => {
                            setActiveTab(tab.title);
                            loadWorksheetValues(activeMeta.spreadsheetId, tab.title).catch(
                              () => {}
                            );
                          }}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                            activeTab === tab.title
                              ? 'bg-[#0F2942] text-white border-[#0F2942]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {tab.title}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Push / Pull Sync Controls */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        <ArrowUpFromLine className="w-3.5 h-3.5 text-[#0F2942]" />
                        <span>Push Live Data → &ldquo;{activeTab}&rdquo;</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={prepareSyncQuotes}
                          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 rounded cursor-pointer"
                        >
                          Sync Quote Requests
                        </button>
                        <button
                          type="button"
                          onClick={prepareSyncProducts}
                          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 rounded cursor-pointer"
                        >
                          Sync Product Catalog
                        </button>
                        <button
                          type="button"
                          onClick={prepareSyncCustomers}
                          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] text-slate-800 rounded cursor-pointer"
                        >
                          Sync Customers
                        </button>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Import from &ldquo;{activeTab}&rdquo; → App DB</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {canManageCatalog && (
                          <button
                            type="button"
                            disabled={sheetValues.length < 2}
                            onClick={prepareImportProducts}
                            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-emerald-700 disabled:opacity-40 text-slate-800 rounded cursor-pointer"
                          >
                            Import / Update Products
                          </button>
                        )}
                        {canEditCustomers && (
                          <button
                            type="button"
                            disabled={sheetValues.length < 2}
                            onClick={prepareImportCustomers}
                            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-emerald-700 disabled:opacity-40 text-slate-800 rounded cursor-pointer"
                          >
                            Import Customers
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sheet Data Grid & Inline Row/Cell Editor */}
                <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        {activeTab || 'Worksheet'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        ({filteredDataRows.length} data row{filteredDataRows.length === 1 ? '' : 's'})
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={rowSearch}
                          onChange={(e) => setRowSearch(e.target.value)}
                          placeholder="Search rows..."
                          className="pl-8 pr-3 py-1 text-xs bg-white border border-slate-300 rounded outline-none focus:border-[#0F2942]"
                        />
                      </div>

                      {headerRow.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAppendDraft(headerRow.map(() => ''));
                            setShowAppendForm((s) => !s);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#C59B27]" />
                          <span>Add Row</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Append Row Drawer */}
                  {showAppendForm && headerRow.length > 0 && (
                    <div className="p-4 bg-amber-50/60 border-b border-amber-200 space-y-3">
                      <div className="text-xs font-semibold text-slate-800">
                        New Row for &ldquo;{activeTab}&rdquo;
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {headerRow.map((colName, idx) => (
                          <div key={idx} className="space-y-1">
                            <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                              {colName || `Col ${columnIndexToLetter(idx)}`}
                            </label>
                            <input
                              type="text"
                              value={appendDraft[idx] || ''}
                              onChange={(e) => {
                                const next = [...appendDraft];
                                next[idx] = e.target.value;
                                setAppendDraft(next);
                              }}
                              className="w-full border border-slate-300 bg-white rounded px-2.5 py-1.5 text-xs outline-none focus:border-[#0F2942]"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAppendForm(false)}
                          className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingAction({
                              type: 'append_row',
                              rowValues: appendDraft,
                            })
                          }
                          className="px-3 py-1.5 text-xs font-medium bg-[#0F2942] text-white rounded cursor-pointer"
                        >
                          Review & Append Row
                        </button>
                      </div>
                    </div>
                  )}

                  {loadingSheet ? (
                    <div className="p-10 text-center text-xs text-slate-500">
                      Loading worksheet cells...
                    </div>
                  ) : sheetValues.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-500">
                      This worksheet tab is currently empty. Use the Push actions above to populate it with live Quote Requests, Products, or Customers.
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[440px]">
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 bg-slate-100 z-10">
                          <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                            <th className="py-2.5 px-3 w-10 text-center text-slate-400">#</th>
                            {headerRow.map((cell, cIdx) => (
                              <th
                                key={cIdx}
                                className="py-2.5 px-3 whitespace-nowrap border-l border-slate-200"
                              >
                                {cell || columnIndexToLetter(cIdx)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {filteredDataRows.map(({ row, sheetRowNumber }) => (
                            <tr key={sheetRowNumber} className="hover:bg-slate-50/70">
                              <td className="py-2 px-3 text-center text-[11px] text-slate-400 tabular-nums">
                                {sheetRowNumber}
                              </td>
                              {headerRow.map((_, cIdx) => {
                                const cellVal = row[cIdx] ?? '';
                                const isEditing =
                                  editingCell?.rowIndex1Based === sheetRowNumber &&
                                  editingCell?.colIndex0Based === cIdx;
                                return (
                                  <td
                                    key={cIdx}
                                    className="py-1.5 px-3 border-l border-slate-100 max-w-[220px]"
                                  >
                                    {isEditing ? (
                                      <div className="flex items-center gap-1">
                                        <input
                                          type="text"
                                          autoFocus
                                          value={editingCell.draftValue}
                                          onChange={(e) =>
                                            setEditingCell({
                                              ...editingCell,
                                              draftValue: e.target.value,
                                            })
                                          }
                                          className="w-full min-w-[110px] border border-[#0F2942] rounded px-2 py-0.5 text-xs outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPendingAction({
                                              type: 'update_cell',
                                              rowIndex1Based: sheetRowNumber,
                                              colIndex0Based: cIdx,
                                              oldValue: editingCell.oldValue,
                                              newValue: editingCell.draftValue,
                                            })
                                          }
                                          className="px-2 py-0.5 text-[11px] bg-[#0F2942] text-white rounded cursor-pointer"
                                        >
                                          Save
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingCell(null)}
                                          className="px-1.5 py-0.5 text-[11px] bg-slate-200 text-slate-700 rounded cursor-pointer"
                                        >
                                          ×
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        title="Click to edit cell"
                                        onClick={() =>
                                          setEditingCell({
                                            rowIndex1Based: sheetRowNumber,
                                            colIndex0Based: cIdx,
                                            oldValue: cellVal,
                                            draftValue: cellVal,
                                          })
                                        }
                                        className="group w-full text-left flex items-center justify-between gap-1.5 truncate cursor-pointer hover:text-[#0F2942]"
                                      >
                                        <span className="truncate">
                                          {cellVal || (
                                            <span className="text-slate-300">—</span>
                                          )}
                                        </span>
                                        <Pencil className="w-2.5 h-2.5 text-slate-300 opacity-0 group-hover:opacity-100 shrink-0" />
                                      </button>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Activity Log (Firestore) */}
            {activityLogs.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 shadow-2xs">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Workspace Sync Activity Log
                </h3>
                <div className="divide-y divide-slate-100">
                  {activityLogs.slice(0, 8).map((log) => (
                    <div
                      key={log.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 truncate">
                          {log.fileName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {log.action} · {log.details || log.driveFileId}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: 'delete_log', log })}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label="Delete log entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingAction)}
        title={confirmModalCopy.title}
        message={confirmModalCopy.message}
        confirmLabel={confirmModalCopy.label}
        danger={confirmModalCopy.danger}
        loading={executing}
        onConfirm={executePendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
