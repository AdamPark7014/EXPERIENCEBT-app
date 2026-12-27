'use client';

import { useSiteBrand } from './SiteBrand';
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

/** Feria de Puebla: las mismas secciones que su portada; comprar es el botón. */
const feriaNav: { href: string; label: string }[] = [
  { href: '/', label: 'Inicio' },
  { href: '/#teatro', label: 'Teatro del Pueblo' },
  { href: '/#palenque', label: 'Palenque' },
  { href: '/#recintos', label: 'Atracciones' },
  { href: '/#llegar', label: 'Cómo llegar' },
  { href: '/recuperar', label: 'Mis boletos' },
];

/** Evento armado por IA: el mismo menú que su portada. */
const autoNav: { href: string; label: string }[] = [
  { href: '/', label: 'Inicio' },
  { href: '/evento', label: 'El evento' },
  { href: '/como-llegar', label: 'Cómo llegar' },
  { href: '/preguntas', label: 'Preguntas' },
  { href: '/recuperar', label: 'Mis boletos' },
];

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
  // Tienda de un evento armado por IA: su nombre, no el de la plataforma.
  const { name: eventName, logo, tenant } = useSiteBrand();
  const [surface, setSurface] = useState<SurfaceBrand>(() => resolveSurfaceBrand(tenant));
  const deEvento = Boolean(eventName) || surface.id === 'feria';
  const brand = brandName ?? eventName ?? surface.name;
  const showPumpkinMark = surface.id === 'pumpkin';
  const navItems = eventName ? autoNav : surface.id === 'feria' ? feriaNav : surface.id === 'terror' ? terrorNav : pumpkinNav;

  useEffect(() => {
    if (!tenant) setSurface(resolveSurfaceBrandFromHost(window.location.host));
  }, [tenant]);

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

  // Menú del teléfono: se cierra al cambiar de página y con Esc, y mientras está abierto el fondo no se desplaza.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      root.style.overflow = before;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Pagando no hay nada más que hacer en el menú: queda el logotipo (que lleva al inicio) y la cuenta.
  const pagando = pathname === '/checkout' || pathname.endsWith('/pago');

  const effectiveTheme = theme === 'dark' && !scrolled ? 'dark' : 'light';

  return (
    <header
      className={`${styles.header} ${effectiveTheme === 'dark' ? styles.dark : ''} ${
        scrolled ? styles.scrolled : ''
      } ${theme === 'dark' && !scrolled ? styles.overHero : ''}`}
      data-brand={surface.id}
      data-logo={logo && !brandName ? '' : undefined}
      data-barra=""
      data-evento={deEvento ? '' : undefined}
      data-pagando={pagando ? '' : undefined}
    >
      <div className={styles.inner}>
        <Link href="/" className={styles.brand} aria-label={logo && !brandName ? undefined : `${brand} inicio`}>
          {showPumpkinMark && (
            <span className={styles.logo}>
              <PumpkinMark size={30} aria-hidden="true" />
            </span>
          )}
          {logo && !brandName ? logo : <span className={styles.brandText}>{brand}</span>}
        </Link>

        <nav id="menu-principal" aria-label="Menú principal" className={`${styles.nav} ${open ? styles.navOpen : ''}`}>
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
                data-inicio={item.href === '/' ? '' : undefined}
                className={active ? styles.navActive : styles.navLink}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
          {/* En las tiendas de un evento la cuenta va dentro del menú: la barra queda igual que la de su portada. */}
          {deEvento ? (
            <Link href={loggedIn ? '/cuenta' : '/login'} data-cuenta="" className={styles.navLink} onClick={() => setOpen(false)}>
              {loggedIn ? 'Mi cuenta' : 'Entrar'}
            </Link>
          ) : null}
        </nav>

        <div className={styles.actions}>
          {/* En la propia página de boletos ese botón no llevaría a ningún lado. */}
          {pathname === '/boletos' || pathname === '/cart' || pagando ? null : (
            <Link href="/boletos" data-comprar="" className={styles.cta} onClick={() => setOpen(false)}>
              {deEvento ? 'Boletos' : surface.id === 'terror' ? 'Reservar turno' : 'Comprar'}
            </Link>
          )}
          {loggedIn ? (
            <Link href="/cuenta" className={styles.userLink}>
              <span className={styles.avatar}>{(name || 'M').charAt(0).toUpperCase()}</span>
              <span className={styles.userText}>{name || 'Cuenta'}</span>
            </Link>
          ) : deEvento && !pagando ? null : (
            <Link href="/login" className={styles.userLink}>
              Entrar
            </Link>
          )}
          <button
            type="button"
            className={styles.menuBtn}
            onClick={() => setOpen((v) => !v)}
            aria-label={deEvento ? undefined : open ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={open}
            aria-controls="menu-principal"
          >
            {deEvento ? (
              open ? 'Cerrar' : 'Menú'
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d={open ? 'M6 6l12 12M6 18L18 6' : 'M4 6h16M4 12h16M4 18h16'}
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
