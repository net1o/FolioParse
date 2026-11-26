# Security Specification & Payload-First Verification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}` and its subcollections (`/documents/{documentId}`, `/schemas/{schemaId}`) is readable, writable, and deletable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Parent Existence (Master Gate)**: Documents and schemas under `/users/{userId}/...` can only be created or modified when the parent `/users/{userId}` profile exists.
3. **Immutable Identity & Temporal Integrity**: `uid`, `ownerId`, `id`, and `createdAt` cannot be changed after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Terminal State Locking**: Once an `ExtractedDocument` reaches `status == 'archived'`, no further client updates are permitted.
5. **Strict Schema Keys & Bounded Payloads**: Shadow fields, oversized strings, oversized arrays, and malformed IDs are rejected via `hasAll` / `hasOnly` and explicit `.size()` / regex checks.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating `/users/userA/documents/doc1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Creating `/users/userA/documents/doc1` with `email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Read/List**: User B listing or reading `/users/userA/documents` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User A creating `/users/userA/documents/doc1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Creating `/users/userA/documents/doc1` with an extra `isAdmin: true` or `shadowKey: "x"` -> `PERMISSION_DENIED`.
6. **Path ID Poisoning**: Creating `/users/userA/documents/../../admin` or a 200-char ID -> `PERMISSION_DENIED`.
7. **Client-Forged Timestamp**: Setting `createdAt` to a past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Owner Tampering**: Updating `ownerId` or `createdAt` on an existing document -> `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Attempting to update `fields` or `tables` after `status == "archived"` -> `PERMISSION_DENIED`.
10. **Oversized Summary / Denial-of-Wallet String**: Sending `summary` with > 2000 characters -> `PERMISSION_DENIED`.
11. **Invalid MIME Type Injection**: Creating a document with `mimeType: "text/html"` or `"application/x-msdownload"` -> `PERMISSION_DENIED`.
12. **Unbounded Array / Type Poisoning**: Sending `tables` with > 30 items or `tables[0]` as a string instead of a map -> `PERMISSION_DENIED`.
