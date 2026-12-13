import type { Metadata, Viewport } from 'next';
import { Bebas_Neue, M_PLUS_Rounded_1c } from 'next/font/google';
import { headers } from 'next/headers';
import { resolveSurfaceBrand, resolveSurfaceBrandFromHost } from '@boletera/shared';
import { ToastProvider } from '@/components/Toast/ToastProvider';
import { InstallAppPrompt } from '@/components/InstallAppPrompt';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { Providers } from './providers';
import '@boletera/ui/src/styles/theme.scss';
import './globals.scss';

const heading = Bebas_Neue({ subsets: ['latin'], variable: '--font-heading', weight: '400' });
// Letra de puntas redondas en todo el panel (Adam, 12-12: «entre más redondeada, mejor»).
// Nunito queda de respaldo en globals.scss. Bebas sólo en cifras grandes del tablero.
const body = M_PLUS_Rounded_1c({
  subsets: ['latin'],
  weight: ['400', '500', '700', '800'],
  variable: '--font-body',
  display: 'swap',
});

async function brandFromRequest() {
  const h = await headers();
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
    // ?v=boleto: Chrome guarda el favicon por URL; cambiar la URL obliga a pedir el logo nuevo.
    // Las tres rutas se resuelven por Host (app/icon-*.png, app/favicon.ico):
    // esta imagen sirve ExperienceBT y Casa del Terror desde el mismo contenedor.
    icons: {
      icon: [
        { url: '/favicon.ico?v=boleto', sizes: '48x48', type: 'image/x-icon' },
        { url: '/icon-192.png?v=boleto', sizes: '192x192', type: 'image/png' },
        { url: '/icon-512.png?v=boleto', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/icon-192.png?v=boleto', sizes: '192x192', type: 'image/png' }],
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await brandFromRequest();
  return {
    // B/N chrome for installed PWA / mobile browser UI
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

/**
 * Inline boot: sets data-theme on <html> before paint to avoid FOUC.
 * Key/resolution must stay aligned with components/shell/storage.ts
 * (ebt.admin.theme + legacy pumpkin.admin.theme).
 */
const themeBootScript = `(function(){try{var k='ebt.admin.theme';var legacy='pumpkin.admin.theme';var p=localStorage.getItem(k)||localStorage.getItem(legacy);var pref=p==='light'||p==='dark'||p==='system'?p:'light';var dark=pref==='dark'||(pref==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var t=dark?'dark':'light';var r=document.documentElement;r.setAttribute('data-theme',t);r.setAttribute('data-theme-preference',pref);}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const brand = await brandFromRequest();
  return (
    <html lang="es" suppressHydrationWarning data-brand={brand.dataBrand}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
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
