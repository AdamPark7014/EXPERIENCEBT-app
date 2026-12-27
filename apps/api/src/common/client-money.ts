import type { Prisma } from '@prisma/client';

type Amount = Prisma.Decimal | number | string | null | undefined;

export type OrderMoneySums = {
  totalAmount?: Amount;
  fees?: Amount;
  taxAmount?: Amount;
  commissionAmount?: Amount;
};

const cents = (value: Amount) => Math.round(Number(value ?? 0) * 100);

/**
 * Lo que le toca al cliente, con la regla de Contabilidad (Adam, 27-12-2026): el precio de los boletos, sin
 * nuestro cargo por servicio, menos la comisión guardada en cada orden. Las cortesías suman cero.
 *
 * Se usa con sumas de órdenes COMPLETED más lo que queda de las reembolsadas en parte (`partialRefunds`). Lo
 * devuelto ya no está en esas sumas: restar además el reembolso lo descontaría dos veces.
 */
export function clientMoney(sums: OrderMoneySums): { gross: number; commission: number; net: number } {
  const gross = cents(sums.totalAmount) - cents(sums.fees) - cents(sums.taxAmount);
  const commission = cents(sums.commissionAmount);
  return { gross: gross / 100, commission: commission / 100, net: (gross - commission) / 100 };
}

/** Columnas de `Order` que hay que sumar para `clientMoney`. */
export const CLIENT_MONEY_SUM = {
  totalAmount: true,
  fees: true,
  taxAmount: true,
  commissionAmount: true,
} as const;

/** Órdenes con dinero que se queda: las pagadas y las reembolsadas solo en parte (Adam, 27-12-2026). */
export const PAID_ORDER = { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] } satisfies Prisma.EnumOrderStatusFilter;

/** Lo que hay que leer de una orden para saber cuánto queda pagado: ver `afterRefund`. */
export const DONE_REFUNDS = {
  where: { status: 'COMPLETED' },
  select: { amount: true },
} satisfies Prisma.Order$refundsArgs;

type RefundableOrder = {
  status?: string;
  totalAmount: Amount;
  fees?: Amount;
  taxAmount?: Amount;
  commissionAmount?: Amount;
  refunds?: { amount: Amount }[];
};

export type KeptMoney = {
  subtotal: number;
  fees: number;
  taxAmount: number;
  commissionAmount: number;
  totalAmount: number;
  /** Lo que ya se devolvió. */
  refunded: number;
  /** Parte de la compra que sigue pagada, de 0 a 1. */
  share: number;
};

/**
 * Lo que queda de una orden reembolsada en parte. Boletos, cargo por servicio y comisión bajan en la misma
 * proporción: así nunca queda negativo y, si se devuelve todo, no queda nada para nadie.
 */
export function afterRefund(order: RefundableOrder): KeptMoney {
  const paid = cents(order.totalAmount);
  const returned = Math.min(paid, (order.refunds ?? []).reduce((sum, r) => sum + cents(r.amount), 0));
  const share = paid > 0 ? (paid - returned) / paid : 1;
  const part = (value: Amount) => Math.round(cents(value) * share);
  const fees = part(order.fees);
  const tax = part(order.taxAmount);
  const total = paid - returned;
  return {
    subtotal: (total - fees - tax) / 100,
    fees: fees / 100,
    taxAmount: tax / 100,
    commissionAmount: part(order.commissionAmount) / 100,
    totalAmount: total / 100,
    refunded: returned / 100,
    share,
  };
}

const PARTIAL_SELECT = {
  organizationId: true,
  eventId: true,
  channel: true,
  currency: true,
  totalAmount: true,
  fees: true,
  taxAmount: true,
  commissionAmount: true,
  refunds: DONE_REFUNDS,
} satisfies Prisma.OrderSelect;

export type PartialOrder = Pick<
  Prisma.OrderGetPayload<{ select: typeof PARTIAL_SELECT }>,
  'organizationId' | 'eventId' | 'channel' | 'currency'
> &
  KeptMoney;

/** Órdenes reembolsadas en parte, ya con lo que queda pagado. Son pocas: se leen una por una. */
export async function partialRefunds(
  prisma: { order: Pick<Prisma.OrderDelegate, 'findMany'> },
  where: Prisma.OrderWhereInput,
): Promise<PartialOrder[]> {
  const orders = await prisma.order.findMany({
    where: { ...where, status: 'PARTIALLY_REFUNDED' },
    select: PARTIAL_SELECT,
  });
  return orders.map(({ organizationId, eventId, channel, currency, ...order }) => ({
    organizationId,
    eventId,
    channel,
    currency,
    ...afterRefund(order),
  }));
}

type MoneySums = { totalAmount: number; fees: number; taxAmount: number; commissionAmount: number };

/** Suma de las órdenes completas más lo que queda de las reembolsadas en parte. */
export function sumMoney(sums: OrderMoneySums, partials: KeptMoney[]): MoneySums {
  const add = (key: keyof MoneySums) =>
    partials.reduce((total, order) => total + cents(order[key]), cents(sums[key])) / 100;
  return {
    totalAmount: add('totalAmount'),
    fees: add('fees'),
    taxAmount: add('taxAmount'),
    commissionAmount: add('commissionAmount'),
  };
}

/** Lo mismo para un `groupBy`: cada orden reembolsada en parte entra en su grupo, o abre uno. */
export function groupMoney<K extends 'organizationId' | 'eventId' | 'channel' | 'currency'>(
  rows: (Pick<PartialOrder, K> & { _sum: OrderMoneySums; _count: number })[],
  partials: PartialOrder[],
  keys: K[],
): (Pick<PartialOrder, K> & { _sum: MoneySums; _count: number })[] {
  const keyOf = (row: Pick<PartialOrder, K>) => keys.map((key) => String(row[key])).join('|');
  const extra = new Map<string, PartialOrder[]>();
  for (const order of partials) extra.set(keyOf(order), [...(extra.get(keyOf(order)) ?? []), order]);
  const merged = rows.map((row) => {
    const orders = extra.get(keyOf(row)) ?? [];
    extra.delete(keyOf(row));
    return { ...row, _sum: sumMoney(row._sum, orders), _count: row._count + orders.length };
  });
  for (const orders of extra.values()) {
    const group = Object.fromEntries(keys.map((key) => [key, orders[0]![key]])) as Pick<PartialOrder, K>;
    merged.push({ ...group, _sum: sumMoney({}, orders), _count: orders.length } as (typeof merged)[number]);
  }
  return merged;
}
