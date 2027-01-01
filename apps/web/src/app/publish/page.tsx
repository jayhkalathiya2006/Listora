'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Rocket,
  SlidersHorizontal,
  Store,
  X,
} from 'lucide-react';
import { MARKETPLACE_DEFINITIONS, MarketplaceCode } from '@listing/shared';
import { UserShell } from '@/components/layouts/user-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

interface ProductItem {
  id: string;
  title: string;
  sku: string;
  category: string;
  price: number;
  currency: string;
  status: string;
}

interface SellerAccountItem {
  id: string;
  accountLabel: string;
  externalSellerId: string;
  externalStoreName?: string | null;
  connectionStatus: string;
  marketplace: { code: MarketplaceCode; displayName: string };
}

const MARKETPLACE_BADGE: Record<
  MarketplaceCode,
  { short: string; bg: string; text: string }
> = {
  AMAZON: { short: 'AMZ', bg: 'bg-amber-500/15 border-amber-500/30', text: 'text-amber-600' },
  FLIPKART: { short: 'FK', bg: 'bg-blue-500/15 border-blue-500/30', text: 'text-blue-600' },
  MEESHO: { short: 'MSH', bg: 'bg-pink-500/15 border-pink-500/30', text: 'text-pink-600' },
  SHOPIFY: { short: 'SHP', bg: 'bg-emerald-500/15 border-emerald-500/30', text: 'text-emerald-600' },
};

interface PreviewTarget {
  productId: string;
  productTitle: string;
  sku: string;
  price: number;
  currency: string;
  sellerAccountId: string;
  sellerAccountLabel: string;
  marketplaceCode: MarketplaceCode;
  marketplaceName: string;
  accountHealthy: boolean;
  targetCategoryCode: string;
  mappedFields: Record<string, unknown>;
  validationStatus: 'VALID' | 'WARNINGS' | 'INVALID';
  issues: Array<{ field: string; severity: 'ERROR' | 'WARNING'; message: string }>;
}

interface PreviewResponse {
  totalTargets: number;
  readyCount: number;
  invalidCount: number;
  targets: PreviewTarget[];
}

interface PublishOutcome {
  batch: {
    id: string;
    totalTargets: number;
    succeededCount: number;
    failedCount: number;
    pendingCount: number;
    status: string;
  };
  results: Array<{
    id: string;
    status: string;
    externalListingId?: string;
    errorMessage?: string;
    product: { title: string; sku: string };
    sellerAccount: { accountLabel: string };
    marketplace: { displayName: string };
  }>;
}

