import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Instrument_Sans, Syne } from 'next/font/google';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import styles from './layout.module.css';

const brandFont = Syne({
  subsets: ['latin'],
  variable: '--font-brand',
  weight: ['600', '700', '800'],
  display: 'swap',
});

const bodyFont = Instrument_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  weight: ['400', '500', '600'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'EXPERIENCEBT',
    template: '%s · EXPERIENCEBT',
  },
  description:
    'Infraestructura de boletera, taquilla y operación de eventos. Marca corporativa ExperienceBT.',
};

export const viewport: Viewport = {
  themeColor: '#050505',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-MX" className={`${brandFont.variable} ${bodyFont.variable}`}>
      <body>
        <div className={styles.shell}>
          <div className={styles.atmosphere} aria-hidden />
          <SiteHeader />
          <main className={styles.main}>{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
