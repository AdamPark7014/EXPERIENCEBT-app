'use client';

import Link from 'next/link';
import { Badge, Button } from '@boletera/ui';
import { formatDateTime, statusTone } from '@/app/(platform)/events/[eventId]/format';
import { EventSwitcher } from './EventSwitcher';
import { useEventWorkspace } from './EventWorkspaceContext';
import styles from './event-workspace.module.scss';

type EventHeaderProps = {
  /** Keep this section when switching events via the switcher. */
  sectionSegment?: string;
};

/**
 * Title / status / dates + switcher. Actions that need write APIs live in
 * settings / hub — omitted here rather than shown disabled without CTA.
 */
export function EventHeader({ sectionSegment = '' }: EventHeaderProps) {
  const { eventId, event } = useEventWorkspace();
  const title = event?.title ?? 'Evento';
  const venueName =
    event && 'venue' in event && event.venue?.name ? event.venue.name : null;
  const startsAt =
    event && 'startsAt' in event && event.startsAt ? event.startsAt : null;

  return (
    <header className={styles.workspaceHeader}>
      <div className={styles.workspaceTitleBlock}>
        <p className={styles.workspaceEyebrow}>Workspace de evento</p>
        <h1 className={styles.workspaceTitle}>{title}</h1>
        <div className={styles.workspaceMeta}>
          {event?.status ? (
            <Badge tone={statusTone(event.status)} variant="soft" size="sm" dot>
              {event.status}
            </Badge>
          ) : null}
          <p className={styles.workspaceMetaText}>
            {formatDateTime(startsAt)}
            {venueName ? ` · ${venueName}` : ''}
          </p>
        </div>
      </div>
      <div className={styles.actionsRow}>
        <div className={styles.switcherSlot}>
          <EventSwitcher
            currentEventId={eventId}
            sectionSegment={sectionSegment}
            variant="surface"
          />
        </div>
        <Link href="/events">
          <Button type="button" variant="ghost" size="sm">
            ← Eventos
          </Button>
        </Link>
      </div>
    </header>
  );
}
