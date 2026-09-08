'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Badge, Button, EmptyState, KpiCard, PageHeader, Skeleton } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import {
  useAccessMetrics,
  useEventSalesPace,
  useInventoryMetrics,
} from '@/lib/queries';
import { buildHubMetricsRange } from '../range';
import {
  formatCount,
  formatMxn,
  formatPercentPoints,
  riskLabel,
  riskTone,
} from '../format';
import styles from '@/components/event-workspace/event-workspace.module.scss';

export default function EventAnalyticsPage() {
  const { eventId, event } = useEventWorkspace();
  const range = useMemo(() => buildHubMetricsRange(), []);
  const params = useMemo(
    () => ({ eventId, from: range.from, to: range.to }),
    [eventId, range.from, range.to],
  );

  const accessQuery = useAccessMetrics(params);
  const inventoryQuery = useInventoryMetrics(params);
  const paceQuery = useEventSalesPace(params);

  const paceRow = useMemo(() => {
    const rows = paceQuery.data?.events ?? [];
    return rows.find((row) => row.eventId === eventId) ?? null;
  }, [eventId, paceQuery.data?.events]);

  const inventoryZones = useMemo(() => {
    const zones = inventoryQuery.data?.byZone ?? [];
    return zones.filter((z) => z.eventId === eventId);
  }, [eventId, inventoryQuery.data?.byZone]);

  const loading =
    accessQuery.isPending || inventoryQuery.isPending || paceQuery.isPending;

  return (
    <div className={styles.sectionStack}>
      <PageHeader
        eyebrow="Analítica"
        title={event ? `Métricas — ${event.title}` : 'Analítica del evento'}
        description="Ventana de 30 días. Fuentes: /metrics/access, /metrics/inventory, /metrics/events/sales-pace con eventId."
        actions={
          <Link href={eventWorkspaceHref(eventId, 'hub')}>
            <Button type="button" variant="outline" size="sm">
              Centro de mando
            </Button>
          </Link>
        }
      />

      {loading ? <Skeleton shape="rect" height={140} /> : null}

      {!loading && accessQuery.data ? (
        <div className={styles.kpiGrid} aria-label="Aforo">
          <KpiCard
            label="Entradas"
            value={formatCount(accessQuery.data.entries)}
            hint="Escaneos ENTRY OK"
            tone="success"
          />
          <KpiCard
            label="Dentro ahora"
            value={formatCount(accessQuery.data.currentlyInside)}
            hint="Boletos USED"
            tone="neutral"
          />
          <KpiCard
            label="Check-in"
            value={formatCount(accessQuery.data.ticketsCheckedIn)}
            hint={`${formatCount(accessQuery.data.ticketsSold)} vendidos`}
            tone="neutral"
          />
          <KpiCard
            label="No-show"
            value={formatPercentPoints(accessQuery.data.noShowRate)}
            hint={formatCount(accessQuery.data.ticketsNoShow)}
            tone={accessQuery.data.noShowRate > 25 ? 'warning' : 'neutral'}
          />
        </div>
      ) : null}

      {accessQuery.error ? (
        <EmptyState
          size="sm"
          title="Métricas de acceso no disponibles"
          description={
            accessQuery.error instanceof Error
              ? accessQuery.error.message
              : 'Falló /metrics/access.'
          }
          illustration="error"
          tone="danger"
        />
      ) : null}

      {!loading && paceRow ? (
        <div className={styles.kpiGrid} aria-label="Ritmo de ventas">
          <KpiCard
            label="Ocupación (pace)"
            value={formatPercentPoints(paceRow.occupancyPercent)}
            hint={`${formatCount(paceRow.ticketsSold)} / ${formatCount(paceRow.totalCapacity)}`}
            tone="neutral"
          />
          <KpiCard
            label="Ingreso bruto"
            value={formatMxn(paceRow.grossRevenue)}
            hint={`Riesgo: ${riskLabel(paceRow.riskLevel)}`}
            tone={
              paceRow.riskLevel === 'on_track'
                ? 'success'
                : paceRow.riskLevel === 'watch'
                  ? 'warning'
                  : 'danger'
            }
          />
          <div className={styles.detailList}>
            <div className={styles.detailRow}>
              <dt>Riesgo</dt>
              <dd>
                <Badge tone={riskTone(paceRow.riskLevel)} variant="soft" size="sm">
                  {riskLabel(paceRow.riskLevel)}
                </Badge>
              </dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Días al evento</dt>
              <dd>{formatCount(paceRow.daysUntilEvent)}</dd>
            </div>
          </div>
        </div>
      ) : !loading && !paceQuery.error ? (
        <EmptyState
          size="sm"
          title="Sin fila de ritmo de ventas"
          description="sales-pace no incluyó este eventId en la ventana actual."
          illustration="inbox"
        />
      ) : null}

      {paceQuery.error ? (
        <EmptyState
          size="sm"
          title="Ritmo de ventas no disponible"
          description={
            paceQuery.error instanceof Error
              ? paceQuery.error.message
              : 'Falló /metrics/events/sales-pace.'
          }
          illustration="error"
          tone="danger"
        />
      ) : null}

      {!loading && inventoryZones.length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Zona</th>
                <th>Tier</th>
                <th>Vendidos</th>
                <th>Disponibles</th>
                <th>Disponibilidad</th>
              </tr>
            </thead>
            <tbody>
              {inventoryZones.map((zone) => (
                <tr key={`${zone.offerId}-${zone.zone}`}>
                  <td>{zone.zone}</td>
                  <td>{zone.tierName}</td>
                  <td>{formatCount(zone.soldQuantity)}</td>
                  <td>{formatCount(zone.remainingQuantity)}</td>
                  <td>{formatPercentPoints(zone.availabilityPercent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !loading && !inventoryQuery.error ? (
        <EmptyState
          size="sm"
          title="Sin desglose de inventario por zona"
          description={
            inventoryQuery.data
              ? 'La respuesta de /metrics/inventory no trae zonas para este eventId.'
              : 'Sin datos de inventario en la ventana.'
          }
          illustration="seats"
        />
      ) : null}

      {inventoryQuery.error ? (
        <EmptyState
          size="sm"
          title="Inventario métrico no disponible"
          description={
            inventoryQuery.error instanceof Error
              ? inventoryQuery.error.message
              : 'Falló /metrics/inventory.'
          }
          illustration="error"
          tone="danger"
        />
      ) : null}
    </div>
  );
}
