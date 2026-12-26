'use client';

import Link from 'next/link';
import { KpiCard, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { ICON_COLORS } from '@/components/shell/icon-tones';
import { channelLabel, count, isFreeEvent, money, moneyShort, statusLabel } from '@/lib/event-art';
import { useEventReport, type EventReport } from '@/lib/queries/event-report';
import { useSession } from '@/lib/use-session';
import { useSaleState } from '@/lib/use-sale-state';
import page from '@/components/gallery/page.module.scss';
import { majorTicks } from '@/lib/day-ticks';
import styles from './overview.module.scss';
import { RegistrationOverview } from './RegistrationOverview';
import { PreviousEventCompare } from './PreviousEventCompare';

// «Cromo y escenario» (19-12-2026): canales en plata y grafito, sin colores de semáforo.
const CHANNEL_TONE: Record<string, string> = {
  WEB: 'var(--ebt-data)',
  TAQUILLA: 'var(--ebt-data)',
  API: 'var(--ebt-data)',
  ADMIN: 'var(--ebt-data)',
};

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;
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
    const days = Math.max(1, Math.ceil((at.getTime() - now) / 86_400_000));
    return {
      value: `Abre ${at.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' }).replace('.', '')}`,
      hint: `En ${days} ${days === 1 ? 'día' : 'días'}, ${at.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Mexico_City' })} h`,
    };
  }
  if (sale.reason === 'NOT_YET_ON_SALE') return { value: 'Por abrir', hint: 'Falta fecha de venta' };
  if (sale.reason === 'SALES_CLOSED') return { value: 'Cerrada', hint: 'Ya no se vende en línea' };
  if (sale.reason === 'DRAFT') return { value: 'Borrador', hint: 'Publícalo para vender' };
  if (sale.reason === 'EVENT_CANCELLED') return { value: 'Cancelado', hint: 'Sin venta' };
  return { value: fallback, hint: 'Web y taquilla' };
}


/**
 * Ritmo de venta (capataz 19-12, función que tienen Ticketmaster One y Tixr): boletos por día en los últimos
 * 7 días con calendario (los días sin venta cuentan como cero) y, a ese ritmo, cuándo se agota frente a la
 * fecha del evento. Con datos del propio reporte, sin llamada extra.
 */
