'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { SegmentedControl } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { EventTable, Thumb, type EventMoney } from '@/components/gallery/EventTable';
import page from '@/components/gallery/page.module.scss';
import { calendarDaysTo, channelLabel, count, eventArt, eventPhase, money } from '@/lib/event-art';
import type { EventRow } from '@/lib/platform-api';
import { usePlatformOverview } from '@/lib/queries/analytics';
import { usePlatformLedger, type LedgerClient } from '@/lib/queries/event-report';
import { formatDateTime } from '../orders/_lib/format';
import { useMailLeft, useMoneyWaiting, usePaymentNotices, type MoneyWaiting } from '@/lib/queries/event-refunds';
import { useEvents } from '@/lib/queries/events';
import { useSalesReport } from '@/lib/queries/reports';
import { PlatformOpsDenied, usePlatformOpsAccess } from '../_lib/platform-ops-gate';
import { formatRelative } from './format';
import { SalesTrend, type SalesDay } from './SalesTrend';
import styles from './platform-home.module.scss';

const DAY_MS = 86_400_000;
const RANGES = [
  { value: '7', label: '7 días' },
  { value: '30', label: '30 días' },
  { value: '90', label: '90 días' },
] as const;
type RangeKey = (typeof RANGES)[number]['value'];
/** Eventos a la vista en Inicio; los demás, en Eventos. */
const EVENTS_SHOWN = 6;
const TASKS_SHOWN = 5;
/** El plan de correo se comparte con otros sistemas: se avisa con tiempo de ampliarlo. */
const MAIL_LOW = 2_000;
const MAIL_CRITICAL = 500;
const NOTICES_GRACE_MS = 10 * 60_000;

/** Día de México (AAAA-MM-DD), como agrupa la API. */
function dayKey(ms: number): string {
  return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
}

type Task = { id: string; tone: 'danger' | 'warning' | 'info'; title: string; detail: string; href: string; event?: EventRow };

