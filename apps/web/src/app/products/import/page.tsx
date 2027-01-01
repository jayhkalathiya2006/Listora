'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Rocket,
  Upload,
} from 'lucide-react';
import { BULK_IMPORT_TEMPLATE_COLUMNS } from '@listing/shared';
import { UserShell } from '@/components/layouts/user-shell';
import { apiBlobFetch, apiFetch, ApiError } from '@/lib/api-client';
import { localFirstStore } from '@/lib/local-store';

interface UploadResponse {
  jobId: string;
  originalFilename: string;
  fileType: 'XLSX' | 'CSV';
  totalRows: number;
  headers: string[];
  suggestedMapping: Record<string, string>;
  templateColumns: string[];
}

interface PreviewRow {
  id: string;
  rowNumber: number;
  status: 'VALID' | 'INVALID';
  mappedData: {
    title: string;
    sku: string;
    category: string;
    price: number;
    stockQuantity: number;
  };
  errors: string[];
}

interface ValidationResponse {
  jobId: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  hasErrorReport: boolean;
  previewRows: PreviewRow[];
}

interface CommitResponse {
  jobId: string;
  importedCount: number;
  invalidRows: number;
  importedProducts: Array<{ id: string; title: string; sku: string; category: string; price: number }>;
}

interface ImportJobHistory {
  id: string;
  originalFilename: string;
  fileType: string;
  status: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  importedCount: number;
  errorReportKey: string | null;
  createdAt: string;
}

const REQUIRED_TARGET_FIELDS = new Set(['title', 'sku', 'description', 'category', 'price']);

