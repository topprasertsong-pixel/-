import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { QrCode, ShieldCheck } from 'lucide-react';
import { AttendeeQrView } from './components/AttendeeQrView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GoogleSheetsPanel } from './components/GoogleSheetsPanel';
import { LinePreviewPanel } from './components/LinePreviewPanel';
import { QrCodeModal } from './components/QrCodeModal';
import { RecordsSection } from './components/RecordsSection';
import { RegistrationForm } from './components/RegistrationForm';
import { TopBar } from './components/TopBar';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/googleAuth';
import {
  appendEntriesToSheet,
  createSafetySpreadsheet,
  deleteRowFromSheet,
  getSpreadsheetMetadata,
  GoogleApiError,
  hasHeaderRow,
  listUserSpreadsheets,
  readEntriesFromSheet,
  updateEntryInSheet,
  writeHeaderRow,
  type DriveSpreadsheetFile,
  type SpreadsheetMetadata,
} from './services/googleSheets';
import {
  DEFAULT_TRAINING_TITLE,
  INITIAL_FORM_VALUES,
  type SafetyFormValues,
  type SafetyTrainingEntry,
} from './types/safety';
import {
  computeExpiryDateInput,
  computeExpiryIso,
  copyToClipboard,
  exportEntriesToCsv,
  formatLineMessage,
  fromLocalDateInputValue,
  fromLocalDateTimeInputValue,
  isSameLocalDay,
  suggestNextDocNumber,
  toLocalDateInputValue,
  toLocalDateTimeInputValue,
} from './utils/formatters';
import {
  buildRegistrationUrl,
  parseRegistrationQuery,
  type QrPrefillParams,
} from './utils/qrLink';

const STORAGE_KEY = 'safety_training_entries_v1';
const LAST_SHEET_ID_KEY = 'safety_training_last_spreadsheet_id';
const LAST_TAB_TITLE_KEY = 'safety_training_last_tab_title';

function buildDefaultFormValues(
  entries: SafetyTrainingEntry[],
  prefill?: QrPrefillParams
): SafetyFormValues {
  const nowInput = toLocalDateTimeInputValue();
  return {
    ...INITIAL_FORM_VALUES,
    trainingTitle: prefill?.trainingTitle || DEFAULT_TRAINING_TITLE,
    company: prefill?.company || '',
    docNumber: prefill?.docNumber || suggestNextDocNumber(entries),
    shop: prefill?.shop || '',
    workType: prefill?.workType || '',
    recordedAt: nowInput,
    expiresAt: computeExpiryDateInput(nowInput, 6),
  };
}

function loadStoredEntries(): SafetyTrainingEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SafetyTrainingEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.company === 'string' &&
          typeof item.docNumber === 'string'
      )
      .map((item) => {
        const createdAt = item.createdAt || new Date().toISOString();
        return {
          ...item,
          attendeeName: item.attendeeName || '',
          attendeePhone: item.attendeePhone || '',
          createdAt,
          expiresAt: item.expiresAt || computeExpiryIso(createdAt, 6),
        };
      });
  } catch {
    return [];
  }
}

type PendingAction =
  | { type: 'delete_single'; entry: SafetyTrainingEntry }
  | { type: 'delete_all_local' }
  | { type: 'sheet_append_single'; entry: SafetyTrainingEntry }
  | { type: 'sheet_update_single'; entry: SafetyTrainingEntry; rowNumber: number }
  | { type: 'sheet_push_unsynced'; entriesToPush: SafetyTrainingEntry[] }
  | { type: 'sheet_init_header' };

