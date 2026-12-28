'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Skeleton } from '@boletera/ui';
import type { EventRow } from '@/lib/platform-api';
import { count, eventArt, eventStatusText, formatEventDate, isFreeEvent, money } from '@/lib/event-art';
import { useEventReport } from '@/lib/queries/event-report';
import { salesPace } from '@/lib/sales-pace';
import page from './page.module.scss';
import { daysTo, tone } from './EventTable';
import table from './event-table.module.scss';
import styles from './event-preview.module.scss';

type Props = { event: EventRow; canPrice?: boolean; canSell?: boolean };

/**
 * Resumen del evento elegido, junto a la lista (26-12-2026): se comparan eventos sin entrar y salir de cada uno.
 * Usa el mismo reporte que la página del evento, así que al abrirlo ya está cargado.
 */
export function EventPreview({ event, canPrice = false, canSell = false }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const { data: r, isPending, error } = useEventReport(event.id);
  const art = eventArt(event);
  const internal = r?.view === 'internal';
  const noMoney = !r || r.view === 'operations' || isFreeEvent(r);
  const pace = r ? salesPace(r.byDay, r.capacity.available, event.startsAt, Date.now()) : null;
  const figures: Array<[string, string, string?]> = r
    ? [
        ...(noMoney
          ? []
          : ([
              [internal ? 'Cobrado' : 'Vendido', money(internal ? (r.totals.total ?? 0) : r.totals.gross)],
              internal ? ['Nuestro margen', money(r.totals.margin ?? 0)] : ['Te corresponde', money(r.totals.net)],
            ] as Array<[string, string]>)),
        ['Boletos', count(r.capacity.sold), `de ${count(r.capacity.total)}`],
        pace && pace.perDay > 0
          ? ['Ritmo', count(Math.max(1, Math.round(pace.perDay))), 'al día']
          : ['Disponibles', count(r.capacity.available)],
      ]
    : [];

  return (
    <aside className={styles.preview} aria-label={`Resumen de ${event.title}`}>
      {art && failed !== art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.art} src={art} alt="" decoding="async" onError={() => setFailed(art)} />
      ) : null}
      <div className={styles.head}>
        <span className={table.status} data-tone={tone(event)}>
          {eventStatusText(event)}
        </span>
        <span className={styles.days}>{daysTo(event.startsAt)}</span>
      </div>
      <h2>{event.title}</h2>
      <p>{[formatEventDate(event.startsAt, event.endsAt), event.venue?.name].filter(Boolean).join(' · ')}</p>

      <div className={styles.actions}>
        <Link href={`/events/${event.id}`} className={page.chromeButton}>
          Abrir evento
        </Link>
        {canSell ? (
          <Link href={`/events/${event.id}/sales`} className={page.ghostButton}>
            Ventas
          </Link>
        ) : null}
        {canPrice ? (
          <Link href={`/events/${event.id}/hub`} className={page.ghostButton}>
            Precios
          </Link>
        ) : null}
      </div>

      {error ? (
        <p className={styles.note}>No se pudo cargar su venta. Ábrelo para verla.</p>
      ) : isPending ? (
        <div aria-busy="true">
          <Skeleton shape="rect" height={126} />
        </div>
      ) : (
        <>
          <dl className={styles.figures}>
            {figures.map(([label, value, note]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {value} {note ? <small>{note}</small> : null}
                </dd>
              </div>
            ))}
          </dl>
          {r && r.zones.length > 0 ? (
            <section>
              <h3>Zonas</h3>
              <ul className={styles.zones}>
                {r.zones.map((z) => (
                  <li key={z.id}>
                    <span className={styles.zone}>
                      <b>{z.name}</b>
                      {r.view === 'operations' ? null : <span>{z.price > 0 ? money(z.price) : 'Gratis'}</span>}
                      <span>
                        {count(z.sold)} de {count(z.capacity)}
                      </span>
                    </span>
                    <span className={table.bar} aria-hidden="true">
                      <span style={{ width: `${z.capacity > 0 ? Math.min(100, (z.sold / z.capacity) * 100) : 0}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {pace && pace.perDay > 0 ? <p className={styles.note}>{pace.text}.</p> : null}
        </>
      )}
    </aside>
  );
}
