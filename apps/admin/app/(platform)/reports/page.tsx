'use client';

import { majorTicks } from '@/lib/day-ticks';
import { paymentLabel } from '@/lib/payment-labels';
import { useState, useTransition } from 'react';
import { Button, EmptyState } from '@boletera/ui';
import { DataTable, type DataTableColumn } from '@boletera/ui/src/components/DataTable';
import { KpiCard } from '@boletera/ui/src/components/KpiCard';
import { PageHeader } from '@boletera/ui/src/components/PageHeader';
import { Section } from '@boletera/ui/src/components/Section';
import { SegmentedControl } from '@boletera/ui/src/components/SegmentedControl';
import { QueryError, QueryLoading } from '@/components/QueryStates';
import { exportOrders } from '@/lib/queries/orders';
import {
  useSalesReport,
  useZReports,
  type SalesBucket,
  type ZReport,
} from '@/lib/queries/reports';
import { useSession } from '@/lib/use-session';
import { isPlatformRole } from '@boletera/shared';
import { downloadBlob, downloadCsv } from '@/lib/download';
import {
  RANGE_OPTIONS,
  channelLabel,
  formatCount,
  formatDateTime,
  isMetricsRangeKey,
  metricsRangeIso,
  money,
  zReportCount,
  zReportTotal,
} from './_lib/format';
import type { MetricsRangeKey } from './_lib/types';
import { EmailReports } from '@/components/sales/EmailReports';
import styles from './reports.module.scss';

/**
 * Reporte de ventas del evento.
 *
 * Dos vistas según quién mira:
 *  - Promotor: boletos vendidos y ventas a valor nominal — lo que le toca.
 *  - Interno (nosotros): además el cargo por servicio y el total cobrado.
 * La API decide la vista por rol; aquí sólo se pintan los campos que llegan.
 */


function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Cifras grandes sin centavos ni «MXN» (capataz 19-12: «$186,580.00 MXN» se salía de la tarjeta). */
function wholeMoney(n: number): string {
  return `$${Math.round(Number(n) || 0).toLocaleString('es-MX')}`;
}

