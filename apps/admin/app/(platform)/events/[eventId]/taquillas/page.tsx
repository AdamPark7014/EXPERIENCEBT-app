'use client';

import { EmptyState, PageHeader, Skeleton, StatusDot } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { useChannelHealth } from '@/lib/queries';
import styles from '@/components/event-workspace/event-workspace.module.scss';

export default function EventTaquillasPage() {
  const { eventId, hub } = useEventWorkspace();
  const healthQuery = useChannelHealth(eventId);

  const channelRows = hub?.channels ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Taquillas"
        title="Canales y taquilla"
        description="Salud desde GET /channels/{eventId}/health y conteos del hub."
      />

      {healthQuery.isPending ? <Skeleton shape="rect" height={120} /> : null}

      {healthQuery.error ? (
        <EmptyState
          title="Salud de canales no disponible"
          description={
            healthQuery.error instanceof Error
              ? healthQuery.error.message
              : 'Falló /channels/{id}/health.'
          }
          illustration="error"
          tone="danger"
        />
      ) : null}

      {healthQuery.data ? (
        <div className={styles.tableWrap} style={{ marginBottom: '1rem' }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Canal</th>
                <th>Estado</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(healthQuery.data).map(([channel, info]) => {
                const status = info.status ?? '—';
                const tone =
                  status === 'healthy' || status === 'ok'
                    ? 'success'
                    : status === 'degraded'
                      ? 'warning'
                      : status === 'down' || status === 'error'
                        ? 'danger'
                        : 'neutral';
                return (
                  <tr key={channel}>
                    <td>{channel}</td>
                    <td>
                      <StatusDot tone={tone} label={status} size="sm" />
                    </td>
                    <td>
                      {[
                        info.orders != null ? `${info.orders} órdenes` : null,
                        info.revenue != null ? `ingreso ${info.revenue}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {channelRows.length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Canal (hub)</th>
                <th>Órdenes</th>
                <th>Ingreso</th>
              </tr>
            </thead>
            <tbody>
              {channelRows.map((row) => (
                <tr key={row.channel}>
                  <td>{row.channel}</td>
                  <td>{row._count}</td>
                  <td>{row._sum.totalAmount ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !healthQuery.isPending && !healthQuery.data ? (
        <EmptyState
          title="Sin datos de taquilla"
          description="El hub no reportó canales y no hay respuesta de health."
          illustration="inbox"
        />
      ) : null}
    </div>
  );
}
