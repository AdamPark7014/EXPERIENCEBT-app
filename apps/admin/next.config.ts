import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@boletera/ui', '@boletera/venue-3d', '@boletera/venue-engine'],
  experimental: {
    serverActions: {
      allowedOrigins: [
        'terror.experiencebt.com',
        'taquilla.terror.experiencebt.com',
        'manager.terror.experiencebt.com',
        'experiencebt.com',
        'www.experiencebt.com',
        'admin.experiencebt.com',
        'admin-preview.experiencebt.com',
        'corporate.experiencebt.com',
        'terror.experiencebt.com.mx',
        'taquilla.terror.experiencebt.com.mx',
        'manager.terror.experiencebt.com.mx',
        'experiencebt.com.mx',
        'www.experiencebt.com.mx',
        'admin.experiencebt.com.mx',
        ...Array.from({ length: 11 }, (_, i) => `localhost:${3000 + i}`),
      ],
    },
  },
};

export default nextConfig;