/** Teléfono: el desglose (taquilla, método de pago) como lista de dos renglones en vez de tabla de 4 a 6 columnas. */
function BreakdownList<T extends SalesBucket>({
  rows,
  name,
  rowKey,
  internal,
}: {
  rows: T[];
  name: (r: T) => string;
  rowKey: (r: T) => string;
  internal: boolean;
}) {
  return (
    <ul className={styles.breakdownList}>
      {rows.map((r) => (
        <li key={rowKey(r)}>
          <span className={styles.breakdownName}>{name(r)}</span>
          <strong className={styles.breakdownValue}>{money(internal ? (r.total ?? r.gross) : r.gross)}</strong>
          <span className={styles.breakdownMeta}>
            {formatCount(r.tickets)} {r.tickets === 1 ? 'boleto' : 'boletos'} · {formatCount(r.orders)}{' '}
            {r.orders === 1 ? 'compra' : 'compras'}
            {internal && r.serviceFees ? ` · ${money(r.serviceFees)} de cargo` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function ReportsPage() {
  const { organizationId, role } = useSession();
  const [range, setRange] = useState<MetricsRangeKey>('all');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [, startTransition] = useTransition();

  const rangeIso = metricsRangeIso(range);
  const sales = useSalesReport(range, rangeIso);
  const zReports = useZReports(organizationId);

  const report = sales.data;
  const internal = report?.view === 'internal';
  const totals: SalesBucket = report?.totals ?? { orders: 0, tickets: 0, gross: 0 };

  // Columnas comunes a todos los desgloses. Las de cargo/total sólo existen
  // en la vista interna — al promotor ni siquiera le llegan en el JSON.
  function moneyColumns<T extends SalesBucket>(): DataTableColumn<T>[] {
    const cols: DataTableColumn<T>[] = [
      {
        key: 'tickets',
        header: 'Boletos',
        align: 'right',
        width: 110,
        sortValue: (r) => r.tickets,
        render: (r) => formatCount(r.tickets),
      },
      {
        key: 'orders',
        header: 'Compras',
        align: 'right',
        width: 110,
        sortValue: (r) => r.orders,
        render: (r) => formatCount(r.orders),
      },
      {
        key: 'gross',
        header: internal ? 'Precio de boletos' : 'Ventas',
        align: 'right',
        width: 150,
        sortValue: (r) => r.gross,
        render: (r) => money(r.gross),
      },
    ];
    if (internal) {
      cols.push(
        {
          key: 'serviceFees',
          header: 'Cargo por servicio',
          align: 'right',
          width: 160,
          sortValue: (r) => r.serviceFees ?? 0,
          render: (r) => money(r.serviceFees ?? 0),
        },
        {
          key: 'total',
          header: 'Total cobrado',
          align: 'right',
          width: 150,
          sortValue: (r) => r.total ?? 0,
          render: (r) => <strong>{money(r.total ?? 0)}</strong>,
        },
      );
    }
    return cols;
  }

  const methodColumns: DataTableColumn<SalesBucket & { paymentMethod: string }>[] = [
    {
      key: 'paymentMethod',
      header: 'Método de pago',
      width: 160,
      sortValue: (r) => r.paymentMethod,
      render: (r) => paymentLabel(r.paymentMethod),
    },
    ...moneyColumns<SalesBucket & { paymentMethod: string }>(),
  ];

  const terminalColumns: DataTableColumn<
    SalesBucket & { terminalId: string; terminalName: string }
  >[] = [
    {
      key: 'terminalName',
      header: 'Taquilla',
      width: 200,
      sortValue: (r) => r.terminalName,
      render: (r) => r.terminalName,
    },
    ...moneyColumns<SalesBucket & { terminalId: string; terminalName: string }>(),
  ];

  const varianceText = (variance: number | null) =>
    variance == null || Math.abs(variance) < 0.005
      ? 'Cuadra'
      : `${variance < 0 ? 'Faltan' : 'Sobran'} ${money(Math.abs(variance))}`;

  const zColumns: DataTableColumn<ZReport>[] = [
    {
      key: 'terminalName',
      header: 'Taquilla',
      width: 180,
      render: (r) => r.terminalName ?? 'Terminal',
    },
    {
      key: 'cashierName',
      header: 'Cajero',
      width: 160,
      render: (r) => r.cashierName || '—',
    },
    {
      key: 'endedAt',
      header: 'Cierre',
      width: 190,
      sortValue: (r) => r.endedAt ?? '',
      render: (r) => formatDateTime(r.endedAt),
    },
    {
      key: 'total',
      header: 'Efectivo esperado',
      align: 'right',
      width: 160,
      sortValue: (r) => zReportTotal(r.report),
      render: (r) => money(zReportTotal(r.report)),
    },
    {
      key: 'counted',
      header: 'Contado',
      align: 'right',
      width: 130,
      render: (r) => {
        const { counted } = zReportCount(r.report);
        return counted == null ? '—' : money(counted);
      },
    },
    {
      key: 'voided',
      header: 'Ventas anuladas',
      align: 'right',
      width: 150,
      sortValue: (r) => zReportCount(r.report).voidTotal,
      render: (r) => {
        const { voidCount, voidTotal } = zReportCount(r.report);
        return voidCount ? `${voidCount} · ${money(voidTotal)}` : '—';
      },
    },
    {
      key: 'variance',
      header: 'Diferencia',
      align: 'right',
      width: 150,
      render: (r) => {
        const { variance, note } = zReportCount(r.report);
        return (
          <>
            {varianceText(variance)}
            {note ? <small className={styles.zNote}>{note}</small> : null}
          </>
        );
      },
    },
  ];

  async function exportCsv() {
    if (!report) return;
    setExporting(true);
    setExportError('');
    try {
      const flat = [
        ...report.byChannel.map((r) => ({ tipo: 'Canal', clave: channelLabel(r.channel), ...r })),
        ...report.byPaymentMethod.map((r) => ({
          tipo: 'Forma de pago',
          clave: paymentLabel(r.paymentMethod),
          ...r,
        })),
        ...report.byTerminal.map((r) => ({ tipo: 'Taquilla', clave: r.terminalName, ...r })),
        ...report.byDay.map((r) => ({ tipo: 'Día', clave: r.date, ...r })),
      ];
      // El CSV respeta la misma vista: sin columnas de cargo para el promotor.
      const headers = internal
        ? ['Agrupado por', 'Concepto', 'Boletos', 'Compras', 'Ventas', 'Cargo por servicio', 'Total cobrado']
        : ['Agrupado por', 'Concepto', 'Boletos', 'Compras', 'Ventas'];
      const rows = flat.map((r) =>
        internal
          ? [r.tipo, r.clave, r.tickets, r.orders, r.gross, r.serviceFees ?? 0, r.total ?? 0]
          : [r.tipo, r.clave, r.tickets, r.orders, r.gross],
      );
      downloadCsv(`ventas-${range === 'all' ? 'todo' : range}.csv`, [headers, ...rows]);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'No se pudo exportar');
    } finally {
      setExporting(false);
    }
  }

  async function exportFullCsv() {
    setExporting(true);
    setExportError('');
    try {
      downloadBlob(`compras-${range === 'all' ? 'todo' : range}.csv`, await exportOrders(rangeIso));
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'No se pudo exportar');
    } finally {
      setExporting(false);
    }
  }

  const free = totals.orders > 0 && Number(totals.gross) === 0;
  const dayMax = Math.max(1, ...(report?.byDay ?? []).map((d) => (free ? d.tickets : Number(d.gross))));
  const channelMax = Math.max(1, ...(report?.byChannel ?? []).map((c) => (free ? c.tickets : Number(c.gross))));
  const days = (report?.byDay ?? []).slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-31);
  const majorDays = majorTicks(days.map((d) => d.date));
  const peakDay = days.reduce<(typeof days)[number] | null>((best, d) => (!best || d.tickets > best.tickets ? d : best), null);
  const hasZ = Boolean(zReports.data && zReports.data.length > 0);
  const empty = report ? totals.orders === 0 && !hasZ : false;

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title="Reportes"
        // Siempre un renglón de descripción: antes aparecía al llegar el reporte y bajaba la barra 28 px.
        description={internal ? 'Ventas por día, canal y método de pago, con tu cargo por servicio.' : 'Ventas por día, canal y método de pago.'}
        actions={
          <div className={styles.actions}>
            <SegmentedControl
              value={range}
              onValueChange={(value) => {
                if (isMetricsRangeKey(value)) startTransition(() => setRange(value));
              }}
              options={RANGE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              label="Periodo del reporte"
            />
            <Button variant="secondary" size="sm" onClick={exportCsv} loading={exporting} disabled={!report || empty}>
              Descargar resumen
            </Button>
            <Button variant="ghost" size="sm" onClick={exportFullCsv} loading={exporting} disabled={!report || empty}>
              Descargar compras
            </Button>
          </div>
        }
      />

      {exportError && (
        <p role="alert" className={styles.muted}>
          {exportError}
        </p>
      )}

      {sales.isLoading && <QueryLoading label="Calculando ventas…" />}
      {sales.isError && <QueryError error={sales.error} onRetry={() => sales.refetch()} />}

      {report && empty ? (
        <EmptyState
          headingLevel="h2"
          tone="neutral"
          illustration="chart"
          title={range === 'all' ? 'Todavía no hay ventas' : 'Sin ventas en este periodo'}
          description={range === 'all' ? 'En cuanto se venda el primer boleto, aquí verás cada día y cada canal.' : 'Prueba con «Todo».'}
          action={
            range === 'all' ? undefined : (
              <Button type="button" variant="secondary" size="sm" onClick={() => startTransition(() => setRange('all'))}>
                Ver todo
              </Button>
            )
          }
        />
      ) : null}

      {report && !empty && (
        <>
          <div className={styles.statStrip} data-kpi-strip role="group" aria-label="Totales del periodo">
            {free && totals.tickets === totals.orders ? (
              <>
                <KpiCard href="/orders" label="Registros" value={formatCount(totals.orders)} />
                {peakDay ? (
                  <KpiCard href="/orders" label="Día pico" value={formatCount(peakDay.tickets)} hint={dayLabel(peakDay.date)} />
                ) : null}
              </>
            ) : (
              <>
                <KpiCard href="/orders" label={free ? 'Boletos gratis' : 'Boletos vendidos'} value={formatCount(totals.tickets)} />
                <KpiCard href="/orders" label={free ? 'Registros' : 'Compras'} value={formatCount(totals.orders)} />
              </>
            )}
            {free ? (
              <KpiCard href="/orders" label="Ventas" value="Gratis" hint="Evento sin cobro" />
            ) : (
              <KpiCard href="/orders" label={internal ? 'Precio de boletos' : 'Ventas'} value={wholeMoney(totals.gross)} />
            )}
            {internal && !free && (
              <>
                <KpiCard href="/accounting" label="Cargo por servicio" value={wholeMoney(totals.serviceFees ?? 0)} />
                <KpiCard href="/accounting" label="Total cobrado" value={wholeMoney(totals.total ?? 0)} />
              </>
            )}
          </div>

          <div className={styles.visualGrid}>
            {days.length > 0 && (
              <section className={styles.panel} aria-labelledby="rep-dias">
                <div className={styles.panelHead}>
                  <h2 id="rep-dias">{free ? 'Registros por día' : 'Ventas por día'}</h2>
                  <span className={styles.muted}>{days.length === 31 ? 'Últimos 31 días con movimiento' : `${days.length} ${days.length === 1 ? 'día' : 'días'} con movimiento`}</span>
                </div>
                <div className={styles.columns} role="img" aria-label={free ? 'Registros por día' : 'Ventas por día'}>
                  {days.map((d, i) => {
                    const v = free ? d.tickets : Number(d.gross);
                    const date = new Date(`${d.date}T12:00:00`);
                    const prev = i > 0 ? new Date(`${days[i - 1]!.date}T12:00:00`) : null;
                    const newMonth = !prev || prev.getMonth() !== date.getMonth();
                    return (
                      <div key={d.date} className={styles.column} title={`${dayLabel(d.date)}: ${free ? `${formatCount(d.tickets)} boletos` : money(d.gross)}`}>
                        <span style={{ height: `${Math.max(3, Math.round((v / dayMax) * 100))}%` }} />
                        <small data-tick={majorDays.has(i) ? 'major' : undefined}>
                          {date.getDate()}
                          <i aria-hidden={!newMonth}>{newMonth ? date.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '') : '\u00a0'}</i>
                        </small>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {report.byChannel.length > 0 && (
              <section className={styles.panel} aria-labelledby="rep-canal">
                <div className={styles.panelHead}>
                  <h2 id="rep-canal">Por canal</h2>
                </div>
                <ul className={styles.bars}>
                  {report.byChannel.map((c) => {
                    const v = free ? c.tickets : Number(c.gross);
                    return (
                      <li key={c.channel}>
                        <div className={styles.barHead}>
                          <b>{channelLabel(c.channel)}</b>
                          <span>{free ? `${formatCount(c.tickets)} ${c.orders === c.tickets ? 'registros' : 'boletos'}` : money(c.gross)}</span>
                        </div>
                        <div className={styles.bar} data-channel={c.channel}>
                          <span style={{ width: `${Math.round((v / channelMax) * 100)}%` }} />
                        </div>
                        {free && c.orders === c.tickets ? null : (
                          <small>{formatCount(c.orders)} {free ? (c.orders === 1 ? 'registro' : 'registros') : c.orders === 1 ? 'compra' : 'compras'}</small>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>

          {report.byTerminal.length > 0 && (
            <Section title="Por taquilla">
              <div className={styles.wideOnly}>
                <DataTable label="Ventas por taquilla" columns={terminalColumns} data={report.byTerminal} rowKey={(r) => r.terminalId} />
              </div>
              <BreakdownList rows={report.byTerminal} name={(r) => r.terminalName} rowKey={(r) => r.terminalId} internal={internal} />
            </Section>
          )}

          {!free && report.byPaymentMethod.length > 0 && (
            <Section title="Por método de pago">
              <div className={styles.wideOnly}>
                <DataTable label="Ventas por método de pago" columns={methodColumns} data={report.byPaymentMethod} rowKey={(r) => r.paymentMethod} />
              </div>
              <BreakdownList rows={report.byPaymentMethod} name={(r) => paymentLabel(r.paymentMethod)} rowKey={(r) => r.paymentMethod} internal={internal} />
            </Section>
          )}
        </>
      )}

      {zReports.isError && <QueryError error={zReports.error} onRetry={() => zReports.refetch()} />}
      {/* Solo con el reporte ya pintado: si llegaba antes, se pintaba arriba y la empujaban fuera de la vista. */}
      {report && hasZ && zReports.data ? (
        <Section title="Cortes de caja">
          <div className={styles.wideOnly}>
            <DataTable
              label="Cortes de caja"
              columns={zColumns}
              data={zReports.data}
              rowKey={(r) => r.sessionId}
              defaultSort={{ key: 'endedAt', direction: 'desc' }}
            />
          </div>
          {/* Teléfono: cada corte en dos renglones (la tabla no cabe). */}
          <ul className={styles.breakdownList}>
            {[...zReports.data]
              .sort((a, b) => String(b.endedAt ?? '').localeCompare(String(a.endedAt ?? '')))
              .map((r) => {
                const { counted, variance, note, voidCount, voidTotal } = zReportCount(r.report);
                return (
                  <li key={r.sessionId}>
                    <span className={styles.breakdownName}>
                      {[r.terminalName ?? 'Terminal', r.cashierName].filter(Boolean).join(' · ')}
                    </span>
                    <strong className={styles.breakdownValue}>{varianceText(variance)}</strong>
                    <span className={styles.breakdownMeta}>
                      {formatDateTime(r.endedAt)} · esperado {money(zReportTotal(r.report))}
                      {counted == null ? '' : `, contado ${money(counted)}`}
                      {voidCount ? ` · ${voidCount === 1 ? '1 venta anulada' : `${voidCount} ventas anuladas`} por ${money(voidTotal)}` : ''}
                      {note ? ` · ${note}` : ''}
                    </span>
                  </li>
                );
              })}
          </ul>
        </Section>
      ) : null}

      {/* Al final y con el reporte ya pintado, para no empujar lo de arriba. */}
      {organizationId && !isPlatformRole(role) && (report || sales.isError) ? <EmailReports organizationId={organizationId} /> : null}
    </div>
  );
}
