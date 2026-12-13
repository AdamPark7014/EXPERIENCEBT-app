import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { SiteFooter } from '@/components/SiteFooter';
import { ContactDock } from '@/components/ContactDock';
import { SiteHeader } from '@/components/SiteHeader';
import styles from './layout.module.css';

/* Geist en titulos y texto: una sola familia sobria, de lectura limpia a
   cualquier tamano. Syne (ancha, de cartel) hacia ver los titulos grandes
   como anuncio y no como plataforma. La mono va en rotulos y numeros. */
const brandFont = Geist({
  subsets: ['latin'],
  variable: '--font-brand',
  weight: ['500', '600', '700'],
  display: 'swap',
});

const bodyFont = Geist({
  subsets: ['latin'],
  variable: '--font-body',
  weight: ['400', '500', '600'],
  display: 'swap',
});

const monoFont = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500'],
  display: 'swap',
});

const siteDescription =
  'Infraestructura de boletera, taquilla y acceso para productores y venues. Marca corporativa ExperienceBT — operación sin ruido de marketplace.';

export const metadata: Metadata = {
  metadataBase: new URL('https://experiencebt.com.mx'),
  title: {
    default: 'ExperienceBT',
    template: '%s · ExperienceBT',
  },
  description: siteDescription,
  applicationName: 'ExperienceBT',
  keywords: [
    'ExperienceBT',
    'boletera',
    'taquilla',
    'acceso eventos',
    'plataforma eventos',
    'México',
  ],
  authors: [{ name: 'ExperienceBT' }],
  openGraph: {
    type: 'website',
    locale: 'es_MX',
    url: 'https://experiencebt.com.mx',
    siteName: 'ExperienceBT',
    title: 'ExperienceBT',
    description: siteDescription,
    // PNG 1200x630: los rastreadores sociales descartan SVG y el enlace
    // se compartiria sin imagen.
    images: [
      {
        url: '/og/experiencebt.png',
        width: 1200,
        height: 630,
        alt: 'ExperienceBT · Boletería digital para eventos',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ExperienceBT',
    description: siteDescription,
    images: ['/og/experiencebt.png'],
  },
  // El apex no servía ningún icono: la pestaña salía con el genérico del
  // navegador, que en una boletera es lo primero que resta confianza.
  icons: {
    icon: [
      { url: '/favicon.ico?v=boleto', sizes: '48x48', type: 'image/x-icon' },
      { url: '/brand/ebt-192.png?v=boleto', sizes: '192x192', type: 'image/png' },
      { url: '/brand/ebt-512.png?v=boleto', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/brand/ebt-180.png?v=boleto', sizes: '180x180', type: 'image/png' }],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: '#060708',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-MX" className={`${brandFont.variable} ${bodyFont.variable} ${monoFont.variable}`}>
      <body>
        <div className={styles.shell}>
          <div className={styles.atmosphere} aria-hidden />
          <SiteHeader />
          <main className={styles.main}>{children}</main>
          <SiteFooter />
        </div>
        {/* Fuera de .shell a propósito: ese contenedor lleva `isolation` y
            `overflow-x: clip`, y el dock es `position: fixed`. Colgarlo del
            body evita depender de cómo se comporte el recorte del ancestro.
            Va en el layout para estar en todas las páginas, no solo la home. */}
        <ContactDock />
      </body>
    </html>
  );
}
