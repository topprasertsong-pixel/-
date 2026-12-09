import { Download } from 'lucide-react';

interface TopBarProps {
  recordCount: number;
  onExportCsv: () => void;
  onOpenQrModal: () => void;
}

export function TopBar({
  recordCount,
  onExportCsv,
  onOpenQrModal,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <a
          href="#top"
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-600"
        >
          อบรมความปลอดภัย
        </a>

        <nav
          aria-label="เมนูหลัก"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <a
            href="#registration-form"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            บันทึกข้อมูล
          </a>
          <a
            href="#line-preview"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            ตัวอย่างส่งไลน์
          </a>
          <a
            href="#records-list"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            รายการทั้งหมด ({recordCount})
          </a>
          <button
            type="button"
            onClick={onOpenQrModal}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            QR ลงทะเบียน
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={recordCount === 0}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>ส่งออก CSV</span>
          </button>
        </div>
      </div>
    </header>
  );
}
