'use client';

import Link from 'next/link';
import { Button, EmptyState, PageHeader, Skeleton, StatusDot } from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { useBranding, useChannelHealth } from '@/lib/queries';
import styles from '@/components/event-workspace/event-workspace.module.scss';

function taquillaUrl(subdomain: string | undefined): string | null {
  if (!subdomain) return null;
  return `https://taquilla.${subdomain}.experiencebt.com.mx`;
}

export default function EventBoxOfficePage() {
  const { eventId, hub } = useEventWorkspace();
  const healthQuery = useChannelHealth(eventId);
  const brandingQuery = useBranding();
  const posUrl = taquillaUrl(brandingQuery.data?.subdomain);
  const channelRows = hub?.channels ?? [];
  const taquillaHub = channelRows.filter((row) =>
    /taquilla|box.?office|pos/i.test(row.channel),
  );

  return (
    <div className={styles.sectionStack}>
      <PageHeader
        eyebrow="Taquillas"
        title="Operación de taquilla"
        description="Salud GET /channels/{eventId}/health y conteos del hub. El POS vive en el host taquilla.*"
        actions={
          <div className={styles.actionsRow}>
            {posUrl ? (
              <a href={posUrl} target="_blank" rel="noreferrer">
                <Button type="button" variant="primary" size="sm">
                  Abrir POS taquilla
                </Button>
              </a>
            ) : null}
            <Link href={eventWorkspaceHref(eventId, 'channels')}>
              <Button type="button" variant="outline" size="sm">
                Ver canales
              </Button>
            </Link>
          </div>
        }
      />

      {!posUrl && !brandingQuery.isPending ? (
        <EmptyState
          size="sm"
          title="Sin subdomain de taquilla"
          description="Configura el subdomain del tenant en Marca para generar el enlace al POS."
          illustration="inbox"
          action={
            <Link href="/settings/branding">
              <Button type="button" variant="secondary" size="sm">
                Ir a Marca
              </Button>
            </Link>
          }
        />
      ) : null}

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
        <div className={styles.tableWrap}>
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

      {taquillaHub.length > 0 || channelRows.length > 0 ? (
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
              {(taquillaHub.length > 0 ? taquillaHub : channelRows).map((row) => (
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
