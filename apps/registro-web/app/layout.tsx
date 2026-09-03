import type { Metadata } from 'next';
import { Outfit, Fraunces } from 'next/font/google';
import { Providers } from './providers';
import './globals.scss';

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'FICTI TECH CAPITAL REGISTRO',
  description: 'Regístrate y obtén tu gafete digital de acceso al evento',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className={`${outfit.variable} ${fraunces.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
