import type { Metadata, Viewport } from 'next';
import { Bebas_Neue, Space_Grotesk } from 'next/font/google';
import { headers } from 'next/headers';
import { resolveSurfaceBrand, resolveSurfaceBrandFromHost, SURFACE_BRAND_PLATFORM } from '@boletera/shared';
import { ToastProvider } from '@/components/Toast/ToastProvider';
import { InstallAppPrompt } from '@/components/InstallAppPrompt';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { Providers } from './providers';
import '@boletera/ui/src/styles/theme.scss';
import './globals.scss';

const heading = Bebas_Neue({ subsets: ['latin'], variable: '--font-heading', weight: '400' });
const body = Space_Grotesk({ subsets: ['latin'], variable: '--font-body' });

async function brandFromRequest() {
  const h = await headers();
  const surface = h.get('x-ebt-surface');
  if (surface === 'platform_admin') return SURFACE_BRAND_PLATFORM;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const surface = h.get('x-ebt-surface');
  if (surface === 'platform_admin') {
    return resolveSurfaceBrandFromHost(host ?? 'admin-preview.experiencebt.com.mx');
  }
  const tenant = h.get('x-ebt-tenant');
  if (tenant) return resolveSurfaceBrand(tenant);
  return resolveSurfaceBrandFromHost(host);
}

export async function generateMetadata(): Promise<Metadata> {
  const brand = await brandFromRequest();
  return {
    title: brand.panelTitle,
    description: brand.description,
    applicationName: brand.panelTitle,
    manifest: '/manifest.json',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: brand.name,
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
    themeColor: brand.themeColor,
    width: 'device-width',
    initialScale: 1,
  };
}

/**
 * Inline boot: sets data-theme on <html> before paint to avoid FOUC.
 * Key/resolution must stay aligned with components/shell/storage.ts
 * (ebt.admin.theme + legacy pumpkin.admin.theme).
 */
<<<<<<< HEAD
function themeBootScriptFor(brandId: string): string {
  const key = brandId === 'terror' ? 'terror.admin.theme' : 'pumpkin.admin.theme';
  return `(function(){try{var k=${JSON.stringify(key)};var p=localStorage.getItem(k);var pref=p==='light'||p==='dark'||p==='system'?p:'light';var dark=pref==='dark'||(pref==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var t=dark?'dark':'light';var r=document.documentElement;r.setAttribute('data-theme',t);r.setAttribute('data-theme-preference',pref);}catch(e){}})();`;
}
=======
const themeBootScript = `(function(){try{var k='ebt.admin.theme';var legacy='pumpkin.admin.theme';var p=localStorage.getItem(k)||localStorage.getItem(legacy);var pref=p==='light'||p==='dark'||p==='system'?p:'light';var dark=pref==='dark'||(pref==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var t=dark?'dark':'light';var r=document.documentElement;r.setAttribute('data-theme',t);r.setAttribute('data-theme-preference',pref);}catch(e){}})();`;
>>>>>>> cursor/platform-admin-panels

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const brand = await brandFromRequest();
  return (
    <html lang="es" suppressHydrationWarning data-brand={brand.dataBrand}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScriptFor(brand.dataBrand) }} />
      </head>
      <body className={`${heading.variable} ${body.variable}`}>
        <ServiceWorkerRegister />
        <Providers>
          <ToastProvider>
            <InstallAppPrompt appLabel={`${brand.name} Panel`} />
            {children}
          </ToastProvider>
        </Providers>
      </body>
    </html>
  );
}
