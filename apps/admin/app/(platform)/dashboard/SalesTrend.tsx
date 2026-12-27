'use client';

import { useId, useState } from 'react';
import { count, money, moneyShort } from '@/lib/event-art';
import styles from './sales-trend.module.scss';

export type SalesDay = { date: string; total: number; orders: number };

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const axisDay = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullDay = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Marcas del eje en números cerrados (1, 2 o 5 por una potencia de diez): entre tres y cinco renglones. */
function niceTicks(value: number): number[] {
  if (value <= 0) return [0, 1];
  const raw = Math.max(1, value / 4);
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * base >= raw) ?? 10) * base;
  return Array.from({ length: Math.ceil(value / step) + 1 }, (_, i) => i * step);
}

/** Hoy en México, con el mismo formato que `SalesDay.date`. */
const mexicoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

type Props = {
  title: string;
  days: readonly SalesDay[];
  /** El mismo número de días, justo antes. Sin ventas en ellos no se dibuja. */
  before: readonly SalesDay[];
  /** `tickets`: el evento es gratis o quien mira no ve dinero. */
  unit?: 'money' | 'tickets';
};

/** Cobrado por día contra el periodo anterior: línea, y el detalle de un día al señalarlo o llegar con el teclado. */
export function SalesTrend({ title, days, before, unit = 'money' }: Props) {
  const full = (v: number) => (unit === 'money' ? money(v) : `${count(v)} ${v === 1 ? 'boleto' : 'boletos'}`);
  const short = (v: number) => (unit === 'money' ? moneyShort(v) : count(v));
  const gradient = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const compare = before.some((d) => d.total > 0);
  const ticks = niceTicks(Math.max(...days.map((d) => d.total), ...(compare ? before.map((d) => d.total) : []), 0));
  const max = ticks[ticks.length - 1] ?? 1;
  const last = Math.max(1, days.length - 1);
  const x = (i: number) => (i / last) * 100;
  const y = (v: number) => 100 - (v / max) * 100;
  const path = (list: readonly SalesDay[], from = 0) =>
    list.map((d, i) => `${i ? 'L' : 'M'}${x(from + i).toFixed(2)} ${y(d.total).toFixed(2)}`).join('');
  // Hoy va a medias: con línea llena parecía que la venta se había desplomado.
  const running = days.length > 2 && days[days.length - 1]?.date === mexicoToday();
  const closed = running ? days.slice(0, -1) : days;
  const every = Math.max(1, Math.ceil(last / 5));
  const active = hover == null ? null : days[hover];
  const past = hover == null ? null : before[hover];
  const mark = hover ?? days.length - 1;

  return (
    <figure className={styles.chart}>
      <figcaption>
        <h2>{title}</h2>
        {compare ? (
          <span className={styles.legend}>
            <span data-serie="now">Este periodo</span>
            <span data-serie="before">Anterior</span>
          </span>
        ) : null}
      </figcaption>
      <div className={styles.plot} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <span key={t} className={styles.grid} style={{ bottom: `${(t / max) * 100}%` }} aria-hidden="true">
            <span>{t === 0 ? (unit === 'money' ? '$0' : '0') : short(t)}</span>
          </span>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--ebt-data)" stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--ebt-data)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {compare ? <path d={path(before)} className={styles.before} /> : null}
          <path d={`${path(closed)}L${x(closed.length - 1).toFixed(2)} 100L0 100Z`} fill={`url(#${gradient})`} />
          <path d={path(closed)} className={styles.now} />
          {running ? <path d={path(days.slice(-2), days.length - 2)} className={styles.running} /> : null}
        </svg>
        {hover == null ? null : <span className={styles.rule} style={{ left: `${x(hover)}%` }} aria-hidden="true" />}
        {days[mark] ? (
          <span className={styles.dot} style={{ left: `${x(mark)}%`, top: `${y(days[mark].total)}%` }} aria-hidden="true" />
        ) : null}
        <ul className={styles.hits} aria-label={title}>
          {days.map((d, i) => (
            <li
              key={d.date}
              tabIndex={0}
              aria-label={`${fullDay.format(at(d.date))}: ${full(d.total)}, ${count(d.orders)} compras`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            />
          ))}
        </ul>
        {active && hover != null ? (
          <div className={styles.tip} style={{ left: `${Math.min(86, Math.max(14, x(hover)))}%` }} aria-hidden="true">
            <span>
              {fullDay.format(at(active.date))}
              {running && hover === days.length - 1 ? ', hasta ahora' : ''}
            </span>
            <b>{full(active.total)}</b>
            <span>
              {count(active.orders)} {active.orders === 1 ? 'compra' : 'compras'}
            </span>
            {compare && past ? (
              <span>
                Antes, {full(past.total)} el {axisDay.format(at(past.date)).replace('.', '')}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className={styles.axis} aria-hidden="true">
        {days.map((d, i) =>
          (days.length - 1 - i) % every === 0 ? (
            <span key={d.date} style={{ left: `${x(i)}%` }} data-edge={i === days.length - 1 ? 'end' : i === 0 ? 'start' : undefined}>
              {running && i === days.length - 1 ? 'Hoy' : axisDay.format(at(d.date)).replace('.', '')}
            </span>
          ) : null,
        )}
      </div>
    </figure>
  );
}
