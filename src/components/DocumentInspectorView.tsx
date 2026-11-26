import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Lock,
  RotateCw,
  ScanText,
  Search,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ExtractedDocumentRecord, ExtractionSchemaTemplate } from '../types';
import {
  documentFieldsToCsv,
  documentToDatabaseJson,
  formatBytes,
  tableToCsv,
  tableToSqlInserts,
  triggerFileDownload,
} from '../utils/exporters';

interface DocumentInspectorViewProps {
  documents: ExtractedDocumentRecord[];
  activeDocument: ExtractedDocumentRecord | null;
  activeSchema?: ExtractionSchemaTemplate;
  onSelectDocument: (docId: string) => void;
  onUpdateDocument: (updated: ExtractedDocumentRecord) => Promise<void>;
  onSaveToCloud: (doc: ExtractedDocumentRecord) => Promise<void>;
  onArchiveDocument: (doc: ExtractedDocumentRecord) => Promise<void>;
  isSignedIn: boolean;
  onGoToUpload: () => void;
}

type InspectorTab = 'tables' | 'fields' | 'json' | 'csv_sql' | 'ocr';

export const DocumentInspectorView: React.FC<DocumentInspectorViewProps> = ({
  documents,
  activeDocument,
  activeSchema,
  onSelectDocument,
  onUpdateDocument,
  onSaveToCloud,
  onArchiveDocument,
  isSignedIn,
  onGoToUpload,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('tables');
  const [selectedTableIndex, setSelectedTableIndex] = useState(0);
  const [sqlTableName, setSqlTableName] = useState('extracted_line_items');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savingCloud, setSavingCloud] = useState(false);
  const [tableSearch, setTableSearch] = useState('');

  // Scanned image preview controls
  const [imgZoom, setImgZoom] = useState(100);
  const [imgRotation, setImgRotation] = useState(0);
  const [imgHighContrast, setImgHighContrast] = useState(false);

  const safeTableIdx =
    activeDocument && activeDocument.tables.length > 0
      ? Math.min(selectedTableIndex, activeDocument.tables.length - 1)
      : 0;

  const activeTable = activeDocument?.tables[safeTableIdx] ?? null;

  useEffect(() => {
    const defaultName =
      activeTable?.title ||
      activeSchema?.targetTableName ||
      'extracted_records';
    setSqlTableName(defaultName);
  }, [activeDocument?.id, activeTable?.title, activeSchema?.targetTableName]);

  const jsonOutput = useMemo(
    () => (activeDocument ? documentToDatabaseJson(activeDocument) : ''),
    [activeDocument]
  );

  const csvTableOutput = useMemo(
    () => (activeTable ? tableToCsv(activeTable) : ''),
    [activeTable]
  );

  const csvFieldsOutput = useMemo(
    () => (activeDocument ? documentFieldsToCsv(activeDocument) : ''),
    [activeDocument]
  );

  const sqlOutput = useMemo(
    () =>
      activeTable
        ? tableToSqlInserts(
            activeTable,
            sqlTableName || activeTable.title,
            activeSchema
          )
        : '-- No table available.',
    [activeTable, sqlTableName, activeSchema]
  );

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  if (!activeDocument) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-base font-semibold text-slate-900">
          No extracted document selected
        </h2>
        <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
          Process a multi-page PDF or scanned image in the Batch Extractor, or open a saved document from your Local or Cloud Vault.
        </p>
        <button
          type="button"
          onClick={onGoToUpload}
          className="mt-5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
        >
          Go to Batch Extractor
        </button>
      </div>
    );
  }

  const isLocked = activeDocument.status === 'archived';
  const isImage = activeDocument.mimeType.startsWith('image/');
  const baseName = activeDocument.fileName.replace(/\.[^.]+$/, '');

  const handleCellEdit = (rowIdx: number, colIdx: number, nextValue: string) => {
    if (isLocked) return;
    const nextTables = activeDocument.tables.map((t, tIdx) => {
      if (tIdx !== safeTableIdx) return t;
      return {
        ...t,
        rows: t.rows.map((r, rIdx) => {
          if (rIdx !== rowIdx) return r;
          const nextCells = [...r.cells];
          nextCells[colIdx] = nextValue;
          return { cells: nextCells };
        }),
      };
    });
    void onUpdateDocument({
      ...activeDocument,
      tables: nextTables,
      status: activeDocument.status === 'processed' ? 'reviewed' : activeDocument.status,
      updatedAtMs: Date.now(),
    });
  };

  const handleFieldEdit = (fieldIdx: number, nextValue: string) => {
    if (isLocked) return;
    const nextFields = activeDocument.fields.map((f, idx) =>
      idx === fieldIdx ? { ...f, value: nextValue } : f
    );
    void onUpdateDocument({
      ...activeDocument,
      fields: nextFields,
      status: activeDocument.status === 'processed' ? 'reviewed' : activeDocument.status,
      updatedAtMs: Date.now(),
    });
  };

  const handleTriggerCloudSave = async () => {
    setSavingCloud(true);
    try {
      await onSaveToCloud(activeDocument);
    } finally {
      setSavingCloud(false);
    }
  };

  const pageRangeLabel =
    activeDocument.startPage && activeDocument.startPage > 1
      ? `Pages ${activeDocument.startPage}–${activeDocument.endPage ?? activeDocument.pageCount} of ${activeDocument.pageCount}`
      : `${activeDocument.pageCount} ${activeDocument.pageCount === 1 ? 'page' : 'pages'}`;

  return (
    <div className="space-y-4">
      {/* Document Selector & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <select
            aria-label="Select extracted document"
            value={activeDocument.id}
            onChange={(e) => {
              setSelectedTableIndex(0);
              onSelectDocument(e.target.value);
            }}
            className="h-9 px-3 text-sm font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-900 max-w-xs truncate focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {documents.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.fileName} ({doc.pageCount}p)
              </option>
            ))}
          </select>

          <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <span className="font-medium text-slate-700 truncate">
              {activeDocument.documentType}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              {pageRangeLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              {formatBytes(activeDocument.fileSizeBytes)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">
              {activeDocument.status === 'archived'
                ? 'Archived (Locked)'
                : activeDocument.status === 'reviewed'
                  ? 'Reviewed'
                  : 'Processed'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSignedIn && (
            <button
              type="button"
              disabled={savingCloud || isLocked}
              onClick={handleTriggerCloudSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {savingCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : activeDocument.savedToCloud ? (
                <Cloud className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 text-slate-400" />
              )}
              {activeDocument.savedToCloud ? 'Synced to Cloud' : 'Save to Cloud Vault'}
            </button>
          )}

          {activeDocument.savedToCloud && !isLocked && (
            <button
              type="button"
              onClick={() => void onArchiveDocument(activeDocument)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" />
              Archive
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                jsonOutput,
                `${baseName}_extracted.json`,
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" />
            JSON
          </button>

          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                activeTable ? csvTableOutput : csvFieldsOutput,
                `${baseName}_extracted.csv`,
                'text/csv;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Split Inspector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left Pane: Source Document Viewer */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[540px]">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/60">
            <span className="text-xs font-semibold text-slate-700 truncate">
              Source Preview
            </span>
            {isImage && activeDocument.localPreviewUrl ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setImgZoom((z) => Math.max(50, z - 25))}
                  aria-label="Zoom out"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-600 w-10 text-center">
                  {imgZoom}%
                </span>
                <button
                  type="button"
                  onClick={() => setImgZoom((z) => Math.min(200, z + 25))}
                  aria-label="Zoom in"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setImgRotation((r) => (r + 90) % 360)}
                  aria-label="Rotate 90 degrees"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setImgHighContrast((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded ${
                    imgHighContrast
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  OCR Filter
                </button>
              </div>
            ) : (
              <span className="text-xs font-mono text-slate-500 truncate max-w-[180px]">
                SHA-256: {activeDocument.fileSha256.slice(0, 12)}…
              </span>
            )}
          </div>

          <div className="flex-1 bg-slate-100/70 flex items-center justify-center overflow-auto p-3">
            {activeDocument.localPreviewUrl ? (
              isImage ? (
                <img
                  src={activeDocument.localPreviewUrl}
                  alt={activeDocument.fileName}
                  referrerPolicy="no-referrer"
                  style={{
                    transform: `scale(${imgZoom / 100}) rotate(${imgRotation}deg)`,
                    filter: imgHighContrast ? 'grayscale(100%) contrast(155%)' : 'none',
                  }}
                  className="max-w-full max-h-[600px] object-contain transition-transform duration-150 bg-white shadow-xs"
                />
              ) : (
                <iframe
                  title={`PDF preview for ${activeDocument.fileName}`}
                  src={activeDocument.localPreviewUrl}
                  className="w-full h-[600px] bg-white rounded-lg border border-slate-200"
                />
              )
            ) : (
              <div className="max-w-sm text-center p-6 bg-white border border-slate-200 rounded-xl">
                <Lock className="w-6 h-6 text-slate-500 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-slate-900">
                  Persisted Structured Record
                </p>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  Source binary stays private on your device. All extracted tables, mapped columns, and page transcripts are preserved in your offline & cloud vaults.
                </p>
                <div className="mt-4 pt-3 border-t border-slate-100 text-left text-xs text-slate-500 space-y-1 font-mono">
                  <div className="truncate">File: {activeDocument.fileName}</div>
                  <div>Pages: {activeDocument.pageCount}</div>
                  <div className="truncate">SHA-256: {activeDocument.fileSha256}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Pane: Extracted Data Review & Export */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[540px]">
          {/* Summary + Segmented Tab Strip */}
          <div className="px-5 pt-4 pb-3 border-b border-slate-200 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-slate-700 leading-relaxed">
                {activeDocument.summary}
              </p>
              {isLocked && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  Archived
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setActiveTab('tables')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'tables'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tables ({activeDocument.tables.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('fields')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'fields'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Fields ({activeDocument.fields.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('json')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'json'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                JSON
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('csv_sql')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'csv_sql'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Supabase SQL & CSV
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ocr')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'ocr'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                OCR Text ({activeDocument.ocrPages.length})
              </button>
            </div>
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-auto p-5">
            {activeTab === 'tables' && (
              <div className="space-y-4">
                {activeDocument.tables.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    No structured tables were detected in this page range. Check the Fields or OCR Text tabs, or adjust Start Page in the Batch Extractor.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {activeDocument.tables.map((tbl, idx) => (
                          <button
                            key={`${tbl.title}-${idx}`}
                            type="button"
                            onClick={() => setSelectedTableIndex(idx)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              idx === safeTableIdx
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {tbl.title} (p.{tbl.pageRange})
                          </button>
                        ))}
                      </div>

                      {activeTable && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopy('table-csv', csvTableOutput)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                          >
                            {copiedKey === 'table-csv' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            Copy CSV
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerFileDownload(
                                csvTableOutput,
                                `${baseName}_${activeTable.title}.csv`,
                                'text/csv;charset=utf-8'
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            Table CSV
                          </button>
                        </div>
                      )}
                    </div>

                    {activeTable && (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                          <span>
                            Format: {activeTable.formatType.replace(/_/g, ' ')} · Pages {activeTable.pageRange} · {activeTable.rows.length} rows
                          </span>
                          <div className="flex items-center gap-3">
                            {activeTable.rows.length > 5 && (
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={tableSearch}
                                  onChange={(e) => setTableSearch(e.target.value)}
                                  placeholder="Filter rows..."
                                  className="h-7 pl-7 pr-2.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                                />
                              </div>
                            )}
                            {!isLocked && (
                              <span>Click any cell to edit</span>
                            )}
                          </div>
                        </div>
                        <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-[440px]">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 z-10">
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                                <th className="py-2 px-3 w-10 text-slate-400 font-mono tabular-nums">
                                  #
                                </th>
                                {activeTable.headers.map((header, hIdx) => (
                                  <th key={hIdx} className="py-2 px-3 whitespace-nowrap">
                                    {header}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {activeTable.rows
                                .map((row, origIdx) => ({ row, origIdx }))
                                .filter(({ row }) => {
                                  const q = tableSearch.trim().toLowerCase();
                                  if (!q) return true;
                                  return row.cells.some((c) =>
                                    c.toLowerCase().includes(q)
                                  );
                                })
                                .map(({ row, origIdx }) => (
                                  <tr key={origIdx} className="hover:bg-slate-50/70">
                                    <td className="py-1.5 px-3 text-slate-400 font-mono tabular-nums">
                                      {origIdx + 1}
                                    </td>
                                    {activeTable.headers.map((_, cIdx) => (
                                      <td key={cIdx} className="py-1 px-2">
                                        <input
                                          type="text"
                                          disabled={isLocked}
                                          value={row.cells[cIdx] ?? ''}
                                          onChange={(e) =>
                                            handleCellEdit(origIdx, cIdx, e.target.value)
                                          }
                                          className="w-full min-w-[110px] px-1.5 py-1 text-xs text-slate-900 bg-transparent rounded hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono tabular-nums disabled:opacity-70"
                                        />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === 'fields' && (
              <div className="space-y-3">
                {activeDocument.fields.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No key-value fields extracted.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-lg overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                          <th className="py-2.5 px-3">Field Key</th>
                          <th className="py-2.5 px-3">Extracted Value</th>
                          <th className="py-2.5 px-3">Type</th>
                          <th className="py-2.5 px-3">Confidence</th>
                          <th className="py-2.5 px-3 text-right">Page</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeDocument.fields.map((field, idx) => (
                          <tr key={`${field.key}-${idx}`} className="hover:bg-slate-50/70">
                            <td className="py-2 px-3 font-mono font-medium text-slate-800 whitespace-nowrap">
                              {field.key}
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                disabled={isLocked}
                                value={field.value}
                                onChange={(e) => handleFieldEdit(idx, e.target.value)}
                                className="w-full min-w-[180px] px-2 py-1 text-xs text-slate-900 bg-transparent rounded hover:bg-white focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 disabled:opacity-70"
                              />
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                              {field.dataType}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  field.confidence === 'high'
                                    ? 'text-emerald-700'
                                    : field.confidence === 'medium'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                }`}
                              >
                                {field.confidence === 'high' ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : (
                                  <Info className="w-3 h-3" />
                                )}
                                {field.confidence}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                              {field.pageNumber}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'json' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    Database-ready normalized JSON payload (records array + header metadata)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy('json', jsonOutput)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      {copiedKey === 'json' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Copy JSON
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          jsonOutput,
                          `${baseName}_extracted.json`,
                          'application/json'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download .json
                    </button>
                  </div>
                </div>
                <pre className="p-4 bg-slate-950 text-slate-100 rounded-lg text-xs font-mono overflow-auto max-h-[460px] leading-relaxed">
                  {jsonOutput}
                </pre>
              </div>
            )}

            {activeTab === 'csv_sql' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-800">
                      {activeTable
                        ? `Table CSV Preview (${activeTable.title})`
                        : 'Fields CSV Preview'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            'csv',
                            activeTable ? csvTableOutput : csvFieldsOutput
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        {copiedKey === 'csv' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy CSV
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerFileDownload(
                            activeTable ? csvTableOutput : csvFieldsOutput,
                            `${baseName}_extracted.csv`,
                            'text/csv;charset=utf-8'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download .csv
                      </button>
                    </div>
                  </div>
                  <pre className="p-3.5 bg-slate-50 border border-slate-200 text-slate-800 rounded-lg text-xs font-mono overflow-auto max-h-48">
                    {activeTable ? csvTableOutput : csvFieldsOutput}
                  </pre>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Database className="w-3.5 h-3.5 text-slate-600" />
                      <span className="text-xs font-semibold text-slate-800">
                        Supabase / PostgreSQL DDL + INSERT
                      </span>
                      <input
                        type="text"
                        aria-label="Target SQL table name"
                        value={sqlTableName}
                        onChange={(e) => setSqlTableName(e.target.value)}
                        placeholder="target_table"
                        className="h-7 px-2 text-xs font-mono bg-white border border-slate-300 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy('sql', sqlOutput)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        {copiedKey === 'sql' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy SQL
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerFileDownload(
                            sqlOutput,
                            `${sqlTableName || baseName}_supabase.sql`,
                            'application/sql;charset=utf-8'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download .sql
                      </button>
                    </div>
                  </div>
                  <pre className="p-3.5 bg-slate-950 text-slate-100 rounded-lg text-xs font-mono overflow-auto max-h-56">
                    {sqlOutput}
                  </pre>
                </div>
              </div>
            )}

            {activeTab === 'ocr' && (
              <div className="space-y-4">
                {activeDocument.ocrPages.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No page transcript recorded.
                  </p>
                ) : (
                  activeDocument.ocrPages.map((page) => (
                    <div
                      key={page.pageNumber}
                      className="border border-slate-200 rounded-lg overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs">
                          <ScanText className="w-3.5 h-3.5 text-slate-500" />
                          <span className="font-semibold text-slate-800 font-mono tabular-nums">
                            Page {page.pageNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">{page.confidenceNote}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(`ocr-${page.pageNumber}`, page.text)
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          {copiedKey === `ocr-${page.pageNumber}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Copy
                        </button>
                      </div>
                      <pre className="p-4 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed bg-white">
                        {page.text}
                      </pre>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
