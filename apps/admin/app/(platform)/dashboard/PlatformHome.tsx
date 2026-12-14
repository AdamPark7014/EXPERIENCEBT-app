'use client';

import { initialsOf, readableOn } from '@/lib/brand-color';

import Link from 'next/link';
import { KpiCard, PageHeader } from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { iconColor } from '@/components/shell/icon-tones';
import { usePlatformOverview } from '@/lib/queries/analytics';
import { useEvents } from '@/lib/queries/events';
import { EventArtCard } from '@/components/gallery/EventArtCard';
import { eventArt, eventPhase } from '@/lib/event-art';
import { EventHero } from '@/components/event-workspace/EventHero';
import page from '@/components/gallery/page.module.scss';
import gallery from '@/components/gallery/gallery.module.scss';
import { usePlatformClients, type PlatformClientRow } from '@/lib/queries/platform-clients';
import { PlatformOpsDenied, usePlatformOpsAccess } from '../_lib/platform-ops-gate';
import { channelLabel, formatCount, formatMxn, formatRelative, orderStatusLabel } from './format';
import styles from './platform-home.module.scss';

/** Dirección donde se venden los boletos: dominio propio si lo tiene, si no el subdominio. */
function saleHost(row: PlatformClientRow): string {
  return row.organization.tenantTheme?.customDomain || row.hosts.storefront;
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
  const onSaleAll = (eventsQuery.data ?? []).filter((e) => eventPhase(e) === 'current');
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

  return (
    <div className={styles.page}>
      <PageHeader
        title="Inicio"
        description="Todos los eventos de ExperienceBT en un vistazo."
        actions={
          <Link href="/events/alta" className={page.chromeButton}>
            Nuevo evento
          </Link>
        }
      />

      {overview.error ? (
        <QueryError error={overview.error} onRetry={() => void overview.refetch()} />
      ) : (
        <div className={styles.kpis}>
          {quietDay ? (
            <>
              <KpiCard label="Próximo evento" icon={<ShellIcon name="calendar" size={15} />} iconColor={iconColor('calendar')} value={nextDays ? `${nextDays} ${nextDays === 1 ? 'día' : 'días'}` : '—'} hint={nextEvent?.title ?? 'Sin fechas por venir'} loading={eventsQuery.isPending} href={nextEvent ? `/events/${nextEvent.id}` : '/events'} />
              <KpiCard label="Eventos" icon={<ShellIcon name="events" size={15} />} iconColor={iconColor('events')} value={formatCount(data?.totalEvents)} hint={`${formatCount(onSaleCount)} a la venta`} loading={overview.isPending} href="/events" />
              <KpiCard label="Recintos" icon={<ShellIcon name="mapPin" size={15} />} iconColor={iconColor('mapPin')} value={formatCount(data?.totalVenues)} hint="Con su mapa" loading={overview.isPending} href="/events" />
            </>
          ) : (
            <>
          <KpiCard label="Ventas de hoy" icon={<ShellIcon name="payouts" size={15} />} iconColor={iconColor('payouts')} value={formatMxn(data?.revenueToday)} hint="En línea y taquilla" loading={overview.isPending} href="/accounting" />
          <KpiCard label="Órdenes de hoy" icon={<ShellIcon name="orders" size={15} />} iconColor={iconColor('orders')} value={formatCount(data?.ordersToday)} hint={`${formatCount(data?.activeHolds)} apartados en curso`} loading={overview.isPending} href="/accounting" />
          <KpiCard label="Eventos a la venta" icon={<ShellIcon name="events" size={15} />} iconColor={iconColor('events')} value={formatCount(onSaleCount)} hint={`De ${formatCount(data?.totalEvents)} en total`} loading={overview.isPending} href="/events" />
            </>
          )}
          <KpiCard label="Clientes" icon={<ShellIcon name="building" size={15} />} iconColor={iconColor('building')} value={formatCount(clients.length)} hint="Con su marca" loading={clientsQuery.isPending} href="/clients" />
        </div>
      )}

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
            <div className={gallery.grid}>
              {onSale.map((e, i) => (
                <EventArtCard key={e.id} event={e} showClient priority={i < 2} />
              ))}
            </div>
          )}
        </section>
      ) : null}

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="recent-heading">
          <header className={styles.cardHead}>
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
                const theme = row.organization.tenantTheme;
                return (
                  <li key={row.organization.id} className={styles.row}>
                    <span
                      className={styles.swatch}
                      style={{ background: theme?.primaryColor ?? '#0b0c0f' }}
                      aria-hidden="true"
                    >
                      {theme?.logoUrl ? (
                  <img src={theme.logoUrl} alt="" />
                ) : (
                  <span style={{ color: readableOn(theme?.primaryColor ?? '#0b0c0f') }}>
                    {initialsOf(row.organization.name)}
                  </span>
                )}
                    </span>
                    <span className={styles.rowText}>
                      <Link href={`/clients/${row.organization.id}`} className={styles.rowLink}>
                        {row.organization.name}
                      </Link>
                      <a href={`https://${saleHost(row)}`} target="_blank" rel="noreferrer">
                        {saleHost(row)}
                      </a>
                    </span>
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
