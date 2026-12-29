'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { normalizeCartItem, secondsUntil, useCartStore } from '@/lib/cart-store';
import { countdown, countdownSpoken } from '@/lib/format';
import { anotaOrigen } from '@/lib/origen';
import styles from './CartBar.module.scss';

/**
 * Aviso flotante de los boletos apartados: cuántos, cuánto tiempo queda y un solo toque para pagar. Quitar un
 * evento o ver el detalle se hace en el carrito.
 */
export function CartBar() {
  const rawItems = useCartStore((s) => s.items);
  const dropExpired = useCartStore((s) => s.dropExpired);
  const [, setTick] = useState(0);

  // Va en todas las páginas: el enlace de un medio puede llegar a cualquiera.
  useEffect(anotaOrigen, []);

  useEffect(() => {
    // Al abrir y cada segundo: una reserva vencida se quita sola (antes se quedaba «Carrito · 2 boletos»
    // y no dejaba comprar).
    dropExpired();
    const id = window.setInterval(() => {
      dropExpired();
      setTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [dropExpired]);

  const pathname = usePathname();
  const items = rawItems.map(normalizeCartItem);
  // En el carrito y el pago ya está el resumen con su reloj: la barra flotante tapaba el formulario.
  // En la elección de boletos va como aviso arriba (CartNotice): flotando tapaba el botón de comprar.
  // En una compra tapaba los boletos y sus botones.
  if (!items.length || ['/checkout', '/cart', '/boletos', '/orders'].some((p) => pathname?.startsWith(p))) return null;

  const seats = items.reduce((s, i) => s + (i.seatCount || 0), 0);
  const soonest = Math.min(...items.map((i) => secondsUntil(i.expiresAt)));
  if (soonest <= 0) return null;
  const boletos = `${seats} boleto${seats === 1 ? '' : 's'} apartado${seats === 1 ? '' : 's'}`;

  return (
    <aside className={styles.bar} aria-label="Boletos apartados">
      <p>
        <strong>{boletos}</strong>
        <span className={soonest < 60 ? styles.urgent : undefined} role="timer" aria-label={`Quedan ${countdownSpoken(soonest)}`}>
          Quedan {countdown(soonest)}
        </span>
      </p>
      <Link href="/cart" className={styles.cta}>
        Pagar
      </Link>
    </aside>
  );
}
