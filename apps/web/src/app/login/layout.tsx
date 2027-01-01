import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata(
  'Seller Sign In',
  'Sign in to your Listora seller dashboard to manage products, marketplace accounts, and listings.',
);

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
