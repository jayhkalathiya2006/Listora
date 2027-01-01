'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Edit, FileSpreadsheet, Plus, Rocket, Search, Trash2 } from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { apiFetch } from '@/lib/api-client';

interface ProductListItem {
  id: string;
  title: string;
  sku: string;
  category: string;
  price: number;
  currency: string;
  stockQuantity: number;
  status: 'DRAFT' | 'READY' | 'ARCHIVED';
  source: string;
  updatedAt: string;
  _count: { variants: number; images: number; listingRecords: number };
}

interface ProductsResponse {
  items: ProductListItem[];
  pagination: { page: number; total: number; totalPages: number };
}

export default function ProductsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['products', search, status],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      return apiFetch<ProductsResponse>(`/products?${params.toString()}`, { scope: 'user' });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/products/${id}/duplicate`, { method: 'POST', scope: 'user' }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Unable to duplicate product.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/products/${id}`, { method: 'DELETE', scope: 'user' }),
    onSuccess: (_res, id) => {
      setActionError(null);
      setConfirmDeleteId(null);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Unable to delete product.'),
  });

  function toggleSelection(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <UserShell
      title="Product Catalog"
      subtitle="Maintain common product records once and publish to any connected seller account."
    >
      <div className="space-y-5">
        {(actionError || isError) && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {actionError || (error instanceof Error ? error.message : 'Unable to load products.')}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 min-w-[260px] gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products by title, SKU, or category..."
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="READY">Ready</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {selectedIds.length > 0 && (
              <Link
                href={`/publish?productIds=${selectedIds.join(',')}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Rocket className="h-4 w-4" /> Bulk Publish ({selectedIds.length})
              </Link>
            )}
            <Link
              href="/products/import"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4" /> Bulk Excel / CSV
            </Link>
            <Link
              href="/products/new"
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="h-4 w-4" /> Add Product
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={Boolean(data?.items.length && selectedIds.length === data.items.length)}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked && data ? data.items.map((p) => p.id) : [])
                    }
                  />
                </th>
                <th className="px-4 py-3">Product & SKU</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Variants / Images</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">Loading products...</td>
                </tr>
              ) : !data?.items.length ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No products found. Add a product manually or import via Excel/CSV.
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={() => toggleSelection(p.id)}
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{p.title}</p>
                      <p className="text-xs font-mono text-slate-500">SKU: {p.sku}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{p.category}</td>
                    <td className="px-4 py-3.5 font-medium text-slate-900">
                      {p.currency} {p.price.toFixed(2)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{p.stockQuantity}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {p._count.variants} variants • {p._count.images} images
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          p.status === 'READY'
                            ? 'bg-emerald-100 text-emerald-700'
                            : p.status === 'ARCHIVED'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <Link
                        href={`/publish?productIds=${p.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <Rocket className="h-3.5 w-3.5" /> Publish
                      </Link>
                      <Link
                        href={`/products/${p.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Edit className="h-3.5 w-3.5" /> Edit
                      </Link>
                      <button
                        type="button"
                        disabled={duplicateMutation.isPending}
                        onClick={() => duplicateMutation.mutate(p.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        title="Duplicate Product"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteId === p.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(p.id)}
                            className="inline-flex items-center rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex items-center rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                          title="Delete Product"
                          aria-label={`Delete ${p.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </UserShell>
  );
}
