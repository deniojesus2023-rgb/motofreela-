import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Pacotes do monorepo são TypeScript puro.
  transpilePackages: ['@motofreela/core', '@motofreela/ui'],
  poweredByHeader: false,
};

export default nextConfig;
