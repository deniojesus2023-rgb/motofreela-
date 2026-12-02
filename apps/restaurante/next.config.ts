import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Pacotes do monorepo são TypeScript puro.
  transpilePackages: ['@motofreela/core', '@motofreela/ui', '@motofreela/db', '@motofreela/auth'],
  poweredByHeader: false,
  // Site estático (Cloudflare Pages): tudo roda no navegador via Supabase.
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