export default function App() {
  const initialQuery = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseRegistrationQuery(window.location.search)
        : { isRegisterMode: false, prefill: {} },
    []
  );

  const [entries, setEntries] = useState<SafetyTrainingEntry[]>(() =>
    loadStoredEntries()
  );
  const [formValues, setFormValues] = useState<SafetyFormValues>(() =>
    buildDefaultFormValues(loadStoredEntries(), initialQuery.prefill)
  );
  const [isQrMode, setIsQrMode] = useState<boolean>(initialQuery.isRegisterMode);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrPrefill, setQrPrefill] = useState<QrPrefillParams>(initialQuery.prefill);
  const [qrSubmittedEntry, setQrSubmittedEntry] =
    useState<SafetyTrainingEntry | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [copiedEntryId, setCopiedEntryId] = useState<string | null>(null);
  const [lastSavedFeedback, setLastSavedFeedback] = useState<string | null>(null);

  // Google Auth & Sheets state
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [spreadsheets, setSpreadsheets] = useState<DriveSpreadsheetFile[]>([]);
  const [selectedSpreadsheet, setSelectedSpreadsheet] =
    useState<SpreadsheetMetadata | null>(null);
  const [selectedTabTitle, setSelectedTabTitle] = useState<string>('');
  const [autoSyncOnSave, setAutoSyncOnSave] = useState(true);
  const [isLoadingSheets, setIsLoadingSheets] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [needsHeaderInit, setNeedsHeaderInit] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetStatus, setSheetStatus] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota errors
    }
  }, [entries]);

  const handleApiError = useCallback((err: unknown, fallbackMessage: string) => {
    if (err instanceof GoogleApiError && err.status === 401) {
      clearAccessToken();
      setNeedsAuth(true);
      setSheetError('สิทธิ์การเข้าถึง Google หมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      return;
    }
    const message = err instanceof Error ? err.message : fallbackMessage;
    setSheetError(message || fallbackMessage);
  }, []);

  const syncFromSheet = useCallback(
    async (
      token: string,
      spreadsheetId: string,
      tabTitle: string
    ) => {
      if (!spreadsheetId || !tabTitle) return;
      setIsSyncing(true);
      setSheetError(null);
      try {
        const headerPresent = await hasHeaderRow(token, spreadsheetId, tabTitle);
        setNeedsHeaderInit(!headerPresent);

        const remoteEntries = await readEntriesFromSheet(
          token,
          spreadsheetId,
          tabTitle
        );

        setEntries((prev) => {
          const remoteIds = new Set(remoteEntries.map((r) => r.id));
          const localOnly = prev.filter(
            (item) =>
              !remoteIds.has(item.id) &&
              item.syncedSpreadsheetId !== spreadsheetId
          );
          return [...remoteEntries, ...localOnly];
        });

        setSheetStatus(
          `ซิงค์ข้อมูลจากชีต "${tabTitle}" เรียบร้อย (${remoteEntries.length} รายการ)`
        );
      } catch (err) {
        handleApiError(err, 'ไม่สามารถอ่านข้อมูลจาก Google Sheets ได้');
      } finally {
        setIsSyncing(false);
      }
    },
    [handleApiError]
  );

  const loadSpreadsheetDetails = useCallback(
    async (token: string, spreadsheetId: string, preferredTab?: string) => {
      setIsLoadingSheets(true);
      setSheetError(null);
      try {
        const meta = await getSpreadsheetMetadata(token, spreadsheetId);
        setSelectedSpreadsheet(meta);
        window.localStorage.setItem(LAST_SHEET_ID_KEY, meta.spreadsheetId);

        const savedTab =
          preferredTab || window.localStorage.getItem(LAST_TAB_TITLE_KEY) || '';
        const matchingTab = meta.sheets.find((s) => s.title === savedTab);
        const tabToUse = matchingTab?.title || meta.sheets[0]?.title || '';

        setSelectedTabTitle(tabToUse);
        if (tabToUse) {
          window.localStorage.setItem(LAST_TAB_TITLE_KEY, tabToUse);
          await syncFromSheet(token, meta.spreadsheetId, tabToUse);
        }
      } catch (err) {
        handleApiError(err, 'ไม่สามารถเปิดข้อมูลสเปรดชีตที่เลือกได้');
      } finally {
        setIsLoadingSheets(false);
      }
    },
    [handleApiError, syncFromSheet]
  );

  const loadUserSpreadsheets = useCallback(
    async (token: string) => {
      setIsLoadingSheets(true);
      setSheetError(null);
      try {
        const files = await listUserSpreadsheets(token);
        setSpreadsheets(files);

        const lastId = window.localStorage.getItem(LAST_SHEET_ID_KEY);
        const targetId =
          lastId && files.some((f) => f.id === lastId)
            ? lastId
            : files[0]?.id || '';

        if (targetId) {
          await loadSpreadsheetDetails(token, targetId);
        }
      } catch (err) {
        handleApiError(err, 'ไม่สามารถโหลดรายการไฟล์ Google Sheets ได้');
      } finally {
        setIsLoadingSheets(false);
      }
    },
    [handleApiError, loadSpreadsheetDetails]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setNeedsAuth(false);
        void loadUserSpreadsheets(token);
      },
      () => {
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, [loadUserSpreadsheets]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setSheetError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
        await loadUserSpreadsheets(result.accessToken);
      }
    } catch (err) {
      handleApiError(err, 'เข้าสู่ระบบ Google ไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setSpreadsheets([]);
    setSelectedSpreadsheet(null);
    setSelectedTabTitle('');
    setSheetStatus(null);
    setSheetError(null);
  };

  const handleRefreshSpreadsheets = async () => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    await loadUserSpreadsheets(token);
  };

  const handleSelectSpreadsheet = async (spreadsheetId: string) => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    await loadSpreadsheetDetails(token, spreadsheetId);
  };

  const handleSelectTab = async (tabTitle: string) => {
    setSelectedTabTitle(tabTitle);
    window.localStorage.setItem(LAST_TAB_TITLE_KEY, tabTitle);
    const token = await getAccessToken();
    if (!token || !selectedSpreadsheet) return;
    await syncFromSheet(token, selectedSpreadsheet.spreadsheetId, tabTitle);
  };

  const handleCreateSpreadsheet = async (title: string) => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setIsLoadingSheets(true);
    setSheetError(null);
    try {
      const created = await createSafetySpreadsheet(token, title);
      setSelectedSpreadsheet(created);
      const firstTab = created.sheets[0]?.title || 'รายการอบรม';
      setSelectedTabTitle(firstTab);
      setNeedsHeaderInit(false);
      window.localStorage.setItem(LAST_SHEET_ID_KEY, created.spreadsheetId);
      window.localStorage.setItem(LAST_TAB_TITLE_KEY, firstTab);

      const files = await listUserSpreadsheets(token);
      setSpreadsheets(files);
      setSheetStatus(`สร้างสเปรดชีตใหม่ "${created.title}" เรียบร้อยแล้ว`);
    } catch (err) {
      handleApiError(err, 'ไม่สามารถสร้างสเปรดชีตใหม่ได้');
    } finally {
      setIsLoadingSheets(false);
    }
  };

  const todayEntries = useMemo(
    () => entries.filter((entry) => isSameLocalDay(entry.createdAt)),
    [entries]
  );

  const localUnsyncedEntries = useMemo(() => {
    if (!selectedSpreadsheet) return [];
    return entries.filter(
      (entry) =>
        entry.syncedSpreadsheetId !== selectedSpreadsheet.spreadsheetId ||
        entry.syncedSheetName !== selectedTabTitle
    );
  }, [entries, selectedSpreadsheet, selectedTabTitle]);

  const recentCompanies = useMemo(() => {
    const seen = new Set<string>();
    for (const item of entries) {
      const val = item.company.trim();
      if (val) seen.add(val);
      if (seen.size >= 15) break;
    }
    return Array.from(seen);
  }, [entries]);

  const recentShops = useMemo(() => {
    const seen = new Set<string>();
    for (const item of entries) {
      const val = item.shop.trim();
      if (val) seen.add(val);
      if (seen.size >= 15) break;
    }
    return Array.from(seen);
  }, [entries]);

  const suggestedDocNumber = useMemo(
    () => suggestNextDocNumber(entries),
    [entries]
  );

  const selectedEntry = useMemo(
    () => entries.find((item) => item.id === selectedEntryId) ?? null,
    [entries, selectedEntryId]
  );

  const handleSave = async (copyAfterSave: boolean) => {
    const nowIso = new Date().toISOString();
    const recordedIso = formValues.recordedAt
      ? fromLocalDateTimeInputValue(formValues.recordedAt)
      : nowIso;
    const defaultExpiryIso = computeExpiryIso(recordedIso, 6);
    const expiresAtIso = formValues.expiresAt
      ? fromLocalDateInputValue(formValues.expiresAt, defaultExpiryIso)
      : defaultExpiryIso;

    const normalizedTitle =
      formValues.trainingTitle.trim() || DEFAULT_TRAINING_TITLE;

    const entryFields = {
      trainingTitle: normalizedTitle,
      company: formValues.company.trim(),
      docNumber: formValues.docNumber.trim(),
      shop: formValues.shop.trim(),
      workType: formValues.workType.trim(),
      attendeeName: formValues.attendeeName.trim(),
      attendeePhone: formValues.attendeePhone.trim(),
      note: formValues.note.trim(),
    };

    let savedEntry: SafetyTrainingEntry;
    let nextEntries: SafetyTrainingEntry[];
    const existing = editingId
      ? entries.find((item) => item.id === editingId)
      : undefined;

    if (editingId) {
      savedEntry = {
        id: editingId,
        ...entryFields,
        createdAt: recordedIso,
        expiresAt: expiresAtIso,
        updatedAt: nowIso,
        sheetRowNumber: existing?.sheetRowNumber,
        syncedSpreadsheetId: existing?.syncedSpreadsheetId,
        syncedSheetName: existing?.syncedSheetName,
      };
      nextEntries = entries.map((item) =>
        item.id === editingId ? savedEntry : item
      );
      setEditingId(null);
    } else {
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `entry_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      savedEntry = {
        id,
        ...entryFields,
        createdAt: recordedIso,
        expiresAt: expiresAtIso,
      };
      nextEntries = [savedEntry, ...entries];
    }

    setEntries(nextEntries);
    setSelectedEntryId(savedEntry.id);

    if (copyAfterSave) {
      const text = formatLineMessage(savedEntry);
      const copied = await copyToClipboard(text);
      setLastSavedFeedback(
        copied
          ? `บันทึกเลขที่ ${savedEntry.docNumber} และคัดลอกข้อความส่ง LINE แล้ว`
          : `บันทึกเลขที่ ${savedEntry.docNumber} เรียบร้อยแล้ว`
      );
      if (copied) {
        setCopiedEntryId(savedEntry.id);
        window.setTimeout(() => setCopiedEntryId(null), 2200);
      }
    } else {
      setLastSavedFeedback(`บันทึกเลขที่ ${savedEntry.docNumber} เรียบร้อยแล้ว`);
    }

    window.setTimeout(() => setLastSavedFeedback(null), 4000);

    if (isQrMode) {
      setQrSubmittedEntry(savedEntry);
    }

    const nextNowInput = toLocalDateTimeInputValue();
    setFormValues({
      ...INITIAL_FORM_VALUES,
      trainingTitle: isQrMode
        ? qrPrefill.trainingTitle || normalizedTitle
        : normalizedTitle,
      company: isQrMode ? qrPrefill.company || '' : '',
      docNumber: isQrMode
        ? qrPrefill.docNumber || suggestNextDocNumber(nextEntries)
        : suggestNextDocNumber(nextEntries),
      shop: isQrMode ? qrPrefill.shop || '' : '',
      workType: isQrMode ? qrPrefill.workType || '' : '',
      recordedAt: nextNowInput,
      expiresAt: computeExpiryDateInput(nextNowInput, 6),
    });

    // Request explicit user confirmation before mutating Google Sheets
    if (!needsAuth && selectedSpreadsheet && selectedTabTitle) {
      if (
        existing?.sheetRowNumber &&
        existing.syncedSpreadsheetId === selectedSpreadsheet.spreadsheetId &&
        existing.syncedSheetName === selectedTabTitle
      ) {
        setPendingAction({
          type: 'sheet_update_single',
          entry: savedEntry,
          rowNumber: existing.sheetRowNumber,
        });
      } else if (autoSyncOnSave) {
        setPendingAction({
          type: 'sheet_append_single',
          entry: savedEntry,
        });
      }
    }
  };

  const handleResetForm = () => {
    setEditingId(null);
    setSelectedEntryId(null);
    setFormValues(buildDefaultFormValues(entries));
  };

  const handleEditEntry = (entry: SafetyTrainingEntry) => {
    const expiryIso = entry.expiresAt || computeExpiryIso(entry.createdAt, 6);
    setEditingId(entry.id);
    setSelectedEntryId(entry.id);
    setFormValues({
      trainingTitle: entry.trainingTitle || DEFAULT_TRAINING_TITLE,
      company: entry.company,
      docNumber: entry.docNumber,
      shop: entry.shop,
      workType: entry.workType,
      attendeeName: entry.attendeeName,
      attendeePhone: entry.attendeePhone || '',
      note: entry.note,
      recordedAt: toLocalDateTimeInputValue(entry.createdAt),
      expiresAt: toLocalDateInputValue(expiryIso),
    });
    document
      .getElementById('registration-form')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCopyEntry = async (entry: SafetyTrainingEntry) => {
    const text = formatLineMessage(entry);
    const copied = await copyToClipboard(text);
    if (copied) {
      setSelectedEntryId(entry.id);
      setCopiedEntryId(entry.id);
      window.setTimeout(() => setCopiedEntryId(null), 2200);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);

    if (action.type === 'delete_all_local') {
      setEntries([]);
      setEditingId(null);
      setSelectedEntryId(null);
      setFormValues(buildDefaultFormValues([]));
      return;
    }

    if (action.type === 'delete_single') {
      const target = action.entry;
      const isSyncedToActiveSheet =
        !needsAuth &&
        selectedSpreadsheet &&
        selectedTabTitle &&
        target.sheetRowNumber &&
        target.syncedSpreadsheetId === selectedSpreadsheet.spreadsheetId &&
        target.syncedSheetName === selectedTabTitle;

      if (isSyncedToActiveSheet && selectedSpreadsheet) {
        const token = await getAccessToken();
        const activeTab = selectedSpreadsheet.sheets.find(
          (s) => s.title === selectedTabTitle
        );
        if (token && activeTab && target.sheetRowNumber) {
          setIsSyncing(true);
          setSheetError(null);
          try {
            await deleteRowFromSheet(
              token,
              selectedSpreadsheet.spreadsheetId,
              activeTab.sheetId,
              target.sheetRowNumber
            );
            await syncFromSheet(
              token,
              selectedSpreadsheet.spreadsheetId,
              selectedTabTitle
            );
          } catch (err) {
            handleApiError(err, 'ไม่สามารถลบแถวข้อมูลจาก Google Sheets ได้');
            return;
          } finally {
            setIsSyncing(false);
          }
        }
      }

      setEntries((prev) => prev.filter((item) => item.id !== target.id));
      if (editingId === target.id) setEditingId(null);
      if (selectedEntryId === target.id) setSelectedEntryId(null);
      return;
    }

    // All remaining actions require active token and selected spreadsheet
    const token = await getAccessToken();
    if (!token || !selectedSpreadsheet || !selectedTabTitle) {
      setNeedsAuth(true);
      setSheetError('กรุณาเข้าสู่ระบบ Google และเลือกสเปรดชีตก่อนดำเนินการ');
      return;
    }

    setIsSyncing(true);
    setSheetError(null);
    try {
      if (action.type === 'sheet_init_header') {
        await writeHeaderRow(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle
        );
        setNeedsHeaderInit(false);
        setSheetStatus(`สร้างหัวตารางในแท็บ "${selectedTabTitle}" เรียบร้อยแล้ว`);
      } else if (action.type === 'sheet_append_single') {
        const headerPresent = await hasHeaderRow(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle
        );
        if (!headerPresent) {
          await writeHeaderRow(
            token,
            selectedSpreadsheet.spreadsheetId,
            selectedTabTitle
          );
          setNeedsHeaderInit(false);
        }
        await appendEntriesToSheet(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle,
          [action.entry]
        );
        await syncFromSheet(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle
        );
        setSheetStatus(
          `บันทึกรายการเลขที่ ${action.entry.docNumber} ลง Google Sheets เรียบร้อยแล้ว`
        );
      } else if (action.type === 'sheet_update_single') {
        await updateEntryInSheet(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle,
          action.rowNumber,
          action.entry
        );
        await syncFromSheet(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle
        );
        setSheetStatus(
          `อัปเดตแถวที่ ${action.rowNumber} ใน Google Sheets เรียบร้อยแล้ว`
        );
      } else if (action.type === 'sheet_push_unsynced') {
        const headerPresent = await hasHeaderRow(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle
        );
        if (!headerPresent) {
          await writeHeaderRow(
            token,
            selectedSpreadsheet.spreadsheetId,
            selectedTabTitle
          );
          setNeedsHeaderInit(false);
        }
        // Push oldest to newest so sheet order is chronological
        const chronological = [...action.entriesToPush].reverse();
        await appendEntriesToSheet(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle,
          chronological
        );
        await syncFromSheet(
          token,
          selectedSpreadsheet.spreadsheetId,
          selectedTabTitle
        );
        setSheetStatus(
          `ส่งข้อมูลจำนวน ${chronological.length} รายการขึ้น Google Sheets เรียบร้อยแล้ว`
        );
      }
    } catch (err) {
      handleApiError(err, 'ไม่สามารถบันทึกข้อมูลลง Google Sheets ได้');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    exportEntriesToCsv(entries);
  };

  const dialogConfig = useMemo(() => {
    if (!pendingAction) return null;
    const sheetDesc = selectedSpreadsheet
      ? `"${selectedSpreadsheet.title}" (แท็บ "${selectedTabTitle}")`
      : 'Google Sheets';

    switch (pendingAction.type) {
      case 'delete_all_local':
        return {
          title: 'ยืนยันการล้างข้อมูลในเครื่อง',
          description: `คุณต้องการลบข้อมูลผู้เข้าอบรมทั้ง ${entries.length} รายการออกจากอุปกรณ์นี้ใช่หรือไม่ (ข้อมูลที่บันทึกไว้ใน Google Sheets จะไม่ถูกลบ)`,
          confirmLabel: 'ล้างข้อมูลในเครื่อง',
        };
      case 'delete_single': {
        const isSynced =
          !needsAuth &&
          selectedSpreadsheet &&
          pendingAction.entry.sheetRowNumber &&
          pendingAction.entry.syncedSpreadsheetId ===
            selectedSpreadsheet.spreadsheetId &&
          pendingAction.entry.syncedSheetName === selectedTabTitle;
        const targetLabel =
          pendingAction.entry.attendeeName || pendingAction.entry.company;
        return {
          title: isSynced
            ? 'ยืนยันการลบข้อมูลจาก Google Sheets'
            : 'ยืนยันการลบรายการ',
          description: isSynced
            ? `ต้องการลบรายการของ "${targetLabel}" (เลขที่ ${pendingAction.entry.docNumber}, แถวที่ ${pendingAction.entry.sheetRowNumber}) ออกจาก ${sheetDesc} ใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`
            : `คุณต้องการลบรายการของ "${targetLabel}" (เลขที่ ${pendingAction.entry.docNumber}) ใช่หรือไม่?`,
          confirmLabel: isSynced ? 'ลบจาก Google Sheets' : 'ลบรายการนี้',
        };
      }
      case 'sheet_append_single': {
        const targetLabel =
          pendingAction.entry.attendeeName || pendingAction.entry.company;
        return {
          title: 'ยืนยันบันทึกลง Google Sheets',
          description: `ต้องการเพิ่มรายการลงทะเบียนของ "${targetLabel}" (เลขที่ ${pendingAction.entry.docNumber}) ลงในไฟล์ ${sheetDesc} ใช่หรือไม่?`,
          confirmLabel: 'บันทึกลง Google Sheets',
        };
      }
      case 'sheet_update_single':
        return {
          title: 'ยืนยันอัปเดตข้อมูลใน Google Sheets',
          description: `ต้องการแก้ไขข้อมูลแถวที่ ${pendingAction.rowNumber} (เลขที่ ${pendingAction.entry.docNumber}) ในไฟล์ ${sheetDesc} ใช่หรือไม่?`,
          confirmLabel: 'อัปเดตใน Google Sheets',
        };
      case 'sheet_push_unsynced':
        return {
          title: 'ยืนยันส่งข้อมูลขึ้น Google Sheets',
          description: `ต้องการเพิ่มข้อมูลที่ยังไม่ได้ซิงค์จำนวน ${pendingAction.entriesToPush.length} รายการ ลงในไฟล์ ${sheetDesc} ใช่หรือไม่?`,
          confirmLabel: `ส่งขึ้นชีท (${pendingAction.entriesToPush.length} รายการ)`,
        };
      case 'sheet_init_header':
        return {
          title: 'ยืนยันสร้างหัวตารางใน Google Sheets',
          description: `ต้องการเขียนหัวตารางในแถวที่ 1 ของไฟล์ ${sheetDesc} ใช่หรือไม่?`,
          confirmLabel: 'สร้างหัวตาราง',
        };
    }
  }, [pendingAction, selectedSpreadsheet, selectedTabTitle, entries.length, needsAuth]);

  const enterQrRegisterMode = (prefill: QrPrefillParams) => {
    setQrPrefill(prefill);
    setQrSubmittedEntry(null);
    setEditingId(null);
    setFormValues(buildDefaultFormValues(entries, prefill));
    setIsQrMode(true);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', 'register');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const exitQrRegisterMode = () => {
    setIsQrMode(false);
    setQrSubmittedEntry(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.search = '';
      window.history.replaceState({}, '', url.toString());
    }
  };

  if (isQrMode) {
    return (
      <>
        <AttendeeQrView
          values={formValues}
          recentCompanies={recentCompanies}
          recentShops={recentShops}
          suggestedDocNumber={suggestedDocNumber}
          submittedEntry={qrSubmittedEntry}
          isGoogleConnected={!needsAuth && Boolean(selectedSpreadsheet)}
          onChange={setFormValues}
          onSubmitRegistration={handleSave}
          onRegisterAnother={() => {
            setQrSubmittedEntry(null);
            setFormValues(buildDefaultFormValues(entries, qrPrefill));
          }}
          onReset={() => setFormValues(buildDefaultFormValues(entries, qrPrefill))}
          onSwitchToStaffView={exitQrRegisterMode}
        />

        <ConfirmDialog
          open={Boolean(dialogConfig)}
          title={dialogConfig?.title || ''}
          description={dialogConfig?.description || ''}
          confirmLabel={dialogConfig?.confirmLabel || 'ยืนยัน'}
          tone={
            pendingAction?.type === 'delete_single' ||
            pendingAction?.type === 'delete_all_local'
              ? 'danger'
              : 'primary'
          }
          onConfirm={() => void handleConfirmAction()}
          onCancel={() => setPendingAction(null)}
        />
      </>
    );
  }

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        recordCount={entries.length}
        onExportCsv={handleExportCsv}
        onOpenQrModal={() => setIsQrModalOpen(true)}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Intro & Summary Strip */}
        <section
          aria-label="ภาพรวมการบันทึกข้อมูล"
          className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
                ระบบบันทึกข้อมูลอบรมความปลอดภัย
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                กรอกข้อมูลผู้เข้าอบรม เก็บลง Google Sheets (อายุ 6 เดือน) คัดลอกส่ง LINE หรือสร้าง QR Code ให้ผู้เข้าอบรมสแกนลงทะเบียน
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-700 whitespace-nowrap shrink-0"
                >
                  <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>สร้าง QR Code ให้ผู้เข้าอบรมสแกน</span>
                </button>

                <button
                  type="button"
                  onClick={() => enterQrRegisterMode({})}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <span>เปิดหน้าลงทะเบียนผู้สแกน QR</span>
                </button>
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-3 gap-6 border-t border-slate-100 pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6 shrink-0">
            <div>
              <dt className="text-xs font-medium text-slate-500 whitespace-nowrap">
                บันทึกวันนี้
              </dt>
              <dd className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {todayEntries.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 whitespace-nowrap">
                ทั้งหมด
              </dt>
              <dd className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {entries.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 whitespace-nowrap">
                เลขที่ถัดไป
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-amber-700 whitespace-nowrap">
                {suggestedDocNumber}
              </dd>
            </div>
          </dl>
        </section>

        {/* Google Sheets Connection & Sync Panel */}
        <GoogleSheetsPanel
          needsAuth={needsAuth}
          isLoggingIn={isLoggingIn}
          user={user}
          spreadsheets={spreadsheets}
          selectedSpreadsheet={selectedSpreadsheet}
          selectedTabTitle={selectedTabTitle}
          autoSyncOnSave={autoSyncOnSave}
          isLoadingSheets={isLoadingSheets}
          isSyncing={isSyncing}
          localUnsyncedCount={localUnsyncedEntries.length}
          errorMessage={sheetError}
          statusMessage={sheetStatus}
          needsHeaderInit={needsHeaderInit}
          onLogin={handleLogin}
          onLogout={handleLogout}
          onRefreshSpreadsheets={handleRefreshSpreadsheets}
          onSelectSpreadsheet={handleSelectSpreadsheet}
          onSelectTab={handleSelectTab}
          onCreateSpreadsheet={handleCreateSpreadsheet}
          onToggleAutoSync={setAutoSyncOnSave}
          onSyncFromSheet={async () => {
            const token = await getAccessToken();
            if (!token || !selectedSpreadsheet || !selectedTabTitle) {
              setNeedsAuth(true);
              return;
            }
            await syncFromSheet(
              token,
              selectedSpreadsheet.spreadsheetId,
              selectedTabTitle
            );
          }}
          onRequestPushLocalEntries={() => {
            if (localUnsyncedEntries.length > 0) {
              setPendingAction({
                type: 'sheet_push_unsynced',
                entriesToPush: localUnsyncedEntries,
              });
            }
          }}
          onRequestInitHeader={() =>
            setPendingAction({ type: 'sheet_init_header' })
          }
        />

        {/* Primary Workspace: Form + LINE Preview */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <RegistrationForm
              values={formValues}
              isEditing={Boolean(editingId)}
              recentCompanies={recentCompanies}
              recentShops={recentShops}
              suggestedDocNumber={suggestedDocNumber}
              onChange={(next) => {
                if (selectedEntryId && !editingId) {
                  setSelectedEntryId(null);
                }
                setFormValues(next);
              }}
              onSave={handleSave}
              onCancelEdit={handleResetForm}
              onReset={handleResetForm}
              lastSavedFeedback={lastSavedFeedback}
            />
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <LinePreviewPanel
              formValues={formValues}
              selectedEntry={selectedEntry}
              todayEntries={todayEntries}
              onClearSelectedEntry={() => setSelectedEntryId(null)}
            />
          </div>
        </div>

        {/* Records Log & CSV Export */}
        <RecordsSection
          entries={entries}
          copiedEntryId={copiedEntryId}
          isGoogleConnected={!needsAuth && Boolean(selectedSpreadsheet)}
          connectedSheetLabel={
            selectedSpreadsheet
              ? `${selectedSpreadsheet.title} (${selectedTabTitle})`
              : null
          }
          onCopyEntry={handleCopyEntry}
          onPreviewEntry={(entry) => setSelectedEntryId(entry.id)}
          onEditEntry={handleEditEntry}
          onRequestDeleteEntry={(entry) =>
            setPendingAction({ type: 'delete_single', entry })
          }
          onRequestClearAll={() =>
            setPendingAction({ type: 'delete_all_local' })
          }
          onExportCsv={handleExportCsv}
        />
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 pt-2 text-center text-xs text-slate-500 sm:px-6">
        บันทึกข้อมูลลง Google Sheets พร้อมสำรองในอุปกรณ์นี้ และส่งออกไฟล์ CSV ได้ตลอดเวลา
      </footer>

      <QrCodeModal
        open={isQrModalOpen}
        currentFormValues={formValues}
        onClose={() => setIsQrModalOpen(false)}
        onOpenRegisterView={(prefill) => enterQrRegisterMode(prefill)}
      />

      <ConfirmDialog
        open={Boolean(dialogConfig)}
        title={dialogConfig?.title || ''}
        description={dialogConfig?.description || ''}
        confirmLabel={dialogConfig?.confirmLabel || 'ยืนยัน'}
        tone={
          pendingAction?.type === 'delete_single' ||
          pendingAction?.type === 'delete_all_local'
            ? 'danger'
            : 'primary'
        }
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
