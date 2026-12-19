'use client';

import { useQuery } from '@tanstack/react-query';
import { eventArt, isFreeEvent } from '@/lib/event-art';
import { getSaleState } from '@/lib/scheduling-api';
import { useEventReport } from '@/lib/queries/event-report';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { useEventWorkspace } from './EventWorkspaceContext';
import { EventHero } from './EventHero';
import styles from './event-header.module.scss';

type EventHeaderProps = {
  /** Se conserva por compatibilidad con el selector anterior. */
  sectionSegment?: string;
};

/** Portada del evento con su arte: cliente, fecha, recinto y estado. */
export function EventHeader(_props: EventHeaderProps) {
  const { eventId, event } = useEventWorkspace();
  const { mode } = useAdminSurface();
  const report = useEventReport(eventId);
  const r = report.data;
  const info = r?.event;
  const org = r?.organization;
  // Publicado no es vendiendo: si la venta en línea abre después, la pastilla lo dice con la fecha.
  const sale = useQuery({
    queryKey: ['events', eventId, 'sale-state'],
    queryFn: ({ signal }) => getSaleState(eventId, signal),
    staleTime: 60_000,
  }).data;
  const status = info?.status ?? event?.status ?? null;
  const statusText =
    status?.toUpperCase() === 'LIVE' && sale && !sale.canPurchase && sale.reason === 'NOT_YET_ON_SALE'
      ? sale.nextChangeAt
        ? `Venta abre ${new Date(sale.nextChangeAt)
            .toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' })
            .replace('.', '')}`
        : 'Venta por abrir'
      : null;
  const venue = info?.venue ? [info.venue.name, info.venue.city].filter(Boolean).join(', ') : null;
  const platform = mode === 'platform';
  const brand = useSurfaceBrand();
  // Sin arte propio del evento, la portada del cliente (no un bloque negro vacío).
  const clientCover = !platform && brand.palette ? (brand.coverUrl ?? null) : null;

  return (
    <EventHero
      pending={report.isPending}
      title={info?.title ?? event?.title ?? 'Evento'}
      status={status}
      statusText={statusText}
      startsAt={info?.startsAt ?? event?.startsAt ?? null}
      endsAt={info?.endsAt ?? null}
      venue={venue}
      art={(info ? eventArt(info, 'banner') : null) ?? clientCover}
      back={{
        href: platform && org ? `/clients/${org.id}` : '/events',
        label: platform && org ? org.name : 'Eventos',
        logo: org?.logoUrl ?? null,
        name: org?.name ?? null,
      }}
      chips={
        r && isFreeEvent(r) ? (
          <span className={styles.chip}>{r.registration ? 'Registro gratuito' : 'Evento gratuito'}</span>
        ) : null
      }
    />
  );
}
