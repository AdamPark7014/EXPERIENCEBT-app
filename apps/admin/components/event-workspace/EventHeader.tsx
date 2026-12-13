'use client';

import { eventArt, isFreeEvent } from '@/lib/event-art';
import { useEventReport } from '@/lib/queries/event-report';
import { useAdminSurface } from '@/lib/admin-surface';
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
  const venue = info?.venue ? [info.venue.name, info.venue.city].filter(Boolean).join(', ') : null;
  const platform = mode === 'platform';

  return (
    <EventHero
      title={info?.title ?? event?.title ?? 'Evento'}
      status={info?.status ?? event?.status ?? null}
      startsAt={info?.startsAt ?? event?.startsAt ?? null}
      endsAt={info?.endsAt ?? null}
      venue={venue}
      art={info ? eventArt(info, 'banner') : null}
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
