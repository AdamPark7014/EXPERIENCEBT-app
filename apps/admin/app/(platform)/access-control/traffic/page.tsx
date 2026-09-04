'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  KpiCard,
  PageHeader,
  SegmentedControl,
} from '@boletera/ui';
import { useAccessMetrics, useAccessScans, useMetricsTimeseries } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import { RequireAccessOps } from '@/components/shell/RequireAccessOps';
import { AccessPointsPanel } from '../../scanner/AccessPointsPanel';
import { ArrivalCurve } from '../../scanner/ArrivalCurve';
import { formatCount } from '../../scanner/format';
import { RANGE_OPTIONS, buildScannerRange } from '../../scanner/range';
import type { RangeKey } from '../../scanner/types';
import styles from '../access-control.module.scss';

export default function AccessTrafficPage() {
  const { organizationId } = useSession();
  const [rangeKey, setRangeKey] = useState<RangeKey>('today');
  const range = useMemo(() => buildScannerRange(rangeKey), [rangeKey]);
  const params = useMemo(
    () => ({
      from: range.from,
      to: range.to,
      organizationId: organizationId ?? undefined,
    }),
    [organizationId, range.from, range.to],
  );

  const access = useAccessMetrics(params);
  const timeseries = useMetricsTimeseries({
    ...params,
    granularity: range.granularity,
    metric: 'checkins',
  });
  const scans = useAccessScans({ limit: 100 });

  const arrivalPoints = useMemo(() => {
    const fromTs = timeseries.data?.series?.[0]?.points;
    if (fromTs?.length) return fromTs;
    return access.data?.checkInByHour?.points ?? [];
  }, [access.data?.checkInByHour?.points, timeseries.data?.series]);

  const doorRows = access.data?.trafficByAccessPoint?.rows ?? [];
  const doorTotal = access.data?.trafficByAccessPoint?.total ?? 0;

  const scanRows = scans.data?.scans ?? [];
  const entries = scanRows.filter((s) => s.success && s.direction === 'ENTRY').length;
  const exits = scanRows.filter((s) => s.success && s.direction === 'EXIT').length;

  return (
    <RequireAccessOps>
    <div className={styles.page}>
      <PageHeader
        eyebrow="Control de accesos"
        title="Entradas y salidas"
        description="Tráfico real de check-in · métricas /metrics/access + muestra TicketScan."
        breadcrumbs={[
          { label: 'Inicio', href: '/dashboard' },
          { label: 'Control de accesos', href: '/access-control' },
          { label: 'Entradas y salidas' },
        ]}
        actions={
          <SegmentedControl
            label="Rango"
            size="sm"
            value={rangeKey}
            onValueChange={setRangeKey}
            options={RANGE_OPTIONS}
          />
        }
      />

      {access.isError ? (
        <EmptyState
          title="Métricas de acceso no disponibles"
          description={access.error instanceof Error ? access.error.message : 'Error de API'}
          illustration="error"
          tone="danger"
          action={
            <Button type="button" size="sm" onClick={() => void access.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <>
          <section className={styles.kpiStrip} aria-label="KPIs de tráfico">
            <KpiCard
              label="Check-ins"
              value={formatCount(access.data?.ticketsCheckedIn ?? 0)}
              loading={access.isPending && !access.data}
              tone="success"
            />
            <KpiCard
              label="No-show"
              value={formatCount(access.data?.ticketsNoShow ?? 0)}
              loading={access.isPending && !access.data}
              tone="warning"
            />
            <KpiCard
              label="ENTRY (muestra)"
              value={formatCount(entries)}
              loading={scans.isPending && !scans.data}
              hint="Últimos 100 TicketScan"
            />
            <KpiCard
              label="EXIT (muestra)"
              value={formatCount(exits)}
              loading={scans.isPending && !scans.data}
              hint="Últimos 100 TicketScan"
            />
          </section>

          <ArrivalCurve
            points={arrivalPoints}
            granularity={range.granularity === 'day' ? 'day' : 'hour'}
            loading={access.isPending || timeseries.isPending}
            errorMessage={
              timeseries.error instanceof Error && !arrivalPoints.length
                ? timeseries.error.message
                : undefined
            }
          />

          <AccessPointsPanel
            rows={doorRows}
            total={doorTotal}
            loading={access.isPending}
            available={doorRows.length > 0}
          />

          {!access.isPending && (access.data?.ticketsCheckedIn ?? 0) === 0 ? (
            <EmptyState
              title="Sin tráfico en el rango"
              description="Cuando el escáner registre entradas, verás la curva y el desglose por zona aquí."
              illustration="chart"
              action={
                <Link href="/scanner" className={styles.note}>
                  Abrir escáner en vivo →
                </Link>
              }
              secondaryAction={
                <Link href="/access-control/zones" className={styles.note}>
                  Configurar zonas
                </Link>
              }
            />
          ) : null}
        </>
      )}

      <Card padding="md">
        <CardHeader
          title="Desglose ENTRY / EXIT"
          description="La dirección se guarda en TicketScan.reason cuando el escaneo es exitoso."
          actions={
            <Badge tone="neutral" variant="outline" size="sm">
              Muestra reciente
            </Badge>
          }
        />
        <p className={styles.note}>
          ENTRY {entries} · EXIT {exits} · otros/rechazos {scanRows.length - entries - exits}.{' '}
          <Link href="/access-control/validations">Ver bitácora completa →</Link>
        </p>
      </Card>
    </div>
    </RequireAccessOps>
  );
}
