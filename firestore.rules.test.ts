/**
 * Security Rules Specification Tests (Dirty Dozen Adversarial Suite)
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing when Java/Emulator is available.
 */
import fs from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore';

const PROJECT_ID = 'gen-lang-client-0017169582';
const DATABASE_ID = 'ai-studio-486fed9a-d591-4302-b614-cece23c1bf08';

function validEntryPayload(uid: string, staffId = uid) {
  return {
    ownerId: uid,
    staffId,
    trainingTitle: 'อบรมความปลอดภัย',
    company: 'บริษัท ทดสอบ จำกัด',
    docNumber: '001/2569',
    shop: 'โซน A',
    workType: 'งานทั่วไป',
    attendeeName: 'สมชาย ใจดี',
    attendeePhone: '081-234-5678',
    note: '',
    recordedAt: '2026-12-09T10:00:00.000Z',
    expiresAt: '2027-06-09T10:00:00.000Z',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function runDirtyDozenSecuritySuite(): Promise<void> {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  try {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore(DATABASE_ID);
      await setDoc(doc(db, 'staff_hosts', 'staff_1'), {
        ownerId: 'staff_1',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'safety_training_entries', 'victim_entry_1'), {
        ownerId: 'staff_1',
        staffId: 'staff_1',
        trainingTitle: 'อบรมความปลอดภัย',
        company: 'บริษัท ตัวอย่าง',
        docNumber: '001/2569',
        shop: 'ร้าน A',
        workType: 'งานไฟฟ้า',
        attendeeName: 'ผู้เข้าอบรม 1',
        attendeePhone: '089-999-9999',
        note: '',
        recordedAt: '2026-12-09T09:00:00.000Z',
        expiresAt: '2027-06-09T09:00:00.000Z',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });

    const unauthDb = testEnv.unauthenticatedContext().firestore(DATABASE_ID);
    const unverifiedDb = testEnv.authenticatedContext('unverified_1', {
      email: 'topprasertsong@gmail.com',
      email_verified: false,
    }).firestore(DATABASE_ID);
    const staffDb = testEnv.authenticatedContext('staff_1', {
      email: 'staff1@example.com',
      email_verified: true,
    }).firestore(DATABASE_ID);
    const attackerDb = testEnv.authenticatedContext('attacker_1', {
      email: 'attacker@example.com',
      email_verified: true,
    }).firestore(DATABASE_ID);

    // 1. Unauthenticated Create -> FAIL
    await assertFails(setDoc(doc(unauthDb, 'safety_training_entries', 'e1'), validEntryPayload('anon')));

    // 2. Email Spoofing (email_verified: false) -> FAIL
    await assertFails(getDoc(doc(unverifiedDb, 'safety_training_entries', 'victim_entry_1')));

    // 3. Identity Spoofing (ownerId != auth.uid) -> FAIL
    await assertFails(setDoc(doc(attackerDb, 'safety_training_entries', 'e3'), validEntryPayload('staff_1', 'staff_1')));

    // 4. Orphaned Staff Reference -> FAIL
    await assertFails(setDoc(doc(attackerDb, 'safety_training_entries', 'e4'), validEntryPayload('attacker_1', 'missing_staff')));

    // 5. Ghost Field on Create -> FAIL
    await assertFails(setDoc(doc(staffDb, 'safety_training_entries', 'e5'), {
      ...validEntryPayload('staff_1'),
      isApproved: true,
    }));

    // 6. Ghost Field on Update -> FAIL
    await assertFails(updateDoc(doc(staffDb, 'safety_training_entries', 'victim_entry_1'), {
      note: 'ok',
      ghostField: 'bad',
      updatedAt: serverTimestamp(),
    }));

    // 7. Immortal Field Tampering -> FAIL
    await assertFails(updateDoc(doc(staffDb, 'safety_training_entries', 'victim_entry_1'), {
      ownerId: 'attacker_1',
      updatedAt: serverTimestamp(),
    }));

    // 8. Client-Forged Timestamp -> FAIL
    await assertFails(setDoc(doc(staffDb, 'safety_training_entries', 'e8'), {
      ...validEntryPayload('staff_1'),
      createdAt: Timestamp.fromMillis(1000),
    }));

    // 9. ID Poisoning -> FAIL
    await assertFails(setDoc(doc(staffDb, 'safety_training_entries', 'bad$id!'), validEntryPayload('staff_1')));

    // 10. Value / Resource Poisoning (oversized company) -> FAIL
    await assertFails(setDoc(doc(staffDb, 'safety_training_entries', 'e10'), {
      ...validEntryPayload('staff_1'),
      company: 'x'.repeat(200),
    }));

    // 11. PII Blanket Read / Cross-User Scraping -> FAIL
    await assertFails(getDoc(doc(attackerDb, 'safety_training_entries', 'victim_entry_1')));
    await assertFails(getDocs(query(collection(attackerDb, 'safety_training_entries'), where('staffId', '==', 'staff_1'))));

    // 12. Self-Assigned Admin Escalation -> FAIL
    await assertFails(setDoc(doc(attackerDb, 'admins', 'attacker_1'), {
      role: 'admin',
      createdAt: serverTimestamp(),
    }));

    // Positive sanity checks: Staff read/create & QR attendee create for valid staff_1 -> SUCCEED
    await assertSucceeds(getDoc(doc(staffDb, 'safety_training_entries', 'victim_entry_1')));
    await assertSucceeds(setDoc(doc(attackerDb, 'safety_training_entries', 'qr_ok_1'), validEntryPayload('attacker_1', 'staff_1')));
  } finally {
    await testEnv.cleanup();
  }
}
