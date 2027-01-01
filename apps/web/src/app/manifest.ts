import type { MetadataRoute } from 'next';
import { DEFAULT_SEO_DESCRIPTION, SITE_NAME } from '@/lib/seo';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} – Multi-Marketplace Product Listing & Seller Management`,
    short_name: SITE_NAME,
    description: DEFAULT_SEO_DESCRIPTION,
    start_url: '/',
    display: 'standalone',
    background_color: '#e6ecef',
    theme_color: '#14202a',
    categories: ['business', 'productivity', 'shopping'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/listora-logo.jpg',
        sizes: '2000x2000',
        type: 'image/jpeg',
      },
    ],
  };
}
