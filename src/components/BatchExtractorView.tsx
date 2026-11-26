import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderUp,
  Image as ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  BatchQueueItem,
  ExtractedDocumentRecord,
  ExtractionSchemaTemplate,
  OcrMode,
  StoragePreference,
} from '../types';
import { formatBytes } from '../utils/exporters';

interface BatchExtractorViewProps {
  queue: BatchQueueItem[];
  completedDocs: ExtractedDocumentRecord[];
  schemas: ExtractionSchemaTemplate[];
  selectedSchemaId: string;
  onSelectSchemaId: (id: string) => void;
  startPage: number;
  onChangeStartPage: (val: number) => void;
  endPage: string;
  onChangeEndPage: (val: string) => void;
  ocrMode: OcrMode;
  onChangeOcrMode: (mode: OcrMode) => void;
  enhanceScanContrast: boolean;
  onToggleEnhanceScanContrast: (enabled: boolean) => void;
  normalizeDates: boolean;
  onToggleNormalizeDates: (enabled: boolean) => void;
  concurrency: number;
  onChangeConcurrency: (val: number) => void;
  storagePreference: StoragePreference;
  isSignedIn: boolean;
  isProcessingBatch: boolean;
  onEnqueueFiles: (files: File[]) => void;
  onLoadSample: (
    sampleId:
      | 'trademark-journal-24p'
      | 'freight-invoice-3p'
      | 'quarterly-ledger-2p'
      | 'scanned-receipt-ocr'
      | 'all'
  ) => void;
  loadingSampleId: string | null;
  onStartBatch: () => void;
  onRetryItem: (queueId: string) => void;
  onRemoveQueueItem: (queueId: string) => void;
  onClearCompleted: () => void;
  onInspectDocument: (docId: string) => void;
  onExportBatchJson: () => void;
  onExportBatchCsv: () => void;
}

