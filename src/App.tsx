import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  Cloud,
  Database,
  Eye,
  FileStack,
  LogIn,
  LogOut,
  Menu,
  Upload,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import {
  deleteCloudDocument,
  deleteCloudSchema,
  ensureUserProfile,
  saveDocumentToCloud,
  saveSchemaToCloud,
  subscribeToCloudDocuments,
  subscribeToCloudSchemas,
  updateCloudDocumentContent,
  updateCloudDocumentStatus,
  updateUserPreferences,
} from './services/cloudVault';
import {
  deleteLocalDocument,
  deleteLocalSchema,
  loadLocalDocuments,
  loadLocalSchemas,
  saveLocalDocument,
  saveLocalSchema,
} from './services/localVault';
import { BUILT_IN_PRESETS } from './data/presets';
import type {
  BatchQueueItem,
  ExportFormat,
  ExtractedDocumentRecord,
  ExtractionSchemaTemplate,
  OcrMode,
  StoragePreference,
  SupportedMimeType,
  UserWorkspaceProfile,
} from './types';
import {
  batchDocumentsToJson,
  batchDocumentsToMergedCsv,
  triggerFileDownload,
} from './utils/exporters';
import { extractDocumentOffline } from './utils/offlineExtractor';
import { generateBrowserSampleFile } from './utils/sampleFallback';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BatchExtractorView } from './components/BatchExtractorView';
import { DocumentInspectorView } from './components/DocumentInspectorView';
import { CloudVaultView } from './components/CloudVaultView';
import { SchemaTemplatesView } from './components/SchemaTemplatesView';

type WorkspaceSection = 'extractor' | 'inspector' | 'vault' | 'schemas';

const SUPPORTED_MIMES = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/tiff',
]);

