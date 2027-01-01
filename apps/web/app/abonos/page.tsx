import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { abonosALaVenta, cuantasFechas } from '@/lib/abonos';
import { moneyExact } from '@/lib/format';
import checkout from '../checkout/checkout.module.scss';
import styles from './abonos.module.scss';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Abonos',
  description: 'Varias fechas en una sola compra, con un boleto para cada una.',
};

export default async function AbonosPage() {
  const abonos = await abonosALaVenta();
  return (
    <div className={checkout.shell} data-fondo-liso="">
      <SiteHeader theme="dark" />
      <main className={`${checkout.page} ${styles.portada}`}>
        <header className={checkout.hero}>
          <h1>Abonos</h1>
          <p>
            {abonos.length ? 'Varias fechas en una sola compra, con un boleto para cada una.' : 'Por ahora no hay abonos a la venta.'}
          </p>
        </header>
        {abonos.length ? (
          <ul className={styles.lista}>
            {abonos.map((a) => (
              <li key={a.id}>
                <Link href={`/abonos/${a.slug}`}>
                  <h2>{a.name}</h2>
                  <p>
                    {cuantasFechas(a)} · {a.seasonLabel}
                  </p>
                  <strong>{a.soldOut ? 'Agotado' : moneyExact(a.total, a.currency)}</strong>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Link href="/boletos" className={styles.boton}>
            Ver boletos
          </Link>
        )}
      </main>
    </div>
  );
}
