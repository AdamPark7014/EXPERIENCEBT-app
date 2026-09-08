'use client';

import Link from 'next/link';
import { Badge, Button, EmptyState, KpiCard, PageHeader } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import styles from '@/components/event-workspace/event-workspace.module.scss';
import {
  formatCount,
  formatDateTime,
  formatPercentPoints,
  statusTone,
} from './format';

export default function EventOverviewPage() {
  const { eventId, hub, event, hubPending, hubError, refetchHub } = useEventWorkspace();

  if (hubPending && !hub) {
    return (
      <EmptyState
        title="Cargando overview…"
        description="Consultando /events/manage/{id}/hub."
        illustration="inbox"
      />
    );
  }

  if (hubError || !event) {
    return (
      <EmptyState
        title="Sin datos del evento"
        description={hubError?.message ?? 'El hub no devolvió el evento.'}
        illustration="error"
        tone="danger"
        action={
          <Button type="button" variant="secondary" size="sm" onClick={refetchHub}>
            Reintentar
          </Button>
        }
      />
    );
  }

  const inventory = hub?.inventory;
  const venueName =
    'venue' in event && event.venue?.name ? event.venue.name : null;

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title={event.title}
        description="Resumen operativo desde el hub del evento. Sin datos inventados."
        actions={
          <div className={styles.actionsRow}>
            <Link href={eventWorkspaceHref(eventId, 'hub')}>
              <Button type="button" variant="primary" size="sm">
                Abrir centro de mando
              </Button>
            </Link>
            <Link href={eventWorkspaceHref(eventId, 'ventas')}>
              <Button type="button" variant="outline" size="sm">
                Ver ventas
              </Button>
            </Link>
          </div>
        }
      />

      <dl className={styles.detailList}>
        <div className={styles.detailRow}>
          <dt>Estado</dt>
          <dd>
            <Badge tone={statusTone(event.status)} variant="soft" size="sm" dot>
              {event.status}
            </Badge>
          </dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Inicio</dt>
          <dd>{formatDateTime(event.startsAt)}</dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Venue</dt>
          <dd>{venueName ?? '—'}</dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Slug</dt>
          <dd>{event.slug || '—'}</dd>
        </div>
        <div className={styles.detailRow}>
          <dt>Capacidad</dt>
          <dd>
            {'totalCapacity' in event && event.totalCapacity != null
              ? formatCount(event.totalCapacity)
              : '—'}
          </dd>
        </div>
      </dl>

      {inventory ? (
        <div className={styles.kpiGrid} style={{ marginTop: '1.25rem' }} aria-label="Inventario">
          <KpiCard
            label="Ocupación"
            value={formatPercentPoints(inventory.occupancyPercent)}
            hint={`${formatCount(inventory.sold)} vendidos`}
            tone={inventory.occupancyPercent >= 80 ? 'warning' : 'success'}
          />
          <KpiCard
            label="Disponibles"
            value={formatCount(inventory.available)}
            hint={`${formatCount(inventory.held)} en hold`}
            tone="neutral"
          />
          <KpiCard
            label="Órdenes"
            value={formatCount(event._count?.orders ?? 0)}
            hint="Registradas en hub"
            tone="neutral"
          />
          <KpiCard
            label="Boletos"
            value={formatCount(event._count?.tickets ?? 0)}
            hint="Inventario generado"
            tone="neutral"
          />
        </div>
      ) : (
        <EmptyState
          size="sm"
          title="Inventario no disponible"
          description="El hub no incluyó el bloque de inventario para este evento."
          illustration="seats"
        />
      )}
    </div>
  );
}