/** Lo que pide una decisión hoy, de lo más urgente a lo menos. Todo sale de datos que ya se cargaron. */
function pendingTasks(
  events: readonly EventRow[],
  clients: readonly LedgerClient[],
  waiting: MoneyWaiting | undefined,
  mailLeft: number | null | undefined,
  noticesFailingSince: string | null | undefined,
  now: number,
): Task[] {
  const tasks: Array<Task & { rank: number }> = [];
  // Primero, el dinero de alguien que ya pagó.
  for (const o of waiting?.unfulfilled ?? []) {
    tasks.push({
      id: `${o.orderId}-unfulfilled`,
      rank: -2,
      tone: 'danger',
      title: o.eventTitle,
      detail: `Se cobraron ${money(o.amount)} sin entregar boletos`,
      href: `/orders/${o.orderId}`,
    });
  }
  for (const e of waiting?.cancelled ?? []) {
    tasks.push({
      id: `${e.eventId}-refunds`,
      event: events.find((row) => row.id === e.eventId),
      rank: -1,
      tone: 'danger',
      title: e.eventTitle,
      detail: `Evento cancelado: ${e.orders === 1 ? 'falta devolver 1 compra' : `faltan devolver ${count(e.orders)} compras`}`,
      href: `/events/${e.eventId}/sales`,
    });
  }
  if (waiting?.atBank.orders) {
    tasks.push({
      id: 'refunds-at-bank',
      rank: -1,
      tone: 'warning',
      title: 'Reembolsos',
      detail: `${waiting.atBank.orders === 1 ? 'Falta 1 reembolso' : `Faltan ${count(waiting.atBank.orders)} reembolsos`} por hacer en el banco: ${money(waiting.atBank.amount)}`,
      href: '/orders?refund=pending',
    });
  }
  // Al reiniciar suele tardar un par de minutos en confirmar: solo se avisa si ya lleva rato.
  if (noticesFailingSince && now - Date.parse(noticesFailingSince) > NOTICES_GRACE_MS) {
    tasks.push({
      id: 'payment-notices',
      rank: 0,
      tone: 'warning',
      title: 'Pagos con CentumPay',
      detail: `Los boletos tardan unos segundos más: CentumPay no manda avisos desde el ${formatDateTime(noticesFailingSince).split(',')[0]}`,
      href: '/orders',
    });
  }
  if (mailLeft != null && mailLeft < MAIL_LOW) {
    tasks.push({
      id: 'mail-left',
      rank: mailLeft < MAIL_CRITICAL ? -2 : 0,
      tone: mailLeft < MAIL_CRITICAL ? 'danger' : 'warning',
      title: 'Correos de compra',
      detail:
        mailLeft <= 0
          ? 'Se acabaron los correos del mes: las compras no reciben su correo'
          : `${mailLeft === 1 ? 'Queda 1 correo' : `Quedan ${count(mailLeft)} correos`} por enviar este mes (Brevo)`,
      href: 'https://app.brevo.com',
    });
  }
  for (const e of events) {
    const phase = eventPhase(e, now);
    if (phase !== 'current' && phase !== 'draft') continue;
    const days = calendarDaysTo(new Date(e.startsAt).getTime(), now);
    const pct = e.sold != null && e.totalCapacity > 0 ? (e.sold / e.totalCapacity) * 100 : null;
    const opens = e.sale?.reason === 'NOT_YET_ON_SALE' && e.sale.nextChangeAt ? new Date(e.sale.nextChangeAt).getTime() : null;
    if (phase === 'current' && days >= 0 && days <= 14 && opens && opens > new Date(e.startsAt).getTime()) {
      tasks.push({
        id: `${e.id}-late`,
        event: e,
        rank: 0,
        tone: 'danger',
        title: e.title,
        detail: 'La venta abre después de que empieza el evento',
        href: `/events/${e.id}/hub`,
      });
    } else if (phase === 'current' && e.sale?.canPurchase && pct != null && pct >= 90) {
      tasks.push({
        id: `${e.id}-full`,
        event: e,
        rank: 1,
        tone: 'warning',
        title: e.title,
        detail: pct >= 100 ? 'Agotado' : `Casi lleno: quedan ${count(e.totalCapacity - (e.sold ?? 0))} boletos`,
        href: `/events/${e.id}/hub`,
      });
    } else if (phase === 'current' && e.sale?.canPurchase && pct != null && days >= 0 && days <= 21 && pct < 40) {
      tasks.push({
        id: `${e.id}-slow`,
        event: e,
        rank: 2,
        tone: 'warning',
        title: e.title,
        detail: `Va al ${Math.round(pct)}% y ${days === 0 ? 'es hoy' : days === 1 ? 'falta 1 día' : `faltan ${days} días`}`,
        href: `/events/${e.id}`,
      });
    } else if (phase === 'draft') {
      tasks.push({
        id: `${e.id}-draft`,
        event: e,
        rank: 4,
        tone: 'info',
        title: e.title,
        detail: 'En borrador, sin publicar',
        href: `/events/${e.id}/hub`,
      });
    } else if (phase === 'current' && !eventArt(e)) {
      tasks.push({
        id: `${e.id}-art`,
        event: e,
        rank: 5,
        tone: 'info',
        title: e.title,
        detail: 'No tiene cartel',
        href: `/events/${e.id}/public-page`,
      });
    }
  }
  for (const c of clients) {
    // Solo se liquida lo que ya pasó: un saldo de eventos por venir no es pendiente.
    if (c.balance > 0 && c.events.some((e) => new Date(e.startsAt).getTime() < now)) {
      tasks.push({
        id: `${c.organizationId}-owed`,
        rank: 3,
        tone: 'warning',
        title: c.name,
        detail: `Por liquidar ${money(c.balance)}`,
        href: `/accounting/${c.organizationId}`,
      });
    }
  }
  return tasks.sort((a, b) => a.rank - b.rank);
}

function Delta({ now, before, days }: { now: number; before: number; days: number }) {
  if (before <= 0) return <small>Sin ventas en los {days} días anteriores</small>;
  const change = Math.round(((now - before) / before) * 100);
  // Con una base mínima el porcentaje no dice nada («12,580%»): mejor la cifra anterior.
  if (change > 300) return <small>Antes, {money(before)} en {days} días</small>;
  return (
    <small>
      <span className={styles.delta} data-dir={change > 0 ? 'up' : change < 0 ? 'down' : 'flat'}>
        {change > 0 ? '↑' : change < 0 ? '↓' : ''} {Math.abs(change)}%
      </span>{' '}
      contra los {days} anteriores
    </small>
  );
}

