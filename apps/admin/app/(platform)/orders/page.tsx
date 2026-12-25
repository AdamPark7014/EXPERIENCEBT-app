'use client';

import { gatewayLabel, paymentLabel, paymentStatusLabel } from '@/lib/payment-labels';
import { ShellIcon } from '@/components/shell/icons';

import { iconColor } from '@/components/shell/icon-tones';

import { Suspense, useDeferredValue, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  type DataTableColumn,
} from '@boletera/ui';
import { DonutChart } from '@boletera/ui/src/components/DonutChart';
import { FilterBar, type FilterDefinition } from '@boletera/ui/src/components/FilterBar';
import { KpiCard } from '@boletera/ui/src/components/KpiCard';
import { PageHeader } from '@boletera/ui/src/components/PageHeader';
import { Section } from '@boletera/ui/src/components/Section';
import { SegmentedControl } from '@boletera/ui/src/components/SegmentedControl';
import {
  useCancelOrder,
  useOrdersCount,
  useOrdersPages,
  useResendOrderEmail,
  type OrderRow,
} from '@/lib/queries/orders';
import { useOrdersMetrics } from '@/lib/queries/metrics';
import { isPlatformRole } from '@boletera/shared';
import { useSession } from '@/lib/use-session';
import { useToast } from '@/components/Toast/ToastProvider';
import { ChannelBadge, OrderStatusBadge } from './_components/OrderBadges';
import { OrdersBulkBar } from './_components/OrdersBulkBar';
import { OrdersExceptions } from './_components/OrdersExceptions';
import { OrdersPageSkeleton } from './_components/OrdersPageSkeleton';
import { ConfirmActionModal } from './_lib/ConfirmActionModal';
import {
  RANGE_OPTIONS,
  STATUS_META,
  CHANNEL_LABELS,
  canCancel,
  canResendEmail,
  collectExceptions,
  formatKpiValue,
  formatShortDate,
  kpiDeltaRatio,
  metricsRangeIso,
  money,
} from './_lib/format';
import type { MetricsRangeKey } from './_lib/types';
import { useOrdersUrlState } from './_lib/use-orders-url-state';
import { readableLabel } from '@/lib/readable-label';
import styles from './orders.module.scss';

