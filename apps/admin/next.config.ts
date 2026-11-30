import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Pacotes do monorepo são TypeScript puro.
  transpilePackages: ['@motofreela/core', '@motofreela/ui', '@motofreela/db', '@motofreela/auth'],
  poweredByHeader: false,
};

export default nextConfig;