function salesPace(
  byDay: ReadonlyArray<{ date: string; tickets: number }>,
  available: number,
  startsAt: string,
  now: number,
): { perDay: number; text: string } | null {
  if (byDay.length === 0) return null;
  const DAY = 86_400_000;
  const since = now - 7 * DAY;
  const last7 = byDay
    .filter((d) => new Date(`${d.date}T12:00:00`).getTime() >= since)
    .reduce((a, d) => a + d.tickets, 0);
  const perDay = last7 / 7;
  if (perDay <= 0) return { perDay: 0, text: 'Sin ventas en los últimos 7 días' };
  if (available <= 0) return { perDay, text: 'Agotado' };
  const daysToSellOut = Math.ceil(available / perDay);
  const daysToEvent = Math.ceil((new Date(startsAt).getTime() - now) / DAY);
  if (daysToEvent > 0 && daysToSellOut <= daysToEvent) {
    const at = new Date(now + daysToSellOut * DAY).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    return { perDay, text: `A este ritmo se agota el ${at.replace('.', '')}` };
  }
  if (daysToEvent > 0) {
    const raw = ((perDay * daysToEvent) / available) * 100;
    const share = raw < 1 ? 'menos de 1%' : `${Math.min(99, Math.round(raw))}%`;
    const needed = Math.ceil(available / daysToEvent).toLocaleString('es-MX');
    return { perDay, text: `A este ritmo vendes ${share} de lo que queda; para agotar hacen falta ${needed} al día` };
  }
  return { perDay, text: 'Promedio de los últimos 7 días' };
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
        <div className={styles.kpis} data-kpi-list>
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
  const dayMax = Math.max(1, ...r.byDay.map(channelValue));
  const accessMax = Math.max(1, ...r.accessByDay.map((d) => Math.max(d.entries, d.exits)));
  const days = r.byDay.slice(-21);
  const majorDays = majorTicks(days.map((d) => d.date));
  // Fase real por fechas: antes de abrir puertas no hay «dentro ahora» ni escaneos; al terminar, «asistieron».
  const now = Date.now();
  const startMs = new Date(r.event.startsAt).getTime();
  const endMs = new Date(r.event.endsAt ?? r.event.startsAt).getTime();
  const started = !Number.isFinite(startMs) || now >= startMs - 6 * 60 * 60 * 1000;
  const ended = Number.isFinite(endMs) && now > endMs + 6 * 60 * 60 * 1000;
  const daysLeft = Math.max(1, Math.ceil((startMs - now) / 86_400_000));
  const noSales = r.byChannel.length === 0 && days.length === 0;
  // Preventa sin movimiento: en vez de cuatro ceros, lo que el promotor necesita saber antes de abrir.
  const presale = !started && noSales && cap.sold === 0;
  const minPrice = r.zones.length ? Math.min(...r.zones.map((z) => z.price)) : null;
  const saleCard = saleCardCopy(sale, statusLabel(r.event.status), now);
  const pace = salesPace(r.byDay, cap.available, r.event.startsAt, now);

  return (
    <div className={styles.stack}>
      {presale ? (
        <div className={styles.kpis} data-kpi-list>
          <KpiCard
            href={publicHref}
            label="Faltan"
            value={`${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}`}
            hint={new Date(r.event.startsAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}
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
      <div className={styles.kpis} data-kpi-list>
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
          value={`${pct(cap.sold, cap.total)}%`}
          hint={`${count(cap.available)} disponibles`}
          icon={<ShellIcon name="analytics" size={16} />}
          iconColor={ICON_COLORS.blue}
        />
        {!started ? (
          <KpiCard
            href={publicHref}
            label="Faltan"
            value={`${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}`}
            hint={new Date(r.event.startsAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}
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

      {!presale && !free && !ended && pace ? (
        <Link href="/reports" className={styles.pace}>
          <span className={styles.paceLabel}>Ritmo de venta</span>
          <strong className={styles.paceValue}>
            {pace.perDay >= 10 ? count(Math.round(pace.perDay)) : pace.perDay.toFixed(1).replace('.0', '')}{' '}
            <small>boletos al día</small>
          </strong>
          <span className={styles.paceText}>{pace.text}</span>
        </Link>
      ) : null}

      {!free ? <PreviousEventCompare current={r} /> : null}

      <div className={styles.twoCol}>
        <section className={page.panel} aria-labelledby="zonas">
          <div className={page.panelHead}>
            <h2 id="zonas">Zonas y aforo</h2>
            <p>{r.event.hasSeatMap ? 'Con mapa de asientos' : 'Admisión general'}</p>
          </div>
          <div className={styles.ring} data-presale={presale ? 'true' : undefined}>
            {presale ? null : (
            <div
              className={styles.donut}
              style={{ ['--p' as string]: `${pct(cap.sold, cap.total)}` }}
              role="img"
              aria-label={`${pct(cap.sold, cap.total)}% del aforo vendido`}
            >
              <span>
                <b>{pct(cap.sold, cap.total)}%</b>
                vendido
              </span>
            </div>
            )}
            <ul className={styles.zoneList}>
              {r.zones.length === 0 ? <li className={styles.muted}>Sin zonas a la venta todavía.</li> : null}
              {r.zones.map((z) => (
                <li key={z.id}>
                  <div className={styles.zoneHead}>
                    <b>{z.name}</b>
                    <span>
                      {count(z.sold)} / {count(z.capacity)}
                    </span>
                  </div>
                  <div className={styles.bar}>
                    <span style={{ width: `${pct(z.sold, z.capacity)}%` }} />
                  </div>
                  <div className={styles.zoneFoot}>
                    <span>{ops ? `${count(Math.max(0, z.capacity - z.sold - z.held))} libres` : `${money(z.price)} c/u`}</span>
                    <span>{presale || ops ? `${count(z.capacity)} lugares` : money(z.gross)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          {r.event.hasSeatMap && r.event.venue ? (
            <Link href={`/venues/${r.event.venue.id}/map`} className={page.ghostButton}>
              <ShellIcon name="mapPin" size={16} />
              Ver mapa del evento
            </Link>
          ) : null}
        </section>

        <section className={page.panel} aria-labelledby="canales">
          <div className={page.panelHead}>
            <h2 id="canales">{free ? 'Boletos por canal' : 'Ventas por canal'}</h2>
            <p>Web y taquilla</p>
          </div>
          {noSales ? (
            <p className={styles.muted}>Aún no hay ventas. Aquí verás cada venta por canal y por día.</p>
          ) : r.byChannel.length === 0 ? null : (
            <ul className={styles.channelList}>
              {r.byChannel.map((c) => (
                <li key={c.channel}>
                  <span className={styles.channelDot} style={{ background: CHANNEL_TONE[c.channel] ?? ICON_COLORS.slate }} />
                  <div className={styles.channelBody}>
                    <div className={styles.zoneHead}>
                      <b>{channelLabel(c.channel)}</b>
                      <span>{free ? `${count(c.tickets)} boletos` : money(c.gross)}</span>
                    </div>
                    <div className={styles.bar}>
                      <span
                        style={{
                          width: `${Math.round((channelValue(c) / channelMax) * 100)}%`,
                          background: CHANNEL_TONE[c.channel] ?? ICON_COLORS.slate,
                        }}
                      />
                    </div>
                    <div className={styles.zoneFoot}>
                      <span>
                        {free
                          ? `${count(c.orders)} ${ops ? (c.orders === 1 ? 'compra' : 'compras') : c.orders === 1 ? 'registro' : 'registros'}`
                          : `${count(c.tickets)} ${c.tickets === 1 ? 'boleto' : 'boletos'} · ${count(c.orders)} ${c.orders === 1 ? 'compra' : 'compras'}`}
                      </span>
                      {internal ? <span>Margen {money(c.margin ?? 0)}</span> : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {days.length === 0 ? null : (
            <>
          <div className={page.panelHead}>
            <h2>{free ? 'Boletos por día' : 'Ventas por día'}</h2>
            <p>{days.length === 1 ? 'Un día con venta' : `Últimos ${days.length} días con venta`}</p>
          </div>
            <div className={styles.columns} role="img" aria-label="Ventas por día">
              {days.map((d, i) => (
                <div key={d.date} className={styles.column} data-max={channelValue(d) === dayMax ? 'true' : undefined} title={`${shortDay(d.date)}: ${free ? `${count(d.tickets)} boletos` : money(d.gross)}`}>
                  <span style={{ height: `${Math.max(4, Math.round((channelValue(d) / dayMax) * 100))}%` }} />
                  <small data-tick={majorDays.has(i) ? 'major' : undefined}>{new Date(`${d.date}T12:00:00`).getDate()}</small>
                </div>
              ))}
            </div>
            </>
          )}
        </section>
      </div>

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
