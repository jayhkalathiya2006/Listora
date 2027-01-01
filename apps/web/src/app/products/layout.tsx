import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Products Catalog');

export default function ProductsLayout({ children }: { children: ReactNode }) {
  return children;
}
