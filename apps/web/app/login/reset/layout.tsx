import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Nueva contraseña', robots: { index: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
