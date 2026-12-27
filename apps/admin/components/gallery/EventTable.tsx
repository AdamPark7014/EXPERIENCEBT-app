'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { EventRow } from '@/lib/platform-api';
import { initialsOf } from '@/lib/brand-color';
import { count, eventArt, eventStatusText, formatEventDate, isOnSale, money } from '@/lib/event-art';
import styles from './event-table.module.scss';

export type EventMoney = { total: number; orders: number };

type Props = {
  events: readonly EventRow[];
  /** Cobrado por evento. Sin el dato no se pinta la columna (quien no ve dinero, o aún cargando). */
  moneyByEvent?: ReadonlyMap<string, EventMoney>;
  showClient?: boolean;
  /** Atajos por renglón: compras y precios sin pasar por el resumen del evento. */
  canPrice?: boolean;
  canSell?: boolean;
  label: string;
  /** Con vista previa al lado: el renglón elige y el nombre abre el evento. */
  selectedId?: string;
  onSelect?: (event: EventRow) => void;
};

export function Thumb({
  event,
  size = 'md',
}: {
  event: Pick<EventRow, 'title' | 'image' | 'bannerImage'>;
  size?: 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);
  const art = failed ? null : eventArt(event);
  return (
    <span className={styles.thumb} data-size={size} aria-hidden="true">
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={art} alt="" width={64} height={44} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : (
        initialsOf(event.title)
      )}
    </span>
  );
}

export function daysTo(iso: string, now = Date.now()): string {
  const days = Math.ceil((new Date(iso).getTime() - now) / 86_400_000);
  if (days < 0) return 'Ya empezó';
  if (days === 0) return 'Hoy';
  return days === 1 ? 'Falta 1 día' : `Faltan ${count(days)} días`;
}

/** Tono del estado: verde solo si se puede comprar ahora. */
export function tone(event: EventRow): string {
  if (isOnSale(event)) return 'live';
  const status = event.status.toUpperCase();
  if (status === 'DRAFT') return 'draft';
  if (status === 'CANCELLED') return 'off';
  return 'wait';
}

/**
 * Eventos en renglones (26-12-2026): cuánto va lleno, cuánto se ha cobrado y qué sigue, comparables de un vistazo.
 * Las tarjetas con cartel enseñaban cuatro por pantalla y ningún dato de venta.
 */
export function EventTable({ events, moneyByEvent, showClient = false, canPrice = false, canSell = false, label, selectedId, onSelect }: Props) {
  const actions = canPrice || canSell;
  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <caption className={styles.srOnly}>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Evento</th>
            <th scope="col">Estado</th>
            <th scope="col">Vendido</th>
            {moneyByEvent ? (
              <th scope="col" className={styles.num}>
                Cobrado
              </th>
            ) : null}
            {actions ? (
              <th scope="col" className={styles.shortcuts}>
                <span className={styles.srOnly}>Atajos</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const sold = event.sold;
            const pct = sold != null && event.totalCapacity > 0 ? Math.min(100, (sold / event.totalCapacity) * 100) : null;
            const cash = moneyByEvent?.get(event.id);
            return (
              <tr
                key={event.id}
                data-selected={event.id === selectedId || undefined}
                data-pick={onSelect ? '' : undefined}
                onClick={onSelect ? () => onSelect(event) : undefined}
              >
                <th scope="row" className={styles.eventCell}>
                  <div className={styles.event}>
                  <Thumb event={event} />
                  <span className={styles.name}>
                    {/* Sin vista previa el enlace cubre todo el renglón; los atajos quedan por encima. */}
                    <Link
                      href={`/events/${event.id}`}
                      className={styles.link}
                      onFocus={onSelect ? () => onSelect(event) : undefined}
                    >
                      {event.title}
                    </Link>
                    <small className={styles.meta}>
                      {showClient && event.organization ? <span>{event.organization.name}</span> : null}
                      <span>{formatEventDate(event.startsAt, event.endsAt)}</span>
                    </small>
                  </span>
                  </div>
                </th>
                <td className={styles.state}>
                  <span className={styles.status} data-tone={tone(event)}>
                    {eventStatusText(event)}
                  </span>
                  <small>{daysTo(event.startsAt)}</small>
                </td>
                <td className={styles.sold}>
                  {pct == null ? (
                    <small>{count(event.totalCapacity)} de aforo</small>
                  ) : (
                    <>
                      <span className={styles.soldTop}>
                        <b>{pct > 0 && pct < 1 ? '<1' : Math.round(pct)}%</b>
                        <small>
                          {count(sold)} de {count(event.totalCapacity)}
                        </small>
                      </span>
                      <span className={styles.bar} aria-hidden="true">
                        <span style={{ width: `${pct}%` }} />
                      </span>
                    </>
                  )}
                </td>
                {moneyByEvent ? (
                  <td className={styles.num}>
                    <b>{money(cash?.total ?? 0)}</b>
                    <small>
                      {count(cash?.orders ?? 0)} {cash?.orders === 1 ? 'compra' : 'compras'}
                    </small>
                  </td>
                ) : null}
                {actions ? (
                  <td className={styles.actions}>
                    {canSell ? (
                      <Link href={`/events/${event.id}/sales`} aria-label={`Ventas de ${event.title}`}>
                        Ventas
                      </Link>
                    ) : null}
                    {canPrice ? (
                      <Link href={`/events/${event.id}/hub`} aria-label={`Fechas y precios de ${event.title}`}>
                        Precios
                      </Link>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
