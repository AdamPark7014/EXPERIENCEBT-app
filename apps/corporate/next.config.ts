import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      allowedOrigins: [
        'experiencebt.com',
        'www.experiencebt.com',
        'experiencebt.com.mx',
        'www.experiencebt.com.mx',
        'corporate.experiencebt.com',
      ],
    },
  },
};

export default nextConfig;
