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

/**
 * Compras reembolsadas donde se quedó el cargo por servicio (regla de Adam, 27-12-2026): ya no cuentan como compra
 * ni para el cliente, pero ese cargo sigue siendo ingreso nuestro. Lo decide `keepsFee` con sus reembolsos.
 */
const REFUNDED_KEEPING_FEE = {
  status: 'REFUNDED',
  fees: { gt: 0 },
  refunds: { some: { status: 'COMPLETED' } },
} satisfies Prisma.OrderWhereInput;

/** Órdenes con reembolso donde queda dinero. Hay que pasarlas por `hasMoney` y por `afterRefund`. */
export const REFUNDED_ORDER_WITH_MONEY = {
  OR: [{ status: 'PARTIALLY_REFUNDED' }, REFUNDED_KEEPING_FEE],
} satisfies Prisma.OrderWhereInput;

const PAGE = 5_000;

/**
 * Lee todas las filas de a poco. Prisma no puede traer relaciones de más de 32,767 filas en una consulta, y cancelar un
 * evento grande deja muchas más compras reembolsadas que esas.
 */
export async function allPages<T extends { id: string }>(
  read: (page: { orderBy: { id: 'asc' }; take: number; cursor?: { id: string }; skip?: number }) => Promise<T[]>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const last = rows[rows.length - 1];
    const page = await read({ orderBy: { id: 'asc' }, take: PAGE, ...(last ? { cursor: { id: last.id }, skip: 1 } : {}) });
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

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
  /** Ya no es una compra: se reembolsó y solo queda el cargo por servicio. */
  closed: boolean;
};

const returnedCents = (order: RefundableOrder) =>
  Math.min(cents(order.totalAmount), (order.refunds ?? []).reduce((sum, r) => sum + cents(r.amount), 0));

/**
 * ¿Se reembolsó todo menos el cargo? Se exige que lo devuelto sea justo eso: un contracargo del banco también deja la
 * orden en REFUNDED y ahí no se queda nada.
 */
export function keepsFee(order: RefundableOrder): boolean {
  const fees = cents(order.fees);
  return (
    order.status === 'REFUNDED' &&
    fees > 0 &&
    Math.abs(cents(order.totalAmount) - fees - returnedCents(order)) <= 1
  );
}

export const hasMoney = (order: RefundableOrder): boolean => order.status !== 'REFUNDED' || keepsFee(order);

/**
 * Lo que queda de una orden con reembolsos. Lo devuelto sale primero de los boletos (y la comisión baja con ellos); el
 * cargo por servicio solo se toca cuando se devuelve más que los boletos. Nunca queda negativo.
 */
export function afterRefund(order: RefundableOrder): KeptMoney {
  const paid = cents(order.totalAmount);
  const returned = returnedCents(order);
  const base = Math.max(0, paid - cents(order.fees));
  const keptBase = Math.max(0, base - returned);
  const share = base > 0 ? keptBase / base : paid > 0 ? (paid - returned) / paid : 1;
  const part = (value: Amount) => Math.round(cents(value) * share);
  const total = paid - returned;
  const fees = total - keptBase;
  const tax = part(order.taxAmount);
  return {
    subtotal: (keptBase - tax) / 100,
    fees: fees / 100,
    taxAmount: tax / 100,
    commissionAmount: part(order.commissionAmount) / 100,
    totalAmount: total / 100,
    refunded: returned / 100,
    share,
    closed: order.status === 'REFUNDED',
  };
}

const PARTIAL_SELECT = {
  id: true,
  status: true,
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

/**
 * Órdenes con reembolsos donde queda dinero: las reembolsadas en parte y las que solo conservan el cargo (`closed`).
 */
export async function partialRefunds(
  prisma: { order: Pick<Prisma.OrderDelegate, 'findMany'> },
  where: Prisma.OrderWhereInput,
): Promise<PartialOrder[]> {
  const orders = await allPages((page) =>
    prisma.order.findMany({ where: { ...where, ...REFUNDED_ORDER_WITH_MONEY }, select: PARTIAL_SELECT, ...page }),
  );
  return orders.filter(hasMoney).map(({ organizationId, eventId, channel, currency, ...order }) => ({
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

/** Cuántas siguen siendo compras. */
export const countOrders = (partials: KeptMoney[]): number => partials.filter((order) => !order.closed).length;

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
    return { ...row, _sum: sumMoney(row._sum, orders), _count: row._count + countOrders(orders) };
  });
  for (const orders of extra.values()) {
    const group = Object.fromEntries(keys.map((key) => [key, orders[0]![key]])) as Pick<PartialOrder, K>;
    merged.push({ ...group, _sum: sumMoney({}, orders), _count: countOrders(orders) } as (typeof merged)[number]);
  }
  return merged;
}
