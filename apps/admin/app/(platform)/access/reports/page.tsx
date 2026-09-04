'use client';

import { useMemo, useState } from 'react';
import { Button, EmptyState, PageHeader, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { downloadBlob, toCsv } from '@/app/(platform)/reports/_lib/download';
import {
  RANGE_OPTIONS,
  formatCount,
  formatPercent,
  metricsRangeIso,
} from '@/app/(platform)/reports/_lib/format';
import type { MetricsRangeKey } from '@/app/(platform)/reports/_lib/types';
import { useAccessMetrics } from '@/lib/queries/metrics';
import { useSession } from '@/lib/use-session';
import { useSurfaceBrand } from '@/lib/surface-brand';
import styles from './access-reports.module.scss';

/**
 * Superficie PROMOTOR / organizador DEMO: información de acceso + descarga CSV.
 * Sin escáner, sin edición de zonas, sin forzar entrada ni control de puertas.
 * El personal interno (ADMIN/SUPER_ADMIN/SCANNER) opera en /scanner y /access.
 */
export default function AccessReportsPage() {
  const { organizationId } = useSession();
  const brand = useSurfaceBrand();
  const [range, setRange] = useState<MetricsRangeKey>('30d');
  const rangeIso = useMemo(() => metricsRangeIso(range), [range]);

  const access = useAccessMetrics({
    organizationId: organizationId ?? undefined,
    from: rangeIso.from,
    to: rangeIso.to,
  });

  const data = access.data;
  const hasScans = Boolean(data && data.ticketsCheckedIn > 0);

  function downloadReport() {
    if (!data) return;
    const headers = ['metrica', 'valor'];
    const rows = [
      ['tickets_vendidos', data.ticketsSold],
      ['tickets_checkin', data.ticketsCheckedIn],
      ['tickets_noshow', data.ticketsNoShow],
      ['tasa_noshow_pct', data.noShowRate],
    ];
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      `informe-acceso-${brand.dataBrand}-${range}-${stamp}.csv`,
      new Blob([toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }),
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Información · acceso"
        title="Informes de acceso"
        description="Check-ins y no-shows. Solo consulta y descarga — la operación de puerta la hace el personal interno."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Informes de acceso' },
        ]}
        actions={
          <div className={styles.headerActions}>
            <label className={styles.srOnly} htmlFor="access-reports-range">
              Periodo del informe
            </label>
            <select
              id="access-reports-range"
              className={styles.rangeSelect}
              value={range}
              onChange={(event) => setRange(event.target.value as MetricsRangeKey)}
            >
              {RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="secondary"
              onClick={downloadReport}
              disabled={!data || access.isLoading}
            >
              Descargar CSV
            </Button>
          </div>
        }
      />

      {access.isError ? (
        <QueryError error={access.error} onRetry={() => void access.refetch()} />
      ) : access.isLoading && !data ? (
        <div className={styles.kpis} aria-busy="true">
          <Skeleton shape="rect" height={96} />
          <Skeleton shape="rect" height={96} delay={40} />
          <Skeleton shape="rect" height={96} delay={80} />
        </div>
      ) : !hasScans ? (
        <EmptyState
          title="Sin lecturas en este periodo"
          description="Cuando el personal interno valide entradas, verás KPIs y podrás descargar el informe."
        />
      ) : (
        <dl className={styles.kpis}>
          <div className={styles.kpi}>
            <dt>Check-ins</dt>
            <dd>{formatCount(data?.ticketsCheckedIn)}</dd>
          </div>
          <div className={styles.kpi}>
            <dt>Vendidos</dt>
            <dd>{formatCount(data?.ticketsSold)}</dd>
          </div>
          <div className={styles.kpi}>
            <dt>No-show</dt>
            <dd>{formatPercent(data?.noShowRate)}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
