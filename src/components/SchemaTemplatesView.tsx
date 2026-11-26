import React, { useState } from 'react';
import { Database, Plus, Save, Trash2 } from 'lucide-react';
import type { ExtractionSchemaTemplate, SchemaFieldDef } from '../types';

interface SchemaTemplatesViewProps {
  schemas: ExtractionSchemaTemplate[];
  isSignedIn: boolean;
  onSaveSchema: (schema: ExtractionSchemaTemplate) => Promise<void>;
  onDeleteSchema: (schemaId: string) => Promise<void>;
  onUseSchemaInBatch: (schemaId: string) => void;
}

interface EditableFieldRow extends SchemaFieldDef {
  sourceLabelsText: string;
}

export const SchemaTemplatesView: React.FC<SchemaTemplatesViewProps> = ({
  schemas,
  isSignedIn,
  onSaveSchema,
  onDeleteSchema,
  onUseSchemaInBatch,
}) => {
  const [name, setName] = useState('');
  const [targetTableName, setTargetTableName] = useState('custom_records');
  const [defaultStartPage, setDefaultStartPage] = useState(1);
  const [recordDelimiter, setRecordDelimiter] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<EditableFieldRow[]>([
    {
      name: 'record_id',
      type: 'string',
      description: 'Primary reference identifier',
      required: true,
      sourceLabelsText: 'Reference No:, Record ID:',
    },
    {
      name: 'effective_date',
      type: 'date',
      description: 'Transaction or filing date',
      required: true,
      sourceLabelsText: 'Date:, Date of filing:',
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const addFieldRow = () => {
    if (fields.length >= 50) return;
    setFields((prev) => [
      ...prev,
      {
        name: '',
        type: 'string',
        description: '',
        required: false,
        sourceLabelsText: '',
      },
    ]);
  };

  const updateFieldRow = (idx: number, patch: Partial<EditableFieldRow>) => {
    setFields((prev) =>
      prev.map((f, i) => (i === idx ? { ...f, ...patch } : f))
    );
  };

  const removeFieldRow = (idx: number) => {
    if (fields.length <= 1) return;
    setFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanedName = name.trim();
    const cleanedTable = targetTableName.trim().replace(/[^a-zA-Z0-9_]/g, '_');
    const validFields: SchemaFieldDef[] = fields
      .map((f) => {
        const cleanedCol = f.name
          .trim()
          .replace(/[^a-zA-Z0-9_]/g, '_')
          .toLowerCase();
        const labels = f.sourceLabelsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          name: cleanedCol,
          type: f.type,
          description: f.description.trim(),
          required: f.required,
          sourceLabels: labels.length > 0 ? labels : undefined,
        };
      })
      .filter((f) => f.name.length > 0);

    if (!cleanedName) {
      setErrorMsg('Template name is required.');
      return;
    }
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanedTable)) {
      setErrorMsg('Target table name must start with a letter or underscore.');
      return;
    }
    if (validFields.length === 0) {
      setErrorMsg('Add at least one valid schema field.');
      return;
    }

    setSaving(true);
    try {
      const id = `schema_${Date.now()}`;
      await onSaveSchema({
        id,
        ownerId: 'local',
        name: cleanedName,
        description:
          description.trim() ||
          `Offline schema mapping targeting ${cleanedTable}`,
        targetTableName: cleanedTable,
        defaultStartPage: Math.max(1, defaultStartPage),
        recordDelimiter: recordDelimiter.trim() || undefined,
        fields: validFields,
        isBuiltIn: false,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      setName('');
      setDescription('');
      setTargetTableName('custom_records');
      setDefaultStartPage(1);
      setRecordDelimiter('');
      setFields([
        {
          name: 'record_id',
          type: 'string',
          description: 'Primary reference identifier',
          required: true,
          sourceLabelsText: 'Reference No:',
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Existing Templates List */}
      <div className="xl:col-span-7 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Offline Schema Mapper & Templates
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Map PDF or OCR source labels, default start pages, and repeating record delimiters directly into Supabase PostgreSQL, JSON, and CSV columns.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {schemas.map((schema) => (
              <div key={schema.id} className="p-5 hover:bg-slate-50/60">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      <span>{schema.name}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-xs font-normal text-slate-600">
                        {schema.targetTableName}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-xs font-normal text-slate-500 tabular-nums">
                        Start Page {schema.defaultStartPage ?? 1}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {schema.description}
                    </p>
                    {schema.recordDelimiter && (
                      <p className="text-xs font-mono text-slate-500 mt-1">
                        Record Delimiter: &ldquo;{schema.recordDelimiter}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUseSchemaInBatch(schema.id)}
                      className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                    >
                      Use in Extractor
                    </button>
                    {!schema.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => void onDeleteSchema(schema.id)}
                        aria-label={`Delete ${schema.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-mono text-slate-600">
                  {schema.fields.map((f, idx) => (
                    <span key={idx}>
                      {f.name}:{f.type}
                      {f.sourceLabels && f.sourceLabels.length > 0 && (
                        <span className="text-slate-400">
                          {' '}
                          ← [{f.sourceLabels.slice(0, 2).join(', ')}]
                        </span>
                      )}
                      {idx < schema.fields.length - 1 ? ',' : ''}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Create Custom Schema Form */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Database className="w-4 h-4 text-slate-700" />
          <h3 className="text-base font-semibold text-slate-900">
            New Schema Mapping Template
          </h3>
        </div>

        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div>
            <label
              htmlFor="schema-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Template Name
            </label>
            <input
              id="schema-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Gazette Filing Registry"
              className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label
                htmlFor="schema-table-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Target Supabase / SQL Table
              </label>
              <input
                id="schema-table-name"
                type="text"
                value={targetTableName}
                onChange={(e) => setTargetTableName(e.target.value)}
                placeholder="bill_of_lading"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label
                htmlFor="schema-start-page"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Start Page
              </label>
              <input
                id="schema-start-page"
                type="number"
                min={1}
                value={defaultStartPage}
                onChange={(e) => {
                  const n = Number.parseInt(e.target.value, 10);
                  setDefaultStartPage(Number.isFinite(n) && n >= 1 ? n : 1);
                }}
                className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="schema-delimiter"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Repeating Record Delimiter (Optional)
            </label>
            <input
              id="schema-delimiter"
              type="text"
              value={recordDelimiter}
              onChange={(e) => setRecordDelimiter(e.target.value)}
              placeholder="e.g. Advertised under section (leave blank for standard tables)"
              className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="schema-desc"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Description
            </label>
            <input
              id="schema-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Fields for Supabase PostgreSQL ingestion"
              className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">
                Column & Source Label Mappings
              </span>
              <button
                type="button"
                onClick={addFieldRow}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Column
              </button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {fields.map((f, idx) => (
                <div
                  key={idx}
                  className="space-y-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={f.name}
                      onChange={(e) => updateFieldRow(idx, { name: e.target.value })}
                      placeholder="column_name"
                      className="col-span-6 h-8 px-2 text-xs font-mono bg-white border border-slate-300 rounded"
                    />
                    <select
                      value={f.type}
                      onChange={(e) =>
                        updateFieldRow(idx, {
                          type: e.target.value as SchemaFieldDef['type'],
                        })
                      }
                      className="col-span-5 h-8 px-1.5 text-xs bg-white border border-slate-300 rounded"
                    >
                      <option value="string">string (TEXT)</option>
                      <option value="number">number (INTEGER)</option>
                      <option value="currency">currency (TEXT)</option>
                      <option value="date">date (DATE)</option>
                      <option value="boolean">boolean (BOOLEAN)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeFieldRow(idx)}
                      aria-label="Remove column"
                      className="col-span-1 flex justify-center text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={f.sourceLabelsText}
                    onChange={(e) =>
                      updateFieldRow(idx, { sourceLabelsText: e.target.value })
                    }
                    placeholder="Source PDF labels (comma-separated, e.g. Application No:, App #)"
                    className="w-full h-7 px-2 text-xs font-mono bg-white border border-slate-300 rounded"
                  />
                </div>
              ))}
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-600 font-medium">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving
              ? 'Saving Template...'
              : isSignedIn
                ? 'Save Schema (Local + Cloud)'
                : 'Save Schema to Offline Vault'}
          </button>
        </form>
      </div>
    </div>
  );
};
