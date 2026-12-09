import { useState } from 'react';
import { Check, Copy, ExternalLink, MessageSquareText } from 'lucide-react';
import {
  buildLineShareUrl,
  copyToClipboard,
  formatLineMessage,
  formatLineSummary,
} from '../utils/formatters';
import type { SafetyFormValues, SafetyTrainingEntry } from '../types/safety';

interface LinePreviewPanelProps {
  formValues: SafetyFormValues;
  selectedEntry: SafetyTrainingEntry | null;
  todayEntries: SafetyTrainingEntry[];
  onClearSelectedEntry: () => void;
}

export function LinePreviewPanel({
  formValues,
  selectedEntry,
  todayEntries,
  onClearSelectedEntry,
}: LinePreviewPanelProps) {
  const [mode, setMode] = useState<'single' | 'summary'>('single');
  const [includeTimestamp, setIncludeTimestamp] = useState(true);
  const [includeExpiry, setIncludeExpiry] = useState(true);
  const [copied, setCopied] = useState(false);

  const singleText = selectedEntry
    ? formatLineMessage(selectedEntry, { includeTimestamp, includeExpiry })
    : formatLineMessage(formValues, { includeTimestamp, includeExpiry });

  const summaryText = formatLineSummary(todayEntries, {
    includeTimestamp,
    includeExpiry,
  });
  const activeText = mode === 'single' ? singleText : summaryText;

  const handleCopy = async () => {
    const ok = await copyToClipboard(activeText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <aside
      id="line-preview"
      aria-labelledby="line-preview-heading"
      className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#06C755]">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="line-preview-heading"
              className="text-base font-bold text-slate-900"
            >
              ข้อความสำหรับส่ง LINE
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'single'
                ? selectedEntry
                  ? `กำลังดูรายการเลขที่ ${selectedEntry.docNumber}`
                  : 'อัปเดตตัวอย่างอัตโนมัติตามข้อมูลที่กรอก'
                : `รวมรายการที่บันทึกวันนี้ทั้งหมด ${todayEntries.length} รายการ`}
            </p>
          </div>
        </div>

        {mode === 'single' && selectedEntry && (
          <button
            type="button"
            onClick={onClearSelectedEntry}
            className="text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
          >
            ดูจากฟอร์ม
          </button>
        )}
      </div>

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="รูปแบบข้อความ LINE"
        className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'single'}
          onClick={() => setMode('single')}
          className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            mode === 'single'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          ข้อความรายการนี้
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'summary'}
          onClick={() => setMode('summary')}
          className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
            mode === 'summary'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          สรุปวันนี้ ({todayEntries.length})
        </button>
      </div>

      {/* Preview Box */}
      <div className="mt-4 flex-1 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <pre className="max-h-[320px] overflow-y-auto whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-800">
          {activeText}
        </pre>
      </div>

      {/* Options */}
      <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none">
          <input
            type="checkbox"
            checked={includeTimestamp}
            onChange={(e) => setIncludeTimestamp(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-600"
          />
          <span>แสดงเวลาบันทึก</span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none">
          <input
            type="checkbox"
            checked={includeExpiry}
            onChange={(e) => setIncludeExpiry(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-600"
          />
          <span>แสดงวันหมดอายุ (6 เดือน)</span>
        </label>
      </div>

      {/* Copy & Share Actions */}
      <div className="mt-4 space-y-2.5">
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
            copied
              ? 'bg-slate-900 hover:bg-slate-800'
              : 'bg-[#06C755] hover:bg-[#05B34C]'
          }`}
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>คัดลอกข้อความเรียบร้อย</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>คัดลอกข้อมูลส่ง LINE</span>
            </>
          )}
        </button>

        <a
          href={buildLineShareUrl(activeText)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>เปิดส่งต่อผ่าน LINE</span>
        </a>
      </div>
    </aside>
  );
}
