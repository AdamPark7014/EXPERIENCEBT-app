'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './MobileNav.module.scss';

/**
 * Menú único de la taquilla en el celular: barra fija abajo, al alcance del pulgar.
 * En escritorio no se pinta (allá manda Inicio con sus mosaicos y las teclas F).
 * En Venta tampoco: ahí la barra de abajo es la de cobrar y el flujo se sale con la flecha.
 */
const ITEMS = [
  { href: '/', mod: 'inicio', label: 'Inicio', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { href: '/venta', mod: 'venta', label: 'Venta', icon: 'M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM10 7v12' },
  { href: '/buscar', mod: 'buscar', label: 'Buscar', icon: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm5.2 12.2L21 21' },
  { href: '/corte', mod: 'corte', label: 'Corte', icon: 'M4 6h16v12H4zM4 10h16M8 14h3' },
  { href: '/ajustes', mod: 'ajustes', label: 'Ajustes', icon: 'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 2v3m0 14v3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1M2 12h3m14 0h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1' },
];

export function MobileNav() {
  const path = usePathname() ?? '/';
  if (path.startsWith('/venta') || path.startsWith('/login')) return null;
  return (
    <nav className={styles.bar} aria-label="Menú de la taquilla">
      {ITEMS.map((it) => {
        const active = it.href === '/' ? path === '/' : path.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} className={styles.item} data-mod={it.mod} aria-current={active ? 'page' : undefined}>
            <span className={styles.icon} aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d={it.icon} />
              </svg>
            </span>
            <span>{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
