import React, { useMemo, useState } from 'react';
import {
  Archive,
  Cloud,
  Download,
  Eye,
  FileJson,
  FileSpreadsheet,
  LogIn,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  DocumentStatus,
  ExportFormat,
  ExtractedDocumentRecord,
  StoragePreference,
} from '../types';
import {
  batchDocumentsToJson,
  batchDocumentsToMergedCsv,
  documentToDatabaseJson,
  formatBytes,
  tableToCsv,
  documentFieldsToCsv,
  triggerFileDownload,
} from '../utils/exporters';

interface CloudVaultViewProps {
  isSignedIn: boolean;
  userEmail: string | null;
  storagePreference: StoragePreference;
  defaultExportFormat: ExportFormat;
  onUpdatePreferences: (prefs: {
    storagePreference?: StoragePreference;
    defaultExportFormat?: ExportFormat;
  }) => Promise<void>;
  onSignIn: () => void;
  documents: ExtractedDocumentRecord[];
  onInspectDocument: (docId: string) => void;
  onArchiveDocument: (doc: ExtractedDocumentRecord) => Promise<void>;
  onDeleteCloudDocument: (docId: string) => Promise<void>;
}

export const CloudVaultView: React.FC<CloudVaultViewProps> = ({
  isSignedIn,
  userEmail,
  storagePreference,
  defaultExportFormat,
  onUpdatePreferences,
  onSignIn,
  documents,
  onInspectDocument,
  onArchiveDocument,
  onDeleteCloudDocument,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DocumentStatus>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        doc.fileName.toLowerCase().includes(q) ||
        doc.documentType.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q)
      );
    });
  }, [documents, searchQuery, statusFilter]);

  const selectedDocs = useMemo(
    () => filteredDocs.filter((d) => selectedIds.has(d.id)),
    [filteredDocs, selectedIds]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredDocs.length && filteredDocs.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredDocs.map((d) => d.id)));
    }
  };

  return (
    <div className="space-y-6">
      {/* Cloud Storage Policy & Security Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              <h2 className="text-base font-semibold text-slate-900">
                Cloud Storage & Retention Settings
              </h2>
            </div>
            <p className="text-xs text-slate-600 max-w-2xl">
              Processed documents are isolated per authenticated account in Cloud Firestore. Source PDF and image binaries stay local to your browser session.
            </p>
          </div>

          {!isSignedIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In with Google to Sync Cloud Vault
            </button>
          ) : (
            <span className="text-xs font-mono text-slate-600">
              Vault Owner: {userEmail || 'Verified Account'}
            </span>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="storage-pref"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Document Retention Mode
            </label>
            <select
              id="storage-pref"
              value={storagePreference}
              onChange={(e) =>
                void onUpdatePreferences({
                  storagePreference: e.target.value as StoragePreference,
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="cloud_auto">
                Auto-Sync to Cloud Vault (Save all extracted payloads)
              </option>
              <option value="cloud_manual">
                Manual Cloud Save (Save only when clicked)
              </option>
              <option value="session_only">
                Session-Only (Zero cloud persistence)
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="default-export-fmt"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Default Database Export Format
            </label>
            <select
              id="default-export-fmt"
              value={defaultExportFormat}
              onChange={(e) =>
                void onUpdatePreferences({
                  defaultExportFormat: e.target.value as ExportFormat,
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="json">Structured JSON (.json)</option>
              <option value="csv">Normalized CSV (.csv)</option>
              <option value="sql">Supabase PostgreSQL Script (.sql)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Saved Documents Repository */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search filenames, document types..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'processed', 'reviewed', 'archived'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {selectedDocs.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      batchDocumentsToJson(selectedDocs),
                      `folioparse_vault_export_${selectedDocs.length}.json`,
                      'application/json'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  Export JSON ({selectedDocs.length})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      batchDocumentsToMergedCsv(selectedDocs),
                      `folioparse_vault_export_${selectedDocs.length}.csv`,
                      'text/csv;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export Merged CSV ({selectedDocs.length})
                </button>
              </>
            )}
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Cloud className="w-7 h-7 text-slate-400 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-800">
              {isSignedIn
                ? 'No stored documents match your filter'
                : 'No session or cloud documents yet'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {isSignedIn
                ? 'Processed documents synced to your Cloud Vault will appear here across sessions.'
                : 'Process files in the Batch Extractor and sign in to persist them in Cloud Vault.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all documents"
                      checked={
                        selectedIds.size === filteredDocs.length &&
                        filteredDocs.length > 0
                      }
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                  </th>
                  <th className="py-2.5 px-4">Document</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4 text-right">Pages</th>
                  <th className="py-2.5 px-4 text-right">Tables</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4">Storage / Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredDocs.map((doc) => {
                  const baseName = doc.fileName.replace(/\.[^.]+$/, '');
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          aria-label={`Select ${doc.fileName}`}
                          checked={selectedIds.has(doc.id)}
                          onChange={() => toggleSelect(doc.id)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 truncate max-w-xs">
                          {doc.fileName}
                        </div>
                        <div className="text-xs text-slate-500 truncate max-w-md">
                          {doc.schemaPreset} · {new Date(doc.updatedAtMs).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {doc.documentType}
                      </td>
                      <td className="py-3 px-4 text-xs text-right font-mono tabular-nums text-slate-600">
                        {doc.pageCount}
                      </td>
                      <td className="py-3 px-4 text-xs text-right font-mono tabular-nums text-slate-600">
                        {doc.tables.length}
                      </td>
                      <td className="py-3 px-4 text-xs text-right font-mono tabular-nums text-slate-600">
                        {formatBytes(doc.fileSizeBytes)}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span className="text-slate-700 font-medium capitalize">
                          {doc.status}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className={doc.savedToCloud ? 'text-emerald-700' : 'text-slate-600'}>
                          {doc.savedToCloud ? 'Cloud Vault' : 'Offline Vault'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectDocument(doc.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Open
                          </button>
                          <button
                            type="button"
                            title="Download JSON"
                            onClick={() =>
                              triggerFileDownload(
                                documentToDatabaseJson(doc),
                                `${baseName}_extracted.json`,
                                'application/json'
                              )
                            }
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                          >
                            <FileJson className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Download CSV"
                            onClick={() =>
                              triggerFileDownload(
                                doc.tables[0]
                                  ? tableToCsv(doc.tables[0])
                                  : documentFieldsToCsv(doc),
                                `${baseName}_extracted.csv`,
                                'text/csv;charset=utf-8'
                              )
                            }
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {doc.savedToCloud && doc.status !== 'archived' && (
                            <button
                              type="button"
                              title="Archive document"
                              onClick={() => void onArchiveDocument(doc)}
                              className="p-1.5 text-slate-500 hover:text-amber-700 rounded"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title={doc.savedToCloud ? 'Delete from Cloud & Local Vault' : 'Delete from Offline Vault'}
                            onClick={() => void onDeleteCloudDocument(doc.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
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
