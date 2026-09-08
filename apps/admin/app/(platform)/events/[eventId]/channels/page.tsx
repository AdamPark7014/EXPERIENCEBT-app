'use client';

import Link from 'next/link';
import { Button, EmptyState, PageHeader, Skeleton, StatusDot } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { useChannelHealth } from '@/lib/queries';
import styles from '@/components/event-workspace/event-workspace.module.scss';

export default function EventChannelsPage() {
  const { eventId, hub } = useEventWorkspace();
  const healthQuery = useChannelHealth(eventId);
  const channelRows = hub?.channels ?? [];

  return (
    <div className={styles.sectionStack}>
      <PageHeader
        eyebrow="Canales"
        title="Canales del evento"
        description="Conteos del hub y salud GET /channels/{eventId}/health. La asignación multi-canal se edita en el centro de mando."
        actions={
          <Link href={eventWorkspaceHref(eventId, 'hub')}>
            <Button type="button" variant="outline" size="sm">
              Configurar en centro de mando
            </Button>
          </Link>
        }
      />

      {healthQuery.isPending ? <Skeleton shape="rect" height={100} /> : null}

      {healthQuery.error ? (
        <EmptyState
          title="Salud no disponible"
          description={
            healthQuery.error instanceof Error
              ? healthQuery.error.message
              : 'Falló /channels/{id}/health.'
          }
          illustration="error"
          tone="danger"
        />
      ) : null}

      {healthQuery.data && Object.keys(healthQuery.data).length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Canal</th>
                <th>Salud</th>
                <th>Órdenes (health)</th>
                <th>Ingreso (health)</th>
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
                    <td>{info.orders ?? '—'}</td>
                    <td>{info.revenue ?? '—'}</td>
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
          title="Sin canales reportados"
          description="El hub no devolvió desglose por canal para este evento."
          illustration="inbox"
          action={
            <Link href={eventWorkspaceHref(eventId, 'hub')}>
              <Button type="button" variant="secondary" size="sm">
                Abrir centro de mando
              </Button>
            </Link>
          }
        />
      ) : null}
    </div>
  );
}
