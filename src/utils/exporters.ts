import type {
  ExtractedDocumentRecord,
  ExtractedTable,
  ExtractionSchemaTemplate,
} from '../types';

export function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function tableToCsv(table: ExtractedTable): string {
  const lines: string[] = [];
  lines.push(table.headers.map(escapeCsvCell).join(','));
  for (const row of table.rows) {
    const padded = table.headers.map((_, idx) => escapeCsvCell(row.cells[idx] ?? ''));
    lines.push(padded.join(','));
  }
  return lines.join('\r\n');
}

export function documentFieldsToCsv(doc: ExtractedDocumentRecord): string {
  const headers = [
    'file_name',
    'document_type',
    'field_key',
    'field_value',
    'data_type',
    'confidence',
    'page_number',
  ];
  const lines = [headers.join(',')];
  for (const f of doc.fields) {
    lines.push(
      [
        escapeCsvCell(doc.fileName),
        escapeCsvCell(doc.documentType),
        escapeCsvCell(f.key),
        escapeCsvCell(f.value),
        escapeCsvCell(f.dataType),
        escapeCsvCell(f.confidence),
        String(f.pageNumber),
      ].join(',')
    );
  }
  return lines.join('\r\n');
}

export function tableToRecordsArray(table: ExtractedTable): Array<Record<string, string>> {
  return table.rows.map((row) => {
    const obj: Record<string, string> = {};
    table.headers.forEach((h, idx) => {
      obj[h] = row.cells[idx] ?? '';
    });
    return obj;
  });
}

export function documentToDatabaseJson(doc: ExtractedDocumentRecord): string {
  const fieldRecord: Record<string, string> = {};
  for (const f of doc.fields) {
    fieldRecord[f.key] = f.value;
  }

  const normalizedTables = doc.tables.map((t) => ({
    tableName: t.title,
    formatType: t.formatType,
    pageRange: t.pageRange,
    columns: t.headers,
    records: tableToRecordsArray(t),
  }));

  return JSON.stringify(
    {
      documentId: doc.id,
      fileName: doc.fileName,
      fileSha256: doc.fileSha256,
      pageCount: doc.pageCount,
      startPage: doc.startPage ?? 1,
      endPage: doc.endPage ?? doc.pageCount,
      documentType: doc.documentType,
      schemaPreset: doc.schemaPreset,
      ocrUsed: doc.ocrUsed,
      status: doc.status,
      summary: doc.summary,
      record: fieldRecord,
      fields: doc.fields,
      tables: normalizedTables,
      ocrPages: doc.ocrPages,
    },
    null,
    2
  );
}

export function batchDocumentsToJson(docs: ExtractedDocumentRecord[]): string {
  const parsed = docs.map((d) => JSON.parse(documentToDatabaseJson(d)));
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      documentCount: docs.length,
      documents: parsed,
    },
    null,
    2
  );
}

export function batchDocumentsToMergedCsv(docs: ExtractedDocumentRecord[]): string {
  const keySet = new Set<string>();
  for (const d of docs) {
    for (const f of d.fields) {
      keySet.add(f.key);
    }
  }
  const dynamicKeys = Array.from(keySet);
  const headers = [
    'document_id',
    'file_name',
    'document_type',
    'page_count',
    'status',
    ...dynamicKeys,
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const d of docs) {
    const map = new Map<string, string>();
    for (const f of d.fields) {
      if (!map.has(f.key)) {
        map.set(f.key, f.value);
      }
    }
    const row = [
      d.id,
      d.fileName,
      d.documentType,
      String(d.pageCount),
      d.status,
      ...dynamicKeys.map((k) => map.get(k) ?? ''),
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}

function sqlIdent(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9_]/g, '_').replace(/^(\d)/, '_$1');
  return cleaned.toLowerCase() || 'col';
}

function sqlLiteral(val: string, fieldType?: string): string {
  const trimmed = String(val ?? '').trim();
  if (!trimmed) return 'NULL';
  if (fieldType === 'number' && /^-?\d+$/.test(trimmed)) {
    return trimmed;
  }
  if (fieldType === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `'${trimmed}'`;
  }
  return `'${trimmed.replace(/'/g, "''")}'`;
}

function postgresColumnType(fieldType?: string): string {
  switch (fieldType) {
    case 'number':
      return 'INTEGER';
    case 'currency':
      return 'TEXT';
    case 'date':
      return 'DATE';
    case 'boolean':
      return 'BOOLEAN';
    default:
      return 'TEXT';
  }
}

export function tableToSqlInserts(
  table: ExtractedTable,
  targetTableName = 'extracted_line_items',
  schema?: ExtractionSchemaTemplate
): string {
  if (table.headers.length === 0) {
    return '-- No columns available to generate Supabase PostgreSQL SQL.';
  }
  const safeTable = sqlIdent(targetTableName || table.title);
  const typeMap = new Map<string, string>();
  for (const f of schema?.fields ?? []) {
    typeMap.set(f.name.toLowerCase(), f.type);
  }

  const ddlCols = table.headers.map((h) => {
    const col = sqlIdent(h);
    const pgType = postgresColumnType(typeMap.get(col));
    return `  ${col} ${pgType}`;
  });

  const ddl = [
    `-- Supabase / PostgreSQL Schema & Seed Script`,
    `CREATE TABLE IF NOT EXISTS public.${safeTable} (`,
    `  id BIGSERIAL PRIMARY KEY,`,
    ...ddlCols.map((c) => `${c},`),
    `  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
    `);`,
  ].join('\n');

  if (table.rows.length === 0) {
    return ddl;
  }

  const cols = table.headers.map(sqlIdent).join(', ');
  const valuesLines = table.rows.map((r) => {
    const vals = table.headers.map((h, idx) =>
      sqlLiteral(r.cells[idx] ?? '', typeMap.get(sqlIdent(h)))
    );
    return `  (${vals.join(', ')})`;
  });

  return `${ddl}\n\nINSERT INTO public.${safeTable} (${cols})\nVALUES\n${valuesLines.join(',\n')};`;
}

export function triggerFileDownload(
  content: string,
  fileName: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
