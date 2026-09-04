'use client';

import Link from 'next/link';
import { Badge, Button, EmptyState } from '@boletera/ui';
import { DataTable, type DataTableColumn } from '@boletera/ui/src/components/DataTable';
import { KpiCard } from '@boletera/ui/src/components/KpiCard';
import { Section } from '@boletera/ui/src/components/Section';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { canOperateAccess } from '@/lib/access-roles';
import { useAccessMetrics } from '@/lib/queries/metrics';
import { useSession } from '@/lib/use-session';
import { downloadBlob, toCsv } from './_lib/download';
import { formatCount, formatPercent, tenantExportFilename } from './_lib/format';
import type { MetricsRangeKey } from './_lib/types';
import styles from './reports.module.scss';

type ZoneRow = {
  key: string;
  label: string;
  entries: number;
  exits: number;
  net: number;
  percentOfTotal?: number;
};

type Props = {
  rangeKey: MetricsRangeKey;
  rangeIso: { from: string; to: string };
  organizationId: string | null;
  brandId: string;
};

function emptyAttendance(title: string, description: string, showScanner: boolean) {
  return (
    <EmptyState
      size="sm"
      tone="neutral"
      illustration="inbox"
      title={title}
      description={description}
      action={
        showScanner ? (
          <Link href="/scanner" className={styles.scannerCta}>
            Abrir escáner
          </Link>
        ) : (
          <Link href="/access/reports" className={styles.scannerCta}>
            Ver informes de acceso
          </Link>
        )
      }
    />
  );
}

export function AttendanceSection({ rangeKey, rangeIso, organizationId, brandId }: Props) {
  const { role } = useSession();
  const showScanner = canOperateAccess(role);
  const access = useAccessMetrics({
    organizationId: organizationId ?? undefined,
    from: rangeIso.from,
    to: rangeIso.to,
  });

  const data = access.data;
  const hasScans = Boolean(data && (data.entries > 0 || data.exits > 0 || data.ticketsCheckedIn > 0));
  const zoneRows: ZoneRow[] =
    data?.trafficByAccessPoint.rows
      .filter((row) => row.key !== 'Sin zona')
      .map((row) => ({
        key: row.key,
        label: row.label || row.key,
        entries: row.value,
        exits: row.secondaryValue ?? 0,
        net: row.value - (row.secondaryValue ?? 0),
        percentOfTotal: row.percentOfTotal,
      })) ?? [];
  const showZones = zoneRows.length > 0;

  const zoneColumns: DataTableColumn<ZoneRow>[] = [
    {
      key: 'label',
      header: 'Zona',
      width: 200,
      sortValue: (r) => r.label,
      render: (r) => r.label,
    },
    {
      key: 'entries',
      header: 'Entradas',
      width: 120,
      sortValue: (r) => r.entries,
      render: (r) => formatCount(r.entries),
    },
    {
      key: 'exits',
      header: 'Salidas',
      width: 120,
      sortValue: (r) => r.exits,
      render: (r) => formatCount(r.exits),
    },
    {
      key: 'net',
      header: 'Neto',
      width: 110,
      sortValue: (r) => r.net,
      render: (r) => formatCount(r.net),
    },
    {
      key: 'share',
      header: '% entradas',
      width: 120,
      sortValue: (r) => r.percentOfTotal ?? 0,
      render: (r) => formatPercent(r.percentOfTotal),
    },
  ];

  function exportAccessCsv() {
    if (!data) return;
    const headers = ['zona', 'entradas', 'salidas', 'neto', 'pct_entradas'];
    const rows =
      zoneRows.length > 0
        ? zoneRows.map((r) => [r.label, r.entries, r.exits, r.net, r.percentOfTotal ?? ''])
        : [['total', data.entries, data.exits, data.entries - data.exits, 100]];
    downloadBlob(
      tenantExportFilename(brandId, 'acceso', rangeKey),
      new Blob([toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }),
    );
  }

  return (
    <Section
      id="attendance"
      title="Asistencia y acceso"
      description="Entradas, salidas y tráfico por zona. Los conteos salen de escaneos reales — sin inventar asistencia."
      actions={
        <div className={styles.actions}>
          <Badge tone="success" variant="outline" size="sm">
            En vivo
          </Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={exportAccessCsv}
            disabled={!data || !hasScans}
          >
            Exportar acceso
          </Button>
        </div>
      }
    >
      {access.isLoading && <QueryLoading label="Calculando accesos…" />}
      {access.isError && (
        <QueryError error={access.error} onRetry={() => access.refetch()} />
      )}

      {data && (
        <>
          <div className={styles.statStrip} role="group" aria-label="Conteos de acceso">
            <KpiCard label="Entradas" value={formatCount(data.entries)} tone="success" />
            <KpiCard label="Salidas" value={formatCount(data.exits)} tone="info" />
            <KpiCard
              label="Dentro ahora"
              value={formatCount(data.currentlyInside)}
              hint={`${formatCount(data.ticketsCheckedIn)} con check-in · ${formatCount(data.ticketsNoShow)} no-show`}
            />
            <KpiCard
              label="No-show"
              value={formatPercent(data.noShowRate)}
              tone={data.noShowRate > 35 ? 'danger' : data.noShowRate > 20 ? 'warning' : 'neutral'}
              hint={`${formatCount(data.ticketsSold)} boletos vendidos`}
            />
          </div>

          {!hasScans ? (
            emptyAttendance(
              'Sin entradas ni salidas en el periodo',
              showScanner
                ? 'Abre el escáner, elige Entrada o Salida y valida el primer QR. Aquí verás conteos claros in/out.'
                : 'Cuando el personal interno registre accesos, aquí verás entradas, salidas y presencia.',
              showScanner,
            )
          ) : showZones ? (
            <DataTable
              label="Tráfico por zona"
              columns={zoneColumns}
              data={zoneRows}
              rowKey={(r) => r.key}
              defaultSort={{ key: 'entries', direction: 'desc' }}
            />
          ) : (
            <p className={styles.muted}>
              Hay {formatCount(data.entries)} entradas y {formatCount(data.exits)} salidas, pero
              aún no hay zonas de acceso etiquetadas.
              {showScanner
                ? ' Asigna una zona en el escáner para ver el desglose.'
                : ' El personal de piso etiqueta la zona al escanear.'}
            </p>
          )}
        </>
      )}
    </Section>
  );
}
