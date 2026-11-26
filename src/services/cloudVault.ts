import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  DocumentStatus,
  ExportFormat,
  ExtractedDocumentRecord,
  ExtractionSchemaTemplate,
  StoragePreference,
  UserWorkspaceProfile,
} from '../types';

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const TABLE_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return ID_PATTERN.test(cleaned) ? cleaned : `doc_${Date.now()}`;
}

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export async function ensureUserProfile(user: User): Promise<UserWorkspaceProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: user.uid,
        displayName: String(data.displayName || user.displayName || 'Workspace User').slice(0, 100),
        storagePreference: (data.storagePreference as StoragePreference) || 'cloud_auto',
        defaultExportFormat: (data.defaultExportFormat as ExportFormat) || 'json',
      };
    }

    const displayName = (user.displayName || user.email?.split('@')[0] || 'Workspace User')
      .trim()
      .slice(0, 100);

    const newProfile = {
      uid: user.uid,
      displayName: displayName || 'Workspace User',
      storagePreference: 'cloud_auto' as StoragePreference,
      defaultExportFormat: 'json' as ExportFormat,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);
    return {
      uid: user.uid,
      displayName: newProfile.displayName,
      storagePreference: newProfile.storagePreference,
      defaultExportFormat: newProfile.defaultExportFormat,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  userId: string,
  updates: {
    displayName?: string;
    storagePreference?: StoragePreference;
    defaultExportFormat?: ExportFormat;
  }
): Promise<void> {
  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      payload.displayName = updates.displayName.trim().slice(0, 100) || 'Workspace User';
    }
    if (updates.storagePreference !== undefined) {
      payload.storagePreference = updates.storagePreference;
    }
    if (updates.defaultExportFormat !== undefined) {
      payload.defaultExportFormat = updates.defaultExportFormat;
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToCloudDocuments(
  userId: string,
  onData: (docs: ExtractedDocumentRecord[]) => void
): Unsubscribe {
  const path = `users/${userId}/documents`;
  const q = query(
    collection(db, 'users', userId, 'documents'),
    where('ownerId', '==', userId),
    orderBy('updatedAt', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ExtractedDocumentRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || userId),
          fileName: String(data.fileName || 'Untitled'),
          mimeType: data.mimeType || 'application/pdf',
          fileSizeBytes: Number(data.fileSizeBytes || 1),
          fileSha256: String(data.fileSha256 || ''),
          pageCount: Number(data.pageCount || 1),
          schemaPreset: String(data.schemaPreset || 'auto'),
          documentType: String(data.documentType || 'Document'),
          ocrUsed: Boolean(data.ocrUsed),
          status: (data.status as DocumentStatus) || 'processed',
          summary: String(data.summary || ''),
          fields: Array.isArray(data.fields) ? data.fields : [],
          tables: Array.isArray(data.tables) ? data.tables : [],
          ocrPages: Array.isArray(data.ocrPages) ? data.ocrPages : [],
          savedToCloud: true,
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveDocumentToCloud(
  userId: string,
  record: ExtractedDocumentRecord
): Promise<ExtractedDocumentRecord> {
  const docId = sanitizeId(record.id);
  const path = `users/${userId}/documents/${docId}`;
  const ref = doc(db, 'users', userId, 'documents', docId);

  const safeSha = SHA256_PATTERN.test(record.fileSha256)
    ? record.fileSha256
    : '0'.repeat(64);

  const payload = {
    id: docId,
    ownerId: userId,
    fileName: record.fileName.trim().slice(0, 255) || 'document.pdf',
    mimeType: record.mimeType,
    fileSizeBytes: Math.min(Math.max(Math.round(record.fileSizeBytes), 1), 52428800),
    fileSha256: safeSha,
    pageCount: Math.min(Math.max(Math.round(record.pageCount), 1), 500),
    schemaPreset: record.schemaPreset.trim().slice(0, 64) || 'auto',
    documentType: record.documentType.trim().slice(0, 80) || 'Document',
    ocrUsed: Boolean(record.ocrUsed),
    status: record.status === 'archived' ? 'processed' : record.status,
    summary: record.summary.trim().slice(0, 2000),
    fields: record.fields.slice(0, 150),
    tables: record.tables.slice(0, 30),
    ocrPages: record.ocrPages.slice(0, 50),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        fields: payload.fields,
        tables: payload.tables,
        summary: payload.summary,
        documentType: payload.documentType,
        status: record.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, payload);
    }

    return {
      ...record,
      id: docId,
      ownerId: userId,
      savedToCloud: true,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudDocumentContent(
  userId: string,
  record: ExtractedDocumentRecord
): Promise<void> {
  const docId = sanitizeId(record.id);
  const path = `users/${userId}/documents/${docId}`;
  const ref = doc(db, 'users', userId, 'documents', docId);
  try {
    await updateDoc(ref, {
      fields: record.fields.slice(0, 150),
      tables: record.tables.slice(0, 30),
      summary: record.summary.trim().slice(0, 2000),
      documentType: record.documentType.trim().slice(0, 80) || 'Document',
      status: record.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudDocumentStatus(
  userId: string,
  documentId: string,
  status: DocumentStatus
): Promise<void> {
  const docId = sanitizeId(documentId);
  const path = `users/${userId}/documents/${docId}`;
  const ref = doc(db, 'users', userId, 'documents', docId);
  try {
    await updateDoc(ref, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudDocument(
  userId: string,
  documentId: string
): Promise<void> {
  const docId = sanitizeId(documentId);
  const path = `users/${userId}/documents/${docId}`;
  const ref = doc(db, 'users', userId, 'documents', docId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToCloudSchemas(
  userId: string,
  onData: (schemas: ExtractionSchemaTemplate[]) => void
): Unsubscribe {
  const path = `users/${userId}/schemas`;
  const q = query(
    collection(db, 'users', userId, 'schemas'),
    where('ownerId', '==', userId),
    orderBy('updatedAt', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ExtractionSchemaTemplate[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || userId),
          name: String(data.name || 'Custom Schema'),
          description: String(data.description || ''),
          targetTableName: String(data.targetTableName || 'extracted_records'),
          fields: Array.isArray(data.fields) ? data.fields : [],
          isBuiltIn: false,
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveSchemaToCloud(
  userId: string,
  schema: ExtractionSchemaTemplate
): Promise<void> {
  const schemaId = sanitizeId(schema.id);
  const path = `users/${userId}/schemas/${schemaId}`;
  const ref = doc(db, 'users', userId, 'schemas', schemaId);
  const safeTableName = TABLE_NAME_PATTERN.test(schema.targetTableName)
    ? schema.targetTableName.slice(0, 64)
    : 'extracted_records';

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: schema.name.trim().slice(0, 100) || 'Custom Schema',
        description: schema.description.trim().slice(0, 500),
        targetTableName: safeTableName,
        fields: schema.fields.slice(0, 50),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: schemaId,
        ownerId: userId,
        name: schema.name.trim().slice(0, 100) || 'Custom Schema',
        description: schema.description.trim().slice(0, 500),
        targetTableName: safeTableName,
        fields: schema.fields.slice(0, 50),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudSchema(
  userId: string,
  schemaId: string
): Promise<void> {
  const safeId = sanitizeId(schemaId);
  const path = `users/${userId}/schemas/${safeId}`;
  const ref = doc(db, 'users', userId, 'schemas', safeId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
