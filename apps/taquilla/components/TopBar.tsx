'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { clearTaquillaSession, getTaquillaUser, getTerminalLabel } from '@/lib/auth';
import {
  getOnlineStatus,
  getServerOnlineStatus,
  startConnectivityHeartbeat,
  subscribeOnlineStatus,
} from '@/lib/connectivity';
import { ActionGlyph, type Modulo } from './ActionIcon';
import { useMostrador } from './Mostrador';
import styles from './TopBar.module.scss';

const LINKS: { href: string; mod: Modulo; label: string; hot?: string }[] = [
  { href: '/', mod: 'venta', label: 'Vender', hot: 'F1' },
  { href: '/buscar', mod: 'buscar', label: 'Buscar', hot: 'F3' },
  { href: '/willcall', mod: 'entrega', label: 'Entregar', hot: 'F4' },
  { href: '/corte', mod: 'corte', label: 'Corte', hot: 'F12' },
  { href: '/ajustes', mod: 'ajustes', label: 'Ajustes' },
];

/** Barra única de la caja: a dónde ir, qué caja es y si hay conexión. */
export function TopBar() {
  const path = usePathname() ?? '/';
  const router = useRouter();
  const { lastReceipt, reprint } = useMostrador();
  const { online } = useSyncExternalStore(subscribeOnlineStatus, getOnlineStatus, getServerOnlineStatus);
  const [terminal, setTerminal] = useState('');
  const [initials, setInitials] = useState('');

  useEffect(() => startConnectivityHeartbeat(), []);

  useEffect(() => {
    setTerminal(getTerminalLabel());
    const user = getTaquillaUser();
    const name = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email : '';
    setInitials(
      name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w.charAt(0).toUpperCase())
        .join(''),
    );
  }, [path]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const link = LINKS.find((l) => l.hot === e.key);
      // En su propia pantalla, F3, F4 y F12 hacen lo de esa pantalla (ir al buscador, cerrar el turno).
      if (!link || (link.href === '/' ? path === '/' : path.startsWith(link.href))) return;
      e.preventDefault();
      router.push(link.href);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [path, router]);

  return (
    <header className={styles.bar}>
      <Link href="/" className={styles.brand}>
        <span className={styles.logo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/ebt-mark.svg" width={18} height={18} alt="" />
        </span>
        Taquilla
        {terminal ? <small>{terminal}</small> : null}
      </Link>

      <nav className={styles.nav} aria-label="Secciones de la caja">
        {LINKS.map((link) => {
          const active = link.href === '/' ? path === '/' || path.startsWith('/venta') || path.startsWith('/eventos') : path.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={styles.link}
              aria-current={active ? 'page' : undefined}
              title={link.hot ? `${link.label} (${link.hot})` : link.label}
            >
              <ActionGlyph mod={link.mod} />
              <span>{link.label}</span>
              {link.hot ? <kbd>{link.hot}</kbd> : null}
            </Link>
          );
        })}
      </nav>

      <div className={styles.end}>
        {online ? null : (
          <span className={styles.offline} role="status">
            Sin conexión
          </span>
        )}
        <button
          type="button"
          className={styles.tool}
          onClick={reprint}
          disabled={!lastReceipt}
          title={lastReceipt ? `Reimprimir ${lastReceipt.receiptNumber} (R)` : 'Sin venta reciente'}
        >
          <ActionGlyph mod="reimprimir" />
          <span>Reimprimir</span>
        </button>
        <button
          type="button"
          className={styles.exit}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          onClick={() => {
            clearTaquillaSession();
            router.push('/login');
          }}
        >
          <i aria-hidden="true">{initials}</i>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 20H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h4M15.5 16.5 20 12l-4.5-4.5M20 12H9" />
          </svg>
        </button>
      </div>
    </header>
  );
}
