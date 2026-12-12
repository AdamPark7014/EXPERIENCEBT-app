import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@boletera/ui', '@boletera/venue-engine'],
  experimental: {
    serverActions: {
      // Live root = .com.mx (.com NXDOMAIN). Legacy .com kept inert.
      allowedOrigins: [
        'feriapuebla.experiencebt.com.mx',
        'taquilla.experiencebt.com.mx',
        'taquilla.experiencebt.com',
        'experiencebt.com.mx',
        'www.experiencebt.com.mx',
        'admin.experiencebt.com.mx',
        'admin-preview.experiencebt.com.mx',
        'corporate.experiencebt.com.mx',
        'experiencebt.com',
        'www.experiencebt.com',
        'admin.experiencebt.com',
        'admin-preview.experiencebt.com',
        'corporate.experiencebt.com',
        ...Array.from({ length: 11 }, (_, i) => `localhost:${3000 + i}`),
      ],
    },
  },
  // Screen Wake Lock for /buscar scan sessions. If Traefik sets
  // Permissions-Policy without wake-lock, KeepAwake no-ops — keep wake-lock
  // allowed on taquilla hosts at the edge.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [{ key: 'Permissions-Policy', value: 'wake-lock=(self)' }],
      },
    ];
  },
};

export default nextConfig;
