'use client';

import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, SegmentedControl, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { ShellIcon } from '@/components/shell/icons';
import { useAccessMetrics } from '@/lib/queries';
import { useSession } from '@/lib/use-session';

type RangeKey = 'today' | '7d' | '30d';

const RANGE_OPTIONS = [
  { value: 'today', label: 'Hoy' },
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
] as const;

function rangeIso(key: RangeKey): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to);
  if (key === 'today') {
    from.setHours(0, 0, 0, 0);
  } else if (key === '7d') {
    from.setDate(from.getDate() - 7);
  } else {
    from.setDate(from.getDate() - 30);
  }
  return { from: from.toISOString(), to: to.toISOString() };
}

/**
 * PROMOTER (and ops) read-only access informes via GET /metrics/access.
 * No scanner, zones, or gate controls.
 */
export default function AccessReportsPage() {
  const { organizationId } = useSession();
  const [range, setRange] = useState<RangeKey>('30d');
  const iso = useMemo(() => rangeIso(range), [range]);
  const access = useAccessMetrics({
    organizationId: organizationId ?? undefined,
    from: iso.from,
    to: iso.to,
  });
  const data = access.data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: '42rem' }}>
      <PageHeader
        eyebrow="Informes de acceso"
        title="Reportes de acceso"
        description="Entradas, salidas y presencia. Solo consulta — la puerta la opera el personal interno."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Informes de acceso' },
        ]}
        actions={
          <SegmentedControl
            value={range}
            onChange={(value) => setRange(value as RangeKey)}
            options={[...RANGE_OPTIONS]}
            aria-label="Periodo"
          />
        }
      />

      {access.isLoading && !data ? (
        <div aria-busy="true" role="status" style={{ display: 'grid', gap: '0.75rem' }}>
          <Skeleton height={88} />
          <Skeleton height={88} />
          <span className="sr-only">Cargando métricas de acceso…</span>
        </div>
      ) : null}

      {access.isError && !data ? (
        <QueryError error={access.error} onRetry={() => void access.refetch()} />
      ) : null}

      {data ? (
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(9rem, 1fr))',
            gap: '0.75rem',
            margin: 0,
          }}
        >
          <div>
            <dt style={{ opacity: 0.7, fontSize: '0.85rem' }}>Entradas</dt>
            <dd style={{ margin: 0, fontSize: '1.75rem', fontWeight: 600 }}>{data.entries}</dd>
          </div>
          <div>
            <dt style={{ opacity: 0.7, fontSize: '0.85rem' }}>Salidas</dt>
            <dd style={{ margin: 0, fontSize: '1.75rem', fontWeight: 600 }}>{data.exits}</dd>
          </div>
          <div>
            <dt style={{ opacity: 0.7, fontSize: '0.85rem' }}>Dentro ahora</dt>
            <dd style={{ margin: 0, fontSize: '1.75rem', fontWeight: 600 }}>
              {data.currentlyInside}
            </dd>
          </div>
          <div>
            <dt style={{ opacity: 0.7, fontSize: '0.85rem' }}>Check-ins</dt>
            <dd style={{ margin: 0, fontSize: '1.75rem', fontWeight: 600 }}>
              {data.ticketsCheckedIn}
            </dd>
          </div>
        </dl>
      ) : null}

      {!access.isLoading && !access.isError && !data ? (
        <EmptyState
          title="Sin datos de acceso en el periodo"
          description="Cuando haya escaneos verás los KPIs aquí. Los reportes de ventas siguen en Ventas → Reportes."
          visual={<ShellIcon name="reports" size={28} />}
        />
      ) : null}
    </div>
  );
}
