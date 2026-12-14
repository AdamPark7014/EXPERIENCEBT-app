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
import { useChannelHealth } from '@/lib/queries';
import styles from '@/components/event-workspace/event-workspace.module.scss';

function healthTone(status: string) {
  if (status === 'healthy' || status === 'ok') return 'success' as const;
  if (status === 'degraded') return 'warning' as const;
  if (status === 'down' || status === 'error') return 'danger' as const;
  return 'neutral' as const;
}

export default function EventChannelsPage() {
  const { eventId, hub, hubPending, hubError, refetchHub } = useEventWorkspace();
  const healthQuery = useChannelHealth(eventId);
  const channelRows = hub?.channels ?? [];
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  const healthEntries = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const entries = Object.entries(healthQuery.data ?? {});
    if (!q) return entries;
    return entries.filter(([channel]) => channel.toLowerCase().includes(q));
  }, [deferredSearch, healthQuery.data]);

  const hubFiltered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return channelRows;
    return channelRows.filter((row) => row.channel.toLowerCase().includes(q));
  }, [channelRows, deferredSearch]);

  return (
    <div className={styles.sectionStack}>
      <PageHeader
        title="Canales del evento"
        description="Conteos del hub y salud GET /channels/{eventId}/health. La asignación multi-canal se edita en el centro de mando."
        actions={
          <div className={styles.actionsRow}>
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
            <Link href={eventWorkspaceHref(eventId, 'hub')}>
              <Button type="button" variant="outline" size="sm">
                Configurar en centro de mando
              </Button>
            </Link>
          </div>
        }
      />

      {(healthQuery.data || channelRows.length > 0) && (
        <SearchInput
          inputSize="sm"
          value={search}
          onValueChange={setSearch}
          placeholder="Filtrar canal…"
        />
      )}

      {healthQuery.isPending || hubPending ? <Skeleton shape="rect" height={100} /> : null}

      {healthQuery.error ? (
        <ModuleErrorState
          title="Salud no disponible"
          error={healthQuery.error}
          onRetry={() => void healthQuery.refetch()}
        />
      ) : null}

      {hubError ? (
        <ModuleErrorState title="Hub no disponible" error={hubError} onRetry={refetchHub} />
      ) : null}

      {healthQuery.data && Object.keys(healthQuery.data).length > 0 ? (
        healthEntries.length === 0 ? (
          <EmptyState
            size="sm"
            title="Sin coincidencias en salud"
            description="Ningún canal coincide con el filtro."
            illustration="inbox"
          />
        ) : (
          <div className={styles.tableWrap}>
            <table className={moduleStyles.tableDense}>
              <thead>
                <tr>
                  <th>Canal</th>
                  <th>Salud</th>
                  <th>Órdenes (health)</th>
                  <th>Ingreso (health)</th>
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
                      <td>{info.orders ?? '—'}</td>
                      <td>{info.revenue ?? '—'}</td>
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
