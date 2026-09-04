'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './SiteHeader.module.css';

const LINKS = [
  { href: '/', label: 'Inicio' },
  { href: '/servicios', label: 'Servicios' },
  { href: '/contacto', label: 'Contacto' },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const onHome = pathname === '/';

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link
          className={onHome ? `${styles.logo} ${styles.logoQuiet}` : styles.logo}
          href="/"
          aria-label="EXPERIENCEBT inicio"
        >
          EXPERIENCEBT
        </Link>
        <nav className={styles.nav} aria-label="Principal">
          {LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? `${styles.link} ${styles.linkActive}` : styles.link}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
