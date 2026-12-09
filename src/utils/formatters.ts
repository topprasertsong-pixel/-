import {
  EXPIRY_MONTHS,
  type SafetyFormValues,
  type SafetyTrainingEntry,
} from '../types/safety';

export function formatThaiDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatThaiDateOnly(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatThaiTimeOnly(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function toLocalDateTimeInputValue(isoDate: string = new Date().toISOString()): string {
  const date = new Date(isoDate);
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, '0');
  const d = String(safe.getDate()).padStart(2, '0');
  const hh = String(safe.getHours()).padStart(2, '0');
  const mm = String(safe.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function toLocalDateInputValue(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromLocalDateTimeInputValue(value: string): string {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

export function fromLocalDateInputValue(value: string, fallbackIso: string): string {
  if (!value) return fallbackIso;
  const parts = value.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return fallbackIso;
  }
  const [y, m, d] = parts;
  const date = new Date(y, m - 1, d, 23, 59, 59, 0);
  if (Number.isNaN(date.getTime())) return fallbackIso;
  return date.toISOString();
}

export function addMonthsSafe(baseDate: Date, months: number = EXPIRY_MONTHS): Date {
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();
  const day = baseDate.getDate();

  const targetMonthIndex = month + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;

  // Clamp day to last day of target month
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  const result = new Date(baseDate.getTime());
  result.setFullYear(targetYear, normalizedMonth, clampedDay);
  return result;
}

export function computeExpiryDateInput(recordedAtInput: string, months: number = EXPIRY_MONTHS): string {
  const baseIso = fromLocalDateTimeInputValue(recordedAtInput);
  const expiry = addMonthsSafe(new Date(baseIso), months);
  return toLocalDateInputValue(expiry.toISOString());
}

export function computeExpiryIso(createdAtIso: string, months: number = EXPIRY_MONTHS): string {
  const base = new Date(createdAtIso);
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const expiry = addMonthsSafe(safeBase, months);
  expiry.setHours(23, 59, 59, 0);
  return expiry.toISOString();
}

export type ExpirationStatus = 'active' | 'expiring_soon' | 'expired';

export function getExpirationStatus(
  expiresAtIso: string,
  now: Date = new Date()
): ExpirationStatus {
  const expiry = new Date(expiresAtIso);
  if (Number.isNaN(expiry.getTime())) return 'active';

  const endOfExpiry = new Date(
    expiry.getFullYear(),
    expiry.getMonth(),
    expiry.getDate(),
    23,
    59,
    59,
    999
  );

  if (now.getTime() > endOfExpiry.getTime()) {
    return 'expired';
  }

  const diffDays = (endOfExpiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays <= 14) {
    return 'expiring_soon';
  }
  return 'active';
}

export function isSameLocalDay(isoDate: string, compareTo: Date = new Date()): boolean {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return false;
  return (
    date.getFullYear() === compareTo.getFullYear() &&
    date.getMonth() === compareTo.getMonth() &&
    date.getDate() === compareTo.getDate()
  );
}

export interface LineFormatOptions {
  includeTimestamp: boolean;
  includeExpiry: boolean;
}

const DEFAULT_LINE_OPTIONS: LineFormatOptions = {
  includeTimestamp: true,
  includeExpiry: true,
};

export function formatLineMessage(
  data: Pick<
    SafetyFormValues,
    | 'trainingTitle'
    | 'company'
    | 'docNumber'
    | 'shop'
    | 'workType'
    | 'attendeeName'
    | 'attendeePhone'
    | 'note'
  > & {
    createdAt?: string;
    recordedAt?: string;
    expiresAt?: string;
  },
  options: LineFormatOptions = DEFAULT_LINE_OPTIONS
): string {
  const title = data.trainingTitle.trim() || 'อบรมความปลอดภัย';
  const attendeeName = data.attendeeName.trim() || '-';
  const attendeePhone = data.attendeePhone?.trim() || '';
  const company = data.company.trim() || '-';
  const docNumber = data.docNumber.trim() || '-';
  const shop = data.shop.trim() || '-';
  const workType = data.workType.trim() || '-';
  const note = data.note.trim();

  const recordedIso = data.createdAt
    ? data.createdAt
    : data.recordedAt
      ? fromLocalDateTimeInputValue(data.recordedAt)
      : new Date().toISOString();

  const expiryIso = data.expiresAt
    ? data.expiresAt.includes('T')
      ? data.expiresAt
      : fromLocalDateInputValue(data.expiresAt, computeExpiryIso(recordedIso))
    : computeExpiryIso(recordedIso);

  const lines: string[] = [
    title,
    `ผู้เข้าอบรม: ${attendeeName}`,
  ];

  if (attendeePhone) {
    lines.push(`เบอร์โทร: ${attendeePhone}`);
  }

  lines.push(
    `บริษัท: ${company}`,
    `เลขที่: ${docNumber}`,
    `ร้าน: ${shop}`,
    `ประเภทงาน: ${workType}`
  );

  if (note) {
    lines.push(`หมายเหตุ: ${note}`);
  }
  if (options.includeTimestamp) {
    lines.push(`เวลาบันทึก: ${formatThaiDateTime(recordedIso)}`);
  }
  if (options.includeExpiry) {
    lines.push(`วันหมดอายุ (6 เดือน): ${formatThaiDateOnly(expiryIso)}`);
  }

  return lines.join('\n');
}

export function formatLineSummary(
  entries: SafetyTrainingEntry[],
  options: LineFormatOptions = DEFAULT_LINE_OPTIONS
): string {
  if (entries.length === 0) {
    return 'อบรมความปลอดภัย\nยังไม่มีรายการบันทึกข้อมูล';
  }

  const todayText = new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date());

  const header = `สรุปรายการลงทะเบียนอบรมความปลอดภัย (${todayText})\nทั้งหมด ${entries.length} รายการ`;

  const items = entries.map((entry, idx) => {
    const expiryIso = entry.expiresAt || computeExpiryIso(entry.createdAt);
    const parts = [
      `${idx + 1}. ${entry.trainingTitle || 'อบรมความปลอดภัย'}`,
      `   ผู้เข้าอบรม: ${entry.attendeeName.trim() || '-'}`,
    ];
    if (entry.attendeePhone?.trim()) {
      parts.push(`   เบอร์โทร: ${entry.attendeePhone.trim()}`);
    }
    parts.push(
      `   บริษัท: ${entry.company || '-'}`,
      `   เลขที่: ${entry.docNumber || '-'}`,
      `   ร้าน: ${entry.shop || '-'}`,
      `   ประเภทงาน: ${entry.workType || '-'}`
    );
    if (entry.note.trim()) {
      parts.push(`   หมายเหตุ: ${entry.note.trim()}`);
    }
    if (options.includeTimestamp) {
      parts.push(`   เวลาบันทึก: ${formatThaiDateTime(entry.createdAt)}`);
    }
    if (options.includeExpiry) {
      parts.push(`   หมดอายุ: ${formatThaiDateOnly(expiryIso)}`);
    }
    return parts.join('\n');
  });

  return `${header}\n\n${items.join('\n\n')}`;
}

export function buildLineShareUrl(text: string): string {
  return `https://line.me/R/msg/text/?${encodeURIComponent(text)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const success = document.execCommand('copy');
    document.body.removeChild(textarea);
    return success;
  } catch {
    return false;
  }
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportEntriesToCsv(entries: SafetyTrainingEntry[]): void {
  const headers = [
    'หัวข้อการอบรม',
    'ผู้เข้าอบรม',
    'เบอร์โทรศัพท์',
    'บริษัท',
    'เลขที่',
    'ร้าน',
    'ประเภทงาน',
    'หมายเหตุ',
    'วันเวลาที่บันทึก',
    'วันหมดอายุ (6 เดือน)',
    'สถานะอายุ',
  ];

  const statusLabels: Record<ExpirationStatus, string> = {
    active: 'ใช้งานได้',
    expiring_soon: 'ใกล้หมดอายุ',
    expired: 'หมดอายุแล้ว',
  };

  const rows = entries.map((entry) => {
    const expiryIso = entry.expiresAt || computeExpiryIso(entry.createdAt);
    const status = getExpirationStatus(expiryIso);
    return [
      escapeCsvCell(entry.trainingTitle || 'อบรมความปลอดภัย'),
      escapeCsvCell(entry.attendeeName),
      escapeCsvCell(entry.attendeePhone || ''),
      escapeCsvCell(entry.company),
      escapeCsvCell(entry.docNumber),
      escapeCsvCell(entry.shop),
      escapeCsvCell(entry.workType),
      escapeCsvCell(entry.note),
      escapeCsvCell(formatThaiDateTime(entry.createdAt)),
      escapeCsvCell(formatThaiDateOnly(expiryIso)),
      escapeCsvCell(statusLabels[status]),
    ].join(',');
  });

  const csvContent = `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');

  const link = document.createElement('a');
  link.href = url;
  link.download = `safety-training-${y}-${m}-${d}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function suggestNextDocNumber(entries: SafetyTrainingEntry[]): string {
  const yearBE = new Date().getFullYear() + 543;
  if (entries.length === 0) {
    return `001/${yearBE}`;
  }

  let maxNum = 0;
  for (const entry of entries) {
    const match = entry.docNumber.match(/^(\d+)/);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  const next = maxNum > 0 ? maxNum + 1 : entries.length + 1;
  return `${String(next).padStart(3, '0')}/${yearBE}`;
}
