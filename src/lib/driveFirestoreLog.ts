import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export type DriveLogAction =
  | 'import_image'
  | 'upload_asset'
  | 'export_quotes'
  | 'create_folder'
  | 'rename_file'
  | 'delete_file'
  | 'create_spreadsheet'
  | 'export_sheets'
  | 'import_sheets'
  | 'update_sheet';

export interface DriveActivityEntry {
  id: string;
  ownerUid: string;
  action: DriveLogAction;
  fileName: string;
  driveFileId: string;
  mimeType?: string;
  details?: string;
  createdAt?: unknown;
}

export type SheetSyncTarget = 'quotes' | 'products' | 'customers' | 'general';

export interface SheetConnectionEntry {
  id: string;
  ownerUid: string;
  spreadsheetId: string;
  title: string;
  spreadsheetUrl?: string;
  defaultTab?: string;
  syncTarget: SheetSyncTarget;
  createdAt?: unknown;
  updatedAt?: unknown;
}

function generateSafeId(prefix = 'drv'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function safeConnectionDocId(spreadsheetId: string): string {
  const sanitized = spreadsheetId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return sanitized ? `sh_${sanitized}`.slice(0, 128) : generateSafeId('sh');
}

function timestampToMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof (ts as { seconds?: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export async function logDriveActivityToFirestore(params: {
  action: DriveLogAction;
  fileName: string;
  driveFileId: string;
  mimeType?: string;
  details?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const activityId = generateSafeId('drv');
  const path = `users/${user.uid}/driveActivity/${activityId}`;
  const docRef = doc(db, 'users', user.uid, 'driveActivity', activityId);

  const payload = {
    ownerUid: user.uid,
    action: params.action,
    fileName: (params.fileName || 'Untitled').slice(0, 260),
    driveFileId: (params.driveFileId || 'unknown').slice(0, 200),
    mimeType: (params.mimeType || 'application/octet-stream').slice(0, 160),
    details: (params.details || '').slice(0, 500),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteDriveActivityLog(activityId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `users/${user.uid}/driveActivity/${activityId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'driveActivity', activityId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeDriveActivityLogs(
  uid: string,
  onLogs: (items: DriveActivityEntry[]) => void,
  onErr?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/driveActivity`;
  const q = query(
    collection(db, 'users', uid, 'driveActivity'),
    where('ownerUid', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: DriveActivityEntry[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerUid: String(data.ownerUid || ''),
            action: data.action as DriveLogAction,
            fileName: String(data.fileName || ''),
            driveFileId: String(data.driveFileId || ''),
            mimeType: typeof data.mimeType === 'string' ? data.mimeType : undefined,
            details: typeof data.details === 'string' ? data.details : undefined,
            createdAt: data.createdAt,
          };
        })
        .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt))
        .slice(0, 20);
      onLogs(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onErr && wrapped instanceof Error) {
          onErr(wrapped);
        }
      }
    }
  );
}

export async function saveSheetConnectionToFirestore(params: {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl?: string;
  defaultTab?: string;
  syncTarget?: SheetSyncTarget;
  existingConnectionId?: string;
}): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const cleanId = params.spreadsheetId.trim().slice(0, 200);
  if (!cleanId) return null;

  const connectionId = params.existingConnectionId || safeConnectionDocId(cleanId);
  const path = `users/${user.uid}/sheetConnections/${connectionId}`;
  const docRef = doc(db, 'users', user.uid, 'sheetConnections', connectionId);
  const syncTarget: SheetSyncTarget = params.syncTarget || 'general';
  const normalizedTitle = (params.title || 'Untitled Spreadsheet').slice(0, 200);
  const normalizedUrl = (
    params.spreadsheetUrl ||
    `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cleanId)}/edit`
  ).slice(0, 500);
  const normalizedTab = (params.defaultTab || '').slice(0, 120);

  let alreadyExists = Boolean(params.existingConnectionId);
  if (!alreadyExists) {
    try {
      const snap = await getDoc(docRef);
      alreadyExists = snap.exists();
    } catch {
      alreadyExists = false;
    }
  }

  if (alreadyExists) {
    try {
      await updateDoc(docRef, {
        title: normalizedTitle,
        spreadsheetUrl: normalizedUrl,
        defaultTab: normalizedTab,
        syncTarget,
        updatedAt: serverTimestamp(),
      });
      return connectionId;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  try {
    await setDoc(docRef, {
      ownerUid: user.uid,
      spreadsheetId: cleanId,
      title: normalizedTitle,
      spreadsheetUrl: normalizedUrl,
      defaultTab: normalizedTab,
      syncTarget,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return connectionId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSheetConnection(connectionId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `users/${user.uid}/sheetConnections/${connectionId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'sheetConnections', connectionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeSheetConnections(
  uid: string,
  onItems: (items: SheetConnectionEntry[]) => void,
  onErr?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/sheetConnections`;
  const q = query(
    collection(db, 'users', uid, 'sheetConnections'),
    where('ownerUid', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SheetConnectionEntry[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerUid: String(data.ownerUid || ''),
            spreadsheetId: String(data.spreadsheetId || ''),
            title: String(data.title || ''),
            spreadsheetUrl:
              typeof data.spreadsheetUrl === 'string' ? data.spreadsheetUrl : undefined,
            defaultTab:
              typeof data.defaultTab === 'string' ? data.defaultTab : undefined,
            syncTarget: (data.syncTarget as SheetSyncTarget) || 'general',
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        })
        .sort((a, b) => timestampToMs(b.updatedAt) - timestampToMs(a.updatedAt))
        .slice(0, 20);
      onItems(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onErr && wrapped instanceof Error) {
          onErr(wrapped);
        }
      }
    }
  );
}
