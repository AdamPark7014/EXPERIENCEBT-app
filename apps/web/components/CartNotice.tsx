'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PagoPendienteAviso } from './PagoPendienteAviso';
import { normalizeCartItem, secondsUntil, useCartStore } from '@/lib/cart-store';
import { countdown } from '@/lib/format';
import styles from './CartNotice.module.scss';

/** Boletos ya apartados, dicho arriba de la elección y no flotando encima del botón de comprar. */
export function CartNotice() {
  const rawItems = useCartStore((s) => s.items);
  const dropExpired = useCartStore((s) => s.dropExpired);
  const [, tick] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    dropExpired();
    const id = window.setInterval(() => {
      dropExpired();
      tick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [dropExpired]);

  const items = rawItems.map(normalizeCartItem);
  if (!ready) return null;
  if (!items.length) return <PagoPendienteAviso />;
  const seats = items.reduce((n, i) => n + (i.seatCount || 0), 0);
  const left = Math.max(0, Math.min(...items.map((i) => secondsUntil(i.expiresAt))));

  return (
    <aside className={styles.notice} aria-label="Boletos apartados">
      <p>
        {seats === 1 ? 'Ya tienes 1 boleto apartado' : `Ya tienes ${seats} boletos apartados`}
        <span>{countdown(left)}</span>
      </p>
      <Link href="/cart">Ver carrito</Link>
    </aside>
  );
}
