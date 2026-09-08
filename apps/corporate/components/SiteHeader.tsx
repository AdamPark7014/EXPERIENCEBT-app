'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { CONTACTO } from '@/app/site';
import styles from './SiteHeader.module.css';

/**
 * Enlaces de navegación. "Contacto" no vive aquí: sale del bloque de acciones
 * como botón destacado, para no repetir el mismo destino dos veces en la misma
 * barra (un lector de pantalla anunciaría dos enlaces idénticos seguidos).
 */
const NAV_LINKS = [
  { href: '/', label: 'Inicio' },
  { href: '/plataforma', label: 'Plataforma' },
  { href: '/casos', label: 'Casos' },
  { href: '/servicios', label: 'Servicios' },
  { href: '/nosotros', label: 'Nosotros' },
] as const;

const CTA_LINK = { href: '/contacto', label: 'Contacto' } as const;

/**
 * Mismo corte que `@media (min-width: 52rem)` en el módulo CSS. En una media
 * query `rem` se resuelve contra el tamaño de fuente inicial del navegador,
 * igual en CSS que en `matchMedia`, así que los dos criterios no pueden
 * desincronizarse.
 */
const DESKTOP_QUERY = '(min-width: 52rem)';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isCurrent(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Monograma de marca: placa negra, aro plata fino y la E de tres barras. */
function BrandMark() {
  return (
    <svg
      className={styles.mark}
      viewBox="0 0 40 40"
      aria-hidden
      focusable="false"
    >
      <rect
        className={styles.markPlate}
        x="0.9"
        y="0.9"
        width="38.2"
        height="38.2"
        rx="11.4"
      />
      <circle className={styles.markRing} cx="20" cy="20" r="13.1" />
      <g className={styles.markBars}>
        <rect x="14.6" y="13.2" width="2.6" height="13.6" rx="0.5" />
        <rect x="14.6" y="13.2" width="9.6" height="2.6" rx="0.5" />
        <rect x="14.6" y="18.7" width="7.2" height="2.6" rx="0.5" />
        <rect x="14.6" y="24.2" width="9.6" height="2.6" rx="0.5" />
      </g>
    </svg>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const panelId = `${useId()}-menu`;
  const close = useCallback(() => setOpen(false), []);

  // El panel se cuelga del <body> por portal (ver más abajo), así que hasta la
  // hidratación no hay dónde montarlo.
  useEffect(() => {
    setMounted(true);
  }, []);

  // Fondo translúcido y desenfoque solo cuando la página ya se desplazó. La
  // lectura va dentro de un rAF: `scroll` dispara muchas veces por gesto y no
  // hace falta más de un cambio de estado por cuadro. La primera lectura es
  // inmediata porque el navegador puede restaurar el scroll tras recargar.
  useEffect(() => {
    let frame = 0;

    const read = () => {
      frame = 0;
      setScrolled(window.scrollY > 8);
    };

    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(read);
    };

    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, []);

  // Al cambiar de página el panel se cierra solo: el clic en un enlace navega,
  // no cierra nada por sí mismo.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Si la ventana crece hasta el ancho de escritorio, el panel deja de estar
  // visible por CSS. Sin esto quedaría "abierto" en un estado invisible y el
  // scroll del fondo seguiría bloqueado.
  useEffect(() => {
    const query = window.matchMedia(DESKTOP_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // Escape cierra desde cualquier punto del documento.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  // Bloqueo del scroll de fondo. Se compensa el ancho de la barra de
  // desplazamiento para que la página no dé un salto lateral al abrir, y se
  // restauran los valores previos en vez de vaciarlos: otro componente puede
  // haber dejado algo escrito en ese estilo.
  useEffect(() => {
    if (!open) return;

    const { body, documentElement } = document;
    const scrollbar = window.innerWidth - documentElement.clientWidth;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;

    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;

    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
    };
  }, [open]);

  // El foco entra al panel al abrir y vuelve al botón hamburguesa al cerrar.
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      const first = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (first ?? panelRef.current)?.focus();
      return;
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      menuButtonRef.current?.focus();
    }
  }, [open]);

  /** Atrapa el tabulador dentro del panel mientras está abierto. */
  function handlePanelKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;

    const focusables = Array.from(
      panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((element) => element.getClientRects().length > 0);

    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && (active === first || !panel.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const ctaCurrent = isCurrent(pathname, CTA_LINK.href);

  const panel = (
    <div className={styles.overlay}>
      <button
        type="button"
        className={styles.scrim}
        onClick={close}
        tabIndex={-1}
        aria-hidden
      />
      <div
        ref={panelRef}
        id={panelId}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label="Menú"
        tabIndex={-1}
        onKeyDown={handlePanelKeyDown}
      >
        <div className={styles.panelHead}>
          {/* Monograma dibujado, no /brand/ebt-lockup.png: ese PNG trae fondo
              negro opaco y sobre la superficie del panel se vería como un
              recuadro más oscuro. El SVG hereda el fondo y es nítido en
              cualquier densidad de pantalla. */}
          <span className={styles.panelBrand}>
            <BrandMark />
            <span className={styles.panelWordmark}>EXPERIENCEBT</span>
          </span>
          <button
            type="button"
            className={styles.panelClose}
            onClick={close}
            aria-label="Cerrar el menú"
          >
            <svg viewBox="0 0 24 24" aria-hidden focusable="false">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <nav className={styles.panelNav} aria-label="Principal">
          <ul className={styles.panelList}>
            {[...NAV_LINKS, CTA_LINK].map((item) => {
              const current = isCurrent(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={
                      current
                        ? `${styles.panelLink} ${styles.panelLinkCurrent}`
                        : styles.panelLink
                    }
                    aria-current={current ? 'page' : undefined}
                  >
                    <span>{item.label}</span>
                    <svg
                      className={styles.panelArrow}
                      viewBox="0 0 24 24"
                      aria-hidden
                      focusable="false"
                    >
                      <path
                        d="M5 12h13M12.5 6l6 6-6 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className={styles.panelFoot}>
          <p className={styles.panelKicker}>Contacto directo</p>
          <a className={styles.panelDetail} href={`mailto:${CONTACTO.correo}`}>
            {CONTACTO.correo}
          </a>
          <a className={styles.panelDetail} href={`tel:${CONTACTO.telefonoE164}`}>
            {CONTACTO.telefono}
          </a>
          <p className={styles.panelCity}>{CONTACTO.ciudad}</p>
        </div>
      </div>
    </div>
  );

  return (
    <header className={styles.header} data-scrolled={scrolled ? 'true' : undefined}>
      <div className={styles.bar}>
        <Link className={styles.brand} href="/" aria-label="ExperienceBT · Inicio">
          <BrandMark />
          <span className={styles.wordmark}>EXPERIENCEBT</span>
        </Link>

        <nav className={styles.nav} aria-label="Principal">
          <ul className={styles.navList}>
            {NAV_LINKS.map((item) => {
              const current = isCurrent(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={
                      current ? `${styles.link} ${styles.linkCurrent}` : styles.link
                    }
                    aria-current={current ? 'page' : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className={styles.actions}>
          <Link
            href={CTA_LINK.href}
            className={ctaCurrent ? `${styles.cta} ${styles.ctaCurrent}` : styles.cta}
            aria-current={ctaCurrent ? 'page' : undefined}
          >
            {CTA_LINK.label}
          </Link>

          <button
            ref={menuButtonRef}
            type="button"
            className={styles.menuButton}
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? 'Cerrar el menú' : 'Abrir el menú'}
          >
            <span className={styles.menuIcon} aria-hidden>
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </div>

      {/* Sin JavaScript el botón hamburguesa no abre nada. Estos enlaces son la
          salida: el navegador solo los materializa cuando el script está
          deshabilitado. Va por `dangerouslySetInnerHTML` con cadenas fijas
          porque React trata el contenido de <noscript> como texto al hidratar,
          y así no hay discrepancia entre servidor y cliente. */}
      <noscript
        dangerouslySetInnerHTML={{
          __html: `<div class="${styles.noscriptNav}"><a class="${styles.noscriptLink}" href="/">Inicio</a><a class="${styles.noscriptLink}" href="/plataforma">Plataforma</a><a class="${styles.noscriptLink}" href="/casos">Casos</a><a class="${styles.noscriptLink}" href="/servicios">Servicios</a><a class="${styles.noscriptLink}" href="/nosotros">Nosotros</a><a class="${styles.noscriptLink}" href="/contacto">Contacto</a></div>`,
        }}
      />

      {/* El panel se monta en el <body>, no aquí dentro: `.shell` lleva
          `isolation: isolate` y crea un contexto de apilamiento propio, así que
          ningún z-index de este encabezado puede pasar por encima del dock de
          contacto (z-index 90, hijo directo del body). Desde el body sí. */}
      {mounted && open ? createPortal(panel, document.body) : null}
    </header>
  );
}

export default SiteHeader;
