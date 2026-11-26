/**
 * Security Rule Invariant Specification & Payload Matrix (Dirty Dozen)
 * Validates the payload constraints enforced by firestore.rules.
 */

export interface AdversarialTestCase {
  name: string;
  targetPath: string;
  operation: 'create' | 'update' | 'get' | 'list';
  expectedResult: 'PERMISSION_DENIED';
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
}

export const dirtyDozenPayloads: AdversarialTestCase[] = [
  {
    name: '1. Unauthenticated Write',
    targetPath: '/users/userA/documents/doc1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: null,
    payload: { id: 'doc1', ownerId: 'userA' },
  },
  {
    name: '2. Unverified Email Write',
    targetPath: '/users/userA/documents/doc1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: false },
    payload: { id: 'doc1', ownerId: 'userA' },
  },
  {
    name: '3. Cross-Tenant List',
    targetPath: '/users/userA/documents',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userB', emailVerified: true },
  },
  {
    name: '4. Identity Spoofing on Create',
    targetPath: '/users/userA/documents/doc1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
    payload: { id: 'doc1', ownerId: 'userB' },
  },
  {
    name: '5. Shadow Field Injection',
    targetPath: '/users/userA/documents/doc1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
    payload: { id: 'doc1', ownerId: 'userA', isAdmin: true },
  },
  {
    name: '6. Path ID Poisoning',
    targetPath: `/users/userA/documents/${'a'.repeat(200)}`,
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
  },
  {
    name: '7. Client-Forged Timestamp',
    targetPath: '/users/userA/documents/doc1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
    payload: { id: 'doc1', ownerId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    name: '8. Immutable Owner Tampering',
    targetPath: '/users/userA/documents/doc1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
    payload: { ownerId: 'userB' },
  },
  {
    name: '9. Terminal State Mutation after Archived',
    targetPath: '/users/userA/documents/doc1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
    payload: { summary: 'tampered after archive' },
  },
  {
    name: '10. Oversized Summary String',
    targetPath: '/users/userA/documents/doc1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
    payload: { summary: 'x'.repeat(2001) },
  },
  {
    name: '11. Invalid MIME Type Injection',
    targetPath: '/users/userA/documents/doc1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
    payload: { mimeType: 'text/html' },
  },
  {
    name: '12. Type Poisoning in Tables Array',
    targetPath: '/users/userA/documents/doc1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    auth: { uid: 'userA', emailVerified: true },
    payload: { tables: ['not-a-map'] },
  },
];
