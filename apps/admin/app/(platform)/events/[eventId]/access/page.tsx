'use client';

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  EmptyState,
  FilterBar,
  PageHeader,
  type FilterDefinition,
  type FilterSelection,
} from '@boletera/ui';
import { motivoLectura } from '@boletera/shared';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import {
  ModuleErrorState,
  ModuleTableSkeleton,
} from '@/components/event-workspace/modules';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';
import { ZonesManager } from '@/components/access/ZonesManager';
import { useAccessScans } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import styles from '@/components/event-workspace/event-workspace.module.scss';

const LIMIT_OPTIONS = [50, 100, 200] as const;

/** Lo que llega de la API en inglés se dice en español (sin jerga en el panel). */
function directionLabel(direction: string | null | undefined): string {
  if (direction === 'ENTRY') return 'Entrada';
  if (direction === 'EXIT') return 'Salida';
  return '—';
}

function channelLabel(channel: string | null | undefined): string {
  switch ((channel ?? '').toUpperCase()) {
    case 'ADMIN': return 'Panel';
    case 'WEB': return 'Web';
    case 'API': return 'App de acceso';
    case 'TAQUILLA': return 'Taquilla';
    case '': return '—';
    default: return channel ?? '—';
  }
}

export default function EventAccessPage() {
  const { eventId, event } = useEventWorkspace();
  const { can } = useSession();
  const [limit, setLimit] = useState<(typeof LIMIT_OPTIONS)[number]>(50);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState<FilterSelection>({});

  const scansQuery = useAccessScans({ eventId, limit });
  const scans = scansQuery.data?.scans ?? [];

  const resultFilter = filters.result;
  const directionFilter = filters.direction;

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return scans.filter((scan) => {
      if (resultFilter?.length) {
        const key = scan.success ? 'ok' : 'fail';
        if (!resultFilter.includes(key)) return false;
      }
      if (directionFilter?.length) {
        const dir = scan.direction ?? 'NONE';
        if (!directionFilter.includes(dir)) return false;
      }
      if (!q) return true;
      return (
        scan.ticketCode.toLowerCase().includes(q) ||
        (scan.scannedByName || scan.scannedBy).toLowerCase().includes(q) ||
        (scan.zoneName?.toLowerCase().includes(q) ?? false) ||
        (!scan.success && motivoLectura(scan.reason).toLowerCase().includes(q))
      );
    });
  }, [deferredSearch, directionFilter, resultFilter, scans]);

  const filterDefs: FilterDefinition[] = useMemo(() => {
    const ok = scans.filter((s) => s.success).length;
    const fail = scans.length - ok;
    const dirs = new Map<string, number>();
    for (const scan of scans) {
      const key = scan.direction ?? 'NONE';
      dirs.set(key, (dirs.get(key) ?? 0) + 1);
    }
    return [
      {
        id: 'result',
        label: 'Resultado',
        multiple: true,
        options: [
          { value: 'ok', label: 'Admitido', count: ok },
          { value: 'fail', label: 'Rechazado', count: fail },
        ],
      },
      {
        id: 'direction',
        label: 'Sentido',
        multiple: true,
        options: [...dirs.entries()].map(([value, count]) => ({
          value,
          label: directionLabel(value === 'NONE' ? null : value),
          count,
        })),
      },
    ];
  }, [scans]);

  return (
    <div>
      <PageHeader bordered={false} headingLevel={2}
        title="Escaneos"
        description="Cada lectura en la puerta, la más reciente primero."
        actions={
          <div className={styles.actionsRow}>
            {/* Una acción principal (abrir el escáner); actualizar queda como secundaria. */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={scansQuery.isFetching}
              onClick={() => void scansQuery.refetch()}
            >
              Actualizar
            </Button>
            <Link href="/scanner">
              <Button type="button" variant="primary" size="sm">
                Abrir escáner
              </Button>
            </Link>
          </div>
        }
      />

      {scansQuery.isPending ? (
        <ModuleTableSkeleton rows={10} />
      ) : scansQuery.error ? (
        <ModuleErrorState
          title="No se pudieron cargar los accesos"
          error={scansQuery.error}
          onRetry={() => void scansQuery.refetch()}
        />
      ) : scans.length === 0 ? (
        <EmptyState
          title="La puerta todavía no registra lecturas"
          description="Cada boleto escaneado aparece aquí al momento, con quién lo escaneó, su zona y el resultado."
          illustration="inbox"
        />
      ) : (
        <>
          <div className={`${moduleStyles.toolbar} ${styles.filtros}`}>
            <FilterBar
              className={moduleStyles.toolbarGrow}
              filters={filterDefs}
              value={filters}
              onChange={setFilters}
              search={{
                value: search,
                onChange: setSearch,
                placeholder: 'Buscar boleto, persona, zona…',
              }}
            />
            <div className={styles.actionsRow}>
              {LIMIT_OPTIONS.map((value) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={limit === value ? 'secondary' : 'outline'}
                  onClick={() => setLimit(value)}
                >
                  {value}
                </Button>
              ))}
            </div>
          </div>

          <p className={moduleStyles.toolbarMeta}>
            Mostrando {filtered.length} de {scans.length} escaneos (máximo {limit})
          </p>

          {filtered.length === 0 ? (
            <EmptyState
              size="sm"
              title="Sin coincidencias"
              description="Ajusta la búsqueda o los filtros."
              illustration="inbox"
            />
          ) : (
            <div className={`${styles.tableWrap} ${styles.lecturasMarco}`}>
              <table className={`${moduleStyles.tableDense} ${styles.lecturas}`}>
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Resultado</th>
                    <th>Sentido</th>
                    <th>Zona</th>
                    <th>Boleto</th>
                    <th>Quién escaneó</th>
                    <th>Origen</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((scan) => (
                    <tr key={scan.id}>
                      <td>
                        {new Date(scan.scannedAt).toLocaleString('es-MX', {
                          dateStyle: 'short',
                          timeStyle: 'medium',
                          timeZone: 'America/Mexico_City',
                        })}
                      </td>
                      <td>
                        <Badge
                          tone={scan.success ? 'success' : 'danger'}
                          variant="soft"
                          size="sm"
                        >
                          {scan.success ? 'Admitido' : motivoLectura(scan.reason)}
                        </Badge>
                      </td>
                      <td>{directionLabel(scan.direction)}</td>
                      <td>{scan.zoneName ?? '—'}</td>
                      <td className={moduleStyles.mono}>{scan.ticketCode}</td>
                      <td>{scan.scannedByName || scan.scannedBy}</td>
                      <td>{channelLabel(scan.channel)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Aquí se cambian también desde la consola, que no tiene un recinto activo. */}
      {can('access:manage') && event?.venueId ? (
        <div className={styles.zonas}>
          <ZonesManager venueId={event.venueId} title="Zonas de acceso" />
        </div>
      ) : null}
    </div>
  );
}
