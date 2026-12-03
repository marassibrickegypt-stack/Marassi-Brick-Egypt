import { getDriveAccessToken } from './firebase';

export const SPREADSHEET_MIME = 'application/vnd.google-apps.spreadsheet';

export class SheetsAuthRequiredError extends Error {
  constructor(message = 'Google Sheets authorization required. Please sign in with Google.') {
    super(message);
    this.name = 'SheetsAuthRequiredError';
  }
}

export interface SpreadsheetSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabMeta {
  sheetId: number;
  title: string;
  index: number;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheets: SheetTabMeta[];
}

function requireAccessToken(): string {
  const token = getDriveAccessToken();
  if (!token) {
    throw new SheetsAuthRequiredError();
  }
  return token;
}

async function parseSheetsError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data?.error?.message || `Google Sheets request failed (${res.status})`;
  } catch {
    return `Google Sheets request failed (${res.status})`;
  }
}

function quoteSheetName(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

export function columnIndexToLetter(index0: number): string {
  let col = index0 + 1;
  let label = '';
  while (col > 0) {
    const rem = (col - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    col = Math.floor((col - 1) / 26);
  }
  return label || 'A';
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  return trimmed;
}

export async function listGoogleSpreadsheets(
  queryText = '',
  pageSize = 25
): Promise<SpreadsheetSummary[]> {
  const token = requireAccessToken();
  const clauses = [`mimeType = '${SPREADSHEET_MIME}'`, 'trashed = false'];
  if (queryText.trim()) {
    const safeQuery = queryText.trim().replace(/'/g, "\\'");
    clauses.push(`name contains '${safeQuery}'`);
  }

  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('q', clauses.join(' and '));
  url.searchParams.set('pageSize', String(pageSize));
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set('fields', 'files(id,name,modifiedTime,webViewLink)');

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
  }
  if (!res.ok) {
    throw new Error(await parseSheetsError(res));
  }
  const data = await res.json();
  return Array.isArray(data.files) ? data.files : [];
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const token = requireAccessToken();
  const id = extractSpreadsheetId(spreadsheetId);
  if (!id) {
    throw new Error('Invalid Google Spreadsheet ID.');
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    id
  )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,index,gridProperties)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
  }
  if (!res.ok) {
    throw new Error(await parseSheetsError(res));
  }
  const data = await res.json();
  const sheets: SheetTabMeta[] = Array.isArray(data.sheets)
    ? data.sheets.map(
        (s: {
          properties?: {
            sheetId?: number;
            title?: string;
            index?: number;
            gridProperties?: { rowCount?: number; columnCount?: number };
          };
        }) => ({
          sheetId: Number(s.properties?.sheetId ?? 0),
          title: String(s.properties?.title || 'Sheet'),
          index: Number(s.properties?.index ?? 0),
          rowCount: Number(s.properties?.gridProperties?.rowCount ?? 1000),
          columnCount: Number(s.properties?.gridProperties?.columnCount ?? 26),
        })
      )
    : [];

  return {
    spreadsheetId: String(data.spreadsheetId || id),
    spreadsheetUrl: String(
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${id}/edit`
    ),
    title: String(data.properties?.title || 'Untitled Spreadsheet'),
    sheets,
  };
}

export async function readSheetRange(
  spreadsheetId: string,
  sheetTitle: string,
  cellRange = 'A1:Z500'
): Promise<string[][]> {
  const token = requireAccessToken();
  const id = extractSpreadsheetId(spreadsheetId);
  const fullRange = `${quoteSheetName(sheetTitle)}!${cellRange}`;

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    id
  )}/values/${encodeURIComponent(fullRange)}?valueRenderOption=FORMATTED_VALUE`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
  }
  if (!res.ok) {
    throw new Error(await parseSheetsError(res));
  }
  const data = await res.json();
  return Array.isArray(data.values)
    ? data.values.map((row: unknown[]) => row.map((cell) => String(cell ?? '')))
    : [];
}

export async function createSpreadsheet(
  title: string,
  sheetTitles: string[] = ['Quote Requests', 'Product Catalog', 'Customers']
): Promise<SpreadsheetMetadata> {
  const token = requireAccessToken();
  const uniqueTitles = Array.from(
    new Set(sheetTitles.map((t) => t.trim()).filter(Boolean))
  );
  const payload = {
    properties: {
      title: title.trim() || 'Marassi Brick Operations Sheet',
    },
    sheets: (uniqueTitles.length ? uniqueTitles : ['Data']).map((sheetTitle, index) => ({
      properties: {
        title: sheetTitle,
        index,
      },
    })),
  };

  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (res.status === 401) {
    throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
  }
  if (!res.ok) {
    throw new Error(await parseSheetsError(res));
  }
  const data = await res.json();
  return {
    spreadsheetId: String(data.spreadsheetId),
    spreadsheetUrl: String(data.spreadsheetUrl),
    title: String(data.properties?.title || title),
    sheets: Array.isArray(data.sheets)
      ? data.sheets.map(
          (s: {
            properties?: {
              sheetId?: number;
              title?: string;
              index?: number;
              gridProperties?: { rowCount?: number; columnCount?: number };
            };
          }) => ({
            sheetId: Number(s.properties?.sheetId ?? 0),
            title: String(s.properties?.title || 'Data'),
            index: Number(s.properties?.index ?? 0),
            rowCount: Number(s.properties?.gridProperties?.rowCount ?? 1000),
            columnCount: Number(s.properties?.gridProperties?.columnCount ?? 26),
          })
        )
      : [],
  };
}

export async function ensureSheetTabExists(
  spreadsheetId: string,
  tabTitle: string
): Promise<SheetTabMeta> {
  const meta = await getSpreadsheetMetadata(spreadsheetId);
  const existing = meta.sheets.find(
    (s) => s.title.toLowerCase() === tabTitle.trim().toLowerCase()
  );
  if (existing) return existing;

  const token = requireAccessToken();
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      meta.spreadsheetId
    )}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: {
                title: tabTitle.trim(),
              },
            },
          },
        ],
      }),
    }
  );
  if (res.status === 401) {
    throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
  }
  if (!res.ok) {
    throw new Error(await parseSheetsError(res));
  }
  const body = await res.json();
  const added = body?.replies?.[0]?.addSheet?.properties;
  return {
    sheetId: Number(added?.sheetId ?? 0),
    title: String(added?.title || tabTitle.trim()),
    index: Number(added?.index ?? meta.sheets.length),
    rowCount: Number(added?.gridProperties?.rowCount ?? 1000),
    columnCount: Number(added?.gridProperties?.columnCount ?? 26),
  };
}

