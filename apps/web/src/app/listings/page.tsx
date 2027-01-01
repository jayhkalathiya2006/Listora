'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

interface ListingItem {
  id: string;
  status: 'PUBLISHED' | 'PENDING' | 'FAILED' | 'REJECTED';
  externalListingId: string | null;
  externalListingUrl: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  retryCount: number;
  publishedAt: string | null;
  updatedAt: string;
  product: { id: string; title: string; sku: string; price: number; currency: string };
  sellerAccount: { id: string; accountLabel: string; connectionStatus: string };
  marketplace: { code: string; displayName: string };
}

interface HistoryItem {
  id: string;
  marketplaceCode: string;
  sellerAccountLabel: string;
  productTitle: string;
  sku: string;
  eventStatus: string;
  errorDetails: string | null;
  publishedAt: string;
  expiresAt: string;
}

const TABS = ['ALL', 'PUBLISHED', 'PENDING', 'FAILED', 'REJECTED', 'HISTORY'] as const;

export default function ListingsManagementPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('ALL');
  const [marketplaceFilter, setMarketplaceFilter] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: marketplaces } = useQuery({
    queryKey: ['marketplaces-filter'],
    queryFn: () =>
      apiFetch<Array<{ code: string; displayName: string }>>('/marketplaces', { scope: 'user' }),
  });

  const { data: listings, isLoading: loadingListings } = useQuery({
    queryKey: ['listings', activeTab, marketplaceFilter],
    enabled: activeTab !== 'HISTORY',
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeTab !== 'ALL' && activeTab !== 'HISTORY') params.set('status', activeTab);
      if (marketplaceFilter) params.set('marketplaceCode', marketplaceFilter);
      return apiFetch<ListingItem[]>(`/listings?${params.toString()}`, { scope: 'user' });
    },
  });

  const { data: history, isLoading: loadingHistory } = useQuery({
    queryKey: ['listings-history-72h'],
    enabled: activeTab === 'HISTORY',
    queryFn: () => apiFetch<HistoryItem[]>('/listings/history', { scope: 'user' }),
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/listings/${id}/retry`, { method: 'POST', scope: 'user' }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      queryClient.invalidateQueries({ queryKey: ['listings-history-72h'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to retry listing.'),
  });

  return (
    <UserShell
      title="Listing Management & 72-Hour History"
      subtitle="Track listing status per marketplace and seller account, retry failed listings, and view 72-hour platform history."
    >
      <div className="space-y-5">
        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {actionError}
          </div>
        )}
        {/* Tabs & Marketplace Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-white border border-slate-200 p-1">
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === tab ? 'text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                }`}
                style={activeTab === tab ? { backgroundColor: 'var(--brand-primary)' } : undefined}
              >
                {tab === 'HISTORY' ? '72h Activity History' : tab}
              </button>
            ))}
          </div>

          {activeTab !== 'HISTORY' && (
            <select
              value={marketplaceFilter}
              onChange={(e) => setMarketplaceFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium"
            >
              <option value="">All Marketplaces</option>
              {(marketplaces || []).map((m) => (
                <option key={m.code} value={m.code}>
                  {m.displayName}
                </option>
              ))}
            </select>
          )}
        </div>

        {activeTab === 'HISTORY' ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0" />
              <span>
                <strong>72-Hour Retention Policy:</strong> Platform listing history logs shown below are automatically
                purged after 72 hours. Cleanup affects only internal platform records—your live marketplace listings
                remain completely untouched.
              </span>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product & SKU</th>
                    <th className="px-4 py-3">Marketplace / Account</th>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Published At</th>
                    <th className="px-4 py-3">Auto-Cleanup At (72h)</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingHistory ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">Loading history...</td>
                    </tr>
                  ) : !history?.length ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No active listing history within the 72-hour window.
                      </td>
                    </tr>
                  ) : (
                    history.map((h) => (
                      <tr key={h.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{h.productTitle}</p>
                          <p className="text-xs font-mono text-slate-500">{h.sku}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {h.marketplaceCode} • {h.sellerAccountLabel}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {h.eventStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {new Date(h.publishedAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-xs text-amber-700">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" /> {new Date(h.expiresAt).toLocaleString()}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{h.errorDetails || 'Success'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product & SKU</th>
                  <th className="px-4 py-3">Marketplace & Account</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Error / External Reference</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingListings ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">Loading listings...</td>
                  </tr>
                ) : !listings?.length ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No listings found under this view. Use Smart Publish to push products to seller accounts.
                    </td>
                  </tr>
                ) : (
                  listings.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">{item.product.title}</p>
                        <p className="text-xs font-mono text-slate-500">SKU: {item.product.sku}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">{item.sellerAccount.accountLabel}</p>
                        <p className="text-xs text-slate-500">{item.marketplace.displayName}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            item.status === 'PUBLISHED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : item.status === 'PENDING'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {item.status === 'PUBLISHED' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-mono">
                            {item.externalListingId}
                            {item.externalListingUrl && (
                              <a
                                href={item.externalListingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="View external marketplace listing"
                              >
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                          </span>
                        ) : (
                          <span className="text-red-600">
                            {item.errorCode ? `[${item.errorCode}] ` : ''}
                            {item.errorMessage || 'Pending sync'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {new Date(item.updatedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-2 whitespace-nowrap">
                        <Link
                          href={`/products/${item.product.id}`}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Edit Product
                        </Link>
                        {(item.status === 'FAILED' || item.status === 'REJECTED') && (
                          <button
                            type="button"
                            disabled={retryMutation.isPending}
                            onClick={() => retryMutation.mutate(item.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Retry
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </UserShell>
  );
}
