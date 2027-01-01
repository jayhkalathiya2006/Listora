'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { ProductForm } from '@/components/products/product-form';

export default function NewProductPage() {
  return (
    <UserShell
      title="Manual Product Listing"
      subtitle="Enter common product details, variants, and images once to publish across marketplaces."
    >
      <div className="space-y-4">
        <Link href="/products" className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Product Catalog
        </Link>
        <ProductForm />
      </div>
    </UserShell>
  );
}