function SmartPublishContent() {
  const searchParams = useSearchParams();
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [publishResult, setPublishResult] = useState<PublishOutcome | null>(null);
  const [editingTarget, setEditingTarget] = useState<PreviewTarget | null>(null);
  const [editCategoryCode, setEditCategoryCode] = useState('');
  const [editFields, setEditFields] = useState<Record<string, string>>({});
  const [inspectPayload, setInspectPayload] = useState<PreviewTarget | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramIds = searchParams.get('productIds');
    if (paramIds) {
      setSelectedProducts(paramIds.split(',').filter(Boolean));
    }
  }, [searchParams]);

  const { data: productsRes } = useQuery({
    queryKey: ['products-for-publish'],
    queryFn: () => apiFetch<{ items: ProductItem[] }>('/products?limit=100', { scope: 'user' }),
  });

  const { data: accounts } = useQuery({
    queryKey: ['seller-accounts-for-publish'],
    queryFn: () => apiFetch<SellerAccountItem[]>('/seller-accounts', { scope: 'user' }),
  });

  const previewMutation = useMutation({
    mutationFn: () =>
      apiFetch<PreviewResponse>('/publishing/validate-preview', {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({
          productIds: selectedProducts,
          sellerAccountIds: selectedAccounts,
        }),
      }),
    onSuccess: (res) => {
      setError(null);
      setPreview(res);
      setPublishResult(null);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Validation failed'),
  });

  const saveMappingMutation = useMutation({
    mutationFn: () =>
      apiFetch('/publishing/mapping', {
        method: 'PUT',
        scope: 'user',
        body: JSON.stringify({
          productId: editingTarget!.productId,
          marketplaceCode: editingTarget!.marketplaceCode,
          targetCategoryCode: editCategoryCode,
          mappedFields: editFields,
        }),
      }),
    onSuccess: () => {
      setEditingTarget(null);
      previewMutation.mutate();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Failed to save mapping'),
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      apiFetch<PublishOutcome>('/publishing/batches', {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({
          productIds: selectedProducts,
          sellerAccountIds: selectedAccounts,
        }),
      }),
    onSuccess: (res) => {
      setError(null);
      setPublishResult(res);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Bulk publish failed'),
  });

  function toggleItem(list: string[], setter: (v: string[]) => void, id: string) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  return (
    <UserShell
      title="Smart Bulk Listing & Multi-Platform Publishing"
      subtitle="Select products and seller accounts, validate marketplace schemas, fix fields, preview payloads, and publish in one action."
    >
      <div className="space-y-6">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        {/* Step 1: Selection Grid */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Select Products */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                1. Select Products ({selectedProducts.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setSelectedProducts(
                    selectedProducts.length === (productsRes?.items.length || 0)
                      ? []
                      : (productsRes?.items || []).map((p) => p.id),
                  )
                }
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Toggle All
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
              {!productsRes?.items.length ? (
                <p className="p-4 text-xs text-slate-500">
                  No products yet.{' '}
                  <Link href="/products/new" className="text-blue-600 underline">Add one first</Link>.
                </p>
              ) : (
                productsRes.items.map((p) => (
                  <label key={p.id} className="flex items-center gap-3 px-3.5 py-2.5 text-sm cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={selectedProducts.includes(p.id)}
                      onChange={() => toggleItem(selectedProducts, setSelectedProducts, p.id)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 truncate">{p.title}</p>
                      <p className="text-xs font-mono text-slate-500">{p.sku} • {p.currency} {p.price}</p>
                    </div>
                  </label>
                ))
              )}
            </div>
          </div>

          {/* Select Seller Accounts */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                2. Select Connected Seller Accounts ({selectedAccounts.length})
              </h2>
              <Link href="/seller-accounts" className="text-xs font-semibold text-blue-600 hover:underline">
                Manage Accounts
              </Link>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
              {!accounts?.length ? (
                <p className="p-4 text-xs text-slate-500">
                  No seller accounts connected.{' '}
                  <Link href="/seller-accounts" className="text-blue-600 underline">Connect an account</Link>.
                </p>
              ) : (
                accounts.map((acc) => {
                  const badge = MARKETPLACE_BADGE[acc.marketplace.code] || {
                    short: acc.marketplace.code.slice(0, 3),
                    bg: 'bg-slate-100 border-slate-300',
                    text: 'text-slate-700',
                  };
                  const categories =
                    MARKETPLACE_DEFINITIONS[acc.marketplace.code]?.supportedCategories
                      .map((c) => c.name)
                      .join(', ') || 'General Catalog';
                  const displayName = acc.externalStoreName || acc.accountLabel;

                  return (
                    <label
                      key={acc.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3 text-sm cursor-pointer hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedAccounts.includes(acc.id)}
                          onChange={() => toggleItem(selectedAccounts, setSelectedAccounts, acc.id)}
                        />
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-[11px] font-extrabold tracking-tight ${badge.bg} ${badge.text}`}
                          aria-hidden="true"
                        >
                          {badge.short}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {displayName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {acc.marketplace.displayName} ({acc.externalSellerId})
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            Categories: <span className="font-medium text-slate-700">{categories}</span>
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          acc.connectionStatus === 'CONNECTED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {acc.connectionStatus}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-600">
            Targets to publish:{' '}
            <strong className="text-slate-900">{selectedProducts.length * selectedAccounts.length}</strong>{' '}
            ({selectedProducts.length} products × {selectedAccounts.length} accounts)
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={!selectedProducts.length || !selectedAccounts.length || previewMutation.isPending}
              onClick={() => previewMutation.mutate()}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {previewMutation.isPending ? 'Validating...' : 'Validate & Preview Listings'}
            </button>
            <button
              type="button"
              disabled={!selectedProducts.length || !selectedAccounts.length || publishMutation.isPending}
              onClick={() => publishMutation.mutate()}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Rocket className="h-4 w-4" />
              {publishMutation.isPending ? 'Publishing Batch...' : 'Publish to All Selected Accounts'}
            </button>
          </div>
        </div>

        {/* Validation & Preview Matrix */}
        {preview && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">Smart Validation & Listing Preview</h3>
              <div className="flex gap-3 text-xs font-semibold">
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-700">
                  Ready / Warnings: {preview.readyCount}
                </span>
                <span className="rounded-full bg-red-100 px-3 py-1 text-red-700">
                  Needs Fix: {preview.invalidCount}
                </span>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {preview.targets.map((t) => (
                <div key={`${t.productId}-${t.sellerAccountId}`} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 text-sm">{t.productTitle}</span>
                      <span className="text-xs font-mono text-slate-500">({t.sku})</span>
                      <span className="text-xs text-slate-400">→</span>
                      <span className="font-semibold text-blue-700 text-sm">{t.sellerAccountLabel}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          t.validationStatus === 'VALID'
                            ? 'bg-emerald-100 text-emerald-700'
                            : t.validationStatus === 'WARNINGS'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {t.validationStatus}
                      </span>
                    </div>

                    {t.issues.length > 0 && (
                      <ul className="space-y-1 pt-1">
                        {t.issues.map((iss, idx) => (
                          <li
                            key={idx}
                            className={`text-xs flex items-center gap-1.5 ${
                              iss.severity === 'ERROR' ? 'text-red-600' : 'text-amber-700'
                            }`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {iss.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInspectPayload(t)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview Payload
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const def = MARKETPLACE_DEFINITIONS[t.marketplaceCode];
                        const matchedCat =
                          def.supportedCategories.find((c) => c.code === t.targetCategoryCode) ||
                          def.supportedCategories[0];
                        setEditingTarget(t);
                        setEditCategoryCode(matchedCat.code);
                        const initial: Record<string, string> = {};
                        Object.entries(t.mappedFields).forEach(([k, v]) => {
                          initial[k] = String(v ?? '');
                        });
                        setEditFields(initial);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" /> Map / Fix Fields
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Batch Publishing Progress & Results */}
        {publishResult && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Bulk Publish Complete — {publishResult.batch.status.replace('_', ' ')}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Succeeded: {publishResult.batch.succeededCount} • Failed/Rejected:{' '}
                    {publishResult.batch.failedCount} • Total: {publishResult.batch.totalTargets}
                  </p>
                </div>
              </div>
              <Link href="/listings" className="text-xs font-semibold text-blue-600 hover:underline">
                View All Listings & 72h History →
              </Link>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {publishResult.results.map((r) => (
                <div key={r.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {r.product.title} → {r.sellerAccount.accountLabel}
                    </p>
                    {r.errorMessage ? (
                      <p className="text-xs text-red-600 mt-0.5">{r.errorMessage}</p>
                    ) : (
                      <p className="text-xs text-emerald-700 mt-0.5">External ID: {r.externalListingId}</p>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      r.status === 'PUBLISHED' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Inline Marketplace Mapping Fix Modal */}
      {editingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Map Fields for {editingTarget.marketplaceName}
              </h3>
              <button type="button" aria-label="Close" onClick={() => setEditingTarget(null)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>

            {(() => {
              const def = MARKETPLACE_DEFINITIONS[editingTarget.marketplaceCode];
              const cat =
                def.supportedCategories.find((c) => c.code === editCategoryCode) ||
                def.supportedCategories[0];
              return (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Target Marketplace Category
                    </label>
                    <select
                      value={cat.code}
                      onChange={(e) => setEditCategoryCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {def.supportedCategories.map((c) => (
                        <option key={c.code} value={c.code}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  {cat.requiredFields.map((f) => (
                    <div key={f.key}>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {f.label} {f.required && <span className="text-red-600">*</span>}
                      </label>
                      {f.type === 'select' && f.options ? (
                        <select
                          value={editFields[f.key] || ''}
                          onChange={(e) => setEditFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="">-- Select --</option>
                          {f.options.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          value={editFields[f.key] || ''}
                          onChange={(e) => setEditFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                          placeholder={f.description}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saveMappingMutation.isPending}
                onClick={() => saveMappingMutation.mutate()}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                Save Mapping & Re-Validate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payload Preview Modal */}
      {inspectPayload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Mapped Listing Preview ({inspectPayload.marketplaceName})
              </h3>
              <button type="button" aria-label="Close" onClick={() => setInspectPayload(null)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <pre className="max-h-80 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-emerald-300">
              {JSON.stringify(
                {
                  sku: inspectPayload.sku,
                  category: inspectPayload.targetCategoryCode,
                  price: `${inspectPayload.currency} ${inspectPayload.price}`,
                  mappedFields: inspectPayload.mappedFields,
                },
                null,
                2,
              )}
            </pre>
          </div>
        </div>
      )}
    </UserShell>
  );
}

export default function SmartPublishPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading Smart Publish...</div>}>
      <SmartPublishContent />
    </Suspense>
  );
}
