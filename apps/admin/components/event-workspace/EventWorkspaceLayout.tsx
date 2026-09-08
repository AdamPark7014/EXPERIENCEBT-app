'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { type ReactNode, useMemo } from 'react';
import { Badge, Button, EmptyState, Skeleton } from '@boletera/ui';
import { ShellIcon } from '@/components/shell/icons';
import { useSession } from '@/lib/use-session';
import {
  EVENT_WORKSPACE_NAV,
  activeEventSection,
  eventWorkspaceHref,
  filterEventNav,
} from './event-nav';
import { EventSwitcher } from './EventSwitcher';
import { EventWorkspaceProvider, useEventWorkspace } from './EventWorkspaceContext';
import { formatDateTime, statusTone } from '@/app/(platform)/events/[eventId]/format';
import styles from './event-workspace.module.scss';

function WorkspaceChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { can } = useSession();
  const { eventId, event, hubPending, hubError } = useEventWorkspace();

  const nav = useMemo(() => filterEventNav(EVENT_WORKSPACE_NAV, can), [can]);
  const active = activeEventSection(pathname, eventId);
  const sectionSegment =
    EVENT_WORKSPACE_NAV.find((item) => item.id === active)?.segment ?? '';

  if (hubPending && !event) {
    return (
      <div className={styles.workspace} aria-busy="true">
        <Skeleton shape="text" width="40%" height={28} />
        <Skeleton shape="rect" height={48} delay={40} />
        <Skeleton shape="rect" height={160} delay={80} />
      </div>
    );
  }

  if (hubError && !event) {
    return (
      <div className={styles.workspace}>
        <EmptyState
          title="No se pudo cargar el evento"
          description={hubError.message}
          illustration="error"
          tone="danger"
          action={
            <Link href="/events">
              <Button type="button" variant="secondary" size="sm">
                Volver a eventos
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const title = event?.title ?? 'Evento';

  return (
    <div className={styles.workspace}>
      <div className={styles.workspaceHeader}>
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
              {event && 'startsAt' in event && event.startsAt
                ? formatDateTime(event.startsAt)
                : 'Sin fecha'}
              {event && 'venue' in event && event.venue?.name
                ? ` · ${event.venue.name}`
                : ''}
            </p>
          </div>
        </div>
        <div className={styles.actionsRow}>
          <div style={{ minWidth: '14rem', maxWidth: '18rem' }}>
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
      </div>

      <nav className={styles.subnav} aria-label="Secciones del evento">
        {nav.map((item) => {
          const href = eventWorkspaceHref(eventId, item.segment);
          const isActive = item.id === active;
          return (
            <Link
              key={item.id}
              href={href}
              className={
                isActive
                  ? `${styles.subnavLink} ${styles.subnavLinkActive}`
                  : styles.subnavLink
              }
              aria-current={isActive ? 'page' : undefined}
              title={item.blurb}
            >
              <ShellIcon name={item.icon} size={14} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className={styles.workspaceBody}>{children}</div>
    </div>
  );
}

export function EventWorkspaceLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ eventId: string }>();
  const eventId = String(params.eventId ?? '');

  if (!eventId) {
    return (
      <EmptyState
        title="Evento no especificado"
        description="Falta el identificador del evento en la ruta."
        illustration="error"
        tone="danger"
      />
    );
  }

  return (
    <EventWorkspaceProvider eventId={eventId}>
      <WorkspaceChrome>{children}</WorkspaceChrome>
    </EventWorkspaceProvider>
  );
}
