import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import {
  computeExpiryIso,
  formatLineMessage,
  formatThaiDateOnly,
  formatThaiDateTime,
  getExpirationStatus,
  isSameLocalDay,
  type ExpirationStatus,
} from '../utils/formatters';
import type { SafetyTrainingEntry } from '../types/safety';

interface RecordsSectionProps {
  entries: SafetyTrainingEntry[];
  copiedEntryId: string | null;
  isLoading?: boolean;
  isGoogleConnected: boolean;
  connectedSheetLabel: string | null;
  onCopyEntry: (entry: SafetyTrainingEntry) => void;
  onPreviewEntry: (entry: SafetyTrainingEntry) => void;
  onEditEntry: (entry: SafetyTrainingEntry) => void;
  onRequestDeleteEntry: (entry: SafetyTrainingEntry) => void;
  onRequestClearAll: () => void;
  onExportCsv: () => void;
}

const EXPIRY_STATUS_META: Record<
  ExpirationStatus,
  { label: string; className: string }
> = {
  active: { label: 'ใช้งานได้', className: 'text-emerald-700' },
  expiring_soon: { label: 'ใกล้หมดอายุ', className: 'text-amber-700' },
  expired: { label: 'หมดอายุแล้ว', className: 'text-red-600' },
};

export function RecordsSection({
  entries,
  copiedEntryId,
  isLoading = false,
  isGoogleConnected,
  connectedSheetLabel,
  onCopyEntry,
  onPreviewEntry,
  onEditEntry,
  onRequestDeleteEntry,
  onRequestClearAll,
  onExportCsv,
}: RecordsSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'expired'>('all');
  const [workTypeFilter, setWorkTypeFilter] = useState<string>('all');
  const [showSheetsGuide, setShowSheetsGuide] = useState(false);

  const uniqueWorkTypes = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((item) => {
      if (item.workType.trim()) set.add(item.workType.trim());
    });
    return Array.from(set);
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      const expiryIso = item.expiresAt || computeExpiryIso(item.createdAt);
      const status = getExpirationStatus(expiryIso);

      if (dateFilter === 'today' && !isSameLocalDay(item.createdAt)) {
        return false;
      }
      if (dateFilter === 'expired' && status === 'active') {
        return false;
      }
      if (workTypeFilter !== 'all' && item.workType.trim() !== workTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.company.toLowerCase().includes(q) ||
        item.docNumber.toLowerCase().includes(q) ||
        item.shop.toLowerCase().includes(q) ||
        item.workType.toLowerCase().includes(q) ||
        item.attendeeName.toLowerCase().includes(q) ||
        item.trainingTitle.toLowerCase().includes(q)
      );
    });
  }, [entries, searchQuery, dateFilter, workTypeFilter]);

  return (
    <section
      id="records-list"
      aria-labelledby="records-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="records-heading"
            className="text-lg font-bold tracking-tight text-slate-900"
          >
            รายการบันทึกข้อมูลอบรมความปลอดภัย
          </h2>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {isLoading
              ? 'กำลังโหลดข้อมูลจากฐานข้อมูล Firestore...'
              : `ทั้งหมด ${entries.length} รายการ (ฐานข้อมูล Firestore) · ระยะเวลาสิ้นสุด 6 เดือนนับจากเวลาบันทึก`}
            {!isLoading && isGoogleConnected && connectedSheetLabel
              ? ` · เชื่อมต่อ ${connectedSheetLabel}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSheetsGuide((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>วิธีนำเข้า Google Sheets</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={entries.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>ดาวน์โหลด CSV</span>
          </button>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={onRequestClearAll}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>ล้างทั้งหมด</span>
            </button>
          )}
        </div>
      </div>

      {/* Google Sheets CSV Guide */}
      {showSheetsGuide && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">
            ขั้นตอนนำข้อมูลไปเก็บใน Google Sheets ด้วยไฟล์ CSV
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
            <li>กดปุ่ม &ldquo;ดาวน์โหลด CSV&rdquo; เพื่อบันทึกไฟล์ตารางลงในเครื่องของคุณ</li>
            <li>เปิดสเปรดชีตใน Google Sheets ที่ต้องการเก็บข้อมูล</li>
            <li>ไปที่เมนู ไฟล์ (File) &gt; นำเข้า (Import) &gt; อัปโหลด (Upload) แล้วเลือกไฟล์ CSV ที่ดาวน์โหลดไว้</li>
          </ol>
        </div>
      )}

      {/* Search & Filters */}
      <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาบริษัท, เลขที่, ร้าน, ประเภทงาน..."
            aria-label="ค้นหารายการบันทึก"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setDateFilter('all')}
              className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                dateFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('today')}
              className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                dateFilter === 'today'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              วันนี้
            </button>
            <button
              type="button"
              onClick={() => setDateFilter('expired')}
              className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                dateFilter === 'expired'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ใกล้หมด/หมดอายุ
            </button>
          </div>

          <select
            aria-label="กรองตามประเภทงาน"
            value={workTypeFilter}
            onChange={(e) => setWorkTypeFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-amber-600 focus:outline-none"
          >
            <option value="all">ทุกประเภทงาน</option>
            {uniqueWorkTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Empty State */}
      {entries.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-800">
            ยังไม่มีข้อมูลผู้เข้าอบรมที่บันทึกไว้
          </p>
          <p className="mt-1 text-xs text-slate-500">
            กรอกข้อมูล บริษัท เลขที่ ร้าน และประเภทงาน ด้านบนเพื่อเริ่มต้นบันทึก
          </p>
          <a
            href="#registration-form"
            className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            เพิ่มรายการแรก
          </a>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            ไม่พบรายการที่ตรงกับคำค้นหาหรือตัวกรอง
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setDateFilter('all');
              setWorkTypeFilter('all');
            }}
            className="mt-3 text-xs font-semibold text-amber-700 hover:text-amber-800"
          >
            ล้างตัวกรองทั้งหมด
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-4">เลขที่</th>
                  <th className="py-3 pr-4">ผู้เข้าอบรม</th>
                  <th className="py-3 pr-4">บริษัท</th>
                  <th className="py-3 pr-4">ร้าน / ประเภทงาน</th>
                  <th className="py-3 pr-4">เวลาบันทึก / หมดอายุ (6 เดือน)</th>
                  <th className="py-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.map((entry) => {
                  const isCopied = copiedEntryId === entry.id;
                  const expiryIso = entry.expiresAt || computeExpiryIso(entry.createdAt);
                  const status = getExpirationStatus(expiryIso);
                  const statusMeta = EXPIRY_STATUS_META[status];

                  return (
                    <tr
                      key={entry.id}
                      onClick={() => onPreviewEntry(entry)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/90"
                    >
                      <td className="py-3 pr-4 align-top font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {entry.docNumber}
                      </td>
                      <td className="py-3 pr-4 align-top font-medium text-slate-900">
                        <div>{entry.attendeeName || '-'}</div>
                        <div className="mt-0.5 text-xs font-normal text-slate-500 tabular-nums">
                          {entry.attendeePhone
                            ? entry.attendeePhone
                            : entry.trainingTitle || 'อบรมความปลอดภัย'}
                        </div>
                      </td>
                      <td className="py-3 pr-4 align-top text-slate-800">
                        <div>{entry.company}</div>
                        {entry.attendeePhone ? (
                          <div className="mt-0.5 text-xs text-slate-500">
                            {entry.trainingTitle || 'อบรมความปลอดภัย'}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 pr-4 align-top text-slate-700">
                        <div>{entry.shop}</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          <span>{entry.workType}</span>
                          {entry.note ? ` · ${entry.note}` : ''}
                        </div>
                      </td>
                      <td className="py-3 pr-4 align-top text-xs tabular-nums">
                        <div className="text-slate-700">
                          บันทึก: {formatThaiDateTime(entry.createdAt)}
                        </div>
                        <div className="mt-0.5 text-slate-500">
                          <span>หมดอายุ: {formatThaiDateOnly(expiryIso)}</span>
                          <span aria-hidden="true"> · </span>
                          <span className={`font-semibold ${statusMeta.className}`}>
                            {statusMeta.label}
                          </span>
                          {entry.sheetRowNumber ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-emerald-700">
                                ชีตแถว {entry.sheetRowNumber}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </td>
                      <td
                        className="py-3 text-right align-top whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onCopyEntry(entry)}
                            title={formatLineMessage(entry)}
                            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              isCopied
                                ? 'bg-slate-900 text-white'
                                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>คัดลอกแล้ว</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>คัดลอกส่ง LINE</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onEditEntry(entry)}
                            aria-label={`แก้ไขรายการเลขที่ ${entry.docNumber}`}
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onRequestDeleteEntry(entry)}
                            aria-label={`ลบรายการเลขที่ ${entry.docNumber}`}
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile List */}
          <div className="mt-4 divide-y divide-slate-100 md:hidden">
            {filteredEntries.map((entry) => {
              const isCopied = copiedEntryId === entry.id;
              const expiryIso = entry.expiresAt || computeExpiryIso(entry.createdAt);
              const status = getExpirationStatus(expiryIso);
              const statusMeta = EXPIRY_STATUS_META[status];

              return (
                <article
                  key={entry.id}
                  onClick={() => onPreviewEntry(entry)}
                  className="py-4 first:pt-2 last:pb-0"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {entry.attendeeName || entry.company}
                        {entry.attendeePhone ? (
                          <span className="ml-2 font-mono text-xs font-normal tabular-nums text-slate-500">
                            {entry.attendeePhone}
                          </span>
                        ) : null}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        <span className="font-mono font-medium text-slate-700">
                          เลขที่ {entry.docNumber}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{entry.company}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{entry.shop}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{entry.workType}</span>
                      </p>
                      {entry.note && (
                        <p className="mt-1 text-xs text-slate-600">
                          <span>หมายเหตุ: {entry.note}</span>
                        </p>
                      )}
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        <span>บันทึก: {formatThaiDateTime(entry.createdAt)}</span>
                        <span aria-hidden="true"> · </span>
                        <span>หมดอายุ: {formatThaiDateOnly(expiryIso)}</span>
                        <span aria-hidden="true"> · </span>
                        <span className={`font-semibold ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                        {entry.sheetRowNumber ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-emerald-700">
                              ชีตแถว {entry.sheetRowNumber}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </div>

                  <div
                    className="mt-3 flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onCopyEntry(entry)}
                      className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isCopied
                          ? 'bg-slate-900 text-white'
                          : 'bg-[#06C755] text-white hover:bg-[#05B34C]'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>คัดลอกแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>คัดลอกส่ง LINE</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditEntry(entry)}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      แก้ไข
                    </button>

                    <button
                      type="button"
                      onClick={() => onRequestDeleteEntry(entry)}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
                    >
                      ลบ
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
