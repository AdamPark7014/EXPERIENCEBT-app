import type { Metadata, Viewport } from 'next';
import { Nunito } from 'next/font/google';
import { headers } from 'next/headers';
import { resolveSurfaceBrand, resolveSurfaceBrandFromHost } from '@boletera/shared';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { InstallAppPrompt } from '@/components/InstallAppPrompt';
import '@boletera/ui/src/styles/brands.scss';
import './globals.scss';

const body = Nunito({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

async function brandFromRequest() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const tenant = h.get('x-ebt-tenant');
  if (tenant) return resolveSurfaceBrand(tenant);
  return resolveSurfaceBrandFromHost(host);
}

export async function generateMetadata(): Promise<Metadata> {
  const brand = await brandFromRequest();
  return {
    title: brand.boxofficeTitle,
    description: brand.description,
    applicationName: brand.boxofficeTitle,
    manifest: '/manifest.json',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: brand.boxofficeSubtitle,
    },
    icons: {
      icon: [
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await brandFromRequest();
  return {
    // B/N chrome for installed PWA / mobile browser UI (ops PDA)
    themeColor: [
      { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
      { media: '(prefers-color-scheme: light)', color: '#ffffff' },
      { color: brand.themeColor || '#0a0a0a' },
    ],
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  };
}

export default async function TaquillaLayout({ children }: { children: React.ReactNode }) {
  const brand = await brandFromRequest();
  return (
    <html lang="es" data-brand={brand.dataBrand}>
      <body className={body.variable}>
        <ServiceWorkerRegister />
        <InstallAppPrompt appLabel={brand.boxofficeSubtitle} />
        {children}
      </body>
    </html>
  );
}
