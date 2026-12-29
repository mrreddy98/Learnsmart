import type { NextConfig } from 'next';

const config: NextConfig = {
  // In production Vercel sends /api to the Python function (see vercel.json).
  async rewrites() {
    if (process.env.VERCEL) return [];
    const backend = process.env.BACKEND_URL ?? 'http://127.0.0.1:8000';
    return [{ source: '/api/:path*', destination: `${backend}/api/:path*` }];
  },
};

export default config;
