'use client';

import { channelLabel } from '@/lib/event-art';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import {
  Button,
  EmptyState,
  PageHeader,
  SearchInput,
  Skeleton,
  StatusDot,
} from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { ModuleErrorState } from '@/components/event-workspace/modules';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';
import { useBranding, useChannelHealth } from '@/lib/queries';
import styles from '@/components/event-workspace/event-workspace.module.scss';

function taquillaUrl(subdomain: string | undefined): string | null {
  if (!subdomain) return null;
  return `https://taquilla.${subdomain}.experiencebt.com.mx`;
}

function healthTone(status: string) {
  if (status === 'healthy' || status === 'ok') return 'success' as const;
  if (status === 'degraded') return 'warning' as const;
  if (status === 'down' || status === 'error') return 'danger' as const;
  return 'neutral' as const;
}

export default function EventBoxOfficePage() {
  const { eventId, event, hub, hubPending, hubError, refetchHub } = useEventWorkspace();
  const orgId = event?.organization?.id ?? event?.organizationId ?? null;
  const healthQuery = useChannelHealth(eventId);
  const brandingQuery = useBranding(orgId);
  const posUrl = taquillaUrl(brandingQuery.data?.subdomain);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  const channelRows = hub?.channels ?? [];
  const taquillaHub = channelRows.filter((row) =>
    /taquilla|box.?office|pos/i.test(row.channel),
  );
  const hubSource = taquillaHub.length > 0 ? taquillaHub : channelRows;

  const healthEntries = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const entries = Object.entries(healthQuery.data ?? {});
    if (!q) return entries;
    return entries.filter(([channel]) => channel.toLowerCase().includes(q));
  }, [deferredSearch, healthQuery.data]);

  const hubFiltered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return hubSource;
    return hubSource.filter((row) => row.channel.toLowerCase().includes(q));
  }, [deferredSearch, hubSource]);

  return (
    <div className={styles.sectionStack}>
      <PageHeader headingLevel={2}
        title="Operación de taquilla"
        description="Cómo va la venta en taquilla y el enlace para abrir el punto de venta."
        actions={
          <div className={styles.actionsRow}>
            {posUrl ? (
              <a href={posUrl} target="_blank" rel="noreferrer">
                <Button type="button" variant="primary" size="sm">
                  Abrir POS taquilla
                </Button>
              </a>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={healthQuery.isFetching}
              onClick={() => {
                void healthQuery.refetch();
                refetchHub();
              }}
            >
              Actualizar
            </Button>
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
          description="Configura la dirección del cliente en Marca para generar el enlace de taquilla."
          illustration="inbox"
          action={
            <Link href={orgId ? `/clients/${orgId}` : '/settings/branding'}>
              <Button type="button" variant="secondary" size="sm">
                Ir a Marca
              </Button>
            </Link>
          }
        />
      ) : null}

      {(healthQuery.data || hubSource.length > 0) && (
        <SearchInput
          inputSize="sm"
          value={search}
          onValueChange={setSearch}
          placeholder="Filtrar canal…"
        />
      )}

      {healthQuery.isPending || hubPending ? <Skeleton shape="rect" height={120} /> : null}

      {healthQuery.error ? (
        <ModuleErrorState
          title="Salud de canales no disponible"
          error={healthQuery.error}
          onRetry={() => void healthQuery.refetch()}
        />
      ) : null}

      {hubError ? (
        <ModuleErrorState
          title="Hub del evento no disponible"
          error={hubError}
          onRetry={refetchHub}
        />
      ) : null}

      {healthQuery.data ? (
        healthEntries.length === 0 ? (
          <EmptyState
            size="sm"
            title="Sin coincidencias en salud"
            description="Ningún canal de health coincide con el filtro."
            illustration="inbox"
          />
        ) : (
          <div className={styles.tableWrap}>
            <table className={moduleStyles.tableDense}>
              <thead>
                <tr>
                  <th>Canal</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {healthEntries.map(([channel, info]) => {
                  const status = info.status ?? '—';
                  return (
                    <tr key={channel}>
                      <td>{channel}</td>
                      <td>
                        <StatusDot tone={healthTone(status)} label={status} size="sm" />
                      </td>
                      <td>
                        {[
                          info.orders != null ? `${info.orders} ${info.orders === 1 ? 'orden' : 'órdenes'}` : null,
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
        )
      ) : null}

      {hubFiltered.length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={moduleStyles.tableDense}>
            <thead>
              <tr>
                <th>Canal (hub)</th>
                <th>Órdenes</th>
                <th>Ingreso</th>
              </tr>
            </thead>
            <tbody>
              {hubFiltered.map((row) => (
                <tr key={row.channel}>
                  <td>{channelLabel(row.channel)}</td>
                  <td>{row._count}</td>
                  <td>{row._sum.totalAmount ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !healthQuery.isPending && !hubPending && !healthQuery.data ? (
        <EmptyState
          title="Sin datos de taquilla"
          description="El hub no reportó canales y no hay respuesta de health."
          illustration="inbox"
        />
      ) : null}
    </div>
  );
}
