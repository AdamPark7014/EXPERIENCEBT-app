import type { ReactNode } from 'react';

// El login usa la misma letra redondeada del panel (M PLUS Rounded 1c, --font-body del layout raíz),
// para que la entrada y el panel se sientan igual de amigables (Adam, 12-12).
export default function LoginLayout({ children }: { children: ReactNode }) {
  return <div>{children}</div>;
}
