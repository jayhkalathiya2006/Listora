import type { NextConfig } from 'next';

const NOINDEX_HEADER = [
  {
    key: 'X-Robots-Tag',
    value: 'noindex, nofollow, noarchive',
  },
];

const NOINDEX_ROUTES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/dashboard',
  '/products',
  '/products/:path*',
  '/seller-accounts',
  '/publish',
  '/listings',
  '/branding',
  '/settings',
  '/subscription',
  '/support',
  '/notifications',
  '/admin',
  '/admin/:path*',
];

const nextConfig: NextConfig = {
  transpilePackages: ['@listing/shared'],
  poweredByHeader: false,
  compress: true,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
      ...NOINDEX_ROUTES.map((source) => ({
        source,
        headers: NOINDEX_HEADER,
      })),
    ];
  },
};

export default nextConfig;
