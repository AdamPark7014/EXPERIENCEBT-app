'use client';

import { useState } from 'react';
import { count, money, moneyShort } from '@/lib/event-art';
import styles from './sales-bars.module.scss';

export type SalesDay = { date: string; total: number; orders: number };

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const axisDay = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullDay = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Tope «redondo» del eje: 1, 2 o 5 por una potencia de diez. */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 2.5, 5, 10].find((step) => step * base >= value) ?? 10) * base;
}

/** Cobrado por día: una barra por día y su detalle al pasar el ratón, tocar o llegar con el teclado. */
export function SalesBars({ days }: { days: readonly SalesDay[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...days.map((d) => d.total), 0));
  const every = Math.max(1, Math.ceil(days.length / 5));
  const active = hover == null ? null : days[hover];

  return (
    <div className={styles.chart}>
      <div className={styles.plot} onMouseLeave={() => setHover(null)}>
        {[1, 0.5, 0].map((t) => (
          <span key={t} className={styles.grid} style={{ bottom: `${t * 100}%` }} aria-hidden="true">
            <span>{t === 0 ? '$0' : moneyShort(max * t)}</span>
          </span>
        ))}
        <ul className={styles.bars} aria-label="Cobrado por día">
          {days.map((d, i) => (
            <li
              key={d.date}
              tabIndex={0}
              data-active={hover === i || undefined}
              aria-label={`${fullDay.format(at(d.date))}: ${money(d.total)}, ${count(d.orders)} compras`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            >
              <span style={{ height: d.total > 0 ? `max(2px, ${(d.total / max) * 100}%)` : 0 }} />
            </li>
          ))}
        </ul>
        {active && hover != null ? (
          <div
            className={styles.tip}
            style={{ left: `${Math.min(88, Math.max(12, ((hover + 0.5) / days.length) * 100))}%` }}
            aria-hidden="true"
          >
            <b>{money(active.total)}</b>
            <span>
              {count(active.orders)} {active.orders === 1 ? 'compra' : 'compras'}
            </span>
            <span>{fullDay.format(at(active.date))}</span>
          </div>
        ) : null}
      </div>
      <div className={styles.axis} aria-hidden="true">
        {days.map((d, i) =>
          (days.length - 1 - i) % every === 0 ? (
            <span key={d.date} style={{ left: `${((i + 0.5) / days.length) * 100}%` }}>
              {axisDay.format(at(d.date)).replace('.', '')}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
