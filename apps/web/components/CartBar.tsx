'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { normalizeCartItem, secondsUntil, useCartStore } from '@/lib/cart-store';
import { countdown, countdownSpoken } from '@/lib/format';
import { orderPathWithToken } from '@/lib/order-access';
import { anotaOrigen } from '@/lib/origen';
import { usePagoPendiente } from './PagoPendienteAviso';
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
  // La compra de un abono ya avisa arriba del pago sin terminar.
  const oculta = ['/checkout', '/cart', '/boletos', '/orders', '/abonos/'].some((p) => pathname?.startsWith(p));
  // CentumPay no regresa al comprador a la tienda: quien pagaba y volvía a la portada no veía rastro de su compra.
  const pago = usePagoPendiente(!oculta && !items.length);
  if (oculta) return null;
  if (!items.length) {
    if (pago?.estado !== 'listo' && pago?.estado !== 'pendiente') return null;
    const listo = pago.estado === 'listo';
    return (
      <aside className={styles.bar} aria-label="Tu compra" role="status">
        <p>
          <strong>{listo ? 'Tus boletos están listos' : 'Tienes una compra en proceso'}</strong>
          <span>{listo ? 'También van a tu correo' : 'Si ya pagaste, no pagues otra vez'}</span>
        </p>
        <Link href={orderPathWithToken(pago.publicId, `/orders/${pago.publicId}`)} className={styles.cta}>
          {listo ? 'Ver boletos' : 'Ver compra'}
        </Link>
      </aside>
    );
  }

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
