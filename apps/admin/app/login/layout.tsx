import type { ReactNode } from 'react';
import { Geist } from 'next/font/google';

// Misma letra que el sitio corporativo (Geist): el login es la puerta de la marca.
const loginFont = Geist({ subsets: ['latin'], variable: '--font-login', display: 'swap' });

export default function LoginLayout({ children }: { children: ReactNode }) {
  return <div className={loginFont.variable}>{children}</div>;
}
