import type { Metadata } from 'next';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://listora-ebon.vercel.app'
).replace(/\/+$/, '');

export const SITE_NAME = process.env.NEXT_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName;

export const DEFAULT_SEO_TITLE =
  'Listora – Multi-Marketplace Product Listing & Seller Management';

export const DEFAULT_SEO_DESCRIPTION =
  'Manage Amazon, Flipkart, Meesho and Shopify product listings from one dashboard. Import products using Excel or CSV, manage seller accounts and simplify marketplace listing operations with Listora.';

export const TARGET_KEYWORDS: string[] = [
  'Online Seller Management Platform',
  'Multi Marketplace Listing Software',
  'Product Listing Management Software',
  'Amazon Product Listing Management',
  'Flipkart Seller Management',
  'Meesho Product Listing',
  'Shopify Product Management',
  'Bulk Product Upload Software',
  'Excel CSV Product Import',
  'Multi Channel Ecommerce Management',
];

export const PUBLIC_ROUTES = [
  { path: '/', changeFrequency: 'weekly' as const, priority: 1.0 },
  { path: '/features', changeFrequency: 'weekly' as const, priority: 0.9 },
  { path: '/marketplaces', changeFrequency: 'weekly' as const, priority: 0.9 },
  { path: '/privacy-policy', changeFrequency: 'monthly' as const, priority: 0.4 },
  { path: '/terms-of-service', changeFrequency: 'monthly' as const, priority: 0.4 },
];

export const PRIVATE_DISALLOW_PATHS = [
  '/admin',
  '/dashboard',
  '/products',
  '/seller-accounts',
  '/publish',
  '/listings',
  '/branding',
  '/settings',
  '/subscription',
  '/support',
  '/notifications',
  '/forgot-password',
  '/reset-password',
  '/api',
];

export function getSiteUrl(): string {
  return SITE_URL;
}

export function buildCanonicalUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return normalized === '/' ? SITE_URL : `${SITE_URL}${normalized}`;
}

export function buildPublicMetadata({
  title,
  absoluteTitle,
  description,
  path,
  keywords = TARGET_KEYWORDS,
}: {
  title?: string;
  absoluteTitle?: string;
  description: string;
  path: string;
  keywords?: string[];
}): Metadata {
  const canonicalUrl = buildCanonicalUrl(path);
  const fullTitle = absoluteTitle || (title ? `${title} | ${SITE_NAME}` : DEFAULT_SEO_TITLE);

  return {
    title: absoluteTitle ? { absolute: absoluteTitle } : title,
    description,
    keywords,
    alternates: {
      canonical: path === '/' ? '/' : canonicalUrl,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
    openGraph: {
      type: 'website',
      locale: 'en_US',
      url: canonicalUrl,
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      images: [
        {
          url: `${SITE_URL}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: 'Listora Official Logo',
        },
        {
          url: `${SITE_URL}/listora-logo.jpg`,
          width: 2000,
          height: 2000,
          alt: 'Listora Official Logo',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [
        {
          url: `${SITE_URL}/twitter-image`,
          alt: 'Listora Official Logo',
        },
      ],
    },
  };
}

export function buildNoIndexMetadata(title: string, description?: string): Metadata {
  return {
    title,
    ...(description ? { description } : {}),
    robots: {
      index: false,
      follow: false,
      nocache: true,
      googleBot: {
        index: false,
        follow: false,
        noimageindex: true,
      },
    },
  };
}
