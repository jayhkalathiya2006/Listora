import type { Metadata } from 'next';
import { Urbanist } from 'next/font/google';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import { AppProviders } from '@/components/providers';
import './globals.css';

const urbanist = Urbanist({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
});

export const metadata: Metadata = {
  title: `${process.env.NEXT_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName} — ${DEFAULT_BRAND_CONFIG.tagline}`,
  description:
    'Create product info once and publish across Amazon, Flipkart, Meesho, Shopify, and more from one dashboard.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={urbanist.className}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
