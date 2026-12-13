'use client';

import Link from 'next/link';
import { PageHeader } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { EventGallery } from '@/components/gallery/EventGallery';
import { useAdminSurface } from '@/lib/admin-surface';
import { useEvents } from '@/lib/queries/events';
import styles from '@/components/gallery/page.module.scss';

/**
 * Eventos (13-12-2026, pedido de Adam): cartelera con el arte de cada evento,
 * actuales y pasados, como Arta. Entras a uno y ahí está todo lo de ese evento.
 */
export default function EventsPage() {
  const { mode } = useAdminSurface();
  const platform = mode === 'platform';
  const query = useEvents();
  const newHref = platform ? '/clients/nuevo' : '/events/nuevo';

  return (
    <div className={styles.page}>
      <PageHeader
        title="Eventos"
        description={platform ? 'Todos los eventos de todos los clientes.' : 'Tus eventos, actuales y pasados.'}
        actions={
          <Link href={newHref} className={styles.chromeButton}>
            Nuevo evento
          </Link>
        }
      />
      {query.error ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <EventGallery
          events={query.data ?? []}
          loading={query.isPending}
          showClient={platform}
          createHref={newHref}
          emptyAction={
            <Link href={newHref} className={styles.chromeButton}>
              Nuevo evento
            </Link>
          }
        />
      )}
    </div>
  );
}
