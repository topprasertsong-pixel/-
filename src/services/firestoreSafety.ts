import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_TRAINING_TITLE,
  SAFETY_FIELD_LIMITS,
  type SafetyTrainingEntry,
} from '../types/safety';
import { computeExpiryIso } from '../utils/formatters';

const COLLECTION_ENTRIES = 'safety_training_entries';
const COLLECTION_STAFF_HOSTS = 'staff_hosts';

export function toValidFirestoreId(rawId: string): string {
  const cleaned = rawId
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, SAFETY_FIELD_LIMITS.idMaxLength);
  if (cleaned.length > 0 && SAFETY_FIELD_LIMITS.idPattern.test(cleaned)) {
    return cleaned;
  }
  const fallback =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `entry_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return fallback.slice(0, SAFETY_FIELD_LIMITS.idMaxLength);
}

function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function clampRequiredString(
  value: string,
  maxLength: number,
  fallback: string
): string {
  const cleaned = clampString(value, maxLength);
  return cleaned.length > 0 ? cleaned : fallback.slice(0, maxLength);
}

function normalizeIsoTimestamp(value: string | undefined, fallbackIso: string): string {
  const raw = (value || '').trim().slice(0, SAFETY_FIELD_LIMITS.recordedAtMaxLength);
  if (raw.length >= SAFETY_FIELD_LIMITS.recordedAtMinLength) {
    return raw;
  }
  return fallbackIso.slice(0, SAFETY_FIELD_LIMITS.recordedAtMaxLength);
}

function mapDocToEntry(id: string, data: DocumentData): SafetyTrainingEntry {
  const nowIso = new Date().toISOString();
  const serverCreatedIso =
    data.createdAt instanceof Timestamp
      ? data.createdAt.toDate().toISOString()
      : nowIso;
  const serverUpdatedIso =
    data.updatedAt instanceof Timestamp
      ? data.updatedAt.toDate().toISOString()
      : undefined;

  const recordedAt =
    typeof data.recordedAt === 'string' && data.recordedAt.length >= 10
      ? data.recordedAt
      : serverCreatedIso;
  const expiresAt =
    typeof data.expiresAt === 'string' && data.expiresAt.length >= 10
      ? data.expiresAt
      : computeExpiryIso(recordedAt, 6);

  return {
    id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
    staffId: typeof data.staffId === 'string' ? data.staffId : undefined,
    trainingTitle:
      typeof data.trainingTitle === 'string' && data.trainingTitle
        ? data.trainingTitle
        : DEFAULT_TRAINING_TITLE,
    company: typeof data.company === 'string' ? data.company : '',
    docNumber: typeof data.docNumber === 'string' ? data.docNumber : '',
    shop: typeof data.shop === 'string' ? data.shop : '',
    workType: typeof data.workType === 'string' ? data.workType : '',
    attendeeName: typeof data.attendeeName === 'string' ? data.attendeeName : '',
    attendeePhone: typeof data.attendeePhone === 'string' ? data.attendeePhone : '',
    note: typeof data.note === 'string' ? data.note : '',
    createdAt: recordedAt,
    expiresAt,
    updatedAt: serverUpdatedIso,
    sheetRowNumber:
      typeof data.sheetRowNumber === 'number' ? data.sheetRowNumber : undefined,
    syncedSpreadsheetId:
      typeof data.syncedSpreadsheetId === 'string'
        ? data.syncedSpreadsheetId
        : undefined,
    syncedSheetName:
      typeof data.syncedSheetName === 'string' ? data.syncedSheetName : undefined,
  };
}

export async function ensureStaffHost(uid: string): Promise<void> {
  const validUid = toValidFirestoreId(uid);
  const path = `${COLLECTION_STAFF_HOSTS}/${validUid}`;
  const docRef = doc(db, COLLECTION_STAFF_HOSTS, validUid);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ownerId: validUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function verifyStaffHostExists(staffId: string): Promise<boolean> {
  const validStaffId = toValidFirestoreId(staffId);
  const path = `${COLLECTION_STAFF_HOSTS}/${validStaffId}`;
  try {
    const snap = await getDoc(doc(db, COLLECTION_STAFF_HOSTS, validStaffId));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeSafetyEntries(
  uid: string,
  onEntries: (entries: SafetyTrainingEntry[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const validUid = toValidFirestoreId(uid);
  const q = query(
    collection(db, COLLECTION_ENTRIES),
    where('staffId', '==', validUid),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToEntry(docSnap.id, docSnap.data())
      );
      items.sort((a, b) => {
        const tA = new Date(a.createdAt).getTime() || 0;
        const tB = new Date(b.createdAt).getTime() || 0;
        return tB - tA;
      });
      onEntries(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_ENTRIES);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

function buildSanitizedEntryFields(entry: SafetyTrainingEntry) {
  const nowIso = new Date().toISOString();
  const recordedAt = normalizeIsoTimestamp(entry.createdAt, nowIso);
  const expiresAt = normalizeIsoTimestamp(
    entry.expiresAt,
    computeExpiryIso(recordedAt, 6)
  );

  return {
    trainingTitle: clampRequiredString(
      entry.trainingTitle,
      SAFETY_FIELD_LIMITS.trainingTitleMaxLength,
      DEFAULT_TRAINING_TITLE
    ),
    company: clampRequiredString(
      entry.company,
      SAFETY_FIELD_LIMITS.companyMaxLength,
      '-'
    ),
    docNumber: clampRequiredString(
      entry.docNumber,
      SAFETY_FIELD_LIMITS.docNumberMaxLength,
      '-'
    ),
    shop: clampRequiredString(entry.shop, SAFETY_FIELD_LIMITS.shopMaxLength, '-'),
    workType: clampRequiredString(
      entry.workType,
      SAFETY_FIELD_LIMITS.workTypeMaxLength,
      '-'
    ),
    attendeeName: clampRequiredString(
      entry.attendeeName,
      SAFETY_FIELD_LIMITS.attendeeNameMaxLength,
      '-'
    ),
    attendeePhone: clampString(
      entry.attendeePhone || '',
      SAFETY_FIELD_LIMITS.attendeePhoneMaxLength
    ),
    note: clampString(entry.note || '', SAFETY_FIELD_LIMITS.noteMaxLength),
    recordedAt,
    expiresAt,
  };
}

function buildValidSheetMeta(entry: SafetyTrainingEntry): {
  sheetRowNumber?: number;
  syncedSpreadsheetId?: string;
  syncedSheetName?: string;
} {
  const row =
    typeof entry.sheetRowNumber === 'number'
      ? Math.floor(entry.sheetRowNumber)
      : undefined;
  const spreadsheetId = clampString(
    entry.syncedSpreadsheetId || '',
    SAFETY_FIELD_LIMITS.syncedSpreadsheetIdMaxLength
  );
  const sheetName = clampString(
    entry.syncedSheetName || '',
    SAFETY_FIELD_LIMITS.syncedSheetNameMaxLength
  );

  if (
    row !== undefined &&
    row >= SAFETY_FIELD_LIMITS.sheetRowNumberMin &&
    row <= SAFETY_FIELD_LIMITS.sheetRowNumberMax &&
    spreadsheetId.length > 0 &&
    SAFETY_FIELD_LIMITS.idPattern.test(spreadsheetId) &&
    sheetName.length > 0
  ) {
    return {
      sheetRowNumber: row,
      syncedSpreadsheetId: spreadsheetId,
      syncedSheetName: sheetName,
    };
  }
  return {};
}

export async function createSafetyEntryInFirestore(
  entry: SafetyTrainingEntry,
  ownerId: string,
  staffId: string
): Promise<SafetyTrainingEntry> {
  const validId = toValidFirestoreId(entry.id);
  const validOwnerId = toValidFirestoreId(ownerId);
  const validStaffId = toValidFirestoreId(staffId);
  const path = `${COLLECTION_ENTRIES}/${validId}`;

  const fields = buildSanitizedEntryFields(entry);
  const sheetMeta = buildValidSheetMeta(entry);

  try {
    await setDoc(doc(db, COLLECTION_ENTRIES, validId), {
      ownerId: validOwnerId,
      staffId: validStaffId,
      ...fields,
      ...sheetMeta,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...entry,
      id: validId,
      ownerId: validOwnerId,
      staffId: validStaffId,
      ...fields,
      createdAt: fields.recordedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSafetyEntryInFirestore(
  entry: SafetyTrainingEntry
): Promise<void> {
  const validId = toValidFirestoreId(entry.id);
  const path = `${COLLECTION_ENTRIES}/${validId}`;
  const fields = buildSanitizedEntryFields(entry);

  try {
    await updateDoc(doc(db, COLLECTION_ENTRIES, validId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncSheetEntriesToFirestore(
  remoteEntries: SafetyTrainingEntry[],
  existingEntries: SafetyTrainingEntry[],
  uid: string
): Promise<void> {
  const validUid = toValidFirestoreId(uid);
  const existingById = new Map(existingEntries.map((item) => [item.id, item]));

  const pendingOps: Array<() => void> = [];
  let batch = writeBatch(db);
  let opCount = 0;

  const commitIfNeeded = async (force: boolean) => {
    if (opCount >= 400 || (force && opCount > 0)) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  try {
    for (const remote of remoteEntries) {
      const validId = toValidFirestoreId(remote.id);
      const existing = existingById.get(validId) || existingById.get(remote.id);
      const sheetMeta = buildValidSheetMeta(remote);

      if (existing) {
        const unchanged =
          existing.sheetRowNumber === sheetMeta.sheetRowNumber &&
          existing.syncedSpreadsheetId === sheetMeta.syncedSpreadsheetId &&
          existing.syncedSheetName === sheetMeta.syncedSheetName;
        if (unchanged || !sheetMeta.sheetRowNumber) {
          continue;
        }
        const docRef = doc(db, COLLECTION_ENTRIES, validId);
        pendingOps.push(() => {
          batch.update(docRef, {
            ...sheetMeta,
            updatedAt: serverTimestamp(),
          });
        });
      } else {
        const fields = buildSanitizedEntryFields(remote);
        const docRef = doc(db, COLLECTION_ENTRIES, validId);
        pendingOps.push(() => {
          batch.set(docRef, {
            ownerId: validUid,
            staffId: validUid,
            ...fields,
            ...sheetMeta,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }
    }

    for (const applyOp of pendingOps) {
      applyOp();
      opCount += 1;
      await commitIfNeeded(false);
    }
    await commitIfNeeded(true);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLLECTION_ENTRIES);
  }
}

export async function deleteSafetyEntryFromFirestore(
  entryId: string
): Promise<void> {
  const validId = toValidFirestoreId(entryId);
  const path = `${COLLECTION_ENTRIES}/${validId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_ENTRIES, validId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllSafetyEntriesFromFirestore(
  entryIds: string[]
): Promise<void> {
  if (entryIds.length === 0) return;
  try {
    for (let i = 0; i < entryIds.length; i += 400) {
      const chunk = entryIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const id of chunk) {
        const validId = toValidFirestoreId(id);
        batch.delete(doc(db, COLLECTION_ENTRIES, validId));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, COLLECTION_ENTRIES);
  }
}
