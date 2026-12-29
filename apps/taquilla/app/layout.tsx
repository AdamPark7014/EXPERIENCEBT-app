import type { Metadata, Viewport } from 'next';
import { Geist } from 'next/font/google';
import { SURFACE_BRAND_EXPERIENCEBT } from '@boletera/shared';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { InstallAppPrompt } from '@/components/InstallAppPrompt';
import { THEME_BOOT } from '@/lib/theme';
import { ThemeBoot } from '@/components/ThemeBoot';
import Script from 'next/script';
import '@boletera/ui/src/styles/brands.scss';
import { Mostrador } from '@/components/Mostrador';
import { MobileNav } from '@/components/MobileNav';
import './globals.scss';

/* La misma letra del panel: la taquilla y la administración son un solo producto (26-12-2026). */
const body = Geist({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

/**
 * La taquilla es una sola (taquilla.experiencebt.com.mx), la opera ExperienceBT
 * y vende todos los eventos: siempre lleva nuestra marca, nunca la del cliente.
 */
async function brandFromRequest() {
  return SURFACE_BRAND_EXPERIENCEBT;
}

export async function generateMetadata(): Promise<Metadata> {
  const brand = await brandFromRequest();
  return {
    title: brand.boxofficeTitle,
    description: 'Vende y entrega boletos en taquilla',
    applicationName: brand.boxofficeTitle,
    manifest: '/manifest.json',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: brand.boxofficeSubtitle,
    },
    icons: {
      icon: [
        { url: '/favicon.ico?v=negro', sizes: '48x48', type: 'image/x-icon' },
        { url: '/icon-192.png?v=negro', sizes: '192x192', type: 'image/png' },
        { url: '/icon-512.png?v=negro', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/icon-192.png?v=negro', sizes: '192x192', type: 'image/png' }],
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
    <html lang="es" data-brand={brand.dataBrand} suppressHydrationWarning>
      <body className={body.variable}>
        {/* Tema antes de pintar, sin destello del contrario. Con next/script no rompe la hidratación. */}
        <Script id="theme-boot" strategy="beforeInteractive">
          {THEME_BOOT}
        </Script>
        <ThemeBoot />
        <ServiceWorkerRegister />
        <InstallAppPrompt appLabel={brand.boxofficeSubtitle} />
        <Mostrador>{children}</Mostrador>
        <MobileNav />
      </body>
    </html>
  );
}
