'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ActionIcon, type Modulo } from './ActionIcon';
import styles from './MobileNav.module.scss';

/**
 * Menú único de la taquilla en el celular: barra fija abajo, al alcance del pulgar.
 * Mismos destinos y nombres que la barra de arriba en escritorio (TopBar), que ahí la sustituye.
 * En Venta tampoco: ahí la barra de abajo es la de cobrar y el flujo se sale con la flecha.
 */
const ITEMS: { href: string; mod: Modulo; label: string }[] = [
  { href: '/', mod: 'venta', label: 'Vender' },
  { href: '/buscar', mod: 'buscar', label: 'Buscar' },
  { href: '/willcall', mod: 'entrega', label: 'Entregar' },
  { href: '/corte', mod: 'corte', label: 'Corte' },
  { href: '/ajustes', mod: 'ajustes', label: 'Ajustes' },
];

export function MobileNav() {
  const path = usePathname() ?? '/';
  if (path.startsWith('/venta') || path.startsWith('/login')) return null;
  return (
    <nav className={styles.bar} aria-label="Menú de la taquilla">
      {ITEMS.map((it) => {
        const active = it.href === '/' ? path === '/' || path.startsWith('/eventos') : path.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} className={styles.item} aria-current={active ? 'page' : undefined}>
            <ActionIcon mod={it.mod} />
            <span>{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