export async function formatHeaderRow(
  spreadsheetId: string,
  sheetId: number,
  columnCount: number
): Promise<void> {
  const token = requireAccessToken();
  const id = extractSpreadsheetId(spreadsheetId);

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            updateSheetProperties: {
              properties: {
                sheetId,
                gridProperties: { frozenRowCount: 1 },
              },
              fields: 'gridProperties.frozenRowCount',
            },
          },
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: Math.max(1, columnCount),
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.059, green: 0.161, blue: 0.259 },
                  textFormat: {
                    foregroundColor: { red: 1, green: 1, blue: 1 },
                    bold: true,
                    fontSize: 10,
                  },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
        ],
      }),
    }
  );
  if (!res.ok) {
    // Non-fatal styling enhancement; swallow formatting errors cleanly
    return;
  }
}

export async function writeSheetValues(params: {
  spreadsheetId: string;
  sheetTitle: string;
  sheetId?: number;
  rows: (string | number | boolean | null | undefined)[][];
  clearFirst?: boolean;
  styleHeader?: boolean;
}): Promise<{ updatedRows: number }> {
  const token = requireAccessToken();
  const id = extractSpreadsheetId(params.spreadsheetId);
  const quoted = quoteSheetName(params.sheetTitle);

  if (params.clearFirst !== false) {
    const clearRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        id
      )}/values/${encodeURIComponent(`${quoted}!A:ZZ`)}:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (clearRes.status === 401) {
      throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
    }
    if (!clearRes.ok) {
      throw new Error(await parseSheetsError(clearRes));
    }
  }

  const normalizedRows = params.rows.map((row) =>
    row.map((cell) => (cell === null || cell === undefined ? '' : cell))
  );

  const range = `${quoted}!A1`;
  const putRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      id
    )}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values: normalizedRows,
      }),
    }
  );
  if (putRes.status === 401) {
    throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
  }
  if (!putRes.ok) {
    throw new Error(await parseSheetsError(putRes));
  }

  if (params.styleHeader !== false && typeof params.sheetId === 'number' && normalizedRows[0]) {
    await formatHeaderRow(id, params.sheetId, normalizedRows[0].length);
  }

  const body = await putRes.json();
  return {
    updatedRows: Number(body.updatedRows ?? normalizedRows.length),
  };
}

export async function appendSheetRows(params: {
  spreadsheetId: string;
  sheetTitle: string;
  rows: (string | number | boolean | null | undefined)[][];
}): Promise<{ updatedRows: number }> {
  const token = requireAccessToken();
  const id = extractSpreadsheetId(params.spreadsheetId);
  const range = `${quoteSheetName(params.sheetTitle)}!A1`;

  const normalizedRows = params.rows.map((row) =>
    row.map((cell) => (cell === null || cell === undefined ? '' : cell))
  );

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      id
    )}/values/${encodeURIComponent(
      range
    )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values: normalizedRows,
      }),
    }
  );
  if (res.status === 401) {
    throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
  }
  if (!res.ok) {
    throw new Error(await parseSheetsError(res));
  }
  const body = await res.json();
  return {
    updatedRows: Number(body?.updates?.updatedRows ?? normalizedRows.length),
  };
}

export async function updateSheetCell(params: {
  spreadsheetId: string;
  sheetTitle: string;
  rowIndex1Based: number;
  colIndex0Based: number;
  value: string;
}): Promise<void> {
  const token = requireAccessToken();
  const id = extractSpreadsheetId(params.spreadsheetId);
  const colLetter = columnIndexToLetter(params.colIndex0Based);
  const range = `${quoteSheetName(params.sheetTitle)}!${colLetter}${params.rowIndex1Based}`;

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      id
    )}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values: [[params.value]],
      }),
    }
  );
  if (res.status === 401) {
    throw new SheetsAuthRequiredError('Google session expired. Please reconnect with Google.');
  }
  if (!res.ok) {
    throw new Error(await parseSheetsError(res));
  }
}
