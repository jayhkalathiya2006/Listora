import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Subscription & Billing');

export default function SubscriptionLayout({ children }: { children: ReactNode }) {
  return children;
}
