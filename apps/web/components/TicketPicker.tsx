'use client';

import { holdMinutesFromSeconds } from '@/lib/hold';
import { newIdempotencyKey } from '@/lib/checkout-guards';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { aparta, pideConfigPago } from '@/lib/apartar';
import { avisaFila, queueHeaders } from '@/lib/queue';
import { EVENT, formatPrice } from '@/lib/event-config';
import { releaseHoldIds, useCartStore, type CartOfferLine } from '@/lib/cart-store';
import { isMercadoPagoOnlineReady } from '@/lib/storefront-types';
import { useTarda } from '@/lib/use-tarda';
import type { SeatMapSectionEvent } from './auto/SeatMapSection';
import { ZoneViewSheet } from './auto/ZoneViewSheet';
import styles from './TicketPicker.module.scss';

export type PickerTier = {
  id: string;
  /** Zona del inventario (Offer.zone); el mapa del evento liga por ella. */
  zone?: string;
  name: string;
  blurb: string;
  perks: string[];
  featured: boolean;
  offerId: string;
  /** Precio final por persona: ya incluye cargo por servicio e impuestos (PROFECO). */
  price: number;
  /** Parte del precio que es cargo por servicio e impuestos; 0 si no hay. */
  serviceFee?: number;
  remaining: number;
  maxPerOrder: number;
};

type Props = {
  eventId: string;
  canPurchase: boolean;
  tiers: PickerTier[];
  /** Zona elegida en el mapa del evento: ese boleto llega con 1 y a la vista. */
  initialZone?: string | null;
  /** Cuántos boletos eligió en el recinto (1 si no lo dijo). */
  initialQuantity?: number;
  eventTitle?: string;
  eventSlug?: string;
  /** Turno elegido: cambia el botón a «Reservar turno». */
  startsAt?: string;
  /** Fecha del evento para el carrito cuando no hay turnos (no cambia el botón). */
  eventStartsAt?: string;
  eventEndsAt?: string;
  /** Cuánto se apartan los boletos de este evento, en segundos. */
  holdSeconds?: number | null;
  venueName?: string;
  venueCity?: string;
  /** Mapa del evento: cada acceso con zona en el mapa ofrece «Ver desde aquí». */
  zoneView?: { zones: string[]; accent?: string | null; sign?: string | null; poster?: string | null } | null;
};


function earliestExpiresAt(candidates: (string | undefined)[]): string | null {
  let soonest: string | null = null;
  for (const iso of candidates) {
    if (!iso) continue;
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) continue;
    if (!soonest || t < new Date(soonest).getTime()) soonest = iso;
  }
  return soonest;
}

