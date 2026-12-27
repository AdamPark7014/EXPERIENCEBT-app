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
  ok: 'OK',
  warn: 'Observar',
  critical: 'Crítico',
  'no-network': 'Sin red',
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
      header: 'Venue',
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
      header: 'Secciones',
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
      header: 'Vaciado (min)',
      width: 130,
      sortValue: (r) => r.clearanceMinutes ?? -1,
      render: (r) =>
        r.clearanceMinutes == null ? '—' : formatCount(Math.round(r.clearanceMinutes)),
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
        'venue',
        'status',
        'sections',
        'unreachable',
        'seats_with_path',
        'seats_without_path',
        'clearance_min',
        'reason',
      ];
      const rows = venues.map((v) => [
        v.venueName,
        v.status,
        v.sections,
        v.unreachable,
        v.seatsWithPath,
        v.seatsWithoutPath,
        v.clearanceMinutes ?? '',
        v.statusReason,
      ]);
      downloadBlob(
        tenantExportFilename(brand.dataBrand, 'egress-overview'),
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
        title="Egress y cumplimiento"
        description="Cómo circula y se vacía cada recinto. Complementa el reporte de entradas y salidas del público."
        actions={
          <div className={styles.actions}>
            <Button variant="secondary" size="sm" onClick={exportCsv} loading={exporting} disabled={!venues.length}>
              Exportar CSV
            </Button>
            <Link href="/reports#attendance" className={styles.scannerCta}>
              Ver acceso in/out
            </Link>
          </div>
        }
      />

      {exportError && (
        <p role="alert" className={styles.muted}>
          {exportError}
        </p>
      )}

      {overview.isLoading && <QueryLoading label="Analizando circulación…" />}
      {overview.isError && (
        <QueryError error={overview.error} onRetry={() => overview.refetch()} />
      )}

      {counts && (
        <div className={styles.statStrip} data-kpi-strip role="group" aria-label="Resumen egress">
          <KpiCard label="OK" value={formatCount(counts.ok)} tone="success" />
          <KpiCard label="Observar" value={formatCount(counts.warn)} tone="warning" />
          <KpiCard label="Crítico" value={formatCount(counts.critical)} tone="danger" />
          <KpiCard
            label="Sin mapa / red"
            value={formatCount(counts.empty + counts.noNetwork)}
            tone="neutral"
          />
        </div>
      )}

      <Section title="Venues" description="Estado de egress por recinto de la organización.">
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
              title="Sin venues para analizar"
              description="Cuando haya layouts con secciones, verás el estado de vaciado aquí. Mientras tanto, registra accesos del público en el escáner."
              action={
                <Link href="/scanner" className={styles.scannerCta}>
                  Abrir escáner
                </Link>
              }
              secondaryAction={
                <Link href="/venues" className={styles.muted}>
                  Ir a venues
                </Link>
              }
            />
          )
        )}
      </Section>
    </div>
  );
}
