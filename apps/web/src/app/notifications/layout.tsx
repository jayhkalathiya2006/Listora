import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Notifications');

export default function NotificationsLayout({ children }: { children: ReactNode }) {
  return children;
}
