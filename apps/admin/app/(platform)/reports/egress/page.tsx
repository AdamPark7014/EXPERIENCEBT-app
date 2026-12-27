'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, EmptyState } from '@boletera/ui';
import { DataTable, type DataTableColumn } from '@boletera/ui/src/components/DataTable';
import { KpiCard } from '@boletera/ui/src/components/KpiCard';
import { PageHeader } from '@boletera/ui/src/components/PageHeader';
import { Section } from '@boletera/ui/src/components/Section';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { useEgressOverview } from '@/lib/queries/venues';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { downloadBlob, toCsv } from '../_lib/download';
import { formatCount, tenantExportFilename } from '../_lib/format';
import type { EgressOverviewVenue } from '@/lib/platform-api';
import styles from '../reports.module.scss';

const STATUS_TONE: Record<
  EgressOverviewVenue['status'],
  'success' | 'warning' | 'danger' | 'neutral' | 'info'
> = {
  ok: 'success',
  warn: 'warning',
  critical: 'danger',
  'no-network': 'info',
  empty: 'neutral',
};

const STATUS_LABEL: Record<EgressOverviewVenue['status'], string> = {
  ok: 'En orden',
  warn: 'Por revisar',
  critical: 'Urgente',
  'no-network': 'Faltan pasillos',
  empty: 'Sin mapa',
};

export default function EgressReportsPage() {
  const brand = useSurfaceBrand();
  const overview = useEgressOverview();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const venues = overview.data?.venues ?? [];
  const counts = overview.data?.counts;

  const columns: DataTableColumn<EgressOverviewVenue>[] = [
    {
      key: 'venueName',
      header: 'Recinto',
      width: 220,
      sortValue: (r) => r.venueName,
      render: (r) => r.venueName,
    },
    {
      key: 'status',
      header: 'Estado',
      width: 130,
      sortValue: (r) => r.status,
      render: (r) => (
        <Badge tone={STATUS_TONE[r.status]} size="sm">
          {STATUS_LABEL[r.status]}
        </Badge>
      ),
    },
    {
      key: 'sections',
      header: 'Zonas',
      width: 110,
      sortValue: (r) => r.sections,
      render: (r) => formatCount(r.sections),
    },
    {
      key: 'unreachable',
      header: 'Sin salida',
      width: 120,
      sortValue: (r) => r.unreachable,
      render: (r) => formatCount(r.unreachable),
    },
    {
      key: 'clearance',
      header: 'Se vacía en',
      width: 130,
      sortValue: (r) => r.clearanceMinutes ?? -1,
      render: (r) =>
        r.clearanceMinutes == null ? '—' : `${formatCount(Math.round(r.clearanceMinutes))} min`,
    },
    {
      key: 'reason',
      header: 'Detalle',
      width: 280,
      render: (r) => <span className={styles.muted}>{r.statusReason || '—'}</span>,
    },
  ];

  function exportCsv() {
    setExporting(true);
    setExportError('');
    try {
      const headers = [
        'Recinto',
        'Estado',
        'Zonas',
        'Zonas sin salida',
        'Asientos con salida',
        'Asientos sin salida',
        'Minutos en vaciarse',
        'Detalle',
      ];
      const rows = venues.map((v) => [
        v.venueName,
        STATUS_LABEL[v.status],
        v.sections,
        v.unreachable,
        v.seatsWithPath,
        v.seatsWithoutPath,
        v.clearanceMinutes ?? '',
        v.statusReason,
      ]);
      downloadBlob(
        tenantExportFilename(brand.dataBrand, 'salida-del-publico'),
        new Blob([toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }),
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'No se pudo exportar');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title="Salida del público"
        description="En cuánto se vacía cada recinto y qué zonas se quedan sin salida, según su mapa."
        actions={
          <div className={styles.actions}>
            <Button variant="secondary" size="sm" onClick={exportCsv} loading={exporting} disabled={!venues.length}>
              Descargar para Excel
            </Button>
            <Link href="/reports#attendance" className={styles.scannerCta}>
              Ver entradas y salidas
            </Link>
          </div>
        }
      />

      {exportError && (
        <p role="alert" className={styles.muted}>
          {exportError}
        </p>
      )}

      {overview.isLoading && <QueryLoading label="Revisando los recintos…" />}
      {overview.isError && (
        <QueryError error={overview.error} onRetry={() => overview.refetch()} />
      )}

      {counts && (
        <div className={styles.statStrip} data-kpi-strip role="group" aria-label="Resumen de salidas">
          <KpiCard label="En orden" value={formatCount(counts.ok)} tone="success" />
          <KpiCard label="Por revisar" value={formatCount(counts.warn)} tone="warning" />
          <KpiCard label="Urgentes" value={formatCount(counts.critical)} tone="danger" />
          <KpiCard
            label="Falta su mapa"
            value={formatCount(counts.empty + counts.noNetwork)}
            tone="neutral"
          />
        </div>
      )}

      <Section title="Recintos">
        {venues.length > 0 ? (
          <DataTable
            label="Salidas por recinto"
            columns={columns}
            data={venues}
            rowKey={(r) => r.venueId}
            defaultSort={{ key: 'status', direction: 'asc' }}
          />
        ) : (
          overview.data && (
            <EmptyState
              size="sm"
              tone="neutral"
              illustration="inbox"
              title="Aún no hay recintos con mapa"
              description="Cuando un recinto tenga su mapa con zonas, aquí verás en cuánto se vacía."
              action={
                <Link href="/scanner" className={styles.scannerCta}>
                  Abrir escáner
                </Link>
              }
              secondaryAction={
                <Link href="/recintos" className={styles.muted}>
                  Ver recintos
                </Link>
              }
            />
          )
        )}
      </Section>
    </div>
  );
}
