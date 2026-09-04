'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, EmptyState, PageHeader } from '@boletera/ui';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { canOperateAccess } from '@/lib/access-roles';
import {
  downloadAccessScanReport,
  useAccessScanFilters,
  type AccessScanExportFormat,
} from '@/lib/queries/access-scan-reports';
import { useSession } from '@/lib/use-session';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { downloadBlob } from '../../reports/_lib/download';
import { tenantExportSlug } from '../../reports/_lib/format';
import styles from './reports.module.scss';

function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfDayIso(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toISOString();
}

function endOfDayIso(dateStr: string): string {
  return new Date(`${dateStr}T23:59:59.999`).toISOString();
}

export default function AccessScanReportsPage() {
  const { organizationId, role, status } = useSession();
  const router = useRouter();
  const brand = useSurfaceBrand();
  const filtersQuery = useAccessScanFilters(organizationId);

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!canOperateAccess(role)) {
      router.replace('/access/reports');
    }
  }, [role, router, status]);

  const today = useMemo(() => new Date(), []);
  const defaultFrom = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() - 30);
    return toDateInputValue(d);
  }, [today]);

  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(toDateInputValue(today));
  const [zoneId, setZoneId] = useState('');
  const [direction, setDirection] = useState<'' | 'ENTRY' | 'EXIT'>('');
  const [eventId, setEventId] = useState('');
  const [format, setFormat] = useState<AccessScanExportFormat>('xlsx');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const tenantSlug =
    filtersQuery.data?.tenantSlug || tenantExportSlug(brand.dataBrand);

  async function onDownload() {
    if (!organizationId) return;
    setBusy(true);
    setError('');
    try {
      const { blob, filename } = await downloadAccessScanReport({
        organizationId,
        from: startOfDayIso(fromDate),
        to: endOfDayIso(toDate),
        zoneId: zoneId || undefined,
        direction: direction || undefined,
        eventId: eventId || undefined,
        format,
        tenantSlug,
      });
      downloadBlob(filename, blob, blob.type || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el reporte');
    } finally {
      setBusy(false);
    }
  }

  if (status === 'authenticated' && !canOperateAccess(role)) {
    return null;
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Operación · personal interno"
        title="Reportes de escaneos"
        description="Descarga la bitácora de escaneos (TicketScan): entradas, salidas, OK y denegados. Archivo con slug del tenant."
        breadcrumbs={[
          { label: 'Control de accesos', href: '/access-control' },
          { label: 'Reportes' },
        ]}
        actions={
          <Button type="button" variant="primary" size="md" loading={busy} onClick={onDownload}>
            Descargar
          </Button>
        }
      />

      {filtersQuery.isLoading && <QueryLoading label="Cargando filtros…" />}
      {filtersQuery.isError && (
        <QueryError error={filtersQuery.error} onRetry={() => filtersQuery.refetch()} />
      )}

      {filtersQuery.data && (
        <section className={styles.panel} aria-label="Filtros del reporte">
          <div className={styles.panelHead}>
            <h2>Filtros</h2>
            <Badge tone="neutral" variant="outline" size="sm">
              {tenantSlug}
            </Badge>
          </div>

          <div className={styles.filters}>
            <label className={styles.field}>
              <span>Desde</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span>Hasta</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>
            <label className={styles.field}>
              <span>Evento</span>
              <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
                <option value="">Todos</option>
                {filtersQuery.data.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Zona</span>
              <select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                <option value="">Todas</option>
                {filtersQuery.data.zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                    {z.venueName ? ` · ${z.venueName}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Dirección</span>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as '' | 'ENTRY' | 'EXIT')}
              >
                <option value="">Todas</option>
                <option value="ENTRY">ENTRY</option>
                <option value="EXIT">EXIT</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>Formato</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as AccessScanExportFormat)}
              >
                <option value="xlsx">Excel (.xlsx)</option>
                <option value="csv">CSV</option>
              </select>
            </label>
          </div>

          <p className={styles.hint}>
            Columnas: timestamp, direction, ticket_code, buyer, zone, device, result
            (OK/DENY), reason. Nombre del archivo:{' '}
            <code>
              {tenantSlug}-escaneos-{fromDate}.{format}
            </code>
          </p>

          <div className={styles.ctaRow}>
            <Button type="button" variant="primary" size="md" loading={busy} onClick={onDownload}>
              Descargar
            </Button>
          </div>

          {error ? (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          ) : null}

          {filtersQuery.data.events.length === 0 && filtersQuery.data.zones.length === 0 ? (
            <EmptyState
              size="sm"
              tone="neutral"
              illustration="inbox"
              title="Sin eventos ni zonas aún"
              description="Puedes descargar igual si ya hay escaneos. Crea zonas y abre el escáner para llenar la bitácora."
            />
          ) : null}
        </section>
      )}
    </div>
  );
}
