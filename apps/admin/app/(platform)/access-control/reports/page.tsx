'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, PageHeader } from '@boletera/ui';
import { useAccessMetrics, useAccessScans } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import { isAccessOpsRole } from '@/lib/access-ops';
import { downloadBlob, toCsv } from '../../reports/_lib/download';
import { buildScannerRange } from '../../scanner/range';
import styles from '../access-control.module.scss';

/**
 * PROMOTER / organizer: access reports + KPI download only.
 * No scanner, zones, devices, or live gate controls.
 */
export default function AccessReportsPage() {
  const { organizationId, role } = useSession();
  const range = buildScannerRange('today');
  const metrics = useAccessMetrics({
    organizationId: organizationId ?? undefined,
    from: range.from,
    to: range.to,
  });
  const scans = useAccessScans({ limit: 100 });
  const [exportError, setExportError] = useState('');

  const checkedIn = metrics.data?.ticketsCheckedIn ?? null;
  const sold = metrics.data?.ticketsSold ?? null;
  const noShow = metrics.data?.ticketsNoShow ?? null;
  const noShowRate = metrics.data?.noShowRate;
  const sample = scans.data?.scans ?? [];
  const rejected = sample.filter((s) => !s.success).length;
  const ops = isAccessOpsRole(role);

  const trafficRows = useMemo(() => {
    const rows = metrics.data?.trafficByAccessPoint?.rows ?? [];
    return rows.map((p) => [p.label, p.value] as const);
  }, [metrics.data?.trafficByAccessPoint?.rows]);

  function downloadKpis() {
    setExportError('');
    try {
      const csv = toCsv(
        ['metric', 'value'],
        [
          ['tickets_sold', sold ?? ''],
          ['tickets_checked_in', checkedIn ?? ''],
          ['tickets_no_show', noShow ?? ''],
          ['no_show_rate', noShowRate == null ? '' : String(noShowRate)],
          ['validations_sample', sample.length],
          ['rejections_sample', rejected],
          ['range_from', range.from],
          ['range_to', range.to],
          ...trafficRows.map(([label, value]) => [`traffic:${label}`, value] as const),
        ],
      );
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(`acceso-kpis-${stamp}.csv`, csv);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'No se pudo exportar');
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Reportes de acceso"
        description="Asistencia y descargas. El control de puerta (escáner, zonas, dispositivos) es operación interna."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Reportes de acceso' },
        ]}
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button type="button" variant="secondary" size="sm" onClick={downloadKpis}>
              Descargar KPIs CSV
            </Button>
            <Link href="/reports" className={styles.note}>
              Reportes de ventas →
            </Link>
            {ops ? (
              <Link href="/access-control" className={styles.note}>
                Hub operativo →
              </Link>
            ) : null}
          </div>
        }
      />

      <section className={styles.kpiStrip} aria-label="KPIs de asistencia hoy">
        <Kpi label="Vendidos" value={sold == null ? '—' : String(sold)} />
        <Kpi label="Check-ins" value={checkedIn == null ? '—' : String(checkedIn)} />
        <Kpi label="No-show" value={noShow == null ? '—' : String(noShow)} />
        <Kpi
          label="Tasa no-show"
          value={
            noShowRate == null ? '—' : `${(Number(noShowRate) * 100).toFixed(1)}%`
          }
        />
        <Kpi label="Rechazos (muestra)" value={String(rejected)} />
      </section>

      {exportError ? (
        <p className={styles.note} role="alert">
          {exportError}
        </p>
      ) : null}

      <p className={styles.note}>
        Vista informativa para el organizador. Escáner, zonas, dispositivos y tráfico en vivo
        quedan en el panel de operaciones internas.
      </p>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.deviceRow}>
      <div className={styles.deviceMeta}>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
