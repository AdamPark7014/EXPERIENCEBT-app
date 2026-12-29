import { OrderStatus, PaymentGateway, PaymentMethod, RefundStatus, SalesChannel, type Prisma } from '@prisma/client';
import { csvRow } from '../../common/csv';

const PAGE = 2_000;

const STATUS: Record<OrderStatus, string> = {
  COMPLETED: 'Completada',
  PENDING: 'Pendiente',
  CANCELLED: 'Cancelada',
  REFUNDED: 'Reembolsada',
  PARTIALLY_REFUNDED: 'Reembolso parcial',
  FAILED: 'Fallida',
};

const CHANNEL: Record<SalesChannel, string> = {
  WEB: 'En línea',
  TAQUILLA: 'Taquilla',
  API: 'Socios',
  ADMIN: 'Panel',
};

const COLUMNS = [
  'Folio',
  'Fecha (hora de México)',
  'Evento',
  'Comprador',
  'Correo',
  'Boletos',
  'Tipo de boleto',
  'Canal',
  'Estado',
  'Pago',
  'Referencia de pago',
  'Total',
  'Devuelto',
  'Queda',
];

export const EXPORT_SELECT = {
  id: true,
  publicId: true,
  createdAt: true,
  status: true,
  channel: true,
  buyerName: true,
  buyerEmail: true,
  totalAmount: true,
  paymentMethod: true,
  posOps: true,
  event: { select: { title: true } },
  payment: { select: { gateway: true, externalId: true } },
  items: { select: { quantity: true, offer: { select: { name: true } } } },
  refunds: { where: { status: RefundStatus.COMPLETED }, select: { amount: true } },
} satisfies Prisma.OrderSelect;

type ExportOrder = Prisma.OrderGetPayload<{ select: typeof EXPORT_SELECT }>;

const when = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  dateStyle: 'short',
  timeStyle: 'short',
});

const inCounter = (order: ExportOrder) => order.channel === SalesChannel.TAQUILLA;

function paidWith(order: ExportOrder): string {
  if (Number(order.totalAmount) === 0) return 'Cortesía';
  if (inCounter(order)) return order.paymentMethod === PaymentMethod.CASH ? 'Efectivo' : 'Tarjeta en terminal';
  if (!order.payment) return '';
  if (order.payment.gateway === PaymentGateway.CASH) return 'Efectivo';
  if (order.paymentMethod === PaymentMethod.OXXO) return 'OXXO';
  if (order.paymentMethod === PaymentMethod.SPEI || order.paymentMethod === PaymentMethod.BANK_TRANSFER) {
    return 'Transferencia';
  }
  return 'Tarjeta en línea';
}

/** Con qué se busca el cobro en el banco: la autorización de la terminal o la referencia de la pasarela. */
function reference(order: ExportOrder): string {
  if (!inCounter(order)) return order.payment?.externalId ?? '';
  const ops = order.posOps as { cardAuthCode?: unknown } | null;
  return typeof ops?.cardAuthCode === 'string' ? ops.cardAuthCode : '';
}

export function exportRow(order: ExportOrder): string {
  const total = Number(order.totalAmount);
  const paid =
    order.status === OrderStatus.COMPLETED ||
    order.status === OrderStatus.PARTIALLY_REFUNDED ||
    order.status === OrderStatus.REFUNDED;
  const refunded = order.refunds.reduce((sum, refund) => sum + Number(refund.amount), 0);
  return csvRow([
    order.publicId,
    when.format(order.createdAt),
    order.event.title,
    /^Comp · /.test(order.buyerName) ? 'Cortesía' : order.buyerName,
    // La taquilla guarda un correo interno cuando el comprador no da el suyo.
    order.buyerEmail.endsWith('@pos.boletera.local') ? '' : order.buyerEmail,
    order.items.reduce((sum, item) => sum + item.quantity, 0),
    order.items.map((item) => `${item.quantity} ${item.offer?.name ?? ''}`.trim()).join(' + '),
    CHANNEL[order.channel],
    STATUS[order.status],
    paidWith(order),
    reference(order),
    total.toFixed(2),
    refunded.toFixed(2),
    (paid ? Math.max(0, total - refunded) : 0).toFixed(2),
  ]);
}

type ReadPage = (page: Pick<Prisma.OrderFindManyArgs, 'where' | 'orderBy' | 'take'>) => Promise<ExportOrder[]>;

/**
 * Todas las compras, por pedazos: se mandan mientras se leen, sin juntar 280,000 en la memoria. El BOM es para que
 * Excel abra bien los acentos.
 */
export async function* ordersCsv(read: ReadPage): AsyncGenerator<string> {
  yield `\uFEFF${COLUMNS.join(',')}\n`;
  let last: ExportOrder | undefined;
  for (;;) {
    const orders = await read({
      // El tope de fecha deja que el índice empiece donde quedó, en vez de recorrer otra vez lo ya mandado.
      where: last
        ? { createdAt: { lte: last.createdAt }, OR: [{ createdAt: { lt: last.createdAt } }, { id: { lt: last.id } }] }
        : {},
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PAGE,
    });
    if (orders.length) yield `${orders.map(exportRow).join('\n')}\n`;
    if (orders.length < PAGE) return;
    last = orders[orders.length - 1];
  }
}
