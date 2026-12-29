'use client';

import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { isPlatformRole } from '@boletera/shared';
import { EmptyState, PageHeader, SearchInput, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ClientAvatar } from '@/components/gallery/ClientAvatar';
import { ShellIcon } from '@/components/shell/icons';
import { calendarDaysTo, countdownText, eventPhase, money as formatMoney, nextMilestone, type NextMilestone } from '@/lib/event-art';
import type { EventRow } from '@/lib/platform-api';
import { useEvents } from '@/lib/queries/events';
import { usePlatformClients, type PlatformClientRow } from '@/lib/queries/platform-clients';
import { useLaunchOverview, type LaunchRow } from '@/lib/queries/launch';
import { usePlatformLedger, type LedgerClient } from '@/lib/queries/event-report';
import { useSession } from '@/lib/use-session';
import page from '@/components/gallery/page.module.scss';
import styles from './clients.module.scss';

const LAUNCH_LABEL: Record<LaunchRow['state'], string> = { live: 'A la venta', ready: 'Puede salir a la venta', blocked: 'Falta' };

function whenText({ kind, at }: NextMilestone): string {
  if (kind === 'live') return 'Está pasando ahora';
  const days = calendarDaysTo(at);
  const text = days > 1 ? `en ${days} días` : countdownText(days).toLowerCase();
  return kind === 'sale' ? `La venta abre ${text}` : `Empieza ${text}`;
}

function ClientLine({
  row,
  events,
  money,
  launch,
}: {
  row: PlatformClientRow;
  events: EventRow[];
  money?: LedgerClient;
  launch?: LaunchRow;
}) {
  const live = events.filter((e) => eventPhase(e) === 'current').length;
  const next = nextMilestone(events);
  return (
    <li>
      <Link href={`/clients/${row.organization.id}`} className={styles.line}>
        <ClientAvatar row={row} size={40} />
        <span className={styles.who}>
          <b>{row.organization.name}</b>
          <small>
            {/* Si no cabe, el dominio se parte en un punto y no a media palabra. */}
            {(row.organization.tenantTheme?.customDomain || row.hosts.storefront).split('.').map((part, i) => (
              <Fragment key={i}>
                {i > 0 ? <wbr /> : null}
                {i > 0 ? '.' : ''}
                {part}
              </Fragment>
            ))}
          </small>
        </span>
        <span className={styles.next}>
          {next ? (
            <>
              <span>{next.event.title}</span>
              <small>
                {whenText(next)}
                {live > 1 ? ` · ${live} eventos` : ''}
              </small>
            </>
          ) : (
            <small>Sin eventos por venir</small>
          )}
        </span>
        <span className={styles.launch} data-state={launch?.state}>
          {launch ? (
            <>
              <span>{launch.state === 'blocked' && launch.next ? `Falta: ${launch.next}` : LAUNCH_LABEL[launch.state]}</span>
              <small>{launch.open > 0 ? `${launch.open} por resolver` : 'Todo listo'}</small>
            </>
          ) : null}
        </span>
        <span className={styles.money}>
          {money ? (
            <>
              <b>{formatMoney(money.total)}</b>
              <small>{money.balance > 0 ? `${formatMoney(money.balance)} por liquidar` : 'Nada por liquidar'}</small>
            </>
          ) : null}
        </span>
        <ShellIcon name="chevronRight" size={16} />
      </Link>
    </li>
  );
}

/** Clientes (13-12-2026): un renglón por promotor, con su próximo evento, lo que le falta y lo cobrado. Entras y ves sus eventos. */
export default function PlatformClientsPage() {
  const { role, can } = useSession();
  const allowed = isPlatformRole(role) && can('tenant:manage');
  const clientsQuery = usePlatformClients(allowed);
  const eventsQuery = useEvents();
  const ledger = usePlatformLedger({ days: 0 }, allowed);
  const moneyByOrg = useMemo(
    () => new Map((ledger.data?.clients ?? []).map((c) => [c.organizationId, c])),
    [ledger.data],
  );
  const launchQuery = useLaunchOverview(allowed);
  const launchByOrg = useMemo(
    () => new Map((launchQuery.data ?? []).map((l) => [l.organizationId, l])),
    [launchQuery.data],
  );
  const [query, setQuery] = useState('');
  const rows = clientsQuery.data ?? [];

  const eventsByOrg = useMemo(() => {
    const map = new Map<string, EventRow[]>();
    for (const e of eventsQuery.data ?? []) {
      const id = e.organizationId ?? e.organization?.id;
      if (!id || typeof e.metadata?.archivedAt === 'string') continue;
      map.set(id, [...(map.get(id) ?? []), e]);
    }
    return map;
  }, [eventsQuery.data]);

  const q = query.trim().toLowerCase();
  const visible = rows.filter((r) => !q || r.organization.name.toLowerCase().includes(q));

  if (!allowed) {
    return (
      <div className={page.page}>
        <EmptyState
          title="Solo el equipo de ExperienceBT"
          description="Esta sección es para dar de alta y revisar clientes."
          illustration="error"
        />
      </div>
    );
  }

  return (
    <div className={page.page}>
      <PageHeader bordered={false}
        title="Clientes"
        description="Lo próximo de cada uno, qué le falta para vender y cuánto lleva cobrado."
        actions={
          <Link href="/clients/nuevo" className={page.chromeButton}>
            Nuevo cliente
          </Link>
        }
      />
      {rows.length > 6 ? (
        <div className={styles.search}>
          <SearchInput value={query} onValueChange={setQuery} placeholder="Buscar cliente" aria-label="Buscar cliente" />
        </div>
      ) : null}
      {clientsQuery.error && !clientsQuery.data ? (
        <QueryError error={clientsQuery.error} onRetry={() => void clientsQuery.refetch()} />
      ) : clientsQuery.isPending ? (
        <div className={styles.lines} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} shape="rect" height={56} delay={i * 40} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Aún no hay clientes"
          description="Da de alta el primero con su arte, su promotor y dónde se venden los boletos."
          illustration="inbox"
          action={
            <Link href="/clients/nuevo" className={page.chromeButton}>
              Nuevo cliente
            </Link>
          }
        />
      ) : (
        <ul className={styles.lines}>
          {visible.map((row) => (
            <ClientLine
              key={row.organization.id}
              row={row}
              events={eventsByOrg.get(row.organization.id) ?? []}
              money={moneyByOrg.get(row.organization.id)}
              launch={launchByOrg.get(row.organization.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
