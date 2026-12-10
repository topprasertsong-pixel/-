import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  Link2,
  LogOut,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import {
  buildSpreadsheetUrl,
  extractSpreadsheetId,
  type DriveSpreadsheetFile,
  type SpreadsheetMetadata,
} from '../services/googleSheets';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleSheetsPanelProps {
  needsAuth: boolean;
  isLoggingIn: boolean;
  user: User | null;
  spreadsheets: DriveSpreadsheetFile[];
  selectedSpreadsheet: SpreadsheetMetadata | null;
  selectedTabTitle: string;
  autoSyncOnSave: boolean;
  isLoadingSheets: boolean;
  isSyncing: boolean;
  localUnsyncedCount: number;
  errorMessage: string | null;
  statusMessage: string | null;
  onLogin: () => void;
  onLogout: () => void;
  onRefreshSpreadsheets: () => void;
  onSelectSpreadsheet: (spreadsheetId: string) => void;
  onSelectTab: (tabTitle: string) => void;
  onCreateSpreadsheet: (title: string) => void;
  onToggleAutoSync: (enabled: boolean) => void;
  onSyncFromSheet: () => void;
  onRequestPushLocalEntries: () => void;
  onRequestInitHeader: () => void;
  needsHeaderInit: boolean;
}

export function GoogleSheetsPanel({
  needsAuth,
  isLoggingIn,
  user,
  spreadsheets,
  selectedSpreadsheet,
  selectedTabTitle,
  autoSyncOnSave,
  isLoadingSheets,
  isSyncing,
  localUnsyncedCount,
  errorMessage,
  statusMessage,
  onLogin,
  onLogout,
  onRefreshSpreadsheets,
  onSelectSpreadsheet,
  onSelectTab,
  onCreateSpreadsheet,
  onToggleAutoSync,
  onSyncFromSheet,
  onRequestPushLocalEntries,
  onRequestInitHeader,
  needsHeaderInit,
}: GoogleSheetsPanelProps) {
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const handleConnectByUrl = () => {
    const id = extractSpreadsheetId(urlInput);
    if (!id) {
      setUrlError('ไม่พบ Spreadsheet ID ในลิงก์หรือรหัสที่ระบุ');
      return;
    }
    setUrlError(null);
    setUrlInput('');
    setShowUrlInput(false);
    onSelectSpreadsheet(id);
  };

  return (
    <section
      aria-labelledby="google-sheets-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="google-sheets-heading"
              className="text-base font-bold text-slate-900"
            >
              เชื่อมต่อ Google Sheets
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {needsAuth
                ? 'เข้าสู่ระบบด้วย Google เพื่อสร้าง เลือก หรือบันทึกข้อมูลผู้เข้าอบรมลงใน Google Sheets โดยตรง'
                : user?.email
                  ? `เชื่อมต่อบัญชีแล้ว: ${user.displayName || user.email}`
                  : 'เชื่อมต่อบัญชี Google เรียบร้อยแล้ว'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {needsAuth ? (
            <GoogleSignInButton onClick={onLogin} loading={isLoggingIn} />
          ) : (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>ออกจากระบบ</span>
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
        >
          {statusMessage}
        </div>
      )}

      {!needsAuth && (
        <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
          {/* Spreadsheet & Tab Selection */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
            <div className="md:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="select-spreadsheet"
                  className="block text-xs font-semibold text-slate-700"
                >
                  เลือกไฟล์ Google Sheets
                </label>
                <button
                  type="button"
                  onClick={onRefreshSpreadsheets}
                  disabled={isLoadingSheets}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isLoadingSheets ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>รีเฟรช</span>
                </button>
              </div>

              <select
                id="select-spreadsheet"
                value={selectedSpreadsheet?.spreadsheetId || ''}
                onChange={(e) => {
                  if (e.target.value) onSelectSpreadsheet(e.target.value);
                }}
                disabled={isLoadingSheets}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
              >
                <option value="">
                  {isLoadingSheets
                    ? 'กำลังโหลดรายการสเปรดชีต...'
                    : spreadsheets.length === 0
                      ? 'ยังไม่มีสเปรดชีต — กดสร้างไฟล์ใหม่'
                      : '-- เลือกสเปรดชีตของคุณ --'}
                </option>
                {selectedSpreadsheet &&
                  !spreadsheets.some(
                    (f) => f.id === selectedSpreadsheet.spreadsheetId
                  ) && (
                    <option value={selectedSpreadsheet.spreadsheetId}>
                      {selectedSpreadsheet.title}
                    </option>
                  )}
                {spreadsheets.map((file) => (
                  <option key={file.id} value={file.id}>
                    {file.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="select-sheet-tab"
                className="block text-xs font-semibold text-slate-700"
              >
                เลือกแท็บชีต (Sheet Tab)
              </label>
              <select
                id="select-sheet-tab"
                value={selectedTabTitle}
                onChange={(e) => onSelectTab(e.target.value)}
                disabled={!selectedSpreadsheet || selectedSpreadsheet.sheets.length === 0}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-400 focus:border-amber-600 focus:outline-none"
              >
                {!selectedSpreadsheet ? (
                  <option value="">ยังไม่ได้เลือกไฟล์</option>
                ) : (
                  selectedSpreadsheet.sheets.map((tab) => (
                    <option key={tab.sheetId} value={tab.title}>
                      {tab.title}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 md:col-span-4 md:justify-end">
              <button
                type="button"
                onClick={() => onCreateSpreadsheet('บันทึกอบรมความปลอดภัย')}
                disabled={isLoadingSheets || isSyncing}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <FolderPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>สร้างชีตใหม่</span>
              </button>

              <button
                type="button"
                onClick={() => setShowUrlInput((prev) => !prev)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>วางลิงก์ชีต</span>
              </button>
            </div>
          </div>

          {/* Paste URL Drawer */}
          {showUrlInput && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <label
                htmlFor="sheet-url-input"
                className="block text-xs font-semibold text-slate-700"
              >
                วาง URL หรือ Spreadsheet ID จาก Google Sheets
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <input
                  id="sheet-url-input"
                  type="text"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    setUrlError(null);
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleConnectByUrl}
                  className="min-h-[38px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  เชื่อมต่อไฟล์นี้
                </button>
              </div>
              {urlError && (
                <p className="mt-1 text-xs font-medium text-red-600">{urlError}</p>
              )}
            </div>
          )}

          {/* Connected Actions Row */}
          {selectedSpreadsheet && (
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={autoSyncOnSave}
                  onChange={(e) => onToggleAutoSync(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-600"
                />
                <span>บันทึกข้อมูลใหม่ลง Google Sheets ทันทีเมื่อกดบันทึก</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {needsHeaderInit && (
                  <button
                    type="button"
                    onClick={onRequestInitHeader}
                    disabled={isSyncing}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0"
                  >
                    <span>สร้างหัวตารางในแท็บนี้</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onSyncFromSheet}
                  disabled={isSyncing}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>ดึงข้อมูลจากชีท</span>
                </button>

                {localUnsyncedCount > 0 && (
                  <button
                    type="button"
                    onClick={onRequestPushLocalEntries}
                    disabled={isSyncing}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <UploadCloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>ส่งข้อมูลจากฐานข้อมูลขึ้นชีท ({localUnsyncedCount})</span>
                  </button>
                )}

                <a
                  href={buildSpreadsheetUrl(selectedSpreadsheet.spreadsheetId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>เปิดใน Google Sheets</span>
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
