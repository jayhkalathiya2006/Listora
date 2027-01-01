import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildNoIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = buildNoIndexMetadata('Forgot Password');

export default function ForgotPasswordLayout({ children }: { children: ReactNode }) {
  return children;
}