export default function BulkImportPage() {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [uploadedJob, setUploadedJob] = useState<UploadResponse | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [validationResult, setValidationResult] = useState<ValidationResponse | null>(null);
  const [commitResult, setCommitResult] = useState<CommitResponse | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'ALL' | 'VALID' | 'INVALID'>('ALL');
  const [error, setError] = useState<string | null>(null);

  const { data: history } = useQuery({
    queryKey: ['bulk-import-jobs'],
    queryFn: () => apiFetch<ImportJobHistory[]>('/bulk-imports', { scope: 'user' }),
  });

  async function downloadAuthenticatedFile(endpoint: string, fallbackName: string) {
    try {
      const blob = await apiBlobFetch(endpoint, 'user');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallbackName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to download file.');
    }
  }

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      await localFirstStore
        .saveBulkFile({
          id: `${Date.now()}-${file.name}`,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          savedAt: new Date().toISOString(),
          blob: file,
        })
        .catch(() => undefined);

      const form = new FormData();
      form.append('file', file);
      return apiFetch<UploadResponse>('/bulk-imports/upload', {
        method: 'POST',
        scope: 'user',
        body: form,
      });
    },
    onSuccess: (res) => {
      setError(null);
      setUploadedJob(res);
      setMapping(res.suggestedMapping || {});
      setStep(2);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Upload failed'),
  });

  const validateMutation = useMutation({
    mutationFn: () =>
      apiFetch<ValidationResponse>(`/bulk-imports/${uploadedJob!.jobId}/validate`, {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({ columnMapping: mapping }),
      }),
    onSuccess: (res) => {
      setError(null);
      setValidationResult(res);
      setStep(3);
      queryClient.invalidateQueries({ queryKey: ['bulk-import-jobs'] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Validation failed'),
  });

  const commitMutation = useMutation({
    mutationFn: () =>
      apiFetch<CommitResponse>(`/bulk-imports/${uploadedJob!.jobId}/commit`, {
        method: 'POST',
        scope: 'user',
      }),
    onSuccess: (res) => {
      setError(null);
      setCommitResult(res);
      setStep(4);
      queryClient.invalidateQueries({ queryKey: ['bulk-import-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Import commit failed'),
  });

  const filteredPreviewRows = (validationResult?.previewRows || []).filter((r) =>
    previewFilter === 'ALL' ? true : r.status === previewFilter,
  );

  return (
    <UserShell
      title="Excel / CSV Bulk Upload"
      subtitle="Download templates, map columns, preview valid rows, export error reports, and import products in bulk."
    >
      <div className="space-y-6">
        {/* Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { num: 1, label: '1. Template & Upload' },
            { num: 2, label: '2. Column Mapping' },
            { num: 3, label: '3. Preview & Errors' },
            { num: 4, label: '4. Import Results' },
          ].map((s) => (
            <div
              key={s.num}
              className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                step === s.num
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : step > s.num
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        {/* Step 1: Download Template & Upload */}
        {step === 1 && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-blue-600" /> Download Templates
              </h2>
              <p className="text-sm text-slate-600">
                Start with our standardized template containing sample products, attributes, and variant columns.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedFile('/bulk-imports/template?format=xlsx', 'product-bulk-import-template.xlsx')
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-emerald-600" /> Download Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedFile('/bulk-imports/template?format=csv', 'product-bulk-import-template.csv')
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-blue-600" /> Download CSV (.csv)
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center space-y-4">
              <Upload className="h-10 w-10 text-blue-600 mx-auto" />
              <div>
                <h3 className="text-base font-bold text-slate-900">Upload Your Excel or CSV Catalog</h3>
                <p className="text-xs text-slate-500 mt-1">Supports `.xlsx` and `.csv` up to 20 MB (5,000 rows).</p>
              </div>
              <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm" style={{ backgroundColor: 'var(--brand-primary)' }}>
                <Upload className="h-4 w-4" />
                {uploadMutation.isPending ? 'Parsing File...' : 'Select Spreadsheet File'}
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) uploadMutation.mutate(file);
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* Step 2: Column Mapping */}
        {step === 2 && uploadedJob && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Map Columns for {uploadedJob.originalFilename}
                </h2>
                <p className="text-xs text-slate-500">{uploadedJob.totalRows} data rows detected.</p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Upload Different File
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {BULK_IMPORT_TEMPLATE_COLUMNS.map((targetCol) => (
                <div key={targetCol} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {targetCol}{' '}
                    {REQUIRED_TARGET_FIELDS.has(targetCol) && <span className="text-red-600">*</span>}
                  </label>
                  <select
                    value={mapping[targetCol] || ''}
                    onChange={(e) =>
                      setMapping((prev) => ({
                        ...prev,
                        [targetCol]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">-- Not Mapped --</option>
                    {uploadedJob.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={validateMutation.isPending}
                onClick={() => {
                  const missing = Array.from(REQUIRED_TARGET_FIELDS).filter((f) => !mapping[f]);
                  if (missing.length > 0) {
                    setError(`Please map all required fields before validating: ${missing.join(', ')}`);
                    return;
                  }
                  setError(null);
                  validateMutation.mutate();
                }}
                className="rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                {validateMutation.isPending ? 'Validating Rows...' : 'Validate & Preview Products'}
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Preview & Error Report */}
        {step === 3 && validationResult && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <span className="font-bold text-slate-900">Total: {validationResult.totalRows}</span>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                  Valid: {validationResult.validRows}
                </span>
                <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
                  Invalid: {validationResult.invalidRows}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {validationResult.hasErrorReport && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadAuthenticatedFile(
                        `/bulk-imports/${validationResult.jobId}/error-report`,
                        'bulk-import-errors.csv',
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Error Report (.csv)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
                >
                  Adjust Mapping
                </button>
                <button
                  type="button"
                  disabled={validationResult.validRows === 0 || commitMutation.isPending}
                  onClick={() => commitMutation.mutate()}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {commitMutation.isPending
                    ? 'Importing...'
                    : `Import ${validationResult.validRows} Valid Products`}
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              {(['ALL', 'VALID', 'INVALID'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPreviewFilter(tab)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    previewFilter === tab ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Row</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Title & SKU</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price / Stock</th>
                    <th className="px-4 py-3">Validation Issues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPreviewRows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">#{row.rowNumber}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            row.status === 'VALID' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{row.mappedData.title || '—'}</p>
                        <p className="text-xs font-mono text-slate-500">{row.mappedData.sku || 'No SKU'}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{row.mappedData.category || '—'}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {row.mappedData.price} / {row.mappedData.stockQuantity}
                      </td>
                      <td className="px-4 py-3 text-xs text-red-600">
                        {row.errors.length ? (
                          <span className="flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {row.errors.join('; ')}
                          </span>
                        ) : (
                          <span className="text-emerald-600">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Step 4: Commit Result */}
        {step === 4 && commitResult && (
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Successfully Imported {commitResult.importedCount} Products
                  </h2>
                  <p className="text-xs text-slate-600">
                    {commitResult.invalidRows} invalid rows were skipped (check Error Report if needed).
                  </p>
                </div>
              </div>
              <div className="flex gap-2.5">
                <Link
                  href={`/publish?productIds=${commitResult.importedProducts.map((p) => p.id).join(',')}`}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <Rocket className="h-4 w-4" /> Smart Bulk Publish Now
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setUploadedJob(null);
                    setValidationResult(null);
                    setCommitResult(null);
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Import Another File
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {commitResult.importedProducts.map((p) => (
                <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-semibold text-slate-900">{p.title}</span>
                    <span className="ml-2 font-mono text-xs text-slate-500">({p.sku})</span>
                  </div>
                  <Link href={`/products/${p.id}`} className="text-xs font-semibold text-blue-600 hover:underline">
                    View / Add Images
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Import History */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-bold text-slate-900">Import History & Results</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">File</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Rows (Valid / Invalid)</th>
                  <th className="px-4 py-3">Imported</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Error Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!history?.length ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">No import jobs recorded yet.</td>
                  </tr>
                ) : (
                  history.map((job) => (
                    <tr key={job.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{job.originalFilename}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {job.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {job.totalRows} ({job.validRows} valid / {job.invalidRows} invalid)
                      </td>
                      <td className="px-4 py-3 font-semibold text-emerald-700">{job.importedCount}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {new Date(job.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {job.errorReportKey ? (
                          <button
                            type="button"
                            onClick={() =>
                              downloadAuthenticatedFile(`/bulk-imports/${job.id}/error-report`, `errors-${job.id}.csv`)
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                          >
                            <Download className="h-3.5 w-3.5" /> CSV
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </UserShell>
  );
}
