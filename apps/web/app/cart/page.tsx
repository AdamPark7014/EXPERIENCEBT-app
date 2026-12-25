'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@boletera/ui';
import { SiteHeader } from '@/components/SiteHeader';
import { PurchaseSteps } from '@/components/storefront/PurchaseSteps';
import {
  normalizeCartItem,
  secondsUntil,
  useCartStore,
  type CartItem,
} from '@/lib/cart-store';
import { holdMinutesFromSeconds } from '@/lib/hold';
import { eventTicketsHref } from '@/lib/purchase-routes';
import { countdown, countdownSpoken, dateTime, money } from '@/lib/format';
import styles from './cart.module.scss';

function seatSummary(item: CartItem) {
  const labels =
    item.lines?.flatMap((l) => l.seatLabels ?? []) ?? item.seatLabels ?? [];
  // Entrada general: el «asiento» es la misma zona repetida; ya se dice en Zonas.
  if (!labels.length || new Set(labels).size < labels.length) return null;
  if (labels.every((label) => item.lines?.some((l) => l.offerName === label))) return null;
  const shown = labels.slice(0, 6).join(', ');
  return labels.length > 6 ? `${shown} y ${labels.length - 6} más` : shown;
}

function lineBreakdown(item: CartItem) {
  if (!item.lines?.length) return null;
  if (item.lines.length === 1 && !item.lines[0].offerName) return null;
  return item.lines
    .map((l) => `${l.offerName || 'Zona'} ×${l.quantity || l.holdIds.length}`)
    .join(' · ');
}

function itemTotal(item: CartItem) {
  const fromLines = item.lines?.reduce((s, l) => s + (l.lineTotal ?? 0), 0) ?? 0;
  if (fromLines > 0) return fromLines;
  return item.lineTotal ?? 0;
}

function goCheckout(router: ReturnType<typeof useRouter>, item: CartItem) {
  const normalized = normalizeCartItem(item);
  const lines = normalized.lines?.length
    ? normalized.lines
    : normalized.offerId && normalized.holdIds
      ? [{ offerId: normalized.offerId, holdIds: normalized.holdIds }]
      : [];
  const params = new URLSearchParams({
    eventId: normalized.eventId,
    holdIds: lines.flatMap((l) => l.holdIds).join(','),
    expiresAt: normalized.expiresAt,
  });
  if (lines.length === 1) params.set('offerId', lines[0].offerId);
  router.push(`/checkout?${params}`);
}

