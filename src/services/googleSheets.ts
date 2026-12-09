import type { SafetyTrainingEntry } from '../types/safety';
import {
  computeExpiryIso,
  formatThaiDateOnly,
  formatThaiDateTime,
  getExpirationStatus,
  type ExpirationStatus,
} from '../utils/formatters';

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: SheetTabInfo[];
}

export const SHEET_HEADERS = [
  'ID',
  'หัวข้อการอบรม',
  'บริษัท',
  'เลขที่',
  'ร้าน',
  'ประเภทงาน',
  'ผู้เข้าอบรม',
  'หมายเหตุ',
  'เวลาบันทึก (ISO)',
  'วันหมดอายุ (ISO)',
  'เวลาบันทึก (แสดงผล)',
  'วันหมดอายุ (6 เดือน)',
  'สถานะอายุ',
  'เบอร์โทรศัพท์',
];

const STATUS_LABELS: Record<ExpirationStatus, string> = {
  active: 'ใช้งานได้',
  expiring_soon: 'ใกล้หมดอายุ',
  expired: 'หมดอายุแล้ว',
};

export class GoogleApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function googleFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `เกิดข้อผิดพลาดจาก Google API (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        message = errJson.error.message;
      }
    } catch {
      // Ignore JSON parse errors
    }
    throw new GoogleApiError(message, res.status);
  }

  return res.json() as Promise<T>;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) return trimmed;
  return null;
}

export function buildSpreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`;
}

export async function listUserSpreadsheets(
  accessToken: string
): Promise<DriveSpreadsheetFile[]> {
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&pageSize=30&fields=${fields}`;

  const data = await googleFetch<{ files?: DriveSpreadsheetFile[] }>(
    url,
    accessToken
  );
  return data.files || [];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title)`;

  const data = await googleFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(url, accessToken);

  const sheets: SheetTabInfo[] = (data.sheets || [])
    .map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || '',
    }))
    .filter((s) => s.title.length > 0);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'สเปรดชีตไม่มีชื่อ',
    sheets,
  };
}

export async function createSafetySpreadsheet(
  accessToken: string,
  title: string = 'บันทึกอบรมความปลอดภัย'
): Promise<SpreadsheetMetadata> {
  const sheetTitle = 'รายการอบรม';
  const created = await googleFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [{ properties: { title: sheetTitle } }],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  const firstTabTitle = created.sheets?.[0]?.properties?.title || sheetTitle;

  await writeHeaderRow(accessToken, spreadsheetId, firstTabTitle);

  return {
    spreadsheetId,
    title: created.properties?.title || title,
    sheets: [
      {
        sheetId: created.sheets?.[0]?.properties?.sheetId ?? 0,
        title: firstTabTitle,
      },
    ],
  };
}

export async function writeHeaderRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<void> {
  const range = encodeURIComponent(`'${sheetTitle}'!A1:N1`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}?valueInputOption=USER_ENTERED`;

  await googleFetch(url, accessToken, {
    method: 'PUT',
    body: JSON.stringify({
      values: [SHEET_HEADERS],
    }),
  });
}

export async function hasHeaderRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<boolean> {
  const range = encodeURIComponent(`'${sheetTitle}'!A1:N1`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}`;

  const data = await googleFetch<{ values?: string[][] }>(url, accessToken);
  return Boolean(data.values && data.values.length > 0 && data.values[0].some((c) => c.trim() !== ''));
}

function entryToRow(entry: SafetyTrainingEntry): string[] {
  const expiryIso = entry.expiresAt || computeExpiryIso(entry.createdAt);
  const status = getExpirationStatus(expiryIso);
  return [
    entry.id,
    entry.trainingTitle || 'อบรมความปลอดภัย',
    entry.company,
    entry.docNumber,
    entry.shop,
    entry.workType,
    entry.attendeeName,
    entry.note,
    entry.createdAt,
    expiryIso,
    formatThaiDateTime(entry.createdAt),
    formatThaiDateOnly(expiryIso),
    STATUS_LABELS[status],
    entry.attendeePhone || '',
  ];
}

function parseIsoOrFallback(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const d = new Date(value);
  if (!Number.isNaN(d.getTime())) return d.toISOString();
  return fallback;
}

export async function readEntriesFromSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<SafetyTrainingEntry[]> {
  const range = encodeURIComponent(`'${sheetTitle}'!A2:N1000`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}`;

  const data = await googleFetch<{ values?: string[][] }>(url, accessToken);
  const rows = data.values || [];

  const parsed: SafetyTrainingEntry[] = [];
  rows.forEach((row, index) => {
    const company = (row[2] || '').trim();
    const docNumber = (row[3] || '').trim();
    const shop = (row[4] || '').trim();
    const workType = (row[5] || '').trim();
    const attendeeName = (row[6] || '').trim();
    if (!company && !docNumber && !shop && !workType && !attendeeName) {
      return;
    }

    const nowIso = new Date().toISOString();
    const createdAt = parseIsoOrFallback(row[8], nowIso);
    const expiresAt = parseIsoOrFallback(row[9], computeExpiryIso(createdAt, 6));
    const rowNumber = index + 2;

    parsed.push({
      id: (row[0] || '').trim() || `sheet_row_${rowNumber}`,
      trainingTitle: (row[1] || '').trim() || 'อบรมความปลอดภัย',
      company,
      docNumber,
      shop,
      workType,
      attendeeName,
      attendeePhone: (row[13] || '').trim(),
      note: (row[7] || '').trim(),
      createdAt,
      expiresAt,
      sheetRowNumber: rowNumber,
      syncedSpreadsheetId: spreadsheetId,
      syncedSheetName: sheetTitle,
    });
  });

  // Newest first
  return parsed.reverse();
}

export async function appendEntriesToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  entries: SafetyTrainingEntry[]
): Promise<{ updatedRange?: string }> {
  const range = encodeURIComponent(`'${sheetTitle}'!A:N`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const values = entries.map(entryToRow);
  const data = await googleFetch<{
    updates?: { updatedRange?: string };
  }>(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({ values }),
  });

  return { updatedRange: data.updates?.updatedRange };
}

export async function updateEntryInSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rowNumber: number,
  entry: SafetyTrainingEntry
): Promise<void> {
  const range = encodeURIComponent(`'${sheetTitle}'!A${rowNumber}:N${rowNumber}`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}?valueInputOption=USER_ENTERED`;

  await googleFetch(url, accessToken, {
    method: 'PUT',
    body: JSON.stringify({
      values: [entryToRow(entry)],
    }),
  });
}

export async function deleteRowFromSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowNumber: number
): Promise<void> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}:batchUpdate`;

  await googleFetch(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowNumber - 1,
              endIndex: rowNumber,
            },
          },
        },
      ],
    }),
  });
}
