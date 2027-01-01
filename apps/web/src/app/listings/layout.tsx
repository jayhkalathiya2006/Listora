import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Listing History');

export default function ListingsLayout({ children }: { children: ReactNode }) {
  return children;
}
