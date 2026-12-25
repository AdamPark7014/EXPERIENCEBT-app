import Link from 'next/link';
import type { EventConfig } from '@/lib/event-config';
import { resolveEventConfig } from '@/lib/event-config';
import styles from './SiteFooter.module.scss';

/**
 * Footer de evento único: sin columnas de marketplace
 * (categorías / ciudades).
 */
export function SiteFooter(props?: {
  cities?: readonly { name: string; count: number }[];
  event?: EventConfig;
}) {
  const event = props?.event ?? resolveEventConfig();
  if (event.brand === 'auto') {
    return (
      <footer className={styles.pie}>
        <p>
          <strong>{event.siteName ?? event.name}</strong>
          {/* Con varios eventos, la fecha y la sede de uno confundirían a quien compró otro. */}
          {event.siteName ? null : (
            <span>
              {event.scheduleLabel} · {event.venue.name}, {event.venue.city}
            </span>
          )}
          <span>Boletos oficiales · Pago seguro · Acceso con código QR</span>
        </p>
        <nav aria-label="Pie de página">
          <Link href="/boletos">Comprar boletos</Link>
          <Link href="/ayuda">Ayuda</Link>
          <Link href="/recuperar">Recuperar mis boletos</Link>
          <Link href="/cuenta">Mi cuenta</Link>
          <Link href="/terminos">Términos</Link>
          <Link href="/privacidad">Privacidad</Link>
          <a href="https://experiencebt.com.mx" target="_blank" rel="noopener">
            Tecnología de ExperienceBT
          </a>
        </nav>
      </footer>
    );
  }
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brandCol}>
          {/* Mayúsculas solo en nombres cortos: arriba de 24 letras se leen peor (regla `mayusculas-largas`). */}
          <p className={styles.brand}>{event.name.length <= 24 ? event.name.toUpperCase() : event.name}</p>
          <p className={styles.tagline}>
            {event.scheduleLabel} · {event.venue.name}, {event.venue.city}
          </p>
          <p className={styles.tagline}>Boletos oficiales · Pago seguro · Acceso con código QR</p>
        </div>

        <div className={styles.col}>
          <h2>Compra</h2>
          <ul>
            <li>
              <Link href="/boletos">Comprar boletos</Link>
            </li>
            <li>
              <Link href="/ayuda">Ayuda</Link>
            </li>
            <li>
              <Link href="/recuperar">Recuperar mis boletos</Link>
            </li>
            <li>
              <Link href="/cuenta">Mi cuenta</Link>
            </li>
          </ul>
        </div>

        <div className={styles.col}>
          <h2>Legal</h2>
          <ul>
            <li>
              <Link href="/terminos">Términos</Link>
            </li>
            <li>
              <Link href="/privacidad">Privacidad</Link>
            </li>
          </ul>
        </div>
      </div>
      <p className={styles.copy}>
        <a className={styles.poweredBy} href="https://experiencebt.com.mx" target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/ebt-32.png?v=boleto" alt="" width={16} height={16} />
          <span>Tecnología desarrollada por ExperienceBT</span>
        </a>
      </p>
    </footer>
  );
}
