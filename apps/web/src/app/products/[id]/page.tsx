'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { ProductDetailData, ProductForm } from '@/components/products/product-form';
import { apiFetch } from '@/lib/api-client';

export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['product', id],
    queryFn: () => apiFetch<ProductDetailData>(`/products/${id}`, { scope: 'user' }),
  });

  return (
    <UserShell title="Edit Product" subtitle="Update common product specifications, variants, and images.">
      <div className="space-y-4">
        <Link href="/products" className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--cb-primary-ink) hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Product Catalog
        </Link>
        {isLoading ? (
          <div className="cb-pane p-8 text-center text-sm cb-muted">
            Loading product details...
          </div>
        ) : isError || !data ? (
          <div className="rounded-2xl bg-(--cb-down-soft) p-8 text-center text-sm text-(--cb-down)">
            {error instanceof Error ? error.message : 'Unable to load product details.'}
          </div>
        ) : (
          <ProductForm initialProduct={data} />
        )}
      </div>
    </UserShell>
  );
}
