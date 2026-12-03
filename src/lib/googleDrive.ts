import { getDriveAccessToken } from './firebase';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  thumbnailLink?: string;
  iconLink?: string;
  parents?: string[];
}

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

export class DriveAuthRequiredError extends Error {
  constructor(message = 'Google Drive authorization required.') {
    super(message);
    this.name = 'DriveAuthRequiredError';
  }
}

function requireAccessToken(): string {
  const token = getDriveAccessToken();
  if (!token) {
    throw new DriveAuthRequiredError();
  }
  return token;
}

async function parseDriveError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data?.error?.message || `Google Drive request failed (${res.status})`;
  } catch {
    return `Google Drive request failed (${res.status})`;
  }
}

export async function listDriveFiles(params: {
  query?: string;
  parentId?: string;
  category?: 'all' | 'images' | 'documents' | 'folders';
  pageToken?: string;
  pageSize?: number;
}): Promise<{ files: DriveFileItem[]; nextPageToken?: string }> {
  const token = requireAccessToken();
  const clauses: string[] = ['trashed = false'];

  if (params.parentId) {
    const safeParent = params.parentId.replace(/'/g, "\\'");
    clauses.push(`'${safeParent}' in parents`);
  }

  if (params.query && params.query.trim()) {
    const safeQuery = params.query.trim().replace(/'/g, "\\'");
    clauses.push(`name contains '${safeQuery}'`);
  }

  if (params.category === 'images') {
    clauses.push(`mimeType contains 'image/'`);
  } else if (params.category === 'documents') {
    clauses.push(
      `(mimeType = 'application/pdf' or mimeType contains 'spreadsheet' or mimeType contains 'document' or mimeType = 'text/csv')`
    );
  } else if (params.category === 'folders') {
    clauses.push(`mimeType = '${DRIVE_FOLDER_MIME}'`);
  }

  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('q', clauses.join(' and '));
  url.searchParams.set('pageSize', String(params.pageSize ?? 24));
  url.searchParams.set('orderBy', 'folder,modifiedTime desc');
  url.searchParams.set(
    'fields',
    'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,iconLink,parents)'
  );
  if (params.pageToken) {
    url.searchParams.set('pageToken', params.pageToken);
  }

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new DriveAuthRequiredError('Google Drive session expired. Please reconnect.');
  }
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function downloadDriveFileAsDataUrl(
  fileId: string,
  fallbackMimeType = 'image/jpeg'
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number }> {
  const token = requireAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401) {
    throw new DriveAuthRequiredError('Google Drive session expired. Please reconnect.');
  }
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }

  const blob = await res.blob();
  if (blob.size > 4.5 * 1024 * 1024) {
    throw new Error('File exceeds the 4.5 MB import size limit for the Media Library.');
  }

  const mimeType = blob.type || fallbackMimeType;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to encode file data.'));
    };
    reader.onerror = () => reject(new Error('Failed to encode file data.'));
    reader.readAsDataURL(blob);
  });

  return { dataUrl, mimeType, sizeBytes: blob.size };
}

export async function uploadBlobToDrive(params: {
  name: string;
  mimeType: string;
  blob: Blob;
  parentId?: string;
}): Promise<DriveFileItem> {
  const token = requireAccessToken();

  const metadata: Record<string, unknown> = {
    name: params.name,
    mimeType: params.mimeType,
  };
  if (params.parentId && params.parentId !== 'root') {
    metadata.parents = [params.parentId];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', params.blob, params.name);

  const url =
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,iconLink,parents';

  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (res.status === 401) {
    throw new DriveAuthRequiredError('Google Drive session expired. Please reconnect.');
  }
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function createDriveFolder(params: {
  name: string;
  parentId?: string;
}): Promise<DriveFileItem> {
  const token = requireAccessToken();
  const body: Record<string, unknown> = {
    name: params.name.trim(),
    mimeType: DRIVE_FOLDER_MIME,
  };
  if (params.parentId && params.parentId !== 'root') {
    body.parents = [params.parentId];
  }

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,size,modifiedTime,webViewLink,iconLink,parents',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );
  if (res.status === 401) {
    throw new DriveAuthRequiredError('Google Drive session expired. Please reconnect.');
  }
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function renameDriveFile(
  fileId: string,
  newName: string
): Promise<DriveFileItem> {
  const token = requireAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,iconLink,parents`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: newName.trim() }),
    }
  );
  if (res.status === 401) {
    throw new DriveAuthRequiredError('Google Drive session expired. Please reconnect.');
  }
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
  return res.json();
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const token = requireAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401) {
    throw new DriveAuthRequiredError('Google Drive session expired. Please reconnect.');
  }
  if (!res.ok) {
    throw new Error(await parseDriveError(res));
  }
}
