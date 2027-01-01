import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata(
  'Create Seller Account',
  'Create your Listora account to manage multi-marketplace product listings across Amazon, Flipkart, Meesho, and Shopify.',
);

export default function SignupLayout({ children }: { children: ReactNode }) {
  return children;
}
