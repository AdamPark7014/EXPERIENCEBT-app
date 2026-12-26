'use client';

import { gatewayLabel, paymentStatusLabel } from '@/lib/payment-labels';
import { ShellIcon } from '@/components/shell/icons';

import { iconColor } from '@/components/shell/icon-tones';

import { Suspense, useState, useTransition } from 'react';
import {
  Button,
  EmptyState,
} from '@boletera/ui';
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
import { useDebounced } from '@/lib/use-debounced';
import { useSession } from '@/lib/use-session';
import { useToast } from '@/components/Toast/ToastProvider';
import { OrdersBulkBar } from './_components/OrdersBulkBar';
import { OrdersExceptions } from './_components/OrdersExceptions';
import { OrdersPageSkeleton } from './_components/OrdersPageSkeleton';
import { OrdersTable } from './_components/OrdersTable';
import { ConfirmActionModal } from './_lib/ConfirmActionModal';
import {
  RANGE_OPTIONS,
  STATUS_META,
  CHANNEL_LABELS,
  canCancel,
  canResendEmail,
  collectExceptions,
  formatKpiValue,
  kpiDeltaRatio,
  metricsRangeIso,
} from './_lib/format';
import type { MetricsRangeKey } from './_lib/types';
import { useOrdersUrlState } from './_lib/use-orders-url-state';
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

function OrdersOperationsCenter() {
  const toast = useToast();
  const url = useOrdersUrlState();
  const deferredQ = useDebounced(url.q);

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

  const metrics = metricsQuery.data;

  const busy = cancelMutation.isPending || resendMutation.isPending || pending;

  async function resendOne(order: OrderRow) {
    try {
      await resendMutation.mutateAsync(order.id);
      toast.success(`Boletos reenviados a ${order.buyerEmail}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron reenviar los boletos');
    }
  }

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
      description={countQuery.data ? `${total.toLocaleString('es-MX')} ${total === 1 ? 'compra' : 'compras'}` : 'Todas las compras'}
      bordered={false}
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
      {/* El periodo solo mueve los indicadores: sin ellos (equipo de ExperienceBT) era un control que no hacía nada. */}
      {scoped ? (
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
      ) : null}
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

      {hasOrders && scoped && exceptions.length > 0 ? <OrdersExceptions exceptions={exceptions} /> : null}

      <section className={styles.list} aria-label="Compras">
        <FilterBar
          filters={statusFilters}
          value={url.filterSelection}
          onChange={url.setFilterSelection}
          search={{
            value: url.q,
            onChange: url.setSearch,
            placeholder: 'Nombre, correo, folio o evento',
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

        {ordersQuery.error ? (
          <EmptyState
            title="No se pudieron cargar las compras"
            description={ordersQuery.error instanceof Error ? ordersQuery.error.message : 'Vuelve a intentarlo.'}
            illustration="error"
            tone="danger"
            action={
              <Button variant="secondary" size="sm" onClick={() => void ordersQuery.refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : orders.length === 0 ? (
          <EmptyState
            title={hasActiveFilters ? 'Sin resultados' : 'Sin compras'}
            description={
              hasActiveFilters
                ? 'Prueba con otra palabra o quita los filtros.'
                : 'Las compras aparecen aquí en cuanto se hacen.'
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
        ) : (
          <OrdersTable
            label="Listado de compras"
            orders={orders}
            hrefFor={(order) => `/orders/${order.id}`}
            showEvent
            free={allFree}
            {...(readOnly
              ? {}
              : { selectedKeys, onSelectionChange: setSelectedKeys, onResend: (order: OrderRow) => void resendOne(order) })}
          />
        )}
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
      </section>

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
