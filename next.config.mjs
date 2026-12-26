import { availableParallelism } from 'node:os';
import bundleAnalyzer from '@next/bundle-analyzer';

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  // All current 'use cache' scopes read files shipped with this build.
  // A new build changes the cache key. Give live sources an explicit profile.
  cacheLife: {
    default: { stale: 300, revalidate: 30 * 86400, expire: 365 * 86400 },
  },
  async headers() {
    return [
      {
        source: '/machine-health/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-cache, no-store, max-age=0, must-revalidate',
          },
        ],
      },
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  compiler: {
    removeConsole:
      process.env.NODE_ENV === 'production'
        ? {
            exclude: ['error', 'warn'],
          }
        : false,
  },
  reactCompiler: true,
  experimental: {
    // Next reserves one core by default. Use both for the two-core Vercel builder.
    ...(process.env.VERCEL === '1' && availableParallelism() === 2
      ? { cpus: 2 }
      : {}),
    turbopackFileSystemCacheForDev: true,
    turbopackFileSystemCacheForBuild: true,
    optimizePackageImports: ['lucide-react', 'react-markdown'],
  },
};

export default withBundleAnalyzer(nextConfig);
