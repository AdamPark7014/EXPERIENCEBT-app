import { Prisma } from '@prisma/client';
import { DONE_REFUNDS, REFUNDED_ORDER_WITH_MONEY, afterRefund, allPages, hasMoney } from './client-money';

type SalesDb = {
  $queryRaw: (sql: Prisma.Sql) => Promise<unknown>;
  order: Pick<Prisma.OrderDelegate, 'findMany'>;
};

export type SalesScope = { organizationId?: string; eventId?: string; from?: Date; to?: Date };

export type SalesFigures = {
  orders: number;
  tickets: number;
  /** Lo pagado por los boletos; una cortesía cuenta como boleto entregado, no como venta. */
  gross: number;
  serviceFees: number;
  commission: number;
  total: number;
};

export type SalesLine = SalesFigures & {
  day: string;
  channel: string;
  paymentMethod: string;
  terminalId: string | null;
};

export type OfferSales = { offerId: string; tickets: number; gross: number };

type Numeric = Prisma.Decimal | bigint | number | string | null;
type RawLine = Omit<SalesLine, keyof SalesFigures> & Record<keyof SalesFigures, Numeric>;
type RawOffer = { offerId: string; tickets: Numeric; gross: Numeric };

const TERMINAL = Prisma.sql`CASE WHEN o.channel = 'TAQUILLA' THEN o."posOps"->>'terminalId' END`;

const completedOrders = ({ organizationId, eventId, from, to }: SalesScope) =>
  Prisma.join(
    [
      Prisma.sql`o.status = 'COMPLETED'`,
      ...(organizationId ? [Prisma.sql`o."organizationId" = ${organizationId}`] : []),
      ...(eventId ? [Prisma.sql`o."eventId" = ${eventId}`] : []),
      ...(from ? [Prisma.sql`o."createdAt" >= ${from}`] : []),
      ...(to ? [Prisma.sql`o."createdAt" <= ${to}`] : []),
    ],
    ' AND ',
  );

/**
 * Las ventas ya sumadas por día, canal, forma de pago y caja, y por tipo de boleto. Las compras completas las suma la
 * base: leerlas una por una tiraba los reportes al pasar de 32,767 compras (28-12-2026). Las que tienen reembolso sí
 * se leen, porque cada una se reparte distinto (`afterRefund`), y salen además en `refunded`.
 */
export async function readSales(db: SalesDb, scope: SalesScope, timeZone: string) {
  const day = Prisma.sql`to_char(o."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')`;
  const where = completedOrders(scope);
  const [rawLines, rawOffers, touched] = await Promise.all([
    db.$queryRaw(Prisma.sql`
      SELECT day, channel, "paymentMethod", "terminalId",
             COUNT(*) AS orders,
             COALESCE(SUM(tickets), 0) AS tickets,
             COALESCE(SUM(subtotal) FILTER (WHERE "totalAmount" > 0), 0) AS gross,
             SUM(fees) AS "serviceFees",
             SUM("commissionAmount") AS commission,
             SUM("totalAmount") AS total
      FROM (
        SELECT ${day} AS day, o.channel::text AS channel, o."paymentMethod"::text AS "paymentMethod",
               ${TERMINAL} AS "terminalId", o.subtotal, o.fees, o."commissionAmount", o."totalAmount", i.tickets
        FROM "Order" o
        LEFT JOIN (
          SELECT i."orderId", SUM(i.quantity) AS tickets
          FROM "OrderItem" i
          JOIN "Order" o ON o.id = i."orderId"
          WHERE ${where}
          GROUP BY 1
        ) i ON i."orderId" = o.id
        WHERE ${where}
      ) sales
      GROUP BY 1, 2, 3, 4
    `) as Promise<RawLine[]>,
    db.$queryRaw(Prisma.sql`
      SELECT i."offerId",
             SUM(i.quantity) AS tickets,
             COALESCE(SUM(i.subtotal) FILTER (WHERE o."totalAmount" > 0), 0) AS gross
      FROM "OrderItem" i
      JOIN "Order" o ON o.id = i."orderId"
      WHERE ${where}
      GROUP BY 1
    `) as Promise<RawOffer[]>,
    allPages((page) =>
      db.order.findMany({
        where: {
          ...REFUNDED_ORDER_WITH_MONEY,
          organizationId: scope.organizationId,
          eventId: scope.eventId,
          createdAt: { gte: scope.from, lte: scope.to },
        },
        select: {
          id: true,
          status: true,
          channel: true,
          paymentMethod: true,
          posOps: true,
          fees: true,
          taxAmount: true,
          totalAmount: true,
          commissionAmount: true,
          createdAt: true,
          refunds: DONE_REFUNDS,
          items: { select: { quantity: true, offerId: true, subtotal: true } },
        },
        ...page,
      }),
    ),
  ]);

  const lines: SalesLine[] = rawLines.map((row) => ({
    day: row.day,
    channel: row.channel,
    paymentMethod: row.paymentMethod,
    terminalId: row.terminalId,
    orders: Number(row.orders),
    tickets: Number(row.tickets),
    gross: Number(row.gross),
    serviceFees: Number(row.serviceFees),
    commission: Number(row.commission),
    total: Number(row.total),
  }));
  const offers: OfferSales[] = rawOffers.map((row) => ({
    offerId: row.offerId,
    tickets: Number(row.tickets),
    gross: Number(row.gross),
  }));

  const dayOf = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const refunded = touched.filter(hasMoney).map((order) => ({ order, kept: afterRefund(order) }));
  for (const { order, kept } of refunded) {
    lines.push({
      day: dayOf.format(order.createdAt),
      channel: order.channel,
      paymentMethod: order.paymentMethod,
      terminalId:
        order.channel === 'TAQUILLA' ? ((order.posOps as { terminalId?: string } | null)?.terminalId ?? null) : null,
      orders: kept.closed ? 0 : 1,
      tickets: kept.closed ? 0 : order.items.reduce((sum, item) => sum + item.quantity, 0),
      gross: kept.totalAmount > 0 ? kept.subtotal : 0,
      serviceFees: kept.fees,
      commission: kept.commissionAmount,
      total: kept.totalAmount,
    });
    if (kept.closed) continue;
    for (const item of order.items) {
      offers.push({
        offerId: item.offerId,
        tickets: item.quantity,
        gross: kept.totalAmount > 0 ? Number(item.subtotal) * kept.share : 0,
      });
    }
  }
  return { lines, offers, refunded: refunded.map(({ kept }) => kept) };
}
