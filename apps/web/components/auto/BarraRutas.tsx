'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useCartStore } from '@/lib/cart-store';
import styles from './Barra.module.scss';

/** Evento que abre «Elige desde dónde lo vives» a pantalla completa en el teléfono (lo oye `SeatMapSection`). */
export const ELEGIR_LUGAR = 'ebt:elegir-lugar';

/**
 * Encabezado del sitio. Sobre la portada a sangre va transparente con letra clara; en cuanto la página baja toma
 * el fondo de la marca para que el menú se lea sobre cualquier sección.
 */
export function BarraSobreArte({ className, sobreArte, children }: { className: string; sobreArte: boolean; children: ReactNode }) {
  const [solida, setSolida] = useState(false);
  useEffect(() => {
    if (!sobreArte) return;
    const ver = () => setSolida(window.scrollY > 24);
    ver();
    window.addEventListener('scroll', ver, { passive: true });
    return () => window.removeEventListener('scroll', ver);
  }, [sobreArte]);
  return (
    <header className={className} data-sobre={sobreArte && !solida ? '' : undefined}>
      {children}
    </header>
  );
}

/** «Menú» del teléfono y la tableta: las rutas a pantalla completa, con renglones grandes para el pulgar. */
export function MenuRutas({
  nombre,
  links,
}: {
  nombre: string;
  links: { href: string; label: string; current: boolean }[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const cerrar = () => ref.current?.close();
  return (
    <>
      <button type="button" className={styles.abrir} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        Menú
      </button>
      <dialog
        ref={ref}
        className={styles.menu}
        aria-label="Menú"
        onClick={(e) => {
          if (e.target === e.currentTarget) cerrar();
        }}
      >
        <div className={styles.menuCaja}>
          <div className={styles.menuTop}>
            <strong>{nombre}</strong>
            <button type="button" className={styles.abrir} onClick={cerrar}>
              Cerrar
            </button>
          </div>
          <nav aria-label="Secciones del sitio">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={l.current ? 'page' : undefined} onClick={cerrar}>
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </dialog>
    </>
  );
}

/** Barra de compra fija del teléfono: desde cuánto y el botón. Con algo en el carrito cede su lugar al carrito. */
export function BarraCompra({
  desde,
  etiqueta,
  abreMapa,
  href = '/boletos',
  trasCabecera = false,
}: {
  desde: string | null;
  etiqueta: string;
  abreMapa: boolean;
  /** Antes de abrir la venta lleva a los precios de la portada. */
  href?: string;
  /** La cabecera ya trae su botón (`data-cta-cabecera`): la barra espera a que salga de la vista y no tapa la primera pantalla. */
  trasCabecera?: boolean;
}) {
  const hayCarrito = useCartStore((s) => s.items.length > 0);
  const [oculta, setOculta] = useState(trasCabecera);
  useEffect(() => {
    const cabecera = trasCabecera ? document.querySelector('[data-cta-cabecera]') : null;
    const cierre = document.querySelector('[data-cta-cierre]');
    if (!cabecera && !cierre) {
      setOculta(false);
      return;
    }
    let enCabecera = Boolean(cabecera);
    let enCierre = false;
    const ojo = new IntersectionObserver((vistas) => {
      for (const v of vistas) {
        if (v.target === cabecera) enCabecera = v.isIntersecting;
        // El cierre trae el mismo botón: ahí, y ya en el pie, la barra solo lo repetiría.
        else enCierre = v.isIntersecting || v.boundingClientRect.top < 0;
      }
      setOculta(enCabecera || enCierre);
    });
    if (cabecera) ojo.observe(cabecera);
    if (cierre) ojo.observe(cierre);
    return () => ojo.disconnect();
  }, [trasCabecera]);
  if (hayCarrito) return null;
  return (
    <div className={styles.compra} role="region" aria-label="Comprar boletos" data-oculta={oculta ? '' : undefined}>
      {desde ? (
        <p>
          <span>Desde</span>
          <strong>{desde}</strong>
        </p>
      ) : (
        <p>
          <span>Boletos oficiales</span>
        </p>
      )}
      {abreMapa ? (
        <button type="button" className={styles.compraBoton} onClick={() => window.dispatchEvent(new Event(ELEGIR_LUGAR))}>
          {etiqueta}
        </button>
      ) : (
        <Link href={href} className={styles.compraBoton}>
          {etiqueta}
        </Link>
      )}
    </div>
  );
}
