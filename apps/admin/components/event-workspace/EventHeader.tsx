'use client';

import { eventArt, isFreeEvent } from '@/lib/event-art';
import { useSaleStatusText } from '@/lib/use-sale-state';
import { useEventReport } from '@/lib/queries/event-report';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { useEventWorkspace } from './EventWorkspaceContext';
import { EventHero } from './EventHero';
import styles from './event-header.module.scss';

type EventHeaderProps = {
  /** Pestaña activa: fuera del Resumen la portada va compacta para que el contenido suba. */
  sectionSegment?: string;
};

/** Portada del evento con su arte: cliente, fecha, recinto y estado. */
export function EventHeader({ sectionSegment }: EventHeaderProps) {
  const { eventId, event } = useEventWorkspace();
  const { mode } = useAdminSurface();
  const report = useEventReport(eventId);
  const r = report.data;
  const info = r?.event;
  const org = r?.organization;
  const status = info?.status ?? event?.status ?? null;
  const statusText = useSaleStatusText(eventId, status);
  // Mientras llega el reporte, el arte sale del evento que ya está en caché: así la portada no reserva
  // un hueco de arte que luego desaparece (salto de 132 px en el teléfono, capataz 19-12).
  const contextArt =
    event && 'image' in event ? eventArt(event as Parameters<typeof eventArt>[0], 'banner') : null;
  const venue = info?.venue ? [info.venue.name, info.venue.city].filter(Boolean).join(', ') : null;
  const platform = mode === 'platform';
  const brand = useSurfaceBrand();
  // Sin arte propio del evento, la portada del cliente (no un bloque negro vacío).
  const clientCover = !platform && brand.palette ? (brand.coverUrl ?? null) : null;

  return (
    <EventHero
      compact={Boolean(sectionSegment) && sectionSegment !== 'hub'}
      pending={report.isPending}
      title={info?.title ?? event?.title ?? 'Evento'}
      status={status}
      statusText={statusText}
      startsAt={info?.startsAt ?? event?.startsAt ?? null}
      endsAt={info?.endsAt ?? null}
      venue={venue}
      art={(info ? eventArt(info, 'banner') : contextArt) ?? clientCover}
      artKnown={Boolean(info || (event && 'image' in event))}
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
