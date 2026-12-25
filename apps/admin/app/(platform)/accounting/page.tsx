'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, KpiCard, PageHeader, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { ICON_COLORS } from '@/components/shell/icon-tones';
import { initialsOf } from '@/lib/brand-color';
import { channelLabel, count, money, moneyShort } from '@/lib/event-art';
import { usePlatformLedger } from '@/lib/queries/event-report';
import { useSession } from '@/lib/use-session';
import page from '@/components/gallery/page.module.scss';
import { paymentLabel } from '@/lib/payment-labels';
import styles from './accounting.module.scss';
import { readableLabel } from '@/lib/readable-label';

const RANGES = [
  { days: 7, label: '7 días' },
  { days: 30, label: '30 días' },
  { days: 90, label: '90 días' },
] as const;

function Logo({ src, name }: { src: string | null; name: string }) {
  return (
    <span className={styles.logo} aria-hidden="true">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

function when(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    // «p. m.» no se queda solo en otro renglón.
    .replace(/\s+([ap])\.\s?m\./, '\u00a0$1.\u00a0m.');
}

/**
 * Contabilidad (13-12-2026): cuánto se cobró, cuánto es nuestro, cuánto se
 * le debe a cada cliente y cada movimiento de cobro. Una sola lectura al API.
 */
export default function AccountingPage() {
  const { role } = useSession();
  const allowed = (role ?? '').toUpperCase() === 'SUPER_ADMIN';
  const [days, setDays] = useState<number>(30);
  const query = usePlatformLedger(days, allowed);
  const data = query.data;

  if (!allowed) {
    return (
      <div className={page.page}>
        <EmptyState title="Solo el equipo de ExperienceBT" description="La contabilidad es interna." illustration="error" />
      </div>
    );
  }

  const t = data?.totals;
  const split = t && t.collected > 0
    ? [
        { key: 'net', label: 'Para los clientes', value: t.gross - t.commission, color: '#a9b0ba' },
        { key: 'commission', label: 'Comisión', value: t.commission, color: ICON_COLORS.violet },
        { key: 'fees', label: 'Cargo por servicio', value: t.serviceFees, color: ICON_COLORS.blue },
      ]
    : [];

  return (
    <div className={page.page}>
      <PageHeader
        title="Contabilidad"
        description="Lo que se cobró, lo que es nuestro y lo que se debe a cada cliente."
        actions={
          <div className={styles.range} role="tablist" aria-label="Periodo">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                role="tab"
                aria-selected={days === r.days}
                className={styles.rangeTab}
                onClick={() => setDays(r.days)}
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
          {t.collected === 0 && t.refunds === 0 && t.owedToClients === 0 ? (
            <section className={page.panel} aria-label="Sin cobros">
              <div className={styles.quiet}>
                <span className={styles.quietIcon} aria-hidden="true">
                  <ShellIcon name="payments" size={20} />
                </span>
                <div>
                  <strong>Sin cobros en este periodo</strong>
                  <p>Cuando un cliente venda, aquí verás lo cobrado, nuestro margen y lo que se le debe.</p>
                </div>
              </div>
            </section>
          ) : (
          <div className={styles.kpis}>
            <KpiCard
              label="Cobrado"
              href="#movimientos"
              value={moneyShort(t.collected)}
              hint={`${count(t.orders)} ${t.orders === 1 ? 'compra' : 'compras'}`}
              icon={<ShellIcon name="payments" size={16} />}
              iconColor={ICON_COLORS.green}
            />
            <KpiCard
              label="Nuestro margen"
              href="#reparto"
              value={moneyShort(t.margin)}
              hint="Cargo por servicio + comisión"
              icon={<ShellIcon name="analytics" size={16} />}
              iconColor={ICON_COLORS.blue}
            />
            <KpiCard
              label="Por liquidar"
              href="#por-cliente"
              value={moneyShort(t.owedToClients)}
              hint="A clientes, menos lo ya pagado"
              icon={<ShellIcon name="payouts" size={16} />}
              iconColor={ICON_COLORS.orange}
            />
            <KpiCard
              label="Reembolsos"
              href="/orders"
              value={moneyShort(t.refunds)}
              hint={`${count(t.refundCount)} en el periodo`}
              icon={<ShellIcon name="resale" size={16} />}
              iconColor={ICON_COLORS.red}
            />
          </div>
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

          <section className={page.panel} aria-labelledby="por-cliente">
            <div className={page.panelHead}>
              <h2 id="por-cliente">Por cliente</h2>
              <p>Saldo calculado con todas sus ventas</p>
            </div>
            {data.clients.length === 0 ? (
              <p className={styles.muted}>Sin ventas todavía.</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Cliente</th>
                      <th scope="col">Cobrado</th>
                      <th scope="col">Margen</th>
                      <th scope="col">Pagado</th>
                      <th scope="col">Por liquidar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.clients.map((c) => (
                      <tr key={c.organizationId}>
                        <th scope="row">
                          <Link href={`/clients/${c.organizationId}`} className={styles.clientCell}>
                            <Logo src={c.logoUrl} name={c.name} />
                            {c.name}
                          </Link>
                        </th>
                        <td>{money(c.total)}</td>
                        <td>{money(c.margin)}</td>
                        <td>
                          {money(c.paid)}
                          {c.inFlight > 0 ? <small> · {money(c.inFlight)} en proceso</small> : null}
                        </td>
                        <td>
                          <span className={c.balance > 0 ? styles.owed : styles.settled}>{money(c.balance)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {data.clients.length > 0 ? (
              <ul className={styles.clientList} aria-label="Saldo por cliente">
                {data.clients.map((c) => (
                  <li key={c.organizationId}>
                    <Link href={`/clients/${c.organizationId}`} className={styles.clientRow}>
                      <Logo src={c.logoUrl} name={c.name} />
                      <span className={styles.clientRowMain}>
                        <b title={c.name}>{c.name}</b>
                        <small>Cobrado {money(c.total)}</small>
                      </span>
                      <span className={c.balance > 0 ? styles.owed : styles.settled}>{money(c.balance)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className={page.panel} aria-labelledby="movimientos">
            <div className={page.panelHead}>
              <h2 id="movimientos">Movimientos</h2>
              <p>Los {data.movements.length} más recientes</p>
            </div>
            {data.movements.length === 0 ? (
              <p className={styles.muted}>No hubo cobros en este periodo.</p>
            ) : (
              <ul className={styles.moves}>
                {data.movements.map((m) => (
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
                        <b title={m.event.title}>{m.event.title}</b>
                        <small title={`${m.organization.name} · ${m.buyerName || 'Sin nombre'}`}>
                          {m.organization.name} · {m.buyerName ? readableLabel(m.buyerName, false) : 'Sin nombre'} · {when(m.createdAt)}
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
          </section>
        </>
      )}
    </div>
  );
}
