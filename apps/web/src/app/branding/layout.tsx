import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Workspace Branding');

export default function BrandingLayout({ children }: { children: ReactNode }) {
  return children;
}
