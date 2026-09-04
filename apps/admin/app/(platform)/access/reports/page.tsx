'use client';

import { useMemo, useState } from 'react';
import { Badge, Button, EmptyState, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { canOperateAccess } from '@/lib/access-roles';
import {
  downloadAccessScanReport,
  useAccessScanFilters,
} from '@/lib/queries/access-scan-reports';
import { useAccessMetrics } from '@/lib/queries/metrics';
import { useSession } from '@/lib/use-session';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { downloadBlob, toCsv } from '../../reports/_lib/download';
import {
  RANGE_OPTIONS,
  formatCount,
  formatPercent,
  metricsRangeIso,
  tenantExportFilename,
  tenantExportSlug,
} from '../../reports/_lib/format';
import type { MetricsRangeKey } from '../../reports/_lib/types';
import styles from './access-reports.module.scss';

/**
 * Superficie PROMOTOR: información de acceso + descarga CSV.
 * Sin escáner, sin edición de zonas, sin forzar entrada ni overrides de correo.
 * El personal interno opera la puerta en `/scanner` y hubs de control.
 */

type ZoneRow = {
  key: string;
  label: string;
  entries: number;
  exits: number;
  net: number;
  percentOfTotal?: number;
};

export default function AccessReportsPage() {
  const { organizationId, role } = useSession();
  const brand = useSurfaceBrand();
  const [range, setRange] = useState<MetricsRangeKey>('30d');
  const [busy, setBusy] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const rangeIso = useMemo(() => metricsRangeIso(range), [range]);

  const access = useAccessMetrics({
    organizationId: organizationId ?? undefined,
    from: rangeIso.from,
    to: rangeIso.to,
  });
  const filters = useAccessScanFilters(organizationId);

  const data = access.data;
  const ops = canOperateAccess(role);
  const hasScans = Boolean(
    data && (data.entries > 0 || data.exits > 0 || data.ticketsCheckedIn > 0),
  );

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

  const tenantSlug =
    filters.data?.tenantSlug || tenantExportSlug(brand.dataBrand);

  async function downloadReport() {
    if (!organizationId) return;
    setBusy(true);
    setDownloadError('');
    try {
      const { blob, filename } = await downloadAccessScanReport({
        organizationId,
        from: rangeIso.from,
        to: rangeIso.to,
        format: 'csv',
        tenantSlug,
      });
      downloadBlob(filename, blob, blob.type || 'text/csv;charset=utf-8');
    } catch (err) {
      // Fallback: KPI summary CSV if bitácora API fails mid-rollout.
      if (data) {
        const headers = ['zona', 'entradas', 'salidas', 'neto', 'pct_entradas', 'dentro_ahora'];
        const rows =
          zoneRows.length > 0
            ? zoneRows.map((r) => [
                r.label,
                r.entries,
                r.exits,
                r.net,
                r.percentOfTotal ?? '',
                '',
              ])
            : [
                [
                  'total',
                  data.entries,
                  data.exits,
                  data.entries - data.exits,
                  100,
                  data.currentlyInside,
                ],
              ];
        rows.push([
          '_resumen',
          data.entries,
          data.exits,
          data.entries - data.exits,
          '',
          data.currentlyInside,
        ]);
        downloadBlob(
          tenantExportFilename(brand.dataBrand, 'informe-acceso', range),
          new Blob([toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }),
        );
        setDownloadError(
          err instanceof Error
            ? `Bitácora no disponible (${err.message}). Se descargó el resumen KPI.`
            : 'Bitácora no disponible. Se descargó el resumen KPI.',
        );
      } else {
        setDownloadError(
          err instanceof Error ? err.message : 'No se pudo descargar el reporte',
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <p className={styles.eyebrow}>Información · acceso</p>
          <h1 className={styles.title}>Informes de acceso</h1>
          <p className={styles.subtitle}>
            Entradas, salidas y presencia en piso. Solo consulta y descarga — la
            operación de puerta la hace el personal interno.
          </p>
        </div>
        <div className={styles.headerActions}>
          <label className={styles.srOnly} htmlFor="access-reports-range">
            Periodo del informe
          </label>
          <select
            id="access-reports-range"
            className={styles.rangeSelect}
            value={range}
            onChange={(e) => setRange(e.target.value as MetricsRangeKey)}
          >
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={styles.downloadBtn}
            onClick={() => void downloadReport()}
            disabled={!organizationId || busy || (!hasScans && !data)}
          >
            {busy ? 'Preparando…' : 'Descargar reporte'}
          </button>
        </div>
      </header>

      {!ops ? (
        <p className={styles.notice} role="note">
          <strong>Vista de organizador.</strong> Aquí ves conteos y puedes
          descargar el CSV de escaneos. No hay escáner, zonas ni acciones que
          cambien el estado de acceso.
        </p>
      ) : (
        <p className={styles.notice} role="note">
          <strong>Vista informativa.</strong> Para admitir o denegar en puerta
          usa el escáner. La bitácora filtrable también está en Control de
          accesos → Reportes.
        </p>
      )}

      {downloadError ? (
        <p className={styles.notice} role="status">
          {downloadError}
        </p>
      ) : null}

      {access.isLoading && !data ? (
        <div className={styles.kpiGrid} aria-busy="true" role="status">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={96} radius={10} delay={i * 60} />
          ))}
          <span className={styles.srOnly}>Cargando informes de acceso…</span>
        </div>
      ) : null}

      {access.isError && !data ? (
        <QueryError error={access.error} onRetry={() => void access.refetch()} />
      ) : null}

      {data ? (
        <>
          <section className={styles.kpiGrid} aria-label="KPIs de acceso">
            <article className={`${styles.kpi} ${styles.kpiEntry}`}>
              <span className={styles.kpiLabel}>Entradas</span>
              <strong className={styles.kpiValue}>{formatCount(data.entries)}</strong>
              <span className={styles.kpiHint}>Escaneos de entrada en el periodo</span>
            </article>
            <article className={`${styles.kpi} ${styles.kpiExit}`}>
              <span className={styles.kpiLabel}>Salidas</span>
              <strong className={styles.kpiValue}>{formatCount(data.exits)}</strong>
              <span className={styles.kpiHint}>Escaneos de salida en el periodo</span>
            </article>
            <article className={`${styles.kpi} ${styles.kpiInside}`}>
              <span className={styles.kpiLabel}>Dentro ahora</span>
              <strong className={styles.kpiValue}>
                {formatCount(data.currentlyInside)}
              </strong>
              <span className={styles.kpiHint}>
                {formatCount(data.ticketsCheckedIn)} con check-in ·{' '}
                {formatPercent(data.noShowRate)} no-show
              </span>
            </article>
          </section>

          <section className={styles.panel} aria-labelledby="access-zones-heading">
            <header className={styles.panelHead}>
              <div>
                <h2 id="access-zones-heading" className={styles.panelTitle}>
                  Tráfico por zona
                </h2>
                <p className={styles.panelDesc}>
                  Solo lectura. El personal de piso asigna zona al escanear.
                </p>
              </div>
              {hasScans ? (
                <Badge tone="success" variant="outline" size="sm">
                  Datos reales
                </Badge>
              ) : null}
            </header>
            <div className={styles.panelBody}>
              {!hasScans ? (
                <div className={styles.emptyWrap}>
                  <EmptyState
                    size="sm"
                    tone="neutral"
                    illustration="inbox"
                    title="Sin entradas ni salidas en el periodo"
                    description="Cuando el personal interno registre accesos en puerta, aquí verás los conteos y podrás descargar el informe."
                  />
                </div>
              ) : zoneRows.length === 0 ? (
                <div className={styles.emptyWrap}>
                  <EmptyState
                    size="sm"
                    tone="neutral"
                    illustration="inbox"
                    title="Sin zonas etiquetadas"
                    description={`Hay ${formatCount(data.entries)} entradas y ${formatCount(data.exits)} salidas, todavía sin desglose por zona.`}
                  />
                </div>
              ) : (
                <div role="region" aria-label="Desglose por zona">
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">Zona</th>
                        <th scope="col">Entradas</th>
                        <th scope="col">Salidas</th>
                        <th scope="col">Neto</th>
                        <th scope="col">% entr.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {zoneRows.map((row) => (
                        <tr key={row.key}>
                          <td>{row.label}</td>
                          <td className={styles.num}>{formatCount(row.entries)}</td>
                          <td className={styles.num}>{formatCount(row.exits)}</td>
                          <td className={styles.num}>{formatCount(row.net)}</td>
                          <td className={styles.num}>
                            {formatPercent(row.percentOfTotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          <p className={styles.footerNote}>
            Generado {new Date(data.generatedAt).toLocaleString('es-MX')} · CSV
            tenant-aware ({tenantSlug})
            {access.isFetching ? ' · actualizando…' : null}
          </p>

          {access.isError ? (
            <Button type="button" variant="outline" size="sm" onClick={() => void access.refetch()}>
              Reintentar carga
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
