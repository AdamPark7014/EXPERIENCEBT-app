'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useVenues } from '@/lib/queries/venues';
import { useSession } from '@/lib/use-session';
import { isAccessOpsRole } from '@/components/shell/nav-config';
import page from '@/components/gallery/page.module.scss';
import { ZonesManager } from '@/components/access/ZonesManager';
import styles from '@/components/access/zones.module.scss';

export default function AccessZonesPage() {
  const router = useRouter();
  const { can, role, status } = useSession();
  const canManage = can('access:manage');
  const venuesQuery = useVenues();
  const venues = venuesQuery.data ?? [];

  const [venueId, setVenueId] = useState('');

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (isAccessOpsRole(role) || canManage) return;
    router.replace('/access/reports?notice=access-ops-internal');
  }, [canManage, role, router, status]);

  useEffect(() => {
    if (!venueId && venues[0]) setVenueId(venues[0].id);
  }, [venueId, venues]);

  const venue = venues.find((v) => v.id === venueId);

  return (
    <div className={page.page}>
      <PageHeader
        bordered={false}
        title="Zonas de acceso"
        description="Las áreas que valida el escáner, con sus puertas, su cupo y los boletos que aceptan."
        actions={
          <Link href="/scanner" className={page.ghostButton}>
            Abrir escáner
          </Link>
        }
      />

      {/* La consola de ExperienceBT no tiene un cliente activo y no pide recintos: antes se quedaba cargando. */}
      {venuesQuery.isPending && venuesQuery.fetchStatus === 'idle' ? (
        <EmptyState
          title="Las zonas son de cada cliente"
          description="Entra al evento y abre Accesos: ahí están las de su recinto."
          illustration="inbox"
          action={
            <Link href="/events" className={page.ghostButton}>
              Ver eventos
            </Link>
          }
        />
      ) : venuesQuery.isPending ? (
        <Skeleton height={40} />
      ) : venuesQuery.error ? (
        <QueryError error={venuesQuery.error} onRetry={() => void venuesQuery.refetch()} />
      ) : venues.length === 0 ? (
        <EmptyState
          title="Sin recintos"
          description="Las zonas pertenecen a un recinto. Se crea junto con el evento."
          illustration="inbox"
        />
      ) : (
        <>
          {venues.length > 1 ? (
            <label className={`${styles.field} ${styles.venue}`}>
              <span>Recinto</span>
              <select
                value={venueId}
                onChange={(e) => {
                  setVenueId(e.target.value);
                }}
              >
                {venues.map((venue) => (
                  <option key={venue.id} value={venue.id}>
                    {venue.name}
                    {venue.city ? `, ${venue.city}` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {venue ? <ZonesManager key={venue.id} venueId={venue.id} title={venue.name} /> : null}
        </>
      )}
    </div>
  );
}
