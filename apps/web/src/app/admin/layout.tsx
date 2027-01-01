import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Admin Portal');

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
