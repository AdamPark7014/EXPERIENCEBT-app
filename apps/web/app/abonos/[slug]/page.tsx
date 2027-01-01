import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PagoPendienteAviso } from '@/components/PagoPendienteAviso';
import { SiteHeader } from '@/components/SiteHeader';
import { ApiError, api } from '@/lib/api';
import { cuantasFechas, type Abono } from '@/lib/abonos';
import checkout from '../../checkout/checkout.module.scss';
import styles from '../abonos.module.scss';
import { CompraAbono } from './CompraAbono';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

const elAbono = cache(async (slug: string): Promise<Abono> => {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) notFound();
  try {
    return await api<Abono>(`/season/online/${slug}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
});

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const abono = await elAbono((await params).slug);
  return { title: abono.name, description: abono.description ?? `${cuantasFechas(abono)} en una sola compra.` };
}

export default async function AbonoPage({ params }: Params) {
  const abono = await elAbono((await params).slug);
  const cerrado = abono.closedReason ?? (abono.soldOut ? 'Este abono se agotó.' : null);
  return (
    <div className={checkout.shell} data-fondo-liso="">
      <SiteHeader theme="dark" />
      <main className={checkout.page}>
        <PagoPendienteAviso />
        <header className={checkout.hero}>
          <h1>{abono.name}</h1>
          <p>
            {cuantasFechas(abono)} · {abono.seasonLabel}
          </p>
        </header>
        {abono.description ? <p className={styles.ahorro}>{abono.description}</p> : null}
        {cerrado ? (
          <>
            <p className={styles.ahorro} role="status">
              {cerrado}
            </p>
            <Link href="/boletos" className={styles.boton}>
              Ver boletos sueltos
            </Link>
          </>
        ) : (
          <CompraAbono abono={abono} />
        )}
      </main>
    </div>
  );
}