function inferMimeType(file: File): SupportedMimeType | null {
  if (SUPPORTED_MIMES.has(file.type)) {
    return file.type as SupportedMimeType;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.tif') || lower.endsWith('.tiff')) return 'image/tiff';
  return null;
}

function WorkspaceApp() {
  const [section, setSection] = useState<WorkspaceSection>('extractor');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth & Profile State (optional cloud vault sync)
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserWorkspaceProfile | null>(null);
  const [storagePreference, setStoragePreference] =
    useState<StoragePreference>('cloud_auto');
  const [defaultExportFormat, setDefaultExportFormat] =
    useState<ExportFormat>('json');

  // Offline Extraction Configuration (no API keys required)
  const [selectedSchemaId, setSelectedSchemaId] = useState('auto');
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState('');
  const [ocrMode, setOcrMode] = useState<OcrMode>('high_accuracy');
  const [enhanceScanContrast, setEnhanceScanContrast] = useState(true);
  const [normalizeDates, setNormalizeDates] = useState(true);
  const [concurrency, setConcurrency] = useState(2);

  // Documents & Schemas (offline IndexedDB + optional Firestore cloud vault)
  const [sessionDocs, setSessionDocs] = useState<ExtractedDocumentRecord[]>([]);
  const [cloudDocs, setCloudDocs] = useState<ExtractedDocumentRecord[]>([]);
  const [sessionSchemas, setSessionSchemas] = useState<ExtractionSchemaTemplate[]>([]);
  const [cloudSchemas, setCloudSchemas] = useState<ExtractionSchemaTemplate[]>([]);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);

  // Batch Queue State
  const [queue, setQueue] = useState<BatchQueueItem[]>([]);
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const topUploadInputRef = useRef<HTMLInputElement>(null);

  // Hydrate offline IndexedDB Vault on mount
  useEffect(() => {
    void (async () => {
      const [localDocs, localSchemas] = await Promise.all([
        loadLocalDocuments(),
        loadLocalSchemas(),
      ]);
      if (localDocs.length > 0) {
        setSessionDocs(localDocs);
        setActiveDocumentId((curr) => curr || localDocs[0].id);
      }
      if (localSchemas.length > 0) {
        setSessionSchemas(localSchemas);
      }
    })();
  }, []);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const loadedProfile = await ensureUserProfile(nextUser);
          setProfile(loadedProfile);
          setStoragePreference(loadedProfile.storagePreference);
          setDefaultExportFormat(loadedProfile.defaultExportFormat);
        } catch (err) {
          setBannerError(
            err instanceof Error ? err.message : 'Failed to initialize cloud profile.'
          );
        }
      } else {
        setProfile(null);
        setCloudDocs([]);
        setCloudSchemas([]);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to Firestore Cloud Vault documents & schemas only when signed in
  useEffect(() => {
    if (!authReady || !user || !profile) return;

    const unsubDocs = subscribeToCloudDocuments(user.uid, (docs) => {
      setCloudDocs(docs);
    });

    const unsubSchemas = subscribeToCloudSchemas(user.uid, (schemas) => {
      setCloudSchemas(schemas);
    });

    return () => {
      unsubDocs();
      unsubSchemas();
    };
  }, [authReady, user, profile]);

  const allSchemas = useMemo(() => {
    const customMap = new Map<string, ExtractionSchemaTemplate>();
    sessionSchemas.forEach((s) => customMap.set(s.id, s));
    cloudSchemas.forEach((s) => customMap.set(s.id, s));
    return [...BUILT_IN_PRESETS, ...Array.from(customMap.values())];
  }, [sessionSchemas, cloudSchemas]);

  const handleSelectSchema = useCallback(
    (schemaId: string) => {
      setSelectedSchemaId(schemaId);
      const target = allSchemas.find((s) => s.id === schemaId);
      if (target) {
        setStartPage(target.defaultStartPage ?? 1);
        setEndPage('');
      }
    },
    [allSchemas]
  );

  // Merge local IndexedDB docs (preserving localPreviewUrl) with Firestore cloud docs
  const allDocuments = useMemo(() => {
    const byId = new Map<string, ExtractedDocumentRecord>();
    for (const cDoc of cloudDocs) {
      byId.set(cDoc.id, cDoc);
    }
    for (const sDoc of sessionDocs) {
      const existingCloud = byId.get(sDoc.id);
      if (existingCloud) {
        byId.set(sDoc.id, {
          ...existingCloud,
          startPage: sDoc.startPage ?? existingCloud.startPage,
          endPage: sDoc.endPage ?? existingCloud.endPage,
          localPreviewUrl: sDoc.localPreviewUrl,
        });
      } else {
        byId.set(sDoc.id, sDoc);
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [cloudDocs, sessionDocs]);

  const activeDocument = useMemo(() => {
    if (allDocuments.length === 0) return null;
    return allDocuments.find((d) => d.id === activeDocumentId) ?? allDocuments[0];
  }, [allDocuments, activeDocumentId]);

  const activeDocumentSchema = useMemo(() => {
    if (!activeDocument) return undefined;
    return allSchemas.find(
      (s) =>
        s.name === activeDocument.schemaPreset ||
        s.id === activeDocument.schemaPreset
    );
  }, [activeDocument, allSchemas]);

  const handleSignIn = async () => {
    setBannerError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Google sign-in failed.'
      );
    }
  };

  const handleSignOut = async () => {
    setBannerError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  const handleEnqueueFiles = useCallback((files: File[]) => {
    setBannerError(null);
    const rejected: string[] = [];
    const accepted: BatchQueueItem[] = [];

    for (const file of files) {
      const mimeType = inferMimeType(file);
      if (!mimeType) {
        rejected.push(file.name);
        continue;
      }
      if (file.size > 50 * 1024 * 1024) {
        rejected.push(`${file.name} (>50MB)`);
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      accepted.push({
        queueId: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
        previewUrl,
        stage: 'queued',
        progressPct: 0,
      });
    }

    if (rejected.length > 0) {
      setBannerError(
        `Skipped unsupported or oversized files: ${rejected.join(', ')}`
      );
    }
    if (accepted.length > 0) {
      setQueue((prev) => [...prev, ...accepted]);
    }
  }, []);

  const handleLoadSample = async (
    sampleId:
      | 'trademark-journal-24p'
      | 'freight-invoice-3p'
      | 'quarterly-ledger-2p'
      | 'scanned-receipt-ocr'
      | 'all'
  ) => {
    setBannerError(null);
    setLoadingSampleId(sampleId);
    try {
      if (sampleId === 'trademark-journal-24p') {
        setSelectedSchemaId('trademark_journal');
        setStartPage(4);
        setEndPage('');
        const res = await fetch('/assets/aistudio/J_909_-_Copy_dc645e20.pdf');
        if (!res.ok) {
          throw new Error('Failed to load J_909_-_Copy_dc645e20.pdf');
        }
        const blob = await res.blob();
        handleEnqueueFiles([
          new File([blob], 'J_909_-_Copy_dc645e20.pdf', {
            type: 'application/pdf',
          }),
        ]);
        return;
      }

      const targets: Array<{
        id: 'freight-invoice-3p' | 'quarterly-ledger-2p' | 'scanned-receipt-ocr';
        name: string;
        type: string;
      }> =
        sampleId === 'all'
          ? [
              {
                id: 'freight-invoice-3p',
                name: 'Meridian_Freight_Invoice_3Pages.pdf',
                type: 'application/pdf',
              },
              {
                id: 'quarterly-ledger-2p',
                name: 'Northstar_Q3_Operating_Ledger.pdf',
                type: 'application/pdf',
              },
              {
                id: 'scanned-receipt-ocr',
                name: 'Apex_Lab_Scanned_Receipt.png',
                type: 'image/png',
              },
            ]
          : [
              {
                id: sampleId,
                name:
                  sampleId === 'freight-invoice-3p'
                    ? 'Meridian_Freight_Invoice_3Pages.pdf'
                    : sampleId === 'quarterly-ledger-2p'
                      ? 'Northstar_Q3_Operating_Ledger.pdf'
                      : 'Apex_Lab_Scanned_Receipt.png',
                type:
                  sampleId === 'scanned-receipt-ocr'
                    ? 'image/png'
                    : 'application/pdf',
              },
            ];

      const fetchedFiles: File[] = [];
      for (const t of targets) {
        try {
          const res = await fetch(`/api/samples/${t.id}`);
          const contentType = res.headers.get('content-type') || '';
          if (
            res.ok &&
            (contentType.includes('application/pdf') ||
              contentType.includes('image/png'))
          ) {
            const blob = await res.blob();
            fetchedFiles.push(new File([blob], t.name, { type: t.type }));
            continue;
          }
        } catch {
          // Fall through to client-side sample generator (e.g. static Vercel build)
        }
        fetchedFiles.push(await generateBrowserSampleFile(t.id));
      }
      handleEnqueueFiles(fetchedFiles);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to load sample documents.'
      );
    } finally {
      setLoadingSampleId(null);
    }
  };

  const processSingleQueueItem = useCallback(
    async (item: BatchQueueItem) => {
      const updateStage = (patch: Partial<BatchQueueItem>) => {
        setQueue((prev) =>
          prev.map((q) => (q.queueId === item.queueId ? { ...q, ...patch } : q))
        );
      };

      try {
        updateStage({
          stage: 'uploading',
          progressPct: 10,
          statusDetail: 'Loading document',
          errorMessage: undefined,
        });

        const schemaTemplate =
          allSchemas.find((s) => s.id === selectedSchemaId) ?? BUILT_IN_PRESETS[0];

        const parsedEndPage = Number.parseInt(endPage, 10);
        const effectiveEndPage =
          Number.isFinite(parsedEndPage) && parsedEndPage >= startPage
            ? parsedEndPage
            : undefined;

        updateStage({
          stage: 'parsing',
          progressPct: 20,
          statusDetail: `Parsing from page ${startPage}`,
        });

        const extracted = await extractDocumentOffline({
          file: item.file,
          mimeType: item.mimeType,
          schema: schemaTemplate,
          startPage,
          endPage: effectiveEndPage,
          ocrMode,
          enhanceScanContrast,
          normalizeDates,
          onProgress: (pct, stageLabel) => {
            updateStage({
              stage: 'parsing',
              progressPct: Math.min(82, pct),
              statusDetail: stageLabel,
            });
          },
        });

        const now = Date.now();
        const docId = `doc_${now}_${Math.random().toString(36).slice(2, 7)}`;

        let record: ExtractedDocumentRecord = {
          id: docId,
          ownerId: user?.uid || 'local',
          ...extracted,
          savedToCloud: false,
          localPreviewUrl: item.previewUrl,
          createdAtMs: now,
          updatedAtMs: now,
        };

        await saveLocalDocument(record);

        if (user && profile && storagePreference === 'cloud_auto') {
          updateStage({
            stage: 'saving',
            progressPct: 90,
            statusDetail: 'Syncing to Cloud Vault',
          });
          record = await saveDocumentToCloud(user.uid, record);
          await saveLocalDocument(record);
        }

        setSessionDocs((prev) => [record, ...prev]);
        setActiveDocumentId((curr) => curr || record.id);
        updateStage({
          stage: 'completed',
          progressPct: 100,
          statusDetail: 'Extracted',
          documentId: record.id,
        });
      } catch (err) {
        updateStage({
          stage: 'error',
          progressPct: 100,
          statusDetail: 'Failed',
          errorMessage:
            err instanceof Error ? err.message : 'Document parsing failed.',
        });
      }
    },
    [
      allSchemas,
      endPage,
      enhanceScanContrast,
      normalizeDates,
      ocrMode,
      profile,
      selectedSchemaId,
      startPage,
      storagePreference,
      user,
    ]
  );

  const handleStartBatch = async () => {
    const pending = queue.filter((q) => q.stage === 'queued');
    if (pending.length === 0 || isProcessingBatch) return;

    setBannerError(null);
    setIsProcessingBatch(true);

    try {
      let cursor = 0;
      const workerCount = Math.min(Math.max(concurrency, 1), pending.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (cursor < pending.length) {
          const nextIdx = cursor++;
          const target = pending[nextIdx];
          if (target) {
            await processSingleQueueItem(target);
          }
        }
      });
      await Promise.all(workers);
    } finally {
      setIsProcessingBatch(false);
    }
  };

  const handleRetryItem = async (queueId: string) => {
    const item = queue.find((q) => q.queueId === queueId);
    if (!item) return;
    await processSingleQueueItem(item);
  };

  const handleRemoveQueueItem = (queueId: string) => {
    setQueue((prev) => prev.filter((q) => q.queueId !== queueId));
  };

  const handleClearCompleted = () => {
    setQueue((prev) => prev.filter((q) => q.stage !== 'completed'));
  };

  const handleUpdateDocument = async (updated: ExtractedDocumentRecord) => {
    setSessionDocs((prev) => {
      const exists = prev.some((d) => d.id === updated.id);
      if (exists) {
        return prev.map((d) => (d.id === updated.id ? updated : d));
      }
      return [updated, ...prev];
    });
    await saveLocalDocument(updated);

    if (user && updated.savedToCloud) {
      try {
        await updateCloudDocumentContent(user.uid, updated);
      } catch (err) {
        setBannerError(
          err instanceof Error ? err.message : 'Failed to update cloud document.'
        );
      }
    }
  };

  const handleSaveToCloud = async (docRecord: ExtractedDocumentRecord) => {
    if (!user) {
      setBannerError('Sign in with Google to save documents to Cloud Vault.');
      return;
    }
    try {
      await ensureUserProfile(user);
      const saved = await saveDocumentToCloud(user.uid, docRecord);
      await saveLocalDocument(saved);
      setSessionDocs((prev) =>
        prev.map((d) => (d.id === saved.id ? saved : d))
      );
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Cloud Vault save failed.'
      );
    }
  };

  const handleArchiveDocument = async (docRecord: ExtractedDocumentRecord) => {
    const archived: ExtractedDocumentRecord = {
      ...docRecord,
      status: 'archived',
      updatedAtMs: Date.now(),
    };
    await saveLocalDocument(archived);
    setSessionDocs((prev) =>
      prev.map((d) => (d.id === docRecord.id ? archived : d))
    );
    if (user && docRecord.savedToCloud) {
      try {
        await updateCloudDocumentStatus(user.uid, docRecord.id, 'archived');
      } catch (err) {
        setBannerError(
          err instanceof Error ? err.message : 'Failed to archive cloud document.'
        );
      }
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await deleteLocalDocument(docId);
      if (user) {
        const target = allDocuments.find((d) => d.id === docId);
        if (target?.savedToCloud) {
          await deleteCloudDocument(user.uid, docId);
        }
      }
      setSessionDocs((prev) => prev.filter((d) => d.id !== docId));
      if (activeDocumentId === docId) {
        setActiveDocumentId(null);
      }
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to delete document.'
      );
    }
  };

  const handleUpdatePreferences = async (prefs: {
    storagePreference?: StoragePreference;
    defaultExportFormat?: ExportFormat;
  }) => {
    if (prefs.storagePreference) setStoragePreference(prefs.storagePreference);
    if (prefs.defaultExportFormat) setDefaultExportFormat(prefs.defaultExportFormat);
    if (user) {
      try {
        await updateUserPreferences(user.uid, prefs);
      } catch (err) {
        setBannerError(
          err instanceof Error ? err.message : 'Failed to update preferences.'
        );
      }
    }
  };

  const handleSaveSchema = async (schema: ExtractionSchemaTemplate) => {
    await saveLocalSchema(schema);
    setSessionSchemas((prev) => {
      const rest = prev.filter((s) => s.id !== schema.id);
      return [schema, ...rest];
    });
    if (user) {
      await ensureUserProfile(user);
      await saveSchemaToCloud(user.uid, schema);
    }
  };

  const handleDeleteSchema = async (schemaId: string) => {
    await deleteLocalSchema(schemaId);
    if (user) {
      await deleteCloudSchema(user.uid, schemaId);
    }
    setSessionSchemas((prev) => prev.filter((s) => s.id !== schemaId));
    if (selectedSchemaId === schemaId) {
      handleSelectSchema('auto');
    }
  };

  const sectionLabel: Record<WorkspaceSection, string> = {
    extractor: 'Batch Extractor',
    inspector: 'Review & Export Inspector',
    vault: 'Vault & Retention',
    schemas: 'Schema Mapper',
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-900/30 z-30 lg:hidden"
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-150 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            FolioParse
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              setSection('extractor');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              section === 'extractor'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <FileStack className="w-4 h-4 shrink-0" />
              Batch Extractor
            </span>
            {queue.length > 0 && (
              <span className="text-xs font-mono tabular-nums opacity-80">
                {queue.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('inspector');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              section === 'inspector'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Eye className="w-4 h-4 shrink-0" />
              Review Inspector
            </span>
            {allDocuments.length > 0 && (
              <span className="text-xs font-mono tabular-nums opacity-80">
                {allDocuments.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('vault');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              section === 'vault'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Cloud className="w-4 h-4 shrink-0" />
              Document Vault
            </span>
            {allDocuments.length > 0 && (
              <span className="text-xs font-mono tabular-nums opacity-80">
                {allDocuments.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('schemas');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              section === 'schemas'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Database className="w-4 h-4 shrink-0" />
              Schema Mapper
            </span>
            <span className="text-xs font-mono tabular-nums opacity-80">
              {allSchemas.length}
            </span>
          </button>
        </nav>

        {/* Cloud Auth Account Footer */}
        <div className="p-4 border-t border-slate-200">
          {user ? (
            <div className="space-y-2.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {profile?.displayName || user.displayName || 'Workspace User'}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Runs 100% offline with IndexedDB. Sign in optionally to sync across devices.
              </p>
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In with Google
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Single Primary Action on Right */}
        <header className="h-16 px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm whitespace-nowrap truncate">
              <span className="text-slate-500">Workspace</span>
              <span className="text-slate-300">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {sectionLabel[section]}
              </h1>
            </div>
          </div>

          <div className="shrink-0">
            <input
              ref={topUploadInputRef}
              type="file"
              multiple
              accept=".pdf,image/png,image/jpeg,image/webp,image/tiff"
              onChange={(e) => {
                const list = e.target.files ? Array.from(e.target.files) : [];
                if (list.length > 0) {
                  handleEnqueueFiles(list);
                  setSection('extractor');
                }
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => topUploadInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Documents
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {bannerError && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{bannerError}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                aria-label="Dismiss error"
                className="text-red-500 hover:text-red-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {section === 'extractor' && (
            <BatchExtractorView
              queue={queue}
              completedDocs={allDocuments}
              schemas={allSchemas}
              selectedSchemaId={selectedSchemaId}
              onSelectSchemaId={handleSelectSchema}
              startPage={startPage}
              onChangeStartPage={setStartPage}
              endPage={endPage}
              onChangeEndPage={setEndPage}
              ocrMode={ocrMode}
              onChangeOcrMode={setOcrMode}
              enhanceScanContrast={enhanceScanContrast}
              onToggleEnhanceScanContrast={setEnhanceScanContrast}
              normalizeDates={normalizeDates}
              onToggleNormalizeDates={setNormalizeDates}
              concurrency={concurrency}
              onChangeConcurrency={setConcurrency}
              storagePreference={storagePreference}
              isSignedIn={Boolean(user)}
              isProcessingBatch={isProcessingBatch}
              onEnqueueFiles={handleEnqueueFiles}
              onLoadSample={(id) => void handleLoadSample(id)}
              loadingSampleId={loadingSampleId}
              onStartBatch={() => void handleStartBatch()}
              onRetryItem={(qId) => void handleRetryItem(qId)}
              onRemoveQueueItem={handleRemoveQueueItem}
              onClearCompleted={handleClearCompleted}
              onInspectDocument={(docId) => {
                setActiveDocumentId(docId);
                setSection('inspector');
              }}
              onExportBatchJson={() =>
                triggerFileDownload(
                  batchDocumentsToJson(allDocuments),
                  `folioparse_batch_${allDocuments.length}.json`,
                  'application/json'
                )
              }
              onExportBatchCsv={() =>
                triggerFileDownload(
                  batchDocumentsToMergedCsv(allDocuments),
                  `folioparse_batch_${allDocuments.length}.csv`,
                  'text/csv;charset=utf-8'
                )
              }
            />
          )}

          {section === 'inspector' && (
            <DocumentInspectorView
              documents={allDocuments}
              activeDocument={activeDocument}
              activeSchema={activeDocumentSchema}
              onSelectDocument={setActiveDocumentId}
              onUpdateDocument={handleUpdateDocument}
              onSaveToCloud={handleSaveToCloud}
              onArchiveDocument={handleArchiveDocument}
              isSignedIn={Boolean(user)}
              onGoToUpload={() => setSection('extractor')}
            />
          )}

          {section === 'vault' && (
            <CloudVaultView
              isSignedIn={Boolean(user)}
              userEmail={user?.email || null}
              storagePreference={storagePreference}
              defaultExportFormat={defaultExportFormat}
              onUpdatePreferences={handleUpdatePreferences}
              onSignIn={() => void handleSignIn()}
              documents={allDocuments}
              onInspectDocument={(docId) => {
                setActiveDocumentId(docId);
                setSection('inspector');
              }}
              onArchiveDocument={handleArchiveDocument}
              onDeleteCloudDocument={handleDeleteDocument}
            />
          )}

          {section === 'schemas' && (
            <SchemaTemplatesView
              schemas={allSchemas}
              isSignedIn={Boolean(user)}
              onSaveSchema={handleSaveSchema}
              onDeleteSchema={handleDeleteSchema}
              onUseSchemaInBatch={(schemaId) => {
                handleSelectSchema(schemaId);
                setSection('extractor');
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
