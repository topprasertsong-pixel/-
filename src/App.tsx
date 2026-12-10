import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Database, QrCode, ShieldCheck } from 'lucide-react';
import { AttendeeQrView } from './components/AttendeeQrView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GoogleSheetsPanel } from './components/GoogleSheetsPanel';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { LinePreviewPanel } from './components/LinePreviewPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QrCodeModal } from './components/QrCodeModal';
import { RecordsSection } from './components/RecordsSection';
import { RegistrationForm } from './components/RegistrationForm';
import { TopBar } from './components/TopBar';
import {
  createSafetyEntryInFirestore,
  deleteAllSafetyEntriesFromFirestore,
  deleteSafetyEntryFromFirestore,
  ensureStaffHost,
  subscribeSafetyEntries,
  syncSheetEntriesToFirestore,
  toValidFirestoreId,
  updateSafetyEntryInFirestore,
  verifyStaffHostExists,
} from './services/firestoreSafety';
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
  parseRegistrationQuery,
  type QrPrefillParams,
} from './utils/qrLink';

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

type PendingAction =
  | { type: 'delete_single'; entry: SafetyTrainingEntry }
  | { type: 'delete_all_firestore' }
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

  const [entries, setEntries] = useState<SafetyTrainingEntry[]>([]);
  const [formValues, setFormValues] = useState<SafetyFormValues>(() =>
    buildDefaultFormValues([], initialQuery.prefill)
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

  // Firebase Auth & Firestore state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isLoadingFirestore, setIsLoadingFirestore] = useState(false);
  const [isSavingFirestore, setIsSavingFirestore] = useState(false);
  const [firestoreFeedbackError, setFirestoreFeedbackError] = useState<string | null>(null);
  const [fatalFirestoreError, setFatalFirestoreError] = useState<Error | null>(null);

  // Google Workspace Sheets state
  const [needsAuth, setNeedsAuth] = useState(true);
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
  const entriesRef = useRef<SafetyTrainingEntry[]>([]);
  const hasAutoSuggestedDocRef = useRef(false);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  if (fatalFirestoreError) {
    throw fatalFirestoreError;
  }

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
      tabTitle: string,
      activeUid?: string | null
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

        const uidToUse = activeUid ?? user?.uid;
        if (uidToUse) {
          await syncSheetEntriesToFirestore(
            remoteEntries,
            entriesRef.current,
            uidToUse
          );
        }

        setSheetStatus(
          `ซิงค์ข้อมูลจากชีต "${tabTitle}" ลงฐานข้อมูลเรียบร้อย (${remoteEntries.length} รายการ)`
        );
      } catch (err) {
        if (err instanceof GoogleApiError || !(err instanceof Error && err.message.startsWith('{'))) {
          handleApiError(err, 'ไม่สามารถอ่านข้อมูลจาก Google Sheets ได้');
        } else {
          setFatalFirestoreError(err);
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [handleApiError, user?.uid]
  );

  const loadSpreadsheetDetails = useCallback(
    async (
      token: string,
      spreadsheetId: string,
      preferredTab?: string,
      activeUid?: string | null
    ) => {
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
          await syncFromSheet(token, meta.spreadsheetId, tabToUse, activeUid);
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
    async (token: string, activeUid?: string | null) => {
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
          await loadSpreadsheetDetails(token, targetId, undefined, activeUid);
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
    const unsubscribe = initAuth((authedUser, workspaceToken) => {
      setUser(authedUser);
      setAuthReady(true);
      setFirestoreFeedbackError(null);

      if (authedUser && workspaceToken) {
        setNeedsAuth(false);
        void loadUserSpreadsheets(workspaceToken, authedUser.uid);
      } else {
        setNeedsAuth(true);
      }
    });
    return () => unsubscribe();
  }, [loadUserSpreadsheets]);

  // Firestore real-time subscription gated strictly on auth readiness and user UID
  const uid = user?.uid ?? null;
  const prefillStaffId = qrPrefill.staffId ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setEntries([]);
      setIsLoadingFirestore(false);
      hasAutoSuggestedDocRef.current = false;
      return;
    }

    const isExternalQrAttendee =
      isQrMode && Boolean(prefillStaffId) && prefillStaffId !== uid;

    if (isExternalQrAttendee) {
      setIsLoadingFirestore(false);
      return;
    }

    setIsLoadingFirestore(true);
    void ensureStaffHost(uid).catch((err) => {
      setFatalFirestoreError(err instanceof Error ? err : new Error(String(err)));
    });

    const unsubscribe = subscribeSafetyEntries(
      uid,
      (loadedEntries) => {
        setEntries(loadedEntries);
        setIsLoadingFirestore(false);

        if (!hasAutoSuggestedDocRef.current && !qrPrefill.docNumber) {
          hasAutoSuggestedDocRef.current = true;
          setFormValues((prev) => {
            if (prev.company || prev.attendeeName || prev.shop) return prev;
            const defaultFirst = suggestNextDocNumber([]);
            if (!prev.docNumber || prev.docNumber === defaultFirst) {
              return {
                ...prev,
                docNumber: suggestNextDocNumber(loadedEntries),
              };
            }
            return prev;
          });
        }
      },
      (err) => {
        setIsLoadingFirestore(false);
        setFatalFirestoreError(err);
      }
    );

    return () => unsubscribe();
  }, [authReady, uid, isQrMode, prefillStaffId, qrPrefill.docNumber]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setSheetError(null);
    setFirestoreFeedbackError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setAuthReady(true);
        setNeedsAuth(false);
        await loadUserSpreadsheets(result.accessToken, result.user.uid);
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
    setEntries([]);
    setNeedsAuth(true);
    setSpreadsheets([]);
    setSelectedSpreadsheet(null);
    setSelectedTabTitle('');
    setSheetStatus(null);
    setSheetError(null);
    setFirestoreFeedbackError(null);
    hasAutoSuggestedDocRef.current = false;
  };

  const handleRefreshSpreadsheets = async () => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    await loadUserSpreadsheets(token, user?.uid);
  };

  const handleSelectSpreadsheet = async (spreadsheetId: string) => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    await loadSpreadsheetDetails(token, spreadsheetId, undefined, user?.uid);
  };

  const handleSelectTab = async (tabTitle: string) => {
    setSelectedTabTitle(tabTitle);
    window.localStorage.setItem(LAST_TAB_TITLE_KEY, tabTitle);
    const token = await getAccessToken();
    if (!token || !selectedSpreadsheet) return;
    await syncFromSheet(
      token,
      selectedSpreadsheet.spreadsheetId,
      tabTitle,
      user?.uid
    );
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
    if (!user) {
      setFirestoreFeedbackError(
        'กรุณาเข้าสู่ระบบด้วย Google ก่อนบันทึกข้อมูลลงฐานข้อมูล Firestore'
      );
      return;
    }

    setFirestoreFeedbackError(null);
    setIsSavingFirestore(true);

    try {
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
      let nextEntriesPreview: SafetyTrainingEntry[];
      const existing = editingId
        ? entries.find((item) => item.id === editingId)
        : undefined;

      if (editingId) {
        savedEntry = {
          id: editingId,
          ownerId: existing?.ownerId || user.uid,
          staffId: existing?.staffId || user.uid,
          ...entryFields,
          createdAt: recordedIso,
          expiresAt: expiresAtIso,
          updatedAt: nowIso,
          sheetRowNumber: existing?.sheetRowNumber,
          syncedSpreadsheetId: existing?.syncedSpreadsheetId,
          syncedSheetName: existing?.syncedSheetName,
        };
        await updateSafetyEntryInFirestore(savedEntry);
        nextEntriesPreview = entries.map((item) =>
          item.id === editingId ? savedEntry : item
        );
        setEditingId(null);
      } else {
        let targetStaffId =
          isQrMode && qrPrefill.staffId ? qrPrefill.staffId : user.uid;

        if (targetStaffId !== user.uid) {
          const validHost = await verifyStaffHostExists(targetStaffId);
          if (!validHost) {
            targetStaffId = user.uid;
          }
        }
        if (targetStaffId === user.uid) {
          await ensureStaffHost(user.uid);
        }

        const rawId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `entry_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const id = toValidFirestoreId(rawId);

        const draftEntry: SafetyTrainingEntry = {
          id,
          ownerId: user.uid,
          staffId: targetStaffId,
          ...entryFields,
          createdAt: recordedIso,
          expiresAt: expiresAtIso,
        };
        savedEntry = await createSafetyEntryInFirestore(
          draftEntry,
          user.uid,
          targetStaffId
        );
        nextEntriesPreview = [savedEntry, ...entries];
      }

      setSelectedEntryId(savedEntry.id);

      if (copyAfterSave) {
        const text = formatLineMessage(savedEntry);
        const copied = await copyToClipboard(text);
        setLastSavedFeedback(
          copied
            ? `บันทึกเลขที่ ${savedEntry.docNumber} ลงฐานข้อมูล และคัดลอกข้อความส่ง LINE แล้ว`
            : `บันทึกเลขที่ ${savedEntry.docNumber} ลงฐานข้อมูลเรียบร้อยแล้ว`
        );
        if (copied) {
          setCopiedEntryId(savedEntry.id);
          window.setTimeout(() => setCopiedEntryId(null), 2200);
        }
      } else {
        setLastSavedFeedback(
          `บันทึกเลขที่ ${savedEntry.docNumber} ลงฐานข้อมูลเรียบร้อยแล้ว`
        );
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
          ? qrPrefill.docNumber || suggestNextDocNumber(nextEntriesPreview)
          : suggestNextDocNumber(nextEntriesPreview),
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
    } catch (err) {
      setFatalFirestoreError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsSavingFirestore(false);
    }
  };

  const handleResetForm = () => {
    setEditingId(null);
    setSelectedEntryId(null);
    setFormValues(buildDefaultFormValues(entries, isQrMode ? qrPrefill : undefined));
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

    if (action.type === 'delete_all_firestore') {
      try {
        await deleteAllSafetyEntriesFromFirestore(entries.map((e) => e.id));
        setEditingId(null);
        setSelectedEntryId(null);
        setFormValues(buildDefaultFormValues([]));
      } catch (err) {
        setFatalFirestoreError(err instanceof Error ? err : new Error(String(err)));
      }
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
            await deleteSafetyEntryFromFirestore(target.id);
            await syncFromSheet(
              token,
              selectedSpreadsheet.spreadsheetId,
              selectedTabTitle,
              user?.uid
            );
          } catch (err) {
            if (err instanceof GoogleApiError || !(err instanceof Error && err.message.startsWith('{'))) {
              handleApiError(err, 'ไม่สามารถลบแถวข้อมูลจาก Google Sheets ได้');
            } else {
              setFatalFirestoreError(err);
            }
            return;
          } finally {
            setIsSyncing(false);
          }
          if (editingId === target.id) setEditingId(null);
          if (selectedEntryId === target.id) setSelectedEntryId(null);
          return;
        }
      }

      try {
        await deleteSafetyEntryFromFirestore(target.id);
        if (editingId === target.id) setEditingId(null);
        if (selectedEntryId === target.id) setSelectedEntryId(null);
      } catch (err) {
        setFatalFirestoreError(err instanceof Error ? err : new Error(String(err)));
      }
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
          selectedTabTitle,
          user?.uid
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
          selectedTabTitle,
          user?.uid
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
          selectedTabTitle,
          user?.uid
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
      case 'delete_all_firestore':
        return {
          title: 'ยืนยันการลบข้อมูลทั้งหมดในฐานข้อมูล',
          description: `คุณต้องการลบข้อมูลผู้เข้าอบรมทั้ง ${entries.length} รายการออกจากฐานข้อมูล Firebase Firestore ใช่หรือไม่ (ข้อมูลที่บันทึกไว้ใน Google Sheets จะไม่ถูกลบ)`,
          confirmLabel: 'ลบทั้งหมดในฐานข้อมูล',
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
            ? 'ยืนยันการลบข้อมูลจากฐานข้อมูลและ Google Sheets'
            : 'ยืนยันการลบรายการ',
          description: isSynced
            ? `ต้องการลบรายการของ "${targetLabel}" (เลขที่ ${pendingAction.entry.docNumber}, แถวที่ ${pendingAction.entry.sheetRowNumber}) ออกจากฐานข้อมูล Firestore และ ${sheetDesc} ใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`
            : `คุณต้องการลบรายการของ "${targetLabel}" (เลขที่ ${pendingAction.entry.docNumber}) ออกจากฐานข้อมูล Firestore ใช่หรือไม่?`,
          confirmLabel: isSynced ? 'ลบจากฐานข้อมูลและชีท' : 'ลบรายการนี้',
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
    const nextPrefill: QrPrefillParams = {
      ...prefill,
      staffId: prefill.staffId || user?.uid || undefined,
    };
    setQrPrefill(nextPrefill);
    setQrSubmittedEntry(null);
    setEditingId(null);
    setFormValues(buildDefaultFormValues(entries, nextPrefill));
    setIsQrMode(true);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', 'register');
      if (nextPrefill.staffId) {
        url.searchParams.set('staffId', nextPrefill.staffId);
      }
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
          authReady={authReady}
          isAuthenticated={Boolean(user)}
          isLoggingIn={isLoggingIn}
          isSaving={isSavingFirestore}
          authError={sheetError || firestoreFeedbackError}
          onGoogleLogin={() => void handleLogin()}
          onChange={setFormValues}
          onSubmitRegistration={handleSave}
          onRegisterAnother={() => {
            setQrSubmittedEntry(null);
            setFormValues(buildDefaultFormValues(entries, qrPrefill));
          }}
          onReset={() => setFormValues(buildDefaultFormValues(entries, qrPrefill))}
        />

        <ConfirmDialog
          open={Boolean(dialogConfig)}
          title={dialogConfig?.title || ''}
          description={dialogConfig?.description || ''}
          confirmLabel={dialogConfig?.confirmLabel || 'ยืนยัน'}
          tone={
            pendingAction?.type === 'delete_single' ||
            pendingAction?.type === 'delete_all_firestore'
              ? 'danger'
              : 'primary'
          }
          onConfirm={() => void handleConfirmAction()}
          onCancel={() => setPendingAction(null)}
        />

        <OfflineIndicator />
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
                กรอกข้อมูลผู้เข้าอบรม เก็บถาวรในฐานข้อมูล Firebase Firestore และ Google Sheets (อายุ 6 เดือน) คัดลอกส่ง LINE หรือสร้าง QR Code ให้ผู้เข้าอบรมสแกนลงทะเบียน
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

                <PWAInstallButton />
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

        {/* Firestore Auth Gate Notice when signed out */}
        {authReady && !user && (
          <section
            aria-label="เชื่อมต่อฐานข้อมูล Firebase Firestore"
            className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50/70 p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Database className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  เข้าสู่ระบบเพื่อบันทึกและดึงข้อมูลจาก Firebase Firestore
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  ข้อมูลผู้เข้าอบรมจะถูกเก็บไว้บนฐานข้อมูลคลาวด์อย่างปลอดภัยและซิงค์ข้ามอุปกรณ์ กรุณาเข้าสู่ระบบด้วยบัญชี Google ก่อนใช้งาน
                </p>
              </div>
            </div>
            <div className="shrink-0">
              <GoogleSignInButton onClick={handleLogin} loading={isLoggingIn} />
            </div>
          </section>
        )}

        {firestoreFeedbackError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {firestoreFeedbackError}
          </div>
        )}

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
              selectedTabTitle,
              user?.uid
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
              isSaving={isSavingFirestore}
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
          isLoading={isLoadingFirestore}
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
            setPendingAction({ type: 'delete_all_firestore' })
          }
          onExportCsv={handleExportCsv}
        />
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 pt-2 text-center text-xs text-slate-500 sm:px-6">
        บันทึกข้อมูลลงฐานข้อมูล Firebase Firestore และ Google Sheets พร้อมส่งออกไฟล์ CSV ได้ตลอดเวลา
      </footer>

      <QrCodeModal
        open={isQrModalOpen}
        staffUid={user?.uid}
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
          pendingAction?.type === 'delete_all_firestore'
            ? 'danger'
            : 'primary'
        }
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setPendingAction(null)}
      />

      <OfflineIndicator />
    </div>
  );
}
