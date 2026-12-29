'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { PageHeader } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { EventGallery } from '@/components/gallery/EventGallery';
import { useAdminSurface } from '@/lib/admin-surface';
import type { EventMoney } from '@/components/gallery/EventTable';
import { usePlatformLedger } from '@/lib/queries/event-report';
import { useEvents } from '@/lib/queries/events';
import { useSession } from '@/lib/use-session';
import styles from '@/components/gallery/page.module.scss';

/**
 * Eventos (13-12-2026, pedido de Adam): cartelera con el arte de cada evento,
 * actuales y pasados, como Arta. Entras a uno y ahí está todo lo de ese evento.
 */
export default function EventsPage() {
  const { mode } = useAdminSurface();
  const platform = mode === 'platform';
  const query = useEvents();
  // El promotor solo ve su evento: los eventos los da de alta ExperienceBT (Adam, 13-12-2026).
  const { can } = useSession();
  const canCreate = can('event:write');
  // Lo cobrado por evento solo lo ve ExperienceBT.
  const ledger = usePlatformLedger({ days: 0 }, platform);
  const moneyByEvent = useMemo(() => {
    if (!ledger.data) return undefined;
    const map = new Map<string, EventMoney>();
    for (const c of ledger.data.clients) for (const e of c.events) map.set(e.eventId, { total: e.total, orders: e.orders });
    return map;
  }, [ledger.data]);
  const newHref = platform ? '/events/alta' : '/events/nuevo';
  const createLink = canCreate ? (
    <Link href={newHref} className={styles.chromeButton}>
      Nuevo evento
    </Link>
  ) : undefined;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Eventos"
        bordered={false}
        actions={createLink}
      />
      {query.error && !query.data ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <EventGallery
          events={query.data ?? []}
          loading={query.isPending}
          showClient={platform}
          emptyAction={createLink}
          moneyByEvent={moneyByEvent}
          canPrice={canCreate || can('price:write')}
          canSell={can('order:read')}
        />
      )}
    </div>
  );
}