export function TicketPicker({
  eventId,
  canPurchase,
  tiers,
  initialZone,
  initialQuantity = 1,
  eventTitle,
  eventSlug,
  startsAt,
  eventStartsAt,
  eventEndsAt,
  holdSeconds,
  venueName,
  venueCity,
  zoneView,
}: Props) {
  const router = useRouter();
  // Zonas que existen en el mapa publicado: solo esas se pueden «ver desde aquí».
  const mapZones = useMemo(() => new Set(zoneView?.zones ?? []), [zoneView]);
  // El mapa trae cada asiento: se baja la primera vez que alguien toca «Ver desde aquí», no con la página.
  const [mapEvent, setMapEvent] = useState<SeatMapSectionEvent | null>(null);
  const [openingZone, setOpeningZone] = useState<string | null>(null);
  const [viewError, setViewError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const addToCart = useCartStore((s) => s.addItem);

  async function openView(zone: string) {
    setViewError(null);
    if (!mapEvent) {
      setOpeningZone(zone);
      try {
        setMapEvent(await api<SeatMapSectionEvent>(`/discovery/events/${eventSlug}`));
      } catch {
        setViewError(zone);
        return;
      } finally {
        setOpeningZone(null);
      }
    }
    setViewing(zone);
  }

  const preselected = useMemo(() => {
    if (!initialZone) return null;
    const wanted = initialZone.toLowerCase();
    return (
      tiers.find((t) => (t.zone ?? t.id).toLowerCase() === wanted && t.remaining > 0) ?? null
    );
  }, [initialZone, tiers]);
  // Con un solo tipo de boleto no hay nada que escoger: ya viene uno puesto.
  const cantidadInicial = (): Record<string, number> => {
    const puesto = preselected ?? (tiers.length === 1 && tiers[0].remaining > 0 ? tiers[0] : null);
    return puesto && canPurchase
      ? { [puesto.id]: Math.max(1, Math.min(initialQuantity, puesto.maxPerOrder, puesto.remaining)) }
      : {};
  };
  const [qty, setQty] = useState(cantidadInicial);
  // La venta abrió con la página ya en pantalla: el boleto queda puesto igual que si se hubiera entrado después.
  const [vendia, setVendia] = useState(canPurchase);
  if (vendia !== canPurchase) {
    setVendia(canPurchase);
    if (canPurchase && !Object.values(qty).some(Boolean)) setQty(cantidadInicial());
  }

  useEffect(() => {
    if (!preselected || tiers.length < 2) return;
    document
      .getElementById(`boleto-${preselected.id}`)
      ?.scrollIntoView({ block: 'center', behavior: 'auto' });
  }, [preselected, tiers.length]);
  const [loading, setLoading] = useState(false);
  const lento = useTarda(loading);
  // La pasarela se pregunta antes del toque: «Continuar» solo espera el apartado.
  useEffect(() => {
    if (canPurchase) void pideConfigPago().catch(() => undefined);
  }, [canPurchase]);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(
    () => tiers.filter((t) => (qty[t.id] ?? 0) > 0),
    [tiers, qty],
  );
  const totalTickets = selected.reduce((n, t) => n + (qty[t.id] ?? 0), 0);
  const subtotal = selected.reduce((n, t) => n + t.price * (qty[t.id] ?? 0), 0);

  function setQuantity(tier: PickerTier, next: number) {
    const cap = Math.min(tier.maxPerOrder, tier.remaining);
    const clamped = Math.max(0, Math.min(next, cap));
    setQty((prev) => ({ ...prev, [tier.id]: clamped }));
    setError(null);
  }

  async function reserve() {
    if (!selected.length || loading) return;
    if (!canPurchase) {
      setError('La venta en línea no está abierta en este momento.');
      return;
    }
    setLoading(true);
    setError(null);

    const createdHoldIds: string[] = [];
    const expiresCandidates: (string | undefined)[] = [];

    try {
      const payCfg = await pideConfigPago();
      if (!isMercadoPagoOnlineReady(payCfg)) {
        throw new Error(
          payCfg.buyerNote ||
            'Pago en línea no disponible. Compra en taquilla o vuelve más tarde.',
        );
      }

      // Un hold por acceso. Si alguno falla, se liberan los ya creados.
      const lines: CartOfferLine[] = [];
      const sessionId = newIdempotencyKey();

      for (const tier of selected) {
        const quantity = qty[tier.id] ?? 0;
        // La API escoge: en zonas con asiento numerado, los mejores lugares juntos; en general, por cantidad.
        // Con `/holds` a secas las zonas numeradas respondían «Ya no quedan tantos boletos» teniendo cupo.
        // Aquella ruta queda para más de 12, su máximo por apartado.
        const ruta = quantity <= 12 ? 'holds/best-available' : 'holds';
        const data = await aparta(`/inventory/${ruta}`, {
          method: 'POST',
          headers: queueHeaders(eventId),
          body: JSON.stringify({
            eventId,
            offerId: tier.offerId,
            quantity,
            sessionId,
          }),
        });
        const holds = data.holds ?? [];
        if (holds.length < quantity) {
          createdHoldIds.push(...holds.map((h) => h.id));
          throw new Error(
            `Sólo quedan ${holds.length} de ${tier.name}. Ajusta la cantidad.`,
          );
        }
        createdHoldIds.push(...holds.map((h) => h.id));
        expiresCandidates.push(data.expiresAt);
        lines.push({
          offerId: tier.offerId,
          offerName: tier.name,
          holdIds: holds.map((h) => h.id),
          seatLabels: holds.map((_, i) => {
            const seat = data.seats?.[i];
            const lugar = [seat?.row ? `Fila\u00a0${seat.row}` : null, seat?.seatNumber ? `Asiento\u00a0${seat.seatNumber}` : null];
            return lugar.filter(Boolean).join('\u00a0· ') || tier.name;
          }),
          quantity: holds.length,
          lineTotal: tier.price * holds.length,
        });
      }

      const expiresAt = earliestExpiresAt(expiresCandidates);
      if (!expiresAt) {
        throw new Error('La reserva no devolvió tiempo de expiración. Inténtalo de nuevo.');
      }

      addToCart({
        eventId,
        eventTitle: eventTitle ?? EVENT.name,
        slug: eventSlug ?? EVENT.slug,
        startsAt: startsAt ?? eventStartsAt ?? EVENT.startsAt,
        endsAt: startsAt ? undefined : eventEndsAt,
        venueName: venueName ?? EVENT.venue.name,
        venueCity: venueCity ?? EVENT.venue.city,
        lines,
        seatCount: lines.reduce((n, l) => n + l.quantity, 0),
        expiresAt,
      });

      const holdIds = lines.flatMap((l) => l.holdIds).join(',');
      const params = new URLSearchParams({
        eventId,
        holdIds,
        expiresAt,
      });
      // Con varios tipos de boleto manda el carrito: uno solo aquí los cobraba todos como el primero.
      if (lines.length === 1) params.set('offerId', lines[0]!.offerId);
      router.push(`/checkout?${params}`);
    } catch (e) {
      if (createdHoldIds.length) void releaseHoldIds(createdHoldIds);
      avisaFila(eventId, e);
      setError(errorMessage(e, 'No se pudieron reservar los boletos'));
      setLoading(false);
    }
  }

  return (
    <div className={styles.layout} data-cerrada={canPurchase ? undefined : ''}>
      <ul className={styles.tiers}>
        {tiers.map((tier) => {
          const n = qty[tier.id] ?? 0;
          const cap = Math.min(tier.maxPerOrder, tier.remaining);
          const soldOut = tier.remaining <= 0;

          // Con un solo boleto no hay de cuál distinguirlo.
          const chosen = tiers.length > 1 && preselected?.id === tier.id;
          return (
            <li
              key={tier.id}
              id={`boleto-${tier.id}`}
              className={`${styles.tier} ${tier.featured || chosen ? styles.featured : ''} ${
                chosen ? styles.chosen : ''
              } ${soldOut ? styles.soldOut : ''}`}
              aria-current={chosen ? 'true' : undefined}
            >
              {/* La zona que tocó en el mapa se marca aunque la venta en línea aún no abra. */}
              {chosen && !soldOut ? (
                <span className={styles.flag}>Tu zona</span>
              ) : tier.featured && tiers.length > 1 && !soldOut && !preselected ? (
                <span className={styles.flag}>El más elegido</span>
              ) : null}

              <div className={styles.tierMain}>
                <h2 className={styles.tierName}>{tier.name}</h2>
                <p className={styles.tierBlurb}>{tier.blurb}</p>
                <ul className={styles.perks}>
                  {tier.perks.map((perk) => (
                    <li key={perk}>
                      <Check />
                      {perk}
                    </li>
                  ))}
                </ul>
              </div>

              <div className={styles.tierBuy}>
                <p className={styles.price}>
                  {formatPrice(tier.price)}
                  <span>{tier.serviceFee ? 'precio final por persona' : 'por persona'}</span>
                </p>
                {tier.serviceFee ? (
                  <p className={styles.feeNote}>
                    Incluye {formatPrice(tier.serviceFee)} de cargo por servicio
                  </p>
                ) : null}

                {soldOut ? (
                  <p className={styles.soldOutTag}>Agotado</p>
                ) : !canPurchase ? null : (
                  <>
                    <div className={styles.stepper}>
                      <button
                        type="button"
                        onClick={() => setQuantity(tier, n - 1)}
                        disabled={n === 0 || loading}
                        aria-label={`Quitar un ${tier.name}`}
                      >
                        −
                      </button>
                      <span aria-live="polite" aria-label={`${n} boletos de ${tier.name}`}>
                        {n}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity(tier, n + 1)}
                        disabled={n >= cap || loading}
                        aria-label={`Agregar un ${tier.name}`}
                      >
                        +
                      </button>
                    </div>
                    {tier.remaining <= 50 && (
                      <p className={styles.scarce}>Quedan {tier.remaining}</p>
                    )}
                  </>
                )}
                {tier.zone && mapZones.has(tier.zone) ? (
                  <button
                    type="button"
                    className={styles.viewFrom}
                    onClick={() => void openView(tier.zone!)}
                    disabled={openingZone !== null}
                    aria-busy={openingZone === tier.zone}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    {openingZone === tier.zone ? 'Abriendo…' : 'Ver desde aquí'}
                  </button>
                ) : null}
                {viewError && viewError === tier.zone ? (
                  <p className={styles.viewError} role="alert">
                    No pudimos abrir la vista. Puedes comprar sin ella o intentarlo de nuevo.
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {viewing && zoneView && mapEvent ? (
        <ZoneViewSheet
          event={mapEvent}
          zone={viewing}
          accent={zoneView.accent}
          sign={zoneView.sign}
          poster={zoneView.poster}
          onClose={() => setViewing(null)}
        />
      ) : null}

      {/* Resumen pegajoso: el total siempre visible mientras se eligen accesos. Con la venta cerrada no hay nada que
          sumar, y en el teléfono la barra tapaba el precio: el aviso de arriba ya dice cuándo abre. */}
      {canPurchase ? (
      <aside className={styles.summary} aria-label="Resumen de compra">
        <h2>Tu compra</h2>

        {selected.length === 0 ? (
          <p className={styles.summaryEmpty}>
            Elige cuántos boletos quieres de cada acceso.
          </p>
        ) : (
          <ul className={styles.summaryLines}>
            {selected.map((tier) => (
              <li key={tier.id}>
                <span>
                  {qty[tier.id]} × {tier.name}
                </span>
                <strong>{formatPrice(tier.price * (qty[tier.id] ?? 0))}</strong>
              </li>
            ))}
          </ul>
        )}

        <div className={styles.total}>
          <span>Total</span>
          <strong>{formatPrice(subtotal)}</strong>
        </div>
        <p className={styles.totalNote}>Impuestos incluidos · Sin cargos ocultos</p>

        {lento && (
          <p className={styles.reassure} role="status">
            Tu conexión está lenta. Seguimos apartando tus boletos.
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          className={styles.cta}
          onClick={() => void reserve()}
          disabled={totalTickets === 0 || loading}
        >
          {loading
            ? 'Reservando…'
            : totalTickets === 0
              ? startsAt
                ? 'Elige cantidad'
                : 'Elige tus boletos'
              : startsAt
                ? `Reservar turno · ${totalTickets} ${totalTickets === 1 ? 'boleto' : 'boletos'}`
                : `Continuar · ${totalTickets} ${totalTickets === 1 ? 'boleto' : 'boletos'}`}
        </button>

        <p className={styles.reassure}>
          Te los apartamos {holdMinutesFromSeconds(holdSeconds)} minutos mientras pagas.
        </p>
      </aside>
      ) : null}
    </div>
  );
}

function Check() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
