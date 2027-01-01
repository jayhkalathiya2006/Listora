import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Publish Listings');

export default function PublishLayout({ children }: { children: ReactNode }) {
  return children;
}
