'use client';

import { useMemo, useState } from 'react';
import { QueueGate } from '@/components/QueueGate';
import { TicketPicker, type PickerTier } from '@/components/TicketPicker';
import { SlotPicker } from '@/components/SlotPicker';
import { resolveEventConfig, type EventConfig, type TicketTier } from '@/lib/event-config';
import { dateTime } from '@/lib/format';
import { remainingFromOffers, slotIsSoldOut, type SlotEvent } from '@/lib/slots';
import styles from './boletos.module.scss';

export type SeriesOffer = {
  id: string;
  name?: string | null;
  zone: string;
  basePrice: string;
  remainingQuantity?: number | null;
  maxPerOrder?: number;
  isAvailable?: boolean;
};

export type SeriesEventHit = {
  id: string;
  slug: string;
  title?: string;
  startsAt: string;
  endsAt?: string | null;
  totalCapacity?: number | null;
  venue?: { name?: string; city?: string } | null;
  sale?: { canPurchase?: boolean };
  offers?: SeriesOffer[];
};

type Props = {
  events: SeriesEventHit[];
  salesOpen: boolean;
  /** Config del tenant (desde headers en el server). Default: env / Pumpkin. */
  eventConfig?: EventConfig;
};

function toSlot(event: SeriesEventHit): SlotEvent {
  return {
    id: event.id,
    slug: event.slug,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    totalCapacity: event.totalCapacity,
    remaining: remainingFromOffers(event.offers),
  };
}

function tiersForEvent(
  event: SeriesEventHit,
  tickets: readonly TicketTier[],
): PickerTier[] {
  const offers = (event.offers ?? []).filter((o) => o.isAvailable !== false);
  const fromConfig = tickets
    .map((tier) => {
      const offer = offers.find((o) => o.zone === tier.zone);
      if (!offer) return null;
      return {
        id: `${event.id}-${tier.id}`,
        name: tier.name,
        blurb: tier.blurb,
        perks: [...tier.perks],
        featured: Boolean(tier.featured),
        offerId: offer.id,
        price: Number(offer.basePrice),
        remaining: offer.remainingQuantity ?? Number.POSITIVE_INFINITY,
        maxPerOrder: offer.maxPerOrder ?? 10,
      } satisfies PickerTier;
    })
    .filter((t): t is PickerTier => t !== null);

  if (fromConfig.length) return fromConfig;

  return offers.map((offer) => ({
    id: offer.id,
    name: offer.name?.trim() || offer.zone,
    blurb: 'Acceso al turno seleccionado.',
    perks: ['Cupo limitado por horario'],
    featured: false,
    offerId: offer.id,
    price: Number(offer.basePrice),
    remaining: offer.remainingQuantity ?? Number.POSITIVE_INFINITY,
    maxPerOrder: offer.maxPerOrder ?? 10,
  }));
}

export function SlotsPanel({ events, salesOpen, eventConfig }: Props) {
  const config = eventConfig ?? resolveEventConfig(process.env.NEXT_PUBLIC_EVENT_SLUG);
  const slots = useMemo(() => events.map(toSlot), [events]);
  const firstOpen = slots.find((s) => !slotIsSoldOut(s)) ?? slots[0] ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(firstOpen?.id ?? null);

  const selected = events.find((e) => e.id === selectedId) ?? events[0] ?? null;
  const tiers = selected ? tiersForEvent(selected, config.tickets) : [];
  const canPurchase =
    salesOpen && selected?.sale?.canPurchase !== false && selected != null && !slotIsSoldOut(toSlot(selected));
  const hasSlot = Boolean(selected);
  const isTerror = config.brand === 'terror';

  return (
    <div>
      {/* Los pasos numerados son de la Casa del Terror; en los demás eventos los títulos ya lo dicen. */}
      {isTerror ? (
      <ol className={styles.steps} aria-label="Pasos de compra">
        <li className={hasSlot ? styles.stepDone : styles.stepActive}>
          <strong>1</strong> Fecha
        </li>
        <li className={hasSlot ? styles.stepDone : styles.stepActive}>
          <strong>2</strong> Horario
        </li>
        <li className={hasSlot ? styles.stepActive : undefined}>
          <strong>3</strong> Cantidad
        </li>
      </ol>
      ) : null}

      <SlotPicker
        events={slots}
        selectedId={selected?.id ?? null}
        onSelect={(slot) => setSelectedId(slot.id)}
        haunt={isTerror}
      />

      {selected ? (
        <div className={styles.selectedSlot} aria-live="polite">
          <p>{isTerror ? 'Tu turno' : 'Tu fecha'}</p>
          <strong>{dateTime(selected.startsAt)}</strong>
        </div>
      ) : null}

      {selected && tiers.length > 0 ? (
        <QueueGate key={selected.id} eventId={selected.id} enabled={canPurchase}>
        <TicketPicker
          key={selected.id}
          eventId={selected.id}
          canPurchase={canPurchase}
          tiers={tiers}
          eventTitle={selected.title ?? config.name}
          eventSlug={selected.slug}
          startsAt={selected.startsAt}
          venueName={selected.venue?.name ?? config.venue.name}
          venueCity={selected.venue?.city ?? config.venue.city}
        />
        </QueueGate>
      ) : (
        <p role="status">Elige una fecha y un horario para ver los accesos.</p>
      )}
    </div>
  );
}
