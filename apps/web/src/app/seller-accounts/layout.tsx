import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Seller Accounts');

export default function SellerAccountsLayout({ children }: { children: ReactNode }) {
  return children;
}
