import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Live root = .com.mx (.com NXDOMAIN). Keep legacy .com entries inert.
      // Preview only until apex cutover (phase 9). Never route apex here.
      allowedOrigins: [
        'experiencebt.com.mx',
        'www.experiencebt.com.mx',
        'corporate.experiencebt.com.mx',
        'experiencebt.com',
        'www.experiencebt.com',
        'corporate.experiencebt.com',
        'localhost:3010',
      ],
    },
  },
};

export default nextConfig;
