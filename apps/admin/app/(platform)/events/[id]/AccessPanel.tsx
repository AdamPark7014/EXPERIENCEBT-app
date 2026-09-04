'use client';

import Link from 'next/link';
import {
  Card,
  CardHeader,
  EmptyState,
  KpiCard,
  AreaChart,
} from '@boletera/ui';
import type { ChartSeries } from '@boletera/ui';
import { formatNumber } from '@boletera/ui';
import type { AccessAttendanceMetrics } from '@boletera/shared';
import { canOperateAccess } from '@/lib/access-roles';
import { useSession } from '@/lib/use-session';
import { formatCount, formatDayShort, formatPercentPoints } from './format';
import styles from './event-hub.module.scss';

type Props = {
  access: AccessAttendanceMetrics | undefined;
  loading: boolean;
  error: string | null;
};

function AccessEmptyAction({ showScanner }: { showScanner: boolean }) {
  if (showScanner) {
    return (
      <Link href="/scanner" className={styles.inlineLink}>
        Abrir escáner
      </Link>
    );
  }
  return (
    <Link href="/access/reports" className={styles.inlineLink}>
      Ver informes
    </Link>
  );
}

export function AccessPanel({ access, loading, error }: Props) {
  const { role } = useSession();
  const showScanner = canOperateAccess(role);
  const points = access?.checkInByHour.points ?? [];
  const series: ChartSeries[] =
    points.length > 0
      ? [
          {
            id: 'checkins',
            name: 'Accesos',
            data: points.map((point) => ({
              label: formatDayShort(point.bucket),
              value: point.value,
            })),
          },
        ]
      : [];

  const traffic = access?.trafficByAccessPoint.rows ?? [];
  const namedZones = traffic.filter((row) => row.key !== 'Sin zona');
  const hasScans =
    (access?.entries ?? 0) > 0 ||
    (access?.exits ?? 0) > 0 ||
    (access?.ticketsCheckedIn ?? 0) > 0;

  return (
    <div
      className={styles.tabPanel}
      role="tabpanel"
      id="hub-panel-access"
      aria-labelledby="hub-tab-access"
    >
      {error ? (
        <EmptyState
          title="No se pudieron cargar accesos"
          description={error}
          illustration="error"
          tone="danger"
        />
      ) : (
        <>
          <section className={styles.kpiStrip} aria-label="KPIs de asistencia">
            <KpiCard
              label="Entradas"
              value={formatCount(access?.entries)}
              loading={loading && !access}
              tone="success"
            />
            <KpiCard
              label="Salidas"
              value={formatCount(access?.exits)}
              loading={loading && !access}
              tone="info"
            />
            <KpiCard
              label="Dentro ahora"
              value={formatCount(access?.currentlyInside)}
              loading={loading && !access}
              hint={
                access
                  ? `${formatCount(access.ticketsCheckedIn)} con check-in`
                  : undefined
              }
            />
            <KpiCard
              label="No-show"
              value={access ? formatPercentPoints(access.noShowRate) : '—'}
              loading={loading && !access}
              tone="warning"
              hint={
                access
                  ? `${formatCount(access.ticketsNoShow)} de ${formatCount(access.ticketsSold)} vendidos`
                  : undefined
              }
            />
          </section>

          <div className={styles.grid2}>
            <Card variant="outline" padding="md">
              <CardHeader
                title="Curva de acceso"
                description="Entradas y salidas exitosas en el periodo"
              />
              {loading && points.length === 0 ? (
                <EmptyState
                  title="Cargando curva…"
                  description="Consultando métricas de acceso."
                  illustration="chart"
                  size="sm"
                />
              ) : points.length === 0 ? (
                <EmptyState
                  title="Sin accesos en el periodo"
                  description={
                    showScanner
                      ? 'Abre el escáner y valida el primer QR en modo Entrada o Salida.'
                      : 'Cuando el personal interno registre accesos, la curva aparecerá aquí.'
                  }
                  illustration="chart"
                  size="sm"
                  action={<AccessEmptyAction showScanner={showScanner} />}
                />
              ) : (
                <AreaChart
                  label="Accesos del evento"
                  series={series}
                  height={220}
                  formatValue={formatNumber}
                  caption={`${formatCount(access?.entries ?? 0)} in · ${formatCount(access?.exits ?? 0)} out`}
                />
              )}
            </Card>

            <Card variant="outline" padding="md">
              <CardHeader
                title="Tráfico por zona"
                description="Entradas / salidas cuando hay AccessZone"
              />
              {!hasScans ? (
                <EmptyState
                  title="Sin tráfico aún"
                  description={
                    showScanner
                      ? 'Escanea en el acceso para ver el desglose por zona.'
                      : 'El desglose por zona aparece cuando hay escaneos del personal interno.'
                  }
                  illustration="inbox"
                  size="sm"
                  action={<AccessEmptyAction showScanner={showScanner} />}
                />
              ) : namedZones.length === 0 ? (
                <EmptyState
                  title="Sin zonas etiquetadas"
                  description={
                    showScanner
                      ? 'Hay escaneos, pero sin zona asignada. Elige una zona en el escáner.'
                      : 'Hay escaneos sin zona etiquetada. El personal de piso la asigna al escanear.'
                  }
                  illustration="inbox"
                  size="sm"
                  action={showScanner ? <AccessEmptyAction showScanner /> : undefined}
                />
              ) : (
                <div className={styles.tableWrap} role="region" aria-label="Zonas de acceso">
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">Zona</th>
                        <th scope="col">Entradas</th>
                        <th scope="col">Salidas</th>
                        <th scope="col">% entr.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {namedZones.map((row) => (
                        <tr key={row.key}>
                          <td>{row.label || row.key}</td>
                          <td>{formatCount(row.value)}</td>
                          <td>{formatCount(row.secondaryValue ?? 0)}</td>
                          <td>
                            {row.percentOfTotal != null
                              ? formatPercentPoints(row.percentOfTotal)
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