export const BatchExtractorView: React.FC<BatchExtractorViewProps> = ({
  queue,
  completedDocs,
  schemas,
  selectedSchemaId,
  onSelectSchemaId,
  startPage,
  onChangeStartPage,
  endPage,
  onChangeEndPage,
  ocrMode,
  onChangeOcrMode,
  enhanceScanContrast,
  onToggleEnhanceScanContrast,
  normalizeDates,
  onToggleNormalizeDates,
  concurrency,
  onChangeConcurrency,
  storagePreference,
  isSignedIn,
  isProcessingBatch,
  onEnqueueFiles,
  onLoadSample,
  loadingSampleId,
  onStartBatch,
  onRetryItem,
  onRemoveQueueItem,
  onClearCompleted,
  onInspectDocument,
  onExportBatchJson,
  onExportBatchCsv,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const selectedSchema = schemas.find((s) => s.id === selectedSchemaId) ?? schemas[0];
  const queuedCount = queue.filter((q) => q.stage === 'queued').length;
  const activeCount = queue.filter(
    (q) => q.stage === 'uploading' || q.stage === 'parsing' || q.stage === 'saving'
  ).length;
  const completedQueueCount = queue.filter((q) => q.stage === 'completed').length;
  const errorCount = queue.filter((q) => q.stage === 'error').length;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length > 0) {
      onEnqueueFiles(dropped);
    }
  };

  const stageLabel = (item: BatchQueueItem) => {
    switch (item.stage) {
      case 'queued':
        return 'Queued';
      case 'uploading':
        return item.statusDetail || 'Loading file';
      case 'parsing':
        return item.statusDetail || 'Parsing pages & tables';
      case 'saving':
        return 'Saving to Vault';
      case 'completed':
        return 'Extracted';
      case 'error':
        return 'Failed';
    }
  };

  return (
    <div className="space-y-6">
      {/* Configuration Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-2 lg:col-span-4">
            <label
              htmlFor="schema-preset-select"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Target Extraction Schema
            </label>
            <select
              id="schema-preset-select"
              value={selectedSchemaId}
              onChange={(e) => onSelectSchemaId(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            >
              {schemas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.targetTableName})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="start-page-input"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Start Page
            </label>
            <input
              id="start-page-input"
              type="number"
              min={1}
              value={startPage}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                onChangeStartPage(Number.isFinite(parsed) && parsed >= 1 ? parsed : 1);
              }}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="end-page-input"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              End Page
            </label>
            <input
              id="end-page-input"
              type="number"
              min={startPage}
              value={endPage}
              onChange={(e) => onChangeEndPage(e.target.value)}
              placeholder="All"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="lg:col-span-2">
            <span className="block text-xs font-medium text-slate-600 mb-1.5">
              Offline OCR Mode
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg h-10">
              <button
                type="button"
                onClick={() => onChangeOcrMode('high_accuracy')}
                className={`text-xs font-medium rounded-md transition-colors whitespace-nowrap px-2 ${
                  ocrMode === 'high_accuracy'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Accurate
              </button>
              <button
                type="button"
                onClick={() => onChangeOcrMode('fast')}
                className={`text-xs font-medium rounded-md transition-colors whitespace-nowrap px-2 ${
                  ocrMode === 'fast'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Fast
              </button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="batch-concurrency"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Batch Workers
            </label>
            <select
              id="batch-concurrency"
              value={concurrency}
              onChange={(e) => onChangeConcurrency(Number(e.target.value))}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value={1}>1 Sequential</option>
              <option value={2}>2 Parallel</option>
              <option value={3}>3 Parallel</option>
            </select>
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enhanceScanContrast}
                onChange={(e) => onToggleEnhanceScanContrast(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span className="whitespace-nowrap">Enhance scan contrast</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={normalizeDates}
                onChange={(e) => onToggleNormalizeDates(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span className="whitespace-nowrap">Normalize dates (YYYY-MM-DD)</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-medium text-slate-700">
              {selectedSchema?.name}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Starts p.{startPage}
            </span>
            <span aria-hidden="true">·</span>
            <span>Key-Free Offline Engine</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-slate-400" />
              {isSignedIn
                ? storagePreference === 'cloud_auto'
                  ? 'IndexedDB + Cloud Auto-Sync'
                  : storagePreference === 'cloud_manual'
                    ? 'IndexedDB + Manual Cloud Save'
                    : 'IndexedDB Local Vault'
                : 'IndexedDB Offline Vault'}
            </span>
          </div>
        </div>
      </div>

      {/* Dropzone Focal Anchor */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`bg-white border-2 border-dashed rounded-xl p-8 transition-colors ${
          isDragging
            ? 'border-blue-600 bg-blue-50/40'
            : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,image/png,image/jpeg,image/webp,image/tiff"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            if (list.length > 0) onEnqueueFiles(list);
            e.target.value = '';
          }}
          className="hidden"
        />

        <div className="max-w-2xl mx-auto text-center">
          <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto mb-4">
            <FolderUp className="w-5 h-5 text-slate-700" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Drop multi-page PDFs or scanned images to parse offline
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Runs 100% locally in your browser with zero API keys. Supports multi-page PDFs, page-range offsets (e.g. Start Page 4), offline WASM OCR, and Supabase-ready JSON, CSV, and PostgreSQL exports.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              Select Files for Batch
            </button>
            <button
              type="button"
              disabled={loadingSampleId !== null}
              onClick={() => onLoadSample('all')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {loadingSampleId === 'all' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              Load 3-File Sample Batch
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500">
            <button
              type="button"
              disabled={loadingSampleId !== null}
              onClick={() => onLoadSample('trademark-journal-24p')}
              className="font-medium text-blue-700 hover:text-blue-900 underline underline-offset-2 disabled:opacity-50"
            >
              {loadingSampleId === 'trademark-journal-24p'
                ? 'Loading 24-page PDF...'
                : '24-page Trade Marks Journal PDF (Page 4+)'}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              disabled={loadingSampleId !== null}
              onClick={() => onLoadSample('freight-invoice-3p')}
              className="hover:text-slate-900 underline underline-offset-2 disabled:opacity-50"
            >
              3-page Freight Invoice PDF
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              disabled={loadingSampleId !== null}
              onClick={() => onLoadSample('quarterly-ledger-2p')}
              className="hover:text-slate-900 underline underline-offset-2 disabled:opacity-50"
            >
              2-page Borderless Ledger PDF
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              disabled={loadingSampleId !== null}
              onClick={() => onLoadSample('scanned-receipt-ocr')}
              className="hover:text-slate-900 underline underline-offset-2 disabled:opacity-50"
            >
              Scanned Receipt PNG (OCR)
            </button>
          </div>
        </div>
      </div>

      {/* Batch Queue & Export Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Automated Processing Queue
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {queue.length} in queue · {queuedCount} pending · {activeCount} running · {completedQueueCount} extracted · {errorCount} failed
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {completedDocs.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onExportBatchJson}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Batch JSON ({completedDocs.length})
                </button>
                <button
                  type="button"
                  onClick={onExportBatchCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export Batch CSV ({completedDocs.length})
                </button>
              </>
            )}

            {completedQueueCount > 0 && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Clear Completed
              </button>
            )}

            <button
              type="button"
              disabled={queuedCount === 0 || isProcessingBatch}
              onClick={onStartBatch}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              {isProcessingBatch ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {isProcessingBatch ? 'Processing Batch...' : `Process Queue (${queuedCount})`}
            </button>
          </div>
        </div>

        {queue.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              No files queued yet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Add PDFs or scanned document images above, or click “24-page Trade Marks Journal PDF (Page 4+)” to extract all records offline.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Document</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 w-44">Progress</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {queue.map((item) => {
                  const isImage = item.mimeType.startsWith('image/');
                  return (
                    <tr key={item.queueId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isImage ? (
                            <ImageIcon className="w-4 h-4 text-slate-500 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 truncate max-w-xs">
                              {item.fileName}
                            </div>
                            {item.errorMessage && (
                              <div className="text-xs text-red-600 mt-0.5 truncate max-w-md">
                                {item.errorMessage}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {isImage ? 'Scanned Image (OCR)' : 'PDF Document'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatBytes(item.fileSizeBytes)}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${
                            item.stage === 'completed'
                              ? 'text-emerald-700'
                              : item.stage === 'error'
                                ? 'text-red-700'
                                : item.stage === 'queued'
                                  ? 'text-slate-600'
                                  : 'text-blue-700'
                          }`}
                        >
                          {item.stage === 'completed' && (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          {item.stage === 'error' && (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          {(item.stage === 'uploading' ||
                            item.stage === 'parsing' ||
                            item.stage === 'saving') && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          )}
                          {stageLabel(item)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              item.stage === 'completed'
                                ? 'bg-emerald-600'
                                : item.stage === 'error'
                                  ? 'bg-red-600'
                                  : 'bg-blue-600'
                            }`}
                            style={{ width: `${item.progressPct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {item.stage === 'completed' && item.documentId && (
                            <button
                              type="button"
                              onClick={() => onInspectDocument(item.documentId!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Review
                            </button>
                          )}
                          {item.stage === 'error' && (
                            <button
                              type="button"
                              onClick={() => onRetryItem(item.queueId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Retry
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveQueueItem(item.queueId)}
                            aria-label={`Remove ${item.fileName}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