/**
 * Inicio de ExperienceBT (26-12-2026, Adam: «todo está aún muy feo y poco eficiente… llévalo a su peak»). Antes era un
 * saludo, cuatro tarjetas casi vacías y carteles grandes sin datos: había que abrir cada evento para saber cómo iba.
 * Ahora, sin hacer clic: lo cobrado y su tendencia, qué hay que resolver, cómo va cada evento y las últimas compras.
 */
export function PlatformHome() {
  const { allowed } = usePlatformOpsAccess();
  const [range, setRange] = useState<RangeKey>('30');
  const days = Number(range);
  const overview = usePlatformOverview();
  const eventsQuery = useEvents();
  const ledger = usePlatformLedger({ days }, allowed);
  const lifetime = usePlatformLedger({ days: 0 }, allowed);
  const waiting = useMoneyWaiting(allowed);
  const mail = useMailLeft(allowed);
  const notices = usePaymentNotices(allowed);
  // El doble del periodo en una sola consulta: la mitad vieja es la comparación.
  const report = useSalesReport(`home-${days}`, {
    from: new Date(Date.now() - (days * 2 - 1) * DAY_MS).toISOString(),
    to: new Date().toISOString(),
  });

  const series = useMemo(() => {
    const byDate = new Map((report.data?.byDay ?? []).map((d) => [d.date, d]));
    const now = Date.now();
    const at = (back: number): SalesDay => {
      const date = dayKey(now - back * DAY_MS);
      const row = byDate.get(date);
      return { date, total: row?.total ?? row?.gross ?? 0, orders: row?.orders ?? 0 };
    };
    const current = Array.from({ length: days }, (_, i) => at(days - 1 - i));
    const sum = (list: readonly SalesDay[]) => list.reduce((a, d) => a + d.total, 0);
    const previous = Array.from({ length: days }, (_, i) => at(days * 2 - 1 - i));
    return { current, before: previous, total: sum(current), previous: sum(previous) };
  }, [report.data, days]);

  const events = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data]);
  const upcoming = useMemo(
    () => events.filter((e) => eventPhase(e) === 'current').sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [events],
  );
  const moneyByEvent = useMemo(() => {
    if (!lifetime.data) return undefined;
    const map = new Map<string, EventMoney>();
    for (const c of lifetime.data.clients) for (const e of c.events) map.set(e.eventId, { total: e.total, orders: e.orders });
    return map;
  }, [lifetime.data]);
  const tasks = useMemo(
    () => pendingTasks(events, lifetime.data?.clients ?? [], waiting.data, mail.data?.left, notices.data?.failingSince, Date.now()),
    [events, lifetime.data, waiting.data, mail.data, notices.data],
  );

  if (!allowed) return <PlatformOpsDenied />;

  const today = overview.data;
  const totals = ledger.data?.totals;
  const recent = (today?.recentOrders ?? []).slice(0, 7);
  const error = overview.error ?? report.error ?? ledger.error;
  const boxOffice = (today?.channelBreakdown ?? []).find((c) => c.channel === 'TAQUILLA');
  const split = boxOffice?.orders ? `, ${count(boxOffice.orders)} en taquilla` : '';

  return (
    <div className={styles.page}>
      <header className={styles.hello}>
        <div>
          <h1>Inicio</h1>
        </div>
        <div className={styles.helloActions}>
          <SegmentedControl label="Periodo" options={RANGES} value={range} onValueChange={setRange} />
          <Link href="/events/alta" className={page.chromeButton}>
            Nuevo evento
          </Link>
        </div>
      </header>

      {error ? (
        <QueryError
          error={error}
          onRetry={() => {
            void overview.refetch();
            void report.refetch();
            void ledger.refetch();
          }}
        />
      ) : null}

      <section aria-label="Dinero">
          <dl className={styles.figures}>
            <div>
              <dt>Cobrado en {days} días</dt>
              <dd aria-busy={report.isPending || undefined}>{report.data ? money(series.total) : '—'}</dd>
              <dd className={styles.note}>
                {report.data ? <Delta now={series.total} before={series.previous} days={days} /> : ' '}
              </dd>
            </div>
            <div>
              <dt>Hoy</dt>
              <dd aria-busy={overview.isPending || undefined}>{today ? money(today.revenueToday) : '—'}</dd>
              <dd className={styles.note}>
                {today
                  ? today.ordersToday > 0
                    ? `${count(today.ordersToday)} ${today.ordersToday === 1 ? 'compra' : 'compras'}${split}`
                    : 'Todavía sin compras'
                  : ' '}
              </dd>
            </div>
            <div>
              <dt>Nuestro margen</dt>
              <dd aria-busy={ledger.isPending || undefined}>{totals ? money(totals.margin) : '—'}</dd>
              <dd className={styles.note}>
                {totals
                  ? totals.collected > 0
                    ? `${((totals.margin / totals.collected) * 100).toFixed(1)}% de lo cobrado`
                    : 'Cargo por servicio y comisión'
                  : ' '}
              </dd>
            </div>
            <div>
              <dt>Por liquidar</dt>
              <dd aria-busy={ledger.isPending || undefined}>
                <Link href="/accounting">{totals ? money(totals.owedToClients) : '—'}</Link>
              </dd>
              <dd className={styles.note}>De todas las ventas a la fecha</dd>
            </div>
          </dl>
      </section>

      <div className={styles.columns}>
        <div className={styles.trend}>
          <div className={styles.chartBox}>
            <SalesTrend title="Cobrado por día" days={series.current} before={series.before} />
          </div>
        </div>

        <section className={`${styles.card} ${styles.tasks}`} aria-labelledby="tasks-heading">
          <header className={styles.cardHead}>
            <h2 id="tasks-heading">Por resolver</h2>
            {tasks.length > 0 ? <span className={styles.count}>{tasks.length}</span> : null}
          </header>
          {eventsQuery.isPending ? (
            <p className={styles.empty}>Revisando eventos</p>
          ) : tasks.length === 0 ? (
            <p className={styles.empty}>Nada pendiente. Todos los eventos van en orden.</p>
          ) : (
            <ul className={styles.list}>
              {tasks.slice(0, TASKS_SHOWN).map((t) => (
                <li key={t.id}>
                  <Link
                    href={t.href}
                    className={styles.task}
                    {...(t.href.startsWith('https:') ? { target: '_blank', rel: 'noreferrer' } : {})}
                  >
                    <span className={styles.taskMain}>
                      <Thumb event={t.event ?? { title: t.title, image: null, bannerImage: null }} size="sm" />
                      <span>
                        <b>{t.detail}</b>
                        <small data-tone={t.tone}>{t.title}</small>
                      </span>
                    </span>
                    <ShellIcon name="chevronRight" size={16} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {tasks.length > TASKS_SHOWN ? (
            <Link href="/events" className={styles.moreFoot}>
              Ver {tasks.length - TASKS_SHOWN} más en Eventos
            </Link>
          ) : null}
        </section>

        <section className={`${styles.card} ${styles.events}`} aria-labelledby="events-heading">
          <header className={styles.cardHead}>
            <h2 id="events-heading">Próximos eventos</h2>
            <Link href="/events" className={styles.more}>
              Ver los {count(events.length)}
            </Link>
          </header>
          {eventsQuery.error && !eventsQuery.data ? (
            <QueryError error={eventsQuery.error} onRetry={() => void eventsQuery.refetch()} />
          ) : eventsQuery.isPending ? (
            <div className={styles.tableHold} aria-busy="true" />
          ) : upcoming.length === 0 ? (
            <p className={styles.empty}>
              No hay eventos por venir. <Link href="/events/alta">Da de alta el siguiente</Link>.
            </p>
          ) : (
            <EventTable
              events={upcoming.slice(0, EVENTS_SHOWN)}
              moneyByEvent={moneyByEvent}
              showClient
              label="Próximos eventos con su venta"
            />
          )}
        </section>

        <section className={`${styles.card} ${styles.recent}`} aria-labelledby="recent-heading">
          <header className={styles.cardHead}>
            <h2 id="recent-heading">Últimas compras</h2>
            <Link href="/orders" className={styles.more}>
              Ver todas
            </Link>
          </header>
          {overview.isPending ? (
            <div className={styles.tableHold} aria-busy="true" />
          ) : recent.length === 0 ? (
            <p className={styles.empty}>Todavía no hay compras.</p>
          ) : (
            <ul className={styles.list}>
              {recent.map((order) => (
                <li key={order.publicId}>
                  <Link href={`/orders?q=${order.publicId.slice(0, 8)}`} className={styles.sale}>
                    <span>
                      <b>{order.eventTitle}</b>
                      <small>
                        {channelLabel(order.channel)} · {formatRelative(order.createdAt)}
                      </small>
                    </span>
                    <span className={styles.amount}>
                      {Number(order.totalAmount) > 0 ? money(Number(order.totalAmount)) : 'Gratis'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
