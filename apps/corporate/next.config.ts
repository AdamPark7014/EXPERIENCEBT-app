import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      allowedOrigins: [
        'experiencebt.com',
        'www.experiencebt.com',
        'experiencebt.com.mx',
        'www.experiencebt.com.mx',
        // Preview only until apex cutover (phase 9). Never route apex here.
        'corporate.experiencebt.com',
        'corporate.experiencebt.com.mx',
        'localhost:3010',
      ],
    },
  },
};

export default nextConfig;
