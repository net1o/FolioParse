import type { ExtractedDocumentRecord, ExtractionSchemaTemplate } from '../types';

const DB_NAME = 'folioparse_offline_vault';
const DB_VERSION = 1;
const DOCS_STORE = 'documents';
const SCHEMAS_STORE = 'schemas';

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DOCS_STORE)) {
        db.createObjectStore(DOCS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SCHEMAS_STORE)) {
        db.createObjectStore(SCHEMAS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadLocalDocuments(): Promise<ExtractedDocumentRecord[]> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(DOCS_STORE, 'readonly');
      const store = tx.objectStore(DOCS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as ExtractedDocumentRecord[]) || [];
        rows.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveLocalDocument(doc: ExtractedDocumentRecord): Promise<void> {
  try {
    const db = await openVaultDb();
    const serializable: ExtractedDocumentRecord = {
      ...doc,
      localPreviewUrl: undefined,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DOCS_STORE, 'readwrite');
      tx.objectStore(DOCS_STORE).put(serializable);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op if storage restricted
  }
}

export async function deleteLocalDocument(docId: string): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DOCS_STORE, 'readwrite');
      tx.objectStore(DOCS_STORE).delete(docId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op
  }
}

export async function loadLocalSchemas(): Promise<ExtractionSchemaTemplate[]> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(SCHEMAS_STORE, 'readonly');
      const req = tx.objectStore(SCHEMAS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as ExtractionSchemaTemplate[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveLocalSchema(schema: ExtractionSchemaTemplate): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SCHEMAS_STORE, 'readwrite');
      tx.objectStore(SCHEMAS_STORE).put(schema);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op
  }
}

export async function deleteLocalSchema(schemaId: string): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SCHEMAS_STORE, 'readwrite');
      tx.objectStore(SCHEMAS_STORE).delete(schemaId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op
  }
}
