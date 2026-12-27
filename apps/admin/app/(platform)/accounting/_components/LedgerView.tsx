'use client';

import Link from 'next/link';
import { ClientMark } from '@/components/gallery/ClientMark';
import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { EmptyState, KpiCard, PageHeader, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { ICON_COLORS } from '@/components/shell/icon-tones';
import { initialsOf } from '@/lib/brand-color';
import { channelLabel, count, money, moneyShort } from '@/lib/event-art';
import { usePlatformLedger, type LedgerClient, type LedgerEvent } from '@/lib/queries/event-report';
import { useSession } from '@/lib/use-session';
import page from '@/components/gallery/page.module.scss';
import { paymentLabel } from '@/lib/payment-labels';
import styles from '../accounting.module.scss';
import { readableLabel } from '@/lib/readable-label';

const RANGES = [
  { days: 7, label: '7 días' },
  { days: 30, label: '30 días' },
  { days: 90, label: '90 días' },
  { days: 0, label: 'Todo' },
] as const;
const DEFAULT_DAYS = 30;
/** Eventos a la vista por cliente en la lista general; los demás, dentro de su cuenta. */
const EVENTS_SHOWN = 4;
/** Cobros a la vista antes de «Ver más»: la lista larga no debe tapar las cuentas en el teléfono. */
const MOVES_SHOWN = 10;

function Logo({ src, name }: { src: string | null; name: string }) {
  return (
    <span className={styles.logo} aria-hidden="true">
      <ClientMark src={src} name={name} />
    </span>
  );
}

function Thumb({ src, name }: { src: string | null; name: string }) {
  return (
    <span className={styles.eventThumb} aria-hidden="true">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

function when(iso: string): string {
  const d = new Date(iso);
  // En un solo bloque: ni «p. m.» ni la hora se quedan solas en otro renglón.
  return d
    .toLocaleString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    .replace(/\s+/g, '\u00a0');
}

/** Un renglón de evento: su día y cuánto vendió. */
function eventNote(e: LedgerEvent): string {
  const date = new Date(e.startsAt);
  const day = date.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    // El año solo cuando no es este: el renglón cabe completo en el teléfono.
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    timeZone: e.timezone || 'America/Mexico_City',
  });
  if (e.orders === 0 && e.refundCount === 0) return `${day} · Sin ventas`;
  return `${day} · ${count(e.orders)}\u00a0${e.orders === 1 ? 'compra' : 'compras'}`;
}

function buyer(name: string): string {
  return name ? readableLabel(name, false) : 'Sin nombre';
}

type Href = (orgId?: string, eventId?: string) => string;

/** Cada cliente con sus eventos debajo. En la cuenta de un cliente (`solo`) quedan solo los eventos. */
function Breakdown({ clients, href, solo }: { clients: LedgerClient[]; href: Href; solo: boolean }) {
  const shown = (c: LedgerClient) => (solo ? c.events : c.events.slice(0, EVENTS_SHOWN));
  const rest = (c: LedgerClient) => c.events.length - shown(c).length;
  const restLabel = (c: LedgerClient) => `Ver los ${count(c.events.length)} eventos de ${c.name}`;
  return (
    <>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{solo ? 'Evento' : 'Cliente y sus eventos'}</th>
              <th scope="col">Cobrado</th>
              <th scope="col">Nuestro margen</th>
              <th scope="col">Para el cliente</th>
              {solo ? <th scope="col">Reembolsos</th> : <th scope="col">Por liquidar</th>}
            </tr>
          </thead>
          {clients.map((c) => (
            <tbody key={c.organizationId} className={solo ? undefined : styles.group}>
              {solo ? null : (
                <tr className={styles.clientLine}>
                  <th scope="rowgroup">
                    <Link href={href(c.organizationId)} className={styles.clientCell}>
                      <Logo src={c.logoUrl} name={c.name} />
                      {c.name}
                    </Link>
                  </th>
                  <td>{money(c.total)}</td>
                  <td>{money(c.margin)}</td>
                  <td>{money(c.net)}</td>
                  <td>
                    <span className={c.balance > 0 ? styles.owed : styles.settled}>{money(c.balance)}</span>
                  </td>
                </tr>
              )}
              {shown(c).map((e) => (
                <tr key={e.eventId} className={solo ? undefined : styles.eventLine}>
                  <th scope="row">
                    <Link href={href(c.organizationId, e.eventId)} className={styles.eventCell}>
                      <Thumb src={e.image} name={e.title} />
                      <span>
                        <b>{e.title}</b>
                        <small>{eventNote(e)}</small>
                      </span>
                    </Link>
                  </th>
                  <td>{money(e.total)}</td>
                  <td>{money(e.margin)}</td>
                  <td>{money(e.net)}</td>
                  {/* El pago se registra por cliente: un evento no tiene saldo propio. */}
                  <td>{solo ? money(e.refunds) : null}</td>
                </tr>
              ))}
              {rest(c) > 0 ? (
                <tr className={styles.eventLine}>
                  <th scope="row" colSpan={5}>
                    <Link href={href(c.organizationId)} className={styles.more}>
                      {restLabel(c)}
                    </Link>
                  </th>
                </tr>
              ) : null}
            </tbody>
          ))}
        </table>
      </div>

      <ul className={styles.clientList} aria-label={solo ? 'Cuentas por evento' : 'Cuentas por cliente y evento'}>
        {clients.map((c) => (
          <li key={c.organizationId}>
            {solo ? null : (
              <Link href={href(c.organizationId)} className={styles.clientRow}>
                <Logo src={c.logoUrl} name={c.name} />
                <b className={styles.rowName}>{c.name}</b>
                <b className={styles.rowTotal}>{money(c.total)}</b>
                <small className={styles.rowNote}>
                  <span>{c.balance > 0 ? `Por liquidar ${money(c.balance)}` : 'Sin saldo pendiente'}</span>
                  {c.margin > 0 ? <span>Margen{'\u00a0'}{money(c.margin)}</span> : null}
                </small>
              </Link>
            )}
            <ul className={solo ? styles.eventListSolo : styles.eventList}>
              {shown(c).map((e) => (
                <li key={e.eventId}>
                  <Link href={href(c.organizationId, e.eventId)} className={styles.eventRow}>
                    <Thumb src={e.image} name={e.title} />
                    <b className={styles.rowName}>{e.title}</b>
                    <b className={styles.rowTotal}>{money(e.total)}</b>
                    <small className={styles.rowNote}>
                      <span>{eventNote(e)}</span>
                      {e.margin > 0 ? <span>Margen{'\u00a0'}{money(e.margin)}</span> : null}
                    </small>
                  </Link>
                </li>
              ))}
              {rest(c) > 0 ? (
                <li>
                  <Link href={href(c.organizationId)} className={styles.more}>
                    {restLabel(c)}
                  </Link>
                </li>
              ) : null}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Contabilidad: cuánto se cobró, cuánto es nuestro y cuánto se le debe a cada
 * cliente. La misma vista en tres niveles (Adam, 25-12-2026): todos los clientes
 * con sus eventos, un cliente, o uno de sus eventos. El periodo vive en la URL
 * (`?dias=`) y se conserva al bajar o subir de nivel.
 */
export function LedgerView({ organizationId, eventId }: { organizationId?: string; eventId?: string }) {
  const { role } = useSession();
  const allowed = (role ?? '').toUpperCase() === 'SUPER_ADMIN';
  const router = useRouter();
  const [allMoves, setAllMoves] = useState(false);
  const pathname = usePathname();
  const raw = useSearchParams().get('dias');
  const days = RANGES.find((r) => (r.days === 0 ? 'todo' : String(r.days)) === raw)?.days ?? DEFAULT_DAYS;
  const suffix = (d: number) => (d === DEFAULT_DAYS ? '' : `?dias=${d === 0 ? 'todo' : d}`);
  const href: Href = (org, event) =>
    `/accounting${org ? `/${org}` : ''}${org && event ? `/${event}` : ''}${suffix(days)}`;
  const query = usePlatformLedger({ days, organizationId, eventId }, allowed);
  const data = query.data;

  if (!allowed) {
    return (
      <div className={page.page}>
        <EmptyState title="Solo el equipo de ExperienceBT" description="La contabilidad es interna." illustration="error" />
      </div>
    );
  }

  const t = data?.totals;
  const client = organizationId ? data?.clients[0] : undefined;
  const event = eventId ? data?.scope.event : undefined;
  const level = eventId ? 'event' : organizationId ? 'client' : 'all';
  const split = t && t.collected > 0
    ? [
        { key: 'net', label: level === 'all' ? 'Para los clientes' : 'Para el cliente', value: t.net, color: '#a9b0ba' },
        { key: 'commission', label: 'Comisión', value: t.commission, color: ICON_COLORS.violet },
        { key: 'fees', label: 'Cargo por servicio', value: t.serviceFees, color: ICON_COLORS.blue },
      ]
    : [];

  return (
    <div className={page.page}>
      <PageHeader bordered={false}
        eyebrow={
          level === 'all' ? undefined : (
            <Link href={level === 'event' ? href(organizationId) : href()} className={styles.back}>
              <span aria-hidden="true">←</span>
              {level === 'event' ? (client?.name ?? 'Cliente') : 'Todos los clientes'}
            </Link>
          )
        }
        title={level === 'event' ? (event?.title ?? 'Evento') : level === 'client' ? (client?.name ?? 'Cliente') : 'Contabilidad'}
        description={
          level === 'event'
            ? 'Lo que se cobró en este evento y cómo se reparte.'
            : level === 'client'
              ? 'Las cuentas de este cliente, evento por evento.'
              : 'Lo que se cobró, lo que es nuestro y lo que se debe a cada cliente.'
        }
        actions={
          <div className={styles.range} role="tablist" aria-label="Periodo">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                role="tab"
                aria-selected={days === r.days}
                className={styles.rangeTab}
                onClick={() => router.replace(`${pathname}${suffix(r.days)}`, { scroll: false })}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      />

      {query.error ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : !data || !t ? (
        <div className={styles.kpis} aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} shape="rect" height={112} delay={i * 30} />
          ))}
        </div>
      ) : (
        <>
          {t.collected === 0 && t.refunds === 0 && (level === 'event' || t.owedToClients === 0) ? (
            <section className={page.panel} aria-label="Sin cobros">
              <div className={styles.quiet}>
                <span className={styles.quietIcon} aria-hidden="true">
                  <ShellIcon name="payments" size={20} />
                </span>
                <div>
                  <strong>Sin cobros en este periodo</strong>
                  <p>
                    {level === 'event'
                      ? 'Elige «Todo» para ver sus ventas desde el principio.'
                      : 'Cuando haya ventas, aquí verás lo cobrado, nuestro margen y lo que se debe.'}
                  </p>
                </div>
              </div>
            </section>
          ) : (
          <div className={styles.kpis} data-kpi-strip>
            <KpiCard
              label="Cobrado"
              href="#movimientos"
              value={moneyShort(t.collected)}
              hint={`${count(t.orders)} ${t.orders === 1 ? 'compra' : 'compras'}`}
              icon={<ShellIcon name="payments" size={16} />}
              iconColor={ICON_COLORS.green}
            />
            <KpiCard
              label="Margen"
              href="#reparto"
              value={moneyShort(t.margin)}
              hint="Cargo por servicio + comisión"
              icon={<ShellIcon name="analytics" size={16} />}
              iconColor={ICON_COLORS.blue}
            />
            {level === 'event' ? (
              <KpiCard
                label="Para el cliente"
                href="#reparto"
                value={moneyShort(t.net)}
                hint="Boletos menos comisión"
                icon={<ShellIcon name="payouts" size={16} />}
                iconColor={ICON_COLORS.orange}
              />
            ) : (
              <KpiCard
                label="Por liquidar"
                href="#por-cliente"
                value={moneyShort(t.owedToClients)}
                hint={
                  client
                    ? `Pagado ${money(client.paid)}${client.inFlight > 0 ? ` · ${money(client.inFlight)} en proceso` : ''}`
                    : 'De todas sus ventas, menos lo ya pagado'
                }
                icon={<ShellIcon name="payouts" size={16} />}
                iconColor={ICON_COLORS.orange}
              />
            )}
            <KpiCard
              label="Reembolsos"
              href={level === 'all' ? '/orders' : '#movimientos'}
              value={moneyShort(t.refunds)}
              hint={`${count(t.refundCount)} en el periodo`}
              icon={<ShellIcon name="resale" size={16} />}
              iconColor={ICON_COLORS.red}
            />
          </div>
          )}

          {level === 'event' ? null : (
            <section className={page.panel} aria-labelledby="por-cliente">
              <div className={page.panelHead}>
                <h2 id="por-cliente">{level === 'client' ? 'Por evento' : 'Por cliente y evento'}</h2>
                <p>{level === 'client' ? 'Toca un evento para ver sus cobros' : 'Por liquidar cuenta todas sus ventas, no solo el periodo'}</p>
              </div>
              {data.clients.some((c) => level === 'all' || c.events.length > 0) ? (
                <Breakdown clients={data.clients} href={href} solo={level === 'client'} />
              ) : (
                <p className={styles.muted}>{level === 'client' ? 'Este cliente todavía no tiene eventos.' : 'Sin ventas todavía.'}</p>
              )}
            </section>
          )}

          {split.length > 0 ? (
            <section className={page.panel} aria-labelledby="reparto">
              <div className={page.panelHead}>
                <h2 id="reparto">A dónde va cada peso</h2>
                <p>{money(t.collected)} cobrados</p>
              </div>
              <div className={styles.split} role="img" aria-label="Reparto de lo cobrado">
                {split.map((s) => (
                  <span key={s.key} style={{ flexGrow: Math.max(s.value, 0.0001), background: s.color }} />
                ))}
              </div>
              <ul className={styles.legend}>
                {split.map((s) => (
                  <li key={s.key}>
                    <i style={{ background: s.color }} />
                    {s.label}
                    <b>{money(s.value)}</b>
                    <small>{Math.round((s.value / t.collected) * 100)}%</small>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className={page.panel} aria-labelledby="movimientos">
            <div className={page.panelHead}>
              <h2 id="movimientos">Movimientos</h2>
              {data.movements.length > 0 ? (
                <p>{data.movements.length === 1 ? 'Un cobro' : `Los ${data.movements.length} más recientes`}</p>
              ) : null}
            </div>
            {data.movements.length === 0 ? (
              <p className={styles.muted}>No hubo cobros en este periodo.</p>
            ) : (
              <ul className={styles.moves}>
                {(allMoves ? data.movements : data.movements.slice(0, MOVES_SHOWN)).map((m) => (
                  <li key={m.id}>
                    <Link href={`/events/${m.event.id}/sales/orders/${m.id}`} className={styles.move}>
                      <span className={styles.thumb} aria-hidden="true">
                        {m.event.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.event.image} alt="" loading="lazy" />
                        ) : (
                          initialsOf(m.event.title)
                        )}
                      </span>
                      <span className={styles.moveMain}>
                        <b>{level === 'event' ? buyer(m.buyerName) : m.event.title}</b>
                        <small>
                          {[
                            level === 'all' ? m.organization.name : null,
                            level === 'event' ? null : buyer(m.buyerName),
                            when(m.createdAt),
                          ]
                            .filter(Boolean)
                            // Si no cabe, baja de renglón entre datos y no a media fecha.
                            .map((part, i) => (
                              <span key={i}>{part}</span>
                            ))}
                          <span className={styles.phoneOnly}>
                            Margen{'\u00a0'}{money(m.serviceFees + m.commission)}
                          </span>
                        </small>
                      </span>
                      <span className={styles.moveTags}>
                        <span className={styles.tag}>{channelLabel(m.channel)}</span>
                        <span className={styles.tag}>{paymentLabel(m.paymentMethod)}</span>
                      </span>
                      <span className={styles.moveMoney}>
                        <b className={m.status === 'REFUNDED' ? styles.refunded : undefined}>
                          {m.status === 'REFUNDED' && m.total > 0 ? '−' : ''}
                          {money(m.total, 2)}
                        </b>
                        <small>margen {money(m.serviceFees + m.commission, 2)}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!allMoves && data.movements.length > MOVES_SHOWN ? (
              <button type="button" className={styles.moreButton} onClick={() => setAllMoves(true)}>
                Ver los {data.movements.length} cobros
              </button>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}
