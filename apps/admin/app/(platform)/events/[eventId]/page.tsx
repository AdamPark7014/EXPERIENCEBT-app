'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Badge, Button, EmptyState, KpiCard, PageHeader, Skeleton } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { useAccessMetrics, useAccessScans } from '@/lib/queries';
import { buildHubMetricsRange } from './range';
import {
  formatCount,
  formatDateTime,
  formatPercentPoints,
  statusTone,
} from './format';
import styles from '@/components/event-workspace/event-workspace.module.scss';

export default function EventOverviewPage() {
  const { eventId, hub, event, hubPending, hubError, refetchHub } = useEventWorkspace();
  const range = useMemo(() => buildHubMetricsRange(), []);
  const accessMetrics = useAccessMetrics({
    eventId,
    from: range.from,
    to: range.to,
  });
  const recentScans = useAccessScans({ eventId, limit: 5 });

  if (hubPending && !hub) {
    return (
      <EmptyState
        title="Cargando centro de control…"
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
  const scanCount = recentScans.data?.scans?.length;

  return (
    <div className={styles.sectionStack}>
      <PageHeader
        eyebrow="Centro de control"
        title={event.title}
        description="Overview operativo con datos reales del hub y métricas de acceso. Sin KPIs inventados."
        actions={
          <div className={styles.actionsRow}>
            <Link href={eventWorkspaceHref(eventId, 'sales')}>
              <Button type="button" variant="primary" size="sm">
                Ventas
              </Button>
            </Link>
            <Link href={eventWorkspaceHref(eventId, 'access')}>
              <Button type="button" variant="outline" size="sm">
                Accesos
              </Button>
            </Link>
            <Link href={eventWorkspaceHref(eventId, 'hub')}>
              <Button type="button" variant="ghost" size="sm">
                Centro de mando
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
        <div className={styles.kpiGrid} aria-label="Inventario (hub)">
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
            hint="Conteo del hub"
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

      {accessMetrics.isPending ? <Skeleton shape="rect" height={96} /> : null}

      {accessMetrics.data ? (
        <div className={styles.kpiGrid} aria-label="Accesos (métricas)">
          <KpiCard
            label="Entradas (30d)"
            value={formatCount(accessMetrics.data.entries)}
            hint="GET /metrics/access"
            tone="success"
          />
          <KpiCard
            label="Dentro ahora"
            value={formatCount(accessMetrics.data.currentlyInside)}
            hint="Boletos USED"
            tone="neutral"
          />
          <KpiCard
            label="Check-ins"
            value={formatCount(accessMetrics.data.ticketsCheckedIn)}
            hint={`${formatCount(accessMetrics.data.ticketsSold)} vendidos`}
            tone="neutral"
          />
        </div>
      ) : null}

      {accessMetrics.error ? (
        <EmptyState
          size="sm"
          title="Métricas de acceso no disponibles"
          description={
            accessMetrics.error instanceof Error
              ? accessMetrics.error.message
              : 'Falló /metrics/access.'
          }
          illustration="error"
          tone="danger"
          action={
            <Link href={eventWorkspaceHref(eventId, 'access')}>
              <Button type="button" variant="secondary" size="sm">
                Ver escaneos
              </Button>
            </Link>
          }
        />
      ) : null}

      {!recentScans.isPending && scanCount != null && scanCount > 0 ? (
        <p className={styles.muted}>
          Últimos escaneos cargados: {formatCount(scanCount)} (muestra de{' '}
          <Link href={eventWorkspaceHref(eventId, 'access')}>Accesos</Link>).
        </p>
      ) : null}

      <nav className={styles.quickLinks} aria-label="Atajos del evento">
        <Link href={eventWorkspaceHref(eventId, 'box-office')}>
          <Button type="button" variant="outline" size="sm">
            Taquillas
          </Button>
        </Link>
        <Link href={eventWorkspaceHref(eventId, 'channels')}>
          <Button type="button" variant="outline" size="sm">
            Canales
          </Button>
        </Link>
        <Link href={eventWorkspaceHref(eventId, 'analytics')}>
          <Button type="button" variant="outline" size="sm">
            Analítica
          </Button>
        </Link>
        <Link href={eventWorkspaceHref(eventId, 'settings')}>
          <Button type="button" variant="outline" size="sm">
            Configuración
          </Button>
        </Link>
      </nav>
    </div>
  );
}
