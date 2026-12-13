'use client';

import Link from 'next/link';
import { ShellIcon } from '@/components/shell/icons';
import { initialsOf } from '@/lib/brand-color';
import { eventArt, formatEventDate, statusLabel } from '@/lib/event-art';
import { useEventReport } from '@/lib/queries/event-report';
import { useAdminSurface } from '@/lib/admin-surface';
import { useEventWorkspace } from './EventWorkspaceContext';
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
  const info = report.data?.event;
  const org = report.data?.organization;
  const title = info?.title ?? event?.title ?? 'Evento';
  const status = info?.status ?? event?.status ?? '';
  const art = info ? eventArt(info, 'banner') : null;
  const startsAt = info?.startsAt ?? event?.startsAt ?? null;
  const venue = info?.venue ? [info.venue.name, info.venue.city].filter(Boolean).join(', ') : null;
  const backHref = mode === 'platform' && org ? `/clients/${org.id}` : '/events';
  const backLabel = mode === 'platform' && org ? org.name : 'Eventos';

  return (
    <header className={styles.hero}>
      <div className={styles.art} aria-hidden="true">
        {art ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={art} alt="" />
        ) : null}
      </div>
      <div className={styles.shade} aria-hidden="true" />
      <div className={styles.content}>
        <Link href={backHref} className={styles.back}>
          <span className={styles.backIcon}>
            <ShellIcon name="chevronRight" size={14} />
          </span>
          {org?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.orgLogo} src={org.logoUrl} alt="" />
          ) : org ? (
            <span className={styles.orgLogo}>{initialsOf(org.name)}</span>
          ) : null}
          {backLabel}
        </Link>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.meta}>
          {status ? (
            <span className={styles.status} data-status={status.toUpperCase()}>
              {statusLabel(status)}
            </span>
          ) : null}
          {startsAt ? <span>{formatEventDate(startsAt, info?.endsAt)}</span> : null}
          {venue ? <span>{venue}</span> : null}
        </p>
      </div>
    </header>
  );
}
