import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Account Settings');

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