function csvCell(value: string | number): string {
  const text = String(value ?? '');
  // Evita que Excel interprete una celda como fórmula (=, +, -, @).
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function downloadOrdersCsv(rows: readonly OrderRow[]) {
  const when = new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Mexico_City',
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const head = ['Orden', 'Fecha (hora de México)', 'Evento', 'Comprador', 'Correo', 'Canal', 'Estado', 'Pago', 'Total'];
  const lines = rows.map((o) =>
    [
      o.publicId,
      when.format(new Date(o.createdAt)),
      o.event.title,
      o.buyerName,
      o.buyerEmail,
      CHANNEL_LABELS[o.channel as keyof typeof CHANNEL_LABELS] ?? o.channel,
      STATUS_META[o.status as keyof typeof STATUS_META]?.label ?? o.status,
      o.payment ? `${gatewayLabel(o.payment.gateway)} · ${paymentStatusLabel(o.payment.status)}` : '',
      Number(o.totalAmount).toFixed(2),
    ]
      .map(csvCell)
      .join(','),
  );
  // BOM para que Excel abra los acentos bien.
  const blob = new Blob(['\ufeff' + [head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = `ordenes-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(href);
}

type BulkIntent = 'resend' | 'cancel' | null;

/** Cada estado con su color de siempre: en la escala de grises de la serie no se distinguían. */
const STATUS_COLOR: Record<string, string> = {
  COMPLETED: '#16a34a',
  PENDING: '#d97706',
  CANCELLED: '#94a3b8',
  REFUNDED: '#7c3aed',
  PARTIALLY_REFUNDED: '#2563eb',
  FAILED: '#dc2626',
};

function OrdersOperationsCenter() {
  const router = useRouter();
  const toast = useToast();
  const url = useOrdersUrlState();
  const deferredQ = useDeferredValue(url.q);

  const metricsRange = metricsRangeIso(url.range);
  const search = { q: deferredQ, statuses: url.statuses, channels: url.channels };
  const ordersQuery = useOrdersPages(search);
  const countQuery = useOrdersCount(search);
  const { organizationId: sessionOrgId, role } = useSession();
  // Promotor de solo lectura: sin selección ni acciones masivas que el servidor le negaría.
  const readOnly = role === 'PROMOTER';
  // Sin cliente en la sesión (consola de ExperienceBT) las métricas no tienen a quién medir: solo la lista.
  const scoped = Boolean(sessionOrgId) && role !== 'SUPER_ADMIN';
  const metricsQuery = useOrdersMetrics(metricsRange, { enabled: scoped });
  const cancelMutation = useCancelOrder();
  const resendMutation = useResendOrderEmail();

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [bulkIntent, setBulkIntent] = useState<BulkIntent>(null);
  const [pending, startTransition] = useTransition();

  const orders = ordersQuery.data?.pages.flat() ?? [];
  const total = countQuery.data?.total ?? orders.length;
  const hasActiveFilters = Boolean(url.q) || url.statuses.length > 0 || url.channels.length > 0;

  const exceptions = collectExceptions(orders);
  // Eventos gratuitos (registro sin cobro): no se muestran cobros, pagos ni reembolsos que siempre valen cero.
  const allFree = orders.length > 0 && orders.every((o) => Number(o.totalAmount) === 0);
  const hasOrders = orders.length > 0 || hasActiveFilters;

  const selectedOrders = orders.filter((order) => selectedKeys.includes(order.id));
  const canBulkResend =
    selectedOrders.length > 0 && selectedOrders.every(canResendEmail);
  const canBulkCancel =
    selectedOrders.length > 0 && selectedOrders.every(canCancel);

  const statusFilters: FilterDefinition[] = [
    {
      id: 'status',
      label: 'Estado',
      multiple: true,
      options: Object.entries(STATUS_META).map(([value, meta]) => ({
        value,
        label: meta.label,
      })),
    },
    {
      id: 'channel',
      label: 'Canal',
      multiple: true,
      options: Object.entries(CHANNEL_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    },
  ];

  const columns: DataTableColumn<OrderRow>[] = [
    {
      key: 'publicId',
      header: 'Referencia',
      width: 176,
      minWidth: 164,
      sortValue: (row) => row.publicId,
      render: (row) => (
        <div className={styles.refCell}>
          {/* Folio corto (los de la tienda son UUID de 36 caracteres y se encimaban); el completo en el título. */}
          <Link href={`/orders/${row.id}`} className={styles.refLink} title={row.publicId}>
            <code className={styles.code}>
              {row.publicId.length > 14 ? row.publicId.slice(0, 8).toUpperCase() : row.publicId}
            </code>
          </Link>
          <time dateTime={row.createdAt} className={styles.muted}>
            {formatShortDate(row.createdAt)}
          </time>
        </div>
      ),
    },
    {
      key: 'event',
      header: 'Evento',
      width: 220,
      sortValue: (row) => row.event.title,
      render: (row) => <span className={styles.eventTitle} title={row.event.title}>{row.event.title}</span>,
    },
    {
      key: 'buyer',
      header: 'Comprador',
      width: 250,
      sortValue: (row) => row.buyerName || row.buyerEmail,
      render: (row) => (
        <div className={styles.buyerCell}>
          <strong title={row.buyerName || undefined}>{row.buyerName ? readableLabel(row.buyerName, false) : '—'}</strong>
          <span className={styles.muted} title={row.buyerEmail}>{row.buyerEmail}</span>
          {row.emailDeliveryBlocked ? (
            <span className={styles.muted}>Correo inhabilitado (ya ingresó)</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'channel',
      header: 'Canal',
      width: 110,
      sortValue: (row) => row.channel,
      render: (row) => <ChannelBadge channel={row.channel} />,
    },
    {
      key: 'payment',
      header: 'Pago',
      width: 130,
      sortValue: (row) => row.payment?.gateway ?? '',
      render: (row) =>
        row.payment ? (
          <span className={styles.gateway}>
            {gatewayLabel(row.payment.gateway)}
            <small>{paymentStatusLabel(row.payment.status)}</small>
          </span>
        ) : (
          <span className={styles.muted}>—</span>
        ),
    },
    {
      key: 'totalAmount',
      header: 'Total',
      width: 120,
      align: 'right',
      sortValue: (row) => Number(row.totalAmount),
      render: (row) => (
        <span className={styles.amount}>{money(row.totalAmount, row.currency)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      width: 170,
      // Capataz ronda 7: «Reembolso parcial» no cabía en la última columna y la tabla se pasaba 7 px.
      minWidth: 150,
      sortValue: (row) => row.status,
      render: (row) => (
        <span className={styles.statusCell}>
          <OrderStatusBadge status={row.status} />
        </span>
      ),
    },
  ];

  const visibleColumns = allFree
    ? columns.filter((c) => c.key !== 'payment' && c.key !== 'totalAmount')
    : columns;

  const metrics = metricsQuery.data;
  const volumeSlices =
    metrics?.volumeByStatus?.rows?.map((row) => ({
      id: row.key,
      // La API puede mandar la clave cruda (COMPLETED): siempre en español.
      label: STATUS_META[row.key as keyof typeof STATUS_META]?.label ?? row.label,
      value: row.value,
      color: STATUS_COLOR[row.key],
    })) ?? [];
  const methodSlices =
    metrics?.paymentMethodBreakdown?.rows?.map((row) => ({
      id: row.key,
      label: paymentLabel(row.key, row.label),
      value: row.value,
    })) ?? [];

  const busy = cancelMutation.isPending || resendMutation.isPending || pending;

  async function runBulk() {
    if (!bulkIntent || selectedOrders.length === 0) return;
    const ids = selectedOrders.map((o) => o.id);
    startTransition(async () => {
      try {
        if (bulkIntent === 'resend') {
          await Promise.all(ids.map((id) => resendMutation.mutateAsync(id)));
          toast.success(
            ids.length === 1
              ? 'Correo reenviado'
              : `${ids.length} correos reenviados`,
          );
        } else {
          await Promise.all(ids.map((id) => cancelMutation.mutateAsync(id)));
          toast.success(
            ids.length === 1
              ? 'Orden cancelada'
              : `${ids.length} compras canceladas`,
          );
        }
        setSelectedKeys([]);
        setBulkIntent(null);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'No se pudo completar la acción');
      }
    });
  }

  // El título y sus controles se pintan desde el primer cuadro (capataz ronda 11: sin h1 mientras cargaba);
  // solo los datos esperan, con el esqueleto del mismo alto, así la página no salta (CLS).
  const header = (
    <PageHeader
      title="Ventas"
      description="Todas las compras, sus cobros y lo que falta resolver."
      actions={
        <div className={styles.headerActions}>
          {/* Exportar lo que se ve (filtros y búsqueda incluidos) para conciliar en Excel. */}
          <Button
            variant="secondary"
            size="md"
            disabled={orders.length === 0}
            onClick={() => downloadOrdersCsv(orders)}
          >
            Exportar CSV
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              void ordersQuery.refetch();
              void countQuery.refetch();
              void metricsQuery.refetch();
            }}
          >
            Actualizar
          </Button>
        </div>
      }
    >
      <SegmentedControl<MetricsRangeKey>
        label="Rango de métricas"
        size="md"
        value={url.range}
        onValueChange={url.setRange}
        options={RANGE_OPTIONS.map((option) => ({
          value: option.value,
          label: option.label,
        }))}
      />
    </PageHeader>
  );

  if (ordersQuery.isPending) {
    return (
      <div className={styles.page}>
        {header}
        <OrdersPageSkeleton variant="list" withHeader={false} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}

      {!scoped || (!ordersQuery.isPending && !hasOrders) ? null : (
      <Section columns={allFree ? 2 : isPlatformRole(role) ? 4 : 3} gap="md" className={styles.kpiSection} aria-label="Indicadores">
        <KpiCard
          href="/reports"
          icon={<ShellIcon name="orders" size={15} />}
          iconColor={iconColor('orders')}
          label={metrics?.kpis.completedOrders.label ?? 'Compras completadas'}
          value={
            metrics
              ? formatKpiValue(
                  metrics.kpis.completedOrders.value,
                  metrics.kpis.completedOrders.unit,
                )
              : '—'
          }
          delta={kpiDeltaRatio(metrics?.kpis.completedOrders.deltaPercent)}
          loading={metricsQuery.isPending}
          tone="success"
        />
        {/* Lo cobrado lleva nuestro cargo: solo lo ve ExperienceBT. El cliente tiene sus ventas en Resumen y Reportes. */}
        {allFree || !isPlatformRole(role) ? null : (
        <KpiCard
          href="/reports"
          icon={<ShellIcon name="payouts" size={15} />}
          iconColor={iconColor('payouts')}
          label={metrics?.kpis.grossRevenue.label ?? 'Ingreso bruto'}
          value={
            metrics
              ? formatKpiValue(metrics.kpis.grossRevenue.value, metrics.kpis.grossRevenue.unit)
              : '—'
          }
          hint="Lo cobrado al público, con cargos"
          delta={kpiDeltaRatio(metrics?.kpis.grossRevenue.deltaPercent)}
          loading={metricsQuery.isPending}
          tone="accent"
        />
        )}
        <KpiCard
          href="/reports"
          icon={<ShellIcon name="check" size={15} />}
          iconColor={iconColor('check')}
          label={metrics?.kpis.approvalRate.label ?? 'Tasa de aprobación'}
          value={
            metrics
              ? formatKpiValue(metrics.kpis.approvalRate.value, metrics.kpis.approvalRate.unit)
              : '—'
          }
          delta={kpiDeltaRatio(metrics?.kpis.approvalRate.deltaPercent)}
          loading={metricsQuery.isPending}
          tone="info"
        />
        {allFree ? null : (
        <KpiCard
          href="/reports"
          icon={<ShellIcon name="resale" size={15} />}
          iconColor={iconColor('resale')}
          label={metrics?.kpis.refundRate.label ?? 'Tasa de reembolso'}
          value={
            metrics
              ? formatKpiValue(metrics.kpis.refundRate.value, metrics.kpis.refundRate.unit)
              : '—'
          }
          delta={kpiDeltaRatio(metrics?.kpis.refundRate.deltaPercent)}
          invertDelta
          loading={metricsQuery.isPending}
          tone="warning"
          hint={
            metrics
              ? `${formatKpiValue(
                  metrics.kpis.chargebackCount.value,
                  metrics.kpis.chargebackCount.unit,
                )} contracargos`
              : undefined
          }
        />
        )}
      </Section>
      )}

      {hasOrders && scoped ? (
      <div className={styles.trendsRow} data-free={allFree ? 'true' : undefined}>
        <section className={styles.chartCard} aria-label="Compras por estado">
          <header className={styles.chartHead}>
            <h2>Compras por estado</h2>
          </header>
          {metricsQuery.isPending ? (
            <div className={styles.shellBlock} style={{ height: 180 }} role="status" aria-busy="true" />
          ) : metricsQuery.error ? (
            <EmptyState
              title="No se pudo cargar la tendencia"
              description={
                metricsQuery.error instanceof Error
                  ? metricsQuery.error.message
                  : 'Error al consultar métricas de volumen.'
              }
              illustration="error"
              tone="danger"
              size="sm"
              action={
                <Button variant="secondary" size="sm" onClick={() => void metricsQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : volumeSlices.length === 0 ? (
            <EmptyState
              title="Sin volumen"
              description="Aún no hay compras en el rango seleccionado."
              illustration="chart"
              size="sm"
            />
          ) : (
            <DonutChart
              label="Volumen de compras por estado"
              slices={volumeSlices}
              height={200}
              centerLabel="Compras"
            />
          )}
        </section>

        {allFree ? null : (
        <section className={styles.chartCard} aria-label="Métodos de pago">
          <header className={styles.chartHead}>
            <h2>Métodos de pago</h2>
          </header>
          {metricsQuery.isPending ? (
            <div className={styles.shellBlock} style={{ height: 180 }} role="status" aria-busy="true" />
          ) : metricsQuery.error ? (
            <EmptyState
              title="No se pudo cargar el desglose"
              description={
                metricsQuery.error instanceof Error
                  ? metricsQuery.error.message
                  : 'Error al consultar métodos de pago.'
              }
              illustration="error"
              tone="danger"
              size="sm"
              action={
                <Button variant="secondary" size="sm" onClick={() => void metricsQuery.refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : methodSlices.length === 0 ? (
            <EmptyState
              title="Sin métodos"
              description="No hay desglose de pagos en este periodo."
              illustration="chart"
              size="sm"
            />
          ) : (
            <DonutChart
              label="Desglose por método de pago"
              slices={methodSlices}
              height={200}
              /* Los valores son importes, no conteos: el centro decía «208 Pagos» con $208 cobrados. */
              formatValue={(value) => money(value, 'MXN').replace(/\.00$/, '').replace(/\s?MXN$/, '')}
              // El total cobrado lleva nuestro cargo: al cliente solo se le enseña el reparto.
              {...(isPlatformRole(role) ? { centerLabel: 'Cobrado' } : { center: 'Reparto' })}
            />
          )}
        </section>
        )}

        {exceptions.length > 0 ? <OrdersExceptions exceptions={exceptions} /> : null}
      </div>
      ) : null}

      <Section
        title="Compras"
        description={`Mostrando ${orders.length.toLocaleString('es-MX')} de ${total.toLocaleString('es-MX')}`}
        className={styles.tableSection}
        actions={
          selectedKeys.length > 0 ? (
            <Badge tone="accent" variant="soft" size="sm">
              {selectedKeys.length} seleccionadas
            </Badge>
          ) : null
        }
      >
        <FilterBar
          filters={statusFilters}
          value={url.filterSelection}
          onChange={url.setFilterSelection}
          search={{
            value: url.q,
            onChange: url.setSearch,
            placeholder: 'Orden, comprador o evento',
          }}
        />

        <OrdersBulkBar
          count={selectedKeys.length}
          canResend={canBulkResend}
          canCancel={canBulkCancel}
          busy={busy}
          onResend={() => setBulkIntent('resend')}
          onCancel={() => setBulkIntent('cancel')}
          onClear={() => setSelectedKeys([])}
        />

        <DataTable
          label="Listado de compras"
          columns={visibleColumns}
          data={orders}
          rowKey={(row) => row.id}
          selectable={!readOnly}
          selectedKeys={selectedKeys}
          onSelectionChange={setSelectedKeys}
          loading={ordersQuery.isPending}
          error={
            ordersQuery.error instanceof Error
              ? ordersQuery.error.message
              : ordersQuery.error
                ? 'No se pudieron cargar las compras'
                : null
          }
          onRetry={() => void ordersQuery.refetch()}
          onRowClick={(row) => router.push(`/orders/${row.id}`)}
          maxHeight={100_000}
          rowHeight={56}
          virtualizeFrom={Number.POSITIVE_INFINITY}
          density="default"
          empty={
            <EmptyState
              title={hasActiveFilters ? 'Sin resultados' : 'Sin compras'}
              description={
                !hasActiveFilters
                  ? 'Las compras aparecen aquí en cuanto se hacen.'
                  : 'Prueba con otra palabra o quita los filtros.'
              }
              illustration={hasActiveFilters ? 'search' : 'inbox'}
              action={
                hasActiveFilters ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      url.setSearch('');
                      url.setFilterSelection({});
                    }}
                  >
                    Limpiar filtros
                  </Button>
                ) : undefined
              }
            />
          }
        />
        {orders.length > 0 ? (
          <ul className={styles.mobileList} aria-label="Compras">
            {orders.map((row) => (
              <li key={row.id}>
                <Link href={`/orders/${row.id}`} className={styles.mobileCard}>
                  <span className={styles.mobileTop}>
                    <strong title={row.buyerName || row.buyerEmail || undefined}>
                      {row.buyerName ? readableLabel(row.buyerName, false) : row.buyerEmail || row.publicId}
                    </strong>
                    <OrderStatusBadge status={row.status} />
                  </span>
                  <span className={styles.mobileMeta} title={row.event.title}>{row.event.title}</span>
                  <span className={styles.mobileFoot}>
                    <span>{formatShortDate(row.createdAt)} · {(CHANNEL_LABELS as Record<string, string>)[row.channel] ?? row.channel}</span>
                    {allFree ? null : <b>{money(row.totalAmount, row.currency)}</b>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {ordersQuery.hasNextPage ? (
          <div className={styles.loadMore}>
            <Button
              variant="secondary"
              size="md"
              disabled={ordersQuery.isFetchingNextPage}
              onClick={() => void ordersQuery.fetchNextPage()}
            >
              {ordersQuery.isFetchingNextPage ? 'Cargando…' : 'Ver más compras'}
            </Button>
          </div>
        ) : null}
      </Section>

      <ConfirmActionModal
        open={bulkIntent !== null}
        title={
          bulkIntent === 'cancel'
            ? 'Cancelar compras pendientes'
            : 'Reenviar boletos'
        }
        description={
          bulkIntent === 'cancel'
            ? `Se cancelarán ${selectedOrders.length} compras que no se pagaron. No se puede deshacer.`
            : `Cada comprador recibe otra vez el correo con sus boletos (${selectedOrders.length} en total).`
        }
        confirmLabel={bulkIntent === 'cancel' ? 'Cancelar compras' : 'Reenviar boletos'}
        tone={bulkIntent === 'cancel' ? 'danger' : 'primary'}
        busy={busy}
        onClose={() => setBulkIntent(null)}
        onConfirm={() => void runBulk()}
      />
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<OrdersPageSkeleton variant="list" />}>
      <OrdersOperationsCenter />
    </Suspense>
  );
}
