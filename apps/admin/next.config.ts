import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@boletera/ui', '@boletera/venue-3d', '@boletera/venue-engine'],
  experimental: {
    serverActions: {
      // Live root = .com.mx (.com NXDOMAIN). Legacy .com kept inert.
      allowedOrigins: [
        'terror.experiencebt.com.mx',
        'taquilla.terror.experiencebt.com.mx',
        'manager.terror.experiencebt.com.mx',
        'demo.experiencebt.com.mx',
        'manager.demo.experiencebt.com.mx',
        'taquilla.demo.experiencebt.com.mx',
        'panel.experiencebt.com.mx',
        'demo.experiencebt.com',
        'manager.demo.experiencebt.com',
        'taquilla.demo.experiencebt.com',
        'panel.experiencebt.com',
        'experiencebt.com.mx',
        'www.experiencebt.com.mx',
        'admin.experiencebt.com.mx',
        'admin-preview.experiencebt.com.mx',
        'corporate.experiencebt.com.mx',
        'terror.experiencebt.com',
        'taquilla.terror.experiencebt.com',
        'manager.terror.experiencebt.com',
        'experiencebt.com',
        'www.experiencebt.com',
        'admin.experiencebt.com',
        'admin-preview.experiencebt.com',
        'corporate.experiencebt.com',
        ...Array.from({ length: 11 }, (_, i) => `localhost:${3000 + i}`),
      ],
    },
  },
};

export default nextConfig;
