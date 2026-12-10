# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Verified Identity & Ownership**: Every write requires an authenticated user with `request.auth.token.email_verified == true`. On creation, `ownerId` MUST strictly equal `request.auth.uid`, and `ownerId`, `staffId`, and `createdAt` are immutable after creation.
2. **Referential Integrity for QR Check-Ins**: A `safety_training_entries` document cannot target an arbitrary `staffId` unless `staffId == request.auth.uid` or `/staff_hosts/{staffId}` exists.
3. **PII Isolation**: `safety_training_entries` contains `attendeePhone` (PII). Both `get` and `list` are restricted to documents where `resource.data.ownerId == request.auth.uid`, `resource.data.staffId == request.auth.uid`, or `isAdmin()`. Blanket `isSignedIn()` reads are strictly forbidden.
4. **Strict Key & Size Constraints**: Unknown/ghost fields are rejected via `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update. All strings enforce exact `minLength`/`maxLength` boundaries matching `firebase-blueprint.json`.
5. **Temporal Integrity**: Server `createdAt` and `updatedAt` timestamps MUST equal `request.time`; client-forged server timestamps are rejected.
6. **Privilege Escalation Prevention**: `/admins/{userId}` is read-only for the owning user or verified admins and completely immutable from client SDKs.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Anonymous client attempts to create a `safety_training_entries` document -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` (even matching admin email) attempts read/write -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User `attacker_uid` sets `ownerId: "victim_uid"` -> `PERMISSION_DENIED`.
4. **Orphaned Staff Reference**: User sets `staffId: "nonexistent_staff_uid"` where no `/staff_hosts/nonexistent_staff_uid` exists -> `PERMISSION_DENIED`.
5. **Ghost / Shadow Field Injection on Create**: Payload adds `isApproved: true` or `role: "admin"` -> `PERMISSION_DENIED`.
6. **Ghost / Shadow Field Injection on Update**: Owner attempts `update` adding `extraFlag: true` -> `PERMISSION_DENIED`.
7. **Immortal Field Tampering**: Owner attempts `update` changing `ownerId`, `staffId`, or `createdAt` -> `PERMISSION_DENIED`.
8. **Client-Forged Server Timestamp**: User passes a fixed `Timestamp` instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Client writes to `/safety_training_entries/invalid$doc*id` or a 200-char ID -> `PERMISSION_DENIED`.
10. **Denial-of-Wallet Resource Poisoning**: Client submits `company` > 160 chars or `note` > 500 chars -> `PERMISSION_DENIED`.
11. **PII Blanket Read / Cross-User Scraping**: Authenticated user `other_uid` runs `get` or `list` on another user's `safety_training_entries` -> `PERMISSION_DENIED`.
12. **Self-Assigned Admin Escalation**: User attempts to create `/admins/{uid}` with `{ role: "admin" }` -> `PERMISSION_DENIED`.
