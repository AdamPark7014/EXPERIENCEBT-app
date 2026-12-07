import Link from 'next/link';
import type { EventConfig } from '@/lib/event-config';
import { resolveEventConfig } from '@/lib/event-config';
import styles from './SiteFooter.module.scss';

/**
 * Footer de evento único: sin columnas de marketplace
 * (categorías / ciudades / reventa).
 */
export function SiteFooter(props?: {
  cities?: readonly { name: string; count: number }[];
  event?: EventConfig;
}) {
  const event = props?.event ?? resolveEventConfig();
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brandCol}>
          <p className={styles.brand}>{event.name.toUpperCase()}</p>
          <p className={styles.tagline}>
            {event.scheduleLabel} · {event.venue.name}, {event.venue.city}
          </p>
          <p className={styles.tagline}>
            {event.brand === 'feria'
              ? 'Boletos por ExperienceBT · Pago seguro · Acceso con código QR'
              : 'Boletos oficiales · Pago seguro · Acceso con código QR'}
          </p>
        </div>

        <div className={styles.col}>
          <h3>Compra</h3>
          <ul>
            <li>
              <Link href="/boletos">Comprar boletos</Link>
            </li>
            <li>
              <Link href="/ayuda">Ayuda</Link>
            </li>
            <li>
              <Link href="/cuenta">Mi cuenta</Link>
            </li>
          </ul>
        </div>

        <div className={styles.col}>
          <h3>Legal</h3>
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
    </footer>
  );
}
