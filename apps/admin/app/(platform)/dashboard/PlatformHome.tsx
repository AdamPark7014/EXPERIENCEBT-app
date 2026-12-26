'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { usePlatformOverview } from '@/lib/queries/analytics';
import { useEvents } from '@/lib/queries/events';
import { ClientAvatar } from '@/components/gallery/ClientAvatar';
import { EventArtCard } from '@/components/gallery/EventArtCard';
import { eventArt, isOnSale } from '@/lib/event-art';
import { EventHero } from '@/components/event-workspace/EventHero';
import { ShellIcon } from '@/components/shell/icons';
import page from '@/components/gallery/page.module.scss';
import { usePlatformClients, type PlatformClientRow } from '@/lib/queries/platform-clients';
import { PlatformOpsDenied, usePlatformOpsAccess } from '../_lib/platform-ops-gate';
import { channelLabel, formatCount, formatMxn, formatRelative, orderStatusLabel } from './format';
import styles from './platform-home.module.scss';

/** Dirección donde se venden los boletos: dominio propio si lo tiene, si no el subdominio. */
function saleHost(row: PlatformClientRow): string {
  return row.organization.tenantTheme?.customDomain || row.hosts.storefront;
}

const DAY = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });

/** «SÁB 19.12.2026», como lo marca una consola. */
function todayLabel(now = new Date()): string {
  const parts = DAY.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('weekday').replace('.', '').toUpperCase()} ${get('day')}.${get('month')}.${get('year')}`;
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 6 || h >= 19) return 'Buenas noches.';
  if (h < 12) return 'Buenos días.';
  return 'Buenas tardes.';
}

/**
 * Inicio del equipo ExperienceBT (12-12-2026): lo que se vendió hoy en todos
 * los eventos, las últimas compras y los clientes con su marca. Sin jerga.
 */
export function PlatformHome() {
  const { allowed } = usePlatformOpsAccess();
  const overview = usePlatformOverview();
  const clientsQuery = usePlatformClients(allowed);
  const clients = clientsQuery.data ?? [];
  const data = overview.data;
  const recent = (data?.recentOrders ?? []).slice(0, 6);
  const eventsQuery = useEvents();
  // Una sola definición de «a la venta» en toda la portada (la misma de la sección y de la pastilla del evento).
  const onSaleAll = (eventsQuery.data ?? []).filter((e) => isOnSale(e));
  const onSaleCount = eventsQuery.data ? onSaleAll.length : data?.activeEvents;
  const onSale = onSaleAll
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 4);

  // Día sin ventas: en vez de ceros, lo que sí dice algo (cuándo abre lo próximo y cuánto hay en la plataforma).
  const quietDay = Boolean(data) && !data?.ordersToday && !data?.revenueToday;
  const nextEvent = (eventsQuery.data ?? [])
    .filter((e) => new Date(e.startsAt).getTime() > Date.now())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const nextDays = nextEvent
    ? Math.max(1, Math.ceil((new Date(nextEvent.startsAt).getTime() - Date.now()) / 86_400_000))
    : null;

  if (!allowed) return <PlatformOpsDenied />;

  const channels = data?.channelBreakdown ?? [];
  const channelTotal = channels.reduce((sum, c) => sum + (c.revenue || 0), 0);
  const heroStat = quietDay
    ? {
        label: 'Próximo evento',
        value: nextDays ? `${nextDays} ${nextDays === 1 ? 'día' : 'días'}` : '—',
        hint: nextEvent?.title ?? 'Sin fechas por venir',
        detail: nextEvent
          ? [
              new Date(nextEvent.startsAt).toLocaleDateString('es-MX', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'America/Mexico_City',
              }),
              nextEvent.venue?.name,
            ]
              .filter(Boolean)
              .join(' · ')
          : null,
        href: nextEvent ? `/events/${nextEvent.id}` : '/events',
        loading: eventsQuery.isPending,
      }
    : {
        label: 'Ventas de hoy',
        value: formatMxn(data?.revenueToday),
        hint: 'En línea y taquilla',
        detail: null,
        href: '/accounting',
        loading: overview.isPending,
      };
  const stats = [
    quietDay
      ? { label: 'Eventos', value: formatCount(data?.totalEvents), hint: `${formatCount(onSaleCount)} a la venta`, href: '/events', loading: overview.isPending }
      : { label: 'Compras de hoy', value: formatCount(data?.ordersToday), hint: `${formatCount(data?.activeHolds)} apartados en curso`, href: '/accounting', loading: overview.isPending },
    quietDay
      ? { label: 'Recintos', value: formatCount(data?.totalVenues), hint: 'Con su mapa', href: '/events', loading: overview.isPending }
      : { label: 'Eventos a la venta', value: formatCount(onSaleCount), hint: `De ${formatCount(data?.totalEvents)} en total`, href: '/events', loading: overview.isPending },
    { label: 'Clientes', value: formatCount(clients.length), hint: 'Con su marca', href: '/clients', loading: clientsQuery.isPending },
  ];

  return (
    <div className={styles.page}>
      {/* «Cromo y escenario» (Adam, 19-12-2026): saludo grande, la cifra del día en cromo y la venta en vivo. */}
      <header className={styles.hello}>
        <div className={styles.helloText}>
          <span className={styles.eyebrow}>
            <span className={styles.liveDot} aria-hidden="true" />
            {todayLabel()}
          </span>
          <h1 className={styles.title}>{greeting()}</h1>
          <p className={styles.lead}>Todos los eventos de ExperienceBT, en vivo.</p>
        </div>
        <Link href="/events/alta" className={page.chromeButton}>
          Nuevo evento
        </Link>
      </header>

      {overview.error ? (
        <QueryError error={overview.error} onRetry={() => void overview.refetch()} />
      ) : (
        <div className={styles.stats}>
          <Link href={heroStat.href} className={styles.heroStat} aria-busy={heroStat.loading || undefined}>
            <span className={styles.statLabel}>{heroStat.label}</span>
            <span className={styles.heroValue}>{heroStat.loading ? '—' : heroStat.value}</span>
            <span className={styles.statHint}>{heroStat.hint}</span>
            {heroStat.detail ? <span className={styles.statHint}>{heroStat.detail}</span> : null}
            {!quietDay && channelTotal > 0 ? (
              <span className={styles.split} aria-label="Ventas de hoy por canal">
                <span className={styles.splitBars} aria-hidden="true">
                  {channels.map((c) => (
                    <span
                      key={c.channel}
                      className={styles.splitBar}
                      data-channel={c.channel}
                      style={{ flexGrow: Math.max(c.revenue, 1) }}
                    />
                  ))}
                </span>
                {channels.map((c) => (
                  <span key={c.channel} className={styles.splitText}>
                    {channelLabel(c.channel)} · {formatMxn(c.revenue)}
                  </span>
                ))}
              </span>
            ) : null}
          </Link>
          {stats.map((st) => (
            <Link key={st.label} href={st.href} className={styles.stat} aria-busy={st.loading || undefined}>
              <span className={styles.statLabel}>{st.label}</span>
              <span className={styles.statValue}>{st.loading ? '—' : st.value}</span>
              <span className={styles.statHint}>{st.hint}</span>
            </Link>
          ))}
        </div>
      )}

      <div className={styles.stage}>
      {eventsQuery.isPending ? (
        // Mientras llegan los eventos, el lugar de la cartelera ya está tomado (la página no salta al cargar).
        <section className={styles.onSale} aria-busy="true" aria-label="Cargando eventos a la venta">
          <header className={styles.cardHead}>
            <h2>A la venta ahora</h2>
          </header>
          <div className={styles.heroPlaceholder} />
        </section>
      ) : onSale.length > 0 ? (
        <section className={styles.onSale} aria-labelledby="on-sale-heading">
          <header className={styles.cardHead}>
            <h2 id="on-sale-heading">A la venta ahora</h2>
            <Link href="/events" className={styles.more}>
              Ver todos
            </Link>
          </header>
          {onSale.length === 1 ? (
            // Un solo evento a la venta: portada a lo ancho, no una tarjeta sola con medio renglón vacío.
            <EventHero
              headingLevel="h2"
              title={onSale[0].title}
              status={onSale[0].status}
              startsAt={onSale[0].startsAt}
              endsAt={onSale[0].endsAt ?? null}
              venue={
                onSale[0].venue ? [onSale[0].venue.name, onSale[0].venue.city].filter(Boolean).join(', ') : null
              }
              art={eventArt(onSale[0], 'banner') ?? onSale[0].organization?.logoUrl ?? null}
              back={
                onSale[0].organization
                  ? {
                      href: `/clients/${onSale[0].organization.id}`,
                      label: onSale[0].organization.name,
                      logo: onSale[0].organization.logoUrl ?? null,
                      name: onSale[0].organization.name,
                    }
                  : null
              }
              action={
                <Link href={`/events/${onSale[0].id}`} className={page.chromeButton}>
                  Abrir evento
                </Link>
              }
            />
          ) : (
            <div className={styles.posters}>
              {onSale.map((e, i) => (
                <EventArtCard key={e.id} event={e} showClient priority={i < 2} />
              ))}
            </div>
          )}
        </section>
      ) : (
        // Sin eventos a la venta: el lugar se queda (la columna de compras no brinca a la izquierda).
        <section className={styles.onSale} aria-labelledby="on-sale-heading">
          <header className={styles.cardHead}>
            <h2 id="on-sale-heading">A la venta ahora</h2>
          </header>
          <div className={styles.onSaleEmpty}>
            <p>Ningún evento está a la venta en este momento.</p>
            <Link href="/events" className={styles.more}>
              Ver eventos
            </Link>
          </div>
        </section>
      )}

        <section className={`${styles.card} ${styles.recent}`} aria-labelledby="recent-heading">
          <header className={styles.cardHead}>
            {/* «En vivo» ya está en la barra de arriba. */}
            <h2 id="recent-heading">Últimas compras</h2>
            <Link href="/accounting" className={styles.more}>
              Ver todas
            </Link>
          </header>
          {overview.isPending ? (
            <QueryLoading label="Cargando compras…" />
          ) : recent.length === 0 ? (
            <p className={styles.empty}>Todavía no hay compras hoy.</p>
          ) : (
            <ul className={styles.list}>
              {recent.map((order) => (
                <li key={order.publicId} className={styles.row}>
                  <span className={styles.rowText}>
                    <strong title={order.eventTitle}>{order.eventTitle}</strong>
                    <span
                      title={`${channelLabel(order.channel)} · ${orderStatusLabel(order.status)} · ${formatRelative(order.createdAt)}`}
                    >
                      {channelLabel(order.channel)} · {orderStatusLabel(order.status)} · {formatRelative(order.createdAt)}
                    </span>
                  </span>
                  <span className={styles.amount}>
                    {Number(order.totalAmount) > 0 ? formatMxn(Number(order.totalAmount)) : 'Gratis'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

      </div>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="clients-heading">
          <header className={styles.cardHead}>
            <h2 id="clients-heading">Clientes</h2>
            <Link href="/clients" className={styles.more}>
              Ver todos
            </Link>
          </header>
          {clientsQuery.isPending && clients.length === 0 ? (
            <QueryLoading label="Cargando clientes…" />
          ) : clientsQuery.error ? (
            <QueryError error={clientsQuery.error} onRetry={() => void clientsQuery.refetch()} />
          ) : clients.length === 0 ? (
            <p className={styles.empty}>
              Aún no hay clientes. <Link href="/clients/nuevo">Da de alta el primero</Link>.
            </p>
          ) : (
            <ul className={styles.list}>
              {clients.slice(0, 6).map((row) => {
                return (
                  <li key={row.organization.id} className={styles.clientRow}>
                    <ClientAvatar row={row} size={40} />
                    <span className={styles.clientText}>
                      <Link href={`/clients/${row.organization.id}`}>{row.organization.name}</Link>
                      {/* Si no cabe, baja de renglón en un punto y no a media palabra. */}
                      <span>
                        {saleHost(row).split('.').map((part, i) => (
                          <Fragment key={i}>
                            {i > 0 ? (
                              <>
                                <wbr />.
                              </>
                            ) : null}
                            {part}
                          </Fragment>
                        ))}
                      </span>
                    </span>
                    <a
                      href={`https://${saleHost(row)}`}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.clientStore}
                      aria-label={`Abrir la página de boletos de ${row.organization.name}`}
                      title="Abrir su página de boletos"
                    >
                      <ShellIcon name="external" size={18} />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
