export type SupportedMimeType =
  | 'application/pdf'
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'
  | 'image/tiff';

export type StoragePreference = 'cloud_auto' | 'cloud_manual' | 'session_only';
export type ExportFormat = 'json' | 'csv' | 'sql';
export type DocumentStatus = 'processed' | 'reviewed' | 'archived';
export type OcrMode = 'high_accuracy' | 'fast';

export interface ExtractedField {
  key: string;
  value: string;
  dataType: 'string' | 'number' | 'currency' | 'date' | 'boolean';
  confidence: 'high' | 'medium' | 'low';
  pageNumber: number;
}

export interface TableRow {
  cells: string[];
}

export interface ExtractedTable {
  title: string;
  formatType: 'bordered_grid' | 'borderless_aligned' | 'key_value_matrix' | 'multi_page_ledger';
  pageRange: string;
  headers: string[];
  rows: TableRow[];
}

export interface OcrPage {
  pageNumber: number;
  text: string;
  confidenceNote: string;
}

export interface ExtractedDocumentRecord {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: SupportedMimeType;
  fileSizeBytes: number;
  fileSha256: string;
  pageCount: number;
  startPage?: number;
  endPage?: number;
  schemaPreset: string;
  documentType: string;
  ocrUsed: boolean;
  status: DocumentStatus;
  summary: string;
  fields: ExtractedField[];
  tables: ExtractedTable[];
  ocrPages: OcrPage[];
  savedToCloud: boolean;
  localPreviewUrl?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SchemaFieldDef {
  name: string;
  type: 'string' | 'number' | 'currency' | 'date' | 'boolean';
  description: string;
  required: boolean;
  sourceLabels?: string[];
}

export interface ExtractionSchemaTemplate {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  targetTableName: string;
  defaultStartPage?: number;
  recordDelimiter?: string;
  stripHeaderPattern?: string;
  fields: SchemaFieldDef[];
  isBuiltIn?: boolean;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface BatchQueueItem {
  queueId: string;
  file: File;
  fileName: string;
  mimeType: SupportedMimeType;
  fileSizeBytes: number;
  previewUrl: string;
  stage: 'queued' | 'uploading' | 'parsing' | 'saving' | 'completed' | 'error';
  progressPct: number;
  statusDetail?: string;
  errorMessage?: string;
  documentId?: string;
}

export interface UserWorkspaceProfile {
  uid: string;
  displayName: string;
  storagePreference: StoragePreference;
  defaultExportFormat: ExportFormat;
}