function useHoldSeconds(expiresAt: string | undefined) {
  const [sec, setSec] = useState(() => (expiresAt ? secondsUntil(expiresAt) : 0));

  useEffect(() => {
    if (!expiresAt) {
      setSec(0);
      return;
    }
    const tick = () => setSec(secondsUntil(expiresAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  return sec;
}

function HoldTimer({ seconds }: { seconds: number }) {
  const urgent = seconds > 0 && seconds < 60;
  const expired = seconds <= 0;

  return (
    <div
      className={`${styles.timer} ${urgent || expired ? styles.timerUrgent : ''}`}
      role="timer"
      aria-live="polite"
      aria-atomic="true"
      aria-label={
        expired ? 'Reserva expirada' : `Tiempo restante ${countdownSpoken(seconds)}`
      }
    >
      <span>{expired ? 'Expiró' : 'Tiempo'}</span>
      <strong>{countdown(seconds)}</strong>
    </div>
  );
}

function CartCard({
  item,
  onCheckout,
  onRemove,
}: {
  item: CartItem;
  /** Solo con varios eventos: cada uno se paga aparte. Con uno, el botón vive en el resumen. */
  onCheckout?: () => void;
  onRemove: () => void;
}) {
  const total = itemTotal(item);
  const seats = seatSummary(item);
  const zones = lineBreakdown(item);
  const when = item.startsAt ? dateTime(item.startsAt) : null;
  const remaining = useHoldSeconds(item.expiresAt);
  const expired = remaining <= 0;
  const currency = item.currency || 'MXN';

  return (
    <article className={`${styles.card} ${expired ? styles.cardExpired : ''}`}>
      <div className={styles.cardTop}>
        <div>
          <p className={expired ? styles.kickerExpired : styles.kicker}>
            {expired ? 'Apartado vencido' : 'Apartado para ti'}
          </p>
          <h2>
            {item.slug ? (
              <Link href={eventTicketsHref(item.slug)}>{item.eventTitle}</Link>
            ) : (
              item.eventTitle
            )}
          </h2>
          <p className={styles.meta}>
            {[item.venueName, item.venueCity, when].filter(Boolean).join(' · ')}
          </p>
        </div>
        <HoldTimer seconds={remaining} />
      </div>

      <dl className={styles.facts}>
        <div>
          <dt>Boletos</dt>
          <dd>
            {item.seatCount} boleto{item.seatCount === 1 ? '' : 's'}
          </dd>
        </div>
        {zones && (
          <div>
            <dt>Zonas</dt>
            <dd>{zones}</dd>
          </div>
        )}
        {seats && (
          <div>
            <dt>Asientos</dt>
            <dd>{seats}</dd>
          </div>
        )}
        {onCheckout && total > 0 && (
          <div>
            <dt>Subtotal</dt>
            <dd>{money(total, currency)}</dd>
          </div>
        )}
      </dl>

      <div className={styles.actions}>
        {expired ? (
          <Link href="/boletos" className={styles.primary}>
            Elegir de nuevo
          </Link>
        ) : onCheckout ? (
          <button type="button" className={styles.primary} onClick={onCheckout}>
            Pagar este evento
          </button>
        ) : (
          <Link href={eventTicketsHref(item.slug)} className={styles.ghost}>
            Cambiar boletos
          </Link>
        )}
        <button type="button" className={styles.danger} onClick={onRemove}>
          Quitar
        </button>
      </div>
    </article>
  );
}

export default function CartPage() {
  const rawItems = useCartStore((s) => s.items);
  const removeAt = useCartStore((s) => s.removeAt);
  const clear = useCartStore((s) => s.clear);
  const router = useRouter();
  const [nowTick, setNowTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick((t) => t + 1), 5000);
    return () => window.clearInterval(id);
  }, []);

  const items = useMemo(() => rawItems.map(normalizeCartItem), [rawItems]);
  const active = useMemo(
    () => items.filter((i) => secondsUntil(i.expiresAt) > 0),
    // nowTick refreshes partition without remounting every second.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, nowTick],
  );
  const expired = useMemo(
    () => items.filter((i) => secondsUntil(i.expiresAt) <= 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, nowTick],
  );
  const estimated = active.reduce((s, i) => s + itemTotal(i), 0);
  const currency = active[0]?.currency || 'MXN';

  return (
    <div className={styles.shell}>
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <PurchaseSteps current="choose" />

        <header className={styles.hero}>
          <h1>Tu carrito</h1>
          <p className={styles.lead}>
            {items.length
              ? 'Tus boletos están apartados. Paga antes de que se acabe el tiempo.'
              : 'Aquí aparecen los boletos que apartes.'}
          </p>
        </header>

        {!items.length ? (
          <section className={styles.empty} aria-label="Carrito vacío">
            <EmptyState
              title="Todavía no eliges boletos"
              headingLevel="h2"
              description={`Elige tus boletos y apártalos ${holdMinutesFromSeconds()} minutos mientras pagas.`}
              action={
                <div className={styles.emptyActions}>
                  <Link href="/boletos" className={styles.primary}>
                    Elegir boletos
                  </Link>
                  <Link href="/" className={styles.ghost}>
                    Ir al inicio
                  </Link>
                </div>
              }
            />
          </section>
        ) : (
          <div className={styles.grid}>
            <section className={styles.list} aria-label="Reservas en carrito">
              {active.map((item) => {
                const idx = rawItems.findIndex((r) => r.eventId === item.eventId);
                return (
                  <CartCard
                    key={item.eventId}
                    item={item}
                    onCheckout={active.length > 1 ? () => goCheckout(router, item) : undefined}
                    onRemove={() => idx >= 0 && removeAt(idx)}
                  />
                );
              })}

              {expired.length > 0 && (
                <div className={styles.expiredBlock} role="region" aria-label="Apartados vencidos">
                  <h3>Se acabó el tiempo de apartado</h3>
                  <p>No se te cobró nada. Si todavía los quieres, elígelos de nuevo.</p>
                  <ul>
                    {expired.map((item) => {
                      const idx = rawItems.findIndex((r) => r.eventId === item.eventId);
                      return (
                        <li key={`exp-${item.eventId}`}>
                          <span>{item.eventTitle}</span>
                          <button type="button" onClick={() => idx >= 0 && removeAt(idx)}>
                            Quitar
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>

            <aside className={styles.summary} aria-label="Resumen">
              {active.length === 1 ? (
                <>
                  <h2>Resumen</h2>
                  {estimated > 0 && (
                    <ul className={styles.summaryRows}>
                      <li className={styles.totalRow}>
                        <span>Subtotal</span>
                        <strong>{money(estimated, currency)}</strong>
                      </li>
                    </ul>
                  )}
                  <p className={styles.hint}>Antes de pagar te mostramos el total final.</p>
                  <button
                    type="button"
                    className={styles.primaryWide}
                    onClick={() => goCheckout(router, active[0])}
                  >
                    Continuar al pago
                  </button>
                </>
              ) : active.length > 1 ? (
                <>
                  <h2>Un pago por evento</h2>
                  <p className={styles.hint}>
                    Tienes boletos de {active.length} eventos. Empieza por el que tenga menos tiempo.
                  </p>
                </>
              ) : (
                <>
                  <h2>Empieza de nuevo</h2>
                  <Link href="/boletos" className={styles.primaryWide}>
                    Elegir boletos
                  </Link>
                </>
              )}

              {rawItems.length > 1 && (
                <div className={styles.summaryFooter}>
                  <button type="button" onClick={() => clear()}>
                    Vaciar carrito
                  </button>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
