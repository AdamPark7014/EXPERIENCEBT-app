'use client';

import Link from 'next/link';
import { KpiCard, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { ICON_COLORS } from '@/components/shell/icon-tones';
import { calendarDaysTo, channelLabel, count, countdownText, isFreeEvent, money, moneyShort, statusLabel } from '@/lib/event-art';
import { useEventReport, type EventReport } from '@/lib/queries/event-report';
import { salesPace } from '@/lib/sales-pace';
import { useSession } from '@/lib/use-session';
import { useSaleState } from '@/lib/use-sale-state';
import page from '@/components/gallery/page.module.scss';
import { SalesTrend, type SalesDay } from '../../dashboard/SalesTrend';
import styles from './overview.module.scss';
import { RegistrationOverview } from './RegistrationOverview';
import { PreviousEventCompare } from './PreviousEventCompare';

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;
}

const TREND_DAYS = 30;
const mxDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' });

/** Días corridos hasta hoy, también los que no vendieron: sin ellos dos ventas separadas por una semana salían juntas. */
function dailySeries(byDay: EventReport['byDay'], free: boolean, now: number): { days: SalesDay[]; before: SalesDay[] } {
  const byDate = new Map(byDay.map((d) => [d.date, d]));
  const today = new Date(`${mxDay.format(now)}T12:00:00Z`).getTime();
  const all = Array.from({ length: TREND_DAYS * 2 }, (_, i) => {
    const date = new Date(today - (TREND_DAYS * 2 - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    const d = byDate.get(date);
    return { date, total: d ? (free ? d.tickets : d.gross) : 0, orders: d?.orders ?? 0 };
  });
  return { before: all.slice(0, TREND_DAYS), days: all.slice(TREND_DAYS) };
}

function shortDay(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const s = d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadReport(r: EventReport) {
  const internal = r.view === 'internal';
  const lines: (string | number)[][] = [
    ['Evento', r.event.title],
    ['Cliente', r.organization.name],
    ['Generado', new Date(r.generatedAt).toLocaleString('es-MX')],
    [],
    ['Resumen'],
    ['Compras', r.totals.orders],
    ['Boletos', r.totals.tickets],
    ['Venta de boletos', r.totals.gross],
    ...(internal
      ? [
          ['Cargo por servicio', r.totals.serviceFees ?? 0],
          ['Total cobrado al público', r.totals.total ?? 0],
          ['Comisión al cliente', r.totals.commission ?? 0],
          ['Margen ExperienceBT', r.totals.margin ?? 0],
        ]
      : []),
    ['Neto al cliente', r.totals.net],
    ['Reembolsos', r.refunds.amount],
    [],
    ['Zona', 'Precio', 'Aforo', 'Vendidos', 'Venta'],
    ...r.zones.map((z) => [z.name, z.price, z.capacity, z.sold, z.gross]),
    [],
    ['Canal', 'Compras', 'Boletos', 'Venta', ...(internal ? ['Cargo por servicio', 'Comisión', 'Margen'] : []), 'Neto'],
    ...r.byChannel.map((c) => [
      channelLabel(c.channel),
      c.orders,
      c.tickets,
      c.gross,
      ...(internal ? [c.serviceFees ?? 0, c.commission ?? 0, c.margin ?? 0] : []),
      c.net,
    ]),
    [],
    ['Día', 'Compras', 'Boletos', 'Venta', 'Neto'],
    ...r.byDay.map((d) => [d.date, d.orders, d.tickets, d.gross, d.net]),
    [],
    ['Día', 'Entradas', 'Salidas'],
    ...r.accessByDay.map((d) => [d.date, d.entries, d.exits]),
  ];
  const csv = lines.map((row) => row.map(csvCell).join(',')).join('\n');
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `reporte-${r.event.slug}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function saleCardCopy(
  sale: { canPurchase: boolean; reason?: string; nextChangeAt?: string | null } | undefined,
  fallback: string,
  now: number,
): { value: string; hint: string } {
  if (!sale) return { value: fallback, hint: 'Web y taquilla' };
  if (sale.canPurchase) return { value: 'Abierta', hint: 'Se puede comprar ya' };
  if (sale.reason === 'NOT_YET_ON_SALE' && sale.nextChangeAt) {
    const at = new Date(sale.nextChangeAt);
    const days = calendarDaysTo(at.getTime(), now);
    return {
      value: `Abre ${at.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' }).replace('.', '')}`,
      hint: `${days > 1 ? `En ${days} días` : countdownText(days)}, ${at.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Mexico_City' })} h`,
    };
  }
  if (sale.reason === 'NOT_YET_ON_SALE') return { value: 'Por abrir', hint: 'Falta fecha de venta' };
  if (sale.reason === 'SALES_CLOSED') return { value: 'Cerrada', hint: 'Ya no se vende en línea' };
  if (sale.reason === 'DRAFT') return { value: 'Borrador', hint: 'Publícalo para vender' };
  if (sale.reason === 'EVENT_CANCELLED') return { value: 'Cancelado', hint: 'Sin venta' };
  return { value: fallback, hint: 'Web y taquilla' };
}



/**
 * Resumen del evento (13-12-2026): lo importante y nada de relleno.
 * Vendido, de qué zonas, por qué canal, aforo, entradas y salidas por día y la
 * liquidación. El equipo de ExperienceBT ve además cargo por servicio y margen.
 */
export function EventOverview({ eventId }: { eventId: string }) {
  const query = useEventReport(eventId);
  const { can } = useSession();
  const r = query.data;
  // La tarjeta «Venta» dice la verdad de las fechas: publicado no es lo mismo que vendiendo en línea.
  const sale = useSaleState(eventId);

  if (query.error && !r) {
    return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (!r) {
    return (
      <div className={styles.stack} aria-busy="true">
        <div className={styles.kpis} data-kpi-list data-kpi-strip>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} shape="rect" height={112} delay={i * 30} />
          ))}
        </div>
        <Skeleton shape="rect" height={260} delay={120} />
      </div>
    );
  }

  if (r.registration) return <RegistrationOverview r={r} g={r.registration} />;

  const internal = r.view === 'internal';
  const ops = r.view === 'operations';
  // Gratis o sin permiso de ventas: todo se cuenta en boletos, no en pesos.
  const free = ops || isFreeEvent(r);
  const salesHref = `/events/${eventId}/${ops ? 'access' : 'sales'}`;
  // La página de venta solo la abre quien la administra; a los demás la tarjeta los lleva a algo suyo.
  const publicHref = can('tenant:manage') ? `/events/${eventId}/public-page` : salesHref;
  const cap = r.capacity;
  const channelValue = (c: { gross: number; tickets: number }) => (free ? c.tickets : c.gross);
  const channelMax = Math.max(1, ...r.byChannel.map(channelValue));
  const accessMax = Math.max(1, ...r.accessByDay.map((d) => Math.max(d.entries, d.exits)));
  // Fase real por fechas: antes de abrir puertas no hay «dentro ahora» ni escaneos; al terminar, «asistieron».
  const now = Date.now();
  const startMs = new Date(r.event.startsAt).getTime();
  const endMs = new Date(r.event.endsAt ?? r.event.startsAt).getTime();
  const started = !Number.isFinite(startMs) || now >= startMs - 6 * 60 * 60 * 1000;
  const ended = Number.isFinite(endMs) && now > endMs + 6 * 60 * 60 * 1000;
  const daysLeft = calendarDaysTo(startMs, now);
  const noSales = r.byChannel.length === 0 && r.byDay.length === 0;
  // Preventa sin movimiento: en vez de cuatro ceros, lo que el promotor necesita saber antes de abrir.
  const presale = !started && noSales && cap.sold === 0;
  const minPrice = r.zones.length ? Math.min(...r.zones.map((z) => z.price)) : null;
  const saleCard = saleCardCopy(sale, statusLabel(r.event.status), now);
  const trend = dailySeries(r.byDay, free, now);
  const cancelled = r.event.status === 'CANCELLED';
  const pace = salesPace(r.byDay, cap.available, r.event.startsAt, now);

  return (
    <div className={styles.stack}>
      {presale ? (
        <div className={styles.kpis} data-kpi-list data-kpi-strip>
          <KpiCard
            href={publicHref}
            label={daysLeft > 1 ? 'Faltan' : 'Empieza'}
            value={countdownText(daysLeft)}
            hint={new Date(r.event.startsAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Mexico_City' })}
            icon={<ShellIcon name="calendar" size={16} />}
            iconColor={ICON_COLORS.teal}
          />
          <KpiCard
            href={`/events/${eventId}/access`}
            label="Aforo"
            value={count(cap.total)}
            hint={r.zones.length === 0 ? 'Aún sin zonas' : `${r.zones.length} ${r.zones.length === 1 ? 'zona' : 'zonas'}`}
            icon={<ShellIcon name="team" size={16} />}
            iconColor={ICON_COLORS.blue}
          />
          <KpiCard
            href={salesHref}
            label={ops ? 'Boletos vendidos' : free ? 'Entrada' : 'Boleto desde'}
            value={ops ? count(cap.sold) : free || minPrice === 0 ? 'Gratis' : minPrice !== null ? money(minPrice) : 'Sin precio'}
            hint={ops ? `de ${count(cap.total)} de aforo` : minPrice === null ? 'Falta definir las zonas' : 'Sin cargo por servicio'}
            icon={<ShellIcon name="payments" size={16} />}
            iconColor={ICON_COLORS.green}
          />
          <KpiCard
            href={publicHref}
            label="Venta en línea"
            value={saleCard.value}
            hint={saleCard.hint}
            icon={<ShellIcon name="orders" size={16} />}
            iconColor={ICON_COLORS.orange}
          />
        </div>
      ) : (
      <div className={styles.kpis} data-kpi-list data-kpi-strip>
        {free ? (
          <KpiCard
            href={`/events/${eventId}/access`}
            label="Entraron"
            value={count(cap.entered)}
            hint={`${pct(cap.entered, cap.sold)}% de los boletos`}
            icon={<ShellIcon name="scanner" size={16} />}
            iconColor={ICON_COLORS.green}
          />
        ) : (
          <KpiCard
            emphasis
            href={salesHref}
            label={internal ? 'Cobrado' : 'Vendido'}
            value={moneyShort(internal ? (r.totals.total ?? 0) : r.totals.gross)}
            hint={`${count(r.totals.orders)} ${r.totals.orders === 1 ? 'compra' : 'compras'}`}
            icon={<ShellIcon name="payments" size={16} />}
            iconColor={ICON_COLORS.green}
          />
        )}
        <KpiCard
            href={salesHref}
          label={free && !ops ? 'Boletos gratis' : 'Boletos'}
          value={count(cap.sold)}
          hint={`de ${count(cap.total)} de aforo`}
          icon={<ShellIcon name="orders" size={16} />}
          iconColor={ICON_COLORS.orange}
        />
        <KpiCard
            href={`/events/${eventId}/access`}
          label="Ocupación"
          value={cap.sold > 0 && pct(cap.sold, cap.total) === 0 ? '<1%' : `${pct(cap.sold, cap.total)}%`}
          hint={`${count(cap.available)} disponibles`}
          icon={<ShellIcon name="analytics" size={16} />}
          iconColor={ICON_COLORS.blue}
        />
        {cancelled ? (
          <KpiCard
            href={salesHref}
            label="Evento"
            value="Cancelado"
            hint={!ops && r.totals.gross > 0 ? 'Ver devoluciones' : 'Sin venta'}
            icon={<ShellIcon name="calendar" size={16} />}
            iconColor={ICON_COLORS.teal}
          />
        ) : !started ? (
          <KpiCard
            href={publicHref}
            label={daysLeft > 1 ? 'Faltan' : 'Empieza'}
            value={countdownText(daysLeft)}
            hint={new Date(r.event.startsAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Mexico_City' })}
            icon={<ShellIcon name="calendar" size={16} />}
            iconColor={ICON_COLORS.teal}
          />
        ) : ended ? (
          <KpiCard
            href={`/events/${eventId}/access`}
            label="Asistieron"
            value={count(cap.entered)}
            hint={`${pct(cap.entered, cap.sold)}% de los boletos`}
            icon={<ShellIcon name="scanner" size={16} />}
            iconColor={ICON_COLORS.teal}
          />
        ) : (
          <KpiCard
            href={`/events/${eventId}/access`}
            label="Dentro ahora"
            value={count(cap.inside)}
            hint={`${count(cap.entered)} entraron`}
            icon={<ShellIcon name="scanner" size={16} />}
            iconColor={ICON_COLORS.teal}
          />
        )}
      </div>
      )}

      {!presale && !free && !ended && !cancelled && pace ? (
        <Link href="/reports" className={styles.pace}>
          <span className={styles.paceLabel}>Ritmo de venta</span>
          <strong className={styles.paceValue}>
            {pace.perDay >= 10 ? count(Math.round(pace.perDay)) : pace.perDay.toFixed(1).replace('.0', '')}{' '}
            <small>{Math.round(pace.perDay * 10) === 10 ? 'boleto' : 'boletos'} al día</small>
          </strong>
          <span className={styles.paceText}>{pace.text}</span>
        </Link>
      ) : null}

      {!free ? <PreviousEventCompare current={r} /> : null}

      {noSales ? null : (
        <div className={styles.salesGrid}>
          <SalesTrend
            title={`${free ? 'Boletos' : 'Ventas'} por día`}
            unit={free ? 'tickets' : 'money'}
            days={trend.days}
            before={trend.before}
          />
          <section aria-labelledby="canales">
            <div className={page.panelHead}>
              <h2 id="canales">Por canal</h2>
            </div>
            <ul className={styles.channelList}>
              {r.byChannel.map((c) => (
                <li key={c.channel}>
                  <div className={styles.zoneHead}>
                    <b>{channelLabel(c.channel)}</b>
                    <span>{free ? `${count(c.tickets)} boletos` : money(c.gross)}</span>
                  </div>
                  <div className={styles.bar}>
                    <span style={{ width: `${Math.round((channelValue(c) / channelMax) * 100)}%` }} />
                  </div>
                  <div className={styles.zoneFoot}>
                    <span>
                      {free
                        ? `${count(c.orders)} ${ops ? (c.orders === 1 ? 'compra' : 'compras') : c.orders === 1 ? 'registro' : 'registros'}`
                        : `${count(c.tickets)} ${c.tickets === 1 ? 'boleto' : 'boletos'} en ${count(c.orders)} ${c.orders === 1 ? 'compra' : 'compras'}`}
                    </span>
                    {internal ? <span>Margen {money(c.margin ?? 0)}</span> : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      <section className={page.panel} aria-labelledby="zonas">
        <div className={page.panelHead}>
          <h2 id="zonas">Zonas y aforo</h2>
          {r.event.hasSeatMap && r.event.venue ? (
            <Link href={`/venues/${r.event.venue.id}/map`} className={page.ghostButton}>
              Ver mapa
            </Link>
          ) : (
            <p>Admisión general</p>
          )}
        </div>
        {r.zones.length === 0 ? (
          <p className={styles.muted}>Sin zonas a la venta todavía.</p>
        ) : (
          <table className={styles.zones}>
            <thead>
              <tr>
                <th scope="col">Zona</th>
                {ops ? null : <th scope="col">Precio</th>}
                <th scope="col">Ocupación</th>
                <th scope="col">Vendidos</th>
                <th scope="col">Libres</th>
                {ops ? null : <th scope="col">Venta</th>}
              </tr>
            </thead>
            <tbody>
              {r.zones.map((z) => (
                <tr key={z.id}>
                  <th scope="row">{z.name}</th>
                  {ops ? null : <td data-label="Precio">{z.price > 0 ? money(z.price) : 'Gratis'}</td>}
                  <td data-label="Ocupación">
                    <span className={styles.occupancy}>
                      <span className={styles.bar} aria-hidden="true">
                        <span style={{ width: `${pct(z.sold, z.capacity)}%` }} />
                      </span>
                      <span className={styles.percent}>
                        {z.sold > 0 && pct(z.sold, z.capacity) === 0 ? '<1%' : `${pct(z.sold, z.capacity)}%`}
                      </span>
                    </span>
                  </td>
                  <td data-label="Vendidos">{count(z.sold)}</td>
                  <td data-label="Libres">{count(Math.max(0, z.capacity - z.sold - z.held))}</td>
                  {ops ? null : <td data-label="Venta">{money(z.gross)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {!started && r.accessByDay.length === 0 ? null : (
      <section className={page.panel} aria-labelledby="accesos">
        <div className={page.panelHead}>
          <h2 id="accesos">Entradas y salidas por día</h2>
          <p>
            {ended
              ? `${count(cap.entered)} asistieron · ${count(Math.max(0, cap.sold - cap.entered))} no vinieron`
              : `${count(cap.inside)} dentro ahora · ${count(Math.max(0, cap.sold - cap.entered))} sin entrar`}
          </p>
        </div>
        {r.accessByDay.length === 0 ? (
          <p className={styles.muted}>Aún no hay escaneos en puerta. Aquí verás cada día del evento.</p>
        ) : (
          <div className={styles.accessGrid}>
            {r.accessByDay.map((d) => (
              <div key={d.date} className={styles.accessDay}>
                <b>{shortDay(d.date)}</b>
                <div className={styles.accessBars}>
                  <span className={styles.entries} style={{ height: `${Math.max(4, (d.entries / accessMax) * 100)}%` }} />
                  <span className={styles.exits} style={{ height: `${Math.max(4, (d.exits / accessMax) * 100)}%` }} />
                </div>
                <span className={styles.accessNums}>
                  <span>
                    <i className={styles.entryDot} />
                    {count(d.entries)} entradas
                  </span>
                  <span>
                    <i className={styles.exitDot} />
                    {count(d.exits)} salidas
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {free || noSales ? null : (
      <section className={page.panel} aria-labelledby="liquidacion">
        <div className={page.panelHead}>
          <h2 id="liquidacion">{internal ? 'Dinero del evento' : 'Liquidación'}</h2>
          <button type="button" className={page.ghostButton} onClick={() => downloadReport(r)}>
            <ShellIcon name="reports" size={16} />
            Descargar reporte
          </button>
        </div>
        <dl className={styles.ledger}>
          <div>
            <dt>Venta de boletos</dt>
            <dd>{money(r.totals.gross, 2)}</dd>
          </div>
          {internal ? (
            <>
              <div>
                <dt>Cargo por servicio</dt>
                <dd>{money(r.totals.serviceFees ?? 0, 2)}</dd>
              </div>
              <div className={styles.ledgerStrong}>
                <dt>Total cobrado al público</dt>
                <dd>{money(r.totals.total ?? 0, 2)}</dd>
              </div>
              <div>
                <dt>
                  Comisión cobrada al cliente
                  {/* La tasa que de verdad salió: la del contrato puede haber cambiado después de estas ventas. */}
                  {r.totals.gross > 0 ? ` (${Math.round(((r.totals.commission ?? 0) / r.totals.gross) * 1000) / 10}%)` : ''}
                </dt>
                <dd>{money(r.totals.commission ?? 0, 2)}</dd>
              </div>
              <div className={styles.ledgerMargin}>
                <dt>Margen ExperienceBT</dt>
                <dd>{money(r.totals.margin ?? 0, 2)}</dd>
              </div>
            </>
          ) : null}
          <div className={styles.ledgerStrong}>
            <dt>{internal ? 'Neto al cliente' : 'Te corresponde'}</dt>
            <dd>{money(r.totals.net, 2)}</dd>
          </div>
        </dl>
        {/* La venta ya excluye lo reembolsado: puesto como resta, la cuenta no cuadraba con el total. */}
        {!internal || r.refunds.orders > 0 ? (
          <p className={styles.ledgerNote}>
            {internal ? '' : 'Ya con la comisión de tu contrato descontada. '}
            {r.refunds.orders > 0
              ? `Aparte se ${r.refunds.orders === 1 ? 'reembolsó 1 compra' : `reembolsaron ${count(r.refunds.orders)} compras`} por ${money(r.refunds.amount, 2)}, que no cuentan en esta venta.`
              : ''}
          </p>
        ) : null}
      </section>
      )}
    </div>
  );
}
