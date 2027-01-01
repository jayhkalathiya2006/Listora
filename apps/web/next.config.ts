import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@listing/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
