'use client';

import { useSiteBrandName } from './SiteBrand';
import Link from 'next/link';
import { PumpkinMark } from '@boletera/ui';
import {
  resolveSurfaceBrand,
  resolveSurfaceBrandFromHost,
  type SurfaceBrand,
} from '@boletera/shared';
import { Suspense, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getStoredUser, getToken } from '@/lib/auth';
import styles from './SiteHeader.module.scss';

type SiteHeaderProps = {
  theme?: 'light' | 'dark';
  /** Marca visible; si no se pasa, se resuelve desde Host / surface-brand. */
  brandName?: string;
};

/** Navegación de evento único — sin buscador de cartelera. */
const pumpkinNav: { href: string; label: string }[] = [
  { href: '/#boletos', label: 'Boletos' },
  { href: '/#atracciones', label: 'Atracciones' },
  { href: '/boletos', label: 'Comprar' },
  { href: '/ayuda', label: 'Ayuda' },
];

const terrorNav: { href: string; label: string }[] = [
  { href: '/boletos', label: 'Horarios' },
  { href: '/#boletos', label: 'Precios' },
  { href: '/#atracciones', label: 'Experiencia' },
  { href: '/ayuda', label: 'Ayuda' },
];

/** Evento armado por IA: solo lo que existe en cualquier evento. */
const autoNav: { href: string; label: string }[] = [
  { href: '/', label: 'Inicio' },
  { href: '/evento', label: 'El evento' },
  { href: '/boletos', label: 'Boletos' },
  { href: '/como-llegar', label: 'Cómo llegar' },
  { href: '/preguntas', label: 'Preguntas' },
];

function defaultSurfaceBrand(): SurfaceBrand {
  return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
}

export function SiteHeader(props: SiteHeaderProps) {
  return (
    <Suspense fallback={<SiteHeaderBar {...props} />}>
      <SiteHeaderBar {...props} />
    </Suspense>
  );
}

function SiteHeaderBar({ theme = 'light', brandName }: SiteHeaderProps) {
  const pathname = usePathname();
  const [loggedIn, setLoggedIn] = useState(false);
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [surface, setSurface] = useState<SurfaceBrand>(defaultSurfaceBrand);
  // Tienda de un evento armado por IA: su nombre, no el de la plataforma.
  const eventName = useSiteBrandName();
  const brand = brandName ?? eventName ?? surface.name;
  const showPumpkinMark = surface.id === 'pumpkin';
  const navItems = eventName ? autoNav : surface.id === 'terror' ? terrorNav : pumpkinNav;

  useEffect(() => {
    setSurface(resolveSurfaceBrandFromHost(window.location.host));
  }, []);

  useEffect(() => {
    const user = getStoredUser();
    setLoggedIn(!!getToken());
    setName(user ? `${user.firstName}` : '');
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const effectiveTheme = theme === 'dark' && !scrolled ? 'dark' : 'light';

  return (
    <header
      className={`${styles.header} ${effectiveTheme === 'dark' ? styles.dark : ''} ${
        scrolled ? styles.scrolled : ''
      } ${theme === 'dark' && !scrolled ? styles.overHero : ''}`}
      data-brand={surface.id}
    >
      <div className={styles.inner}>
        <Link href="/" className={styles.brand} aria-label={`${brand} inicio`}>
          {showPumpkinMark && (
            <span className={styles.logo}>
              <PumpkinMark size={30} aria-hidden="true" />
            </span>
          )}
          <span className={styles.brandText}>{brand.toUpperCase()}</span>
        </Link>

        <nav className={`${styles.nav} ${open ? styles.navOpen : ''}`}>
          {navItems.map((item) => {
            const active =
              pathname === item.href ||
              (item.href.startsWith('/') &&
                item.href !== '/' &&
                !item.href.includes('#') &&
                pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? styles.navActive : styles.navLink}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className={styles.actions}>
          <Link
            href="/boletos"
            className={styles.cta}
            onClick={() => setOpen(false)}
          >
            {surface.id === 'terror' ? 'Reservar turno' : 'Comprar'}
          </Link>
          {loggedIn ? (
            <Link href="/cuenta" className={styles.userLink}>
              <span className={styles.avatar}>{(name || 'M').charAt(0).toUpperCase()}</span>
              <span className={styles.userText}>{name || 'Cuenta'}</span>
            </Link>
          ) : (
            <Link href="/login" className={styles.userLink}>
              Entrar
            </Link>
          )}
          <button
            type="button"
            className={styles.menuBtn}
            onClick={() => setOpen((v) => !v)}
            aria-label="Abrir menú"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d={open ? 'M6 6l12 12M6 18L18 6' : 'M4 6h16M4 12h16M4 18h16'}
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}
