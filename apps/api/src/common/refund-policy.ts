import { BadRequestException } from '@nestjs/common';
import { EventStatus, OrderStatus, RefundReason, RefundStatus, type Prisma } from '@prisma/client';

/**
 * Regla de Adam (27-12-2026): se devuelve todo menos el cargo por servicio. Solo si el evento se canceló o si se
 * cobró sin entregar boleto se devuelve también el cargo.
 */
const WITH_FEE: readonly RefundReason[] = [RefundReason.EVENT_CANCELLED, RefundReason.TICKET_NOT_RECEIVED];

type Amount = Prisma.Decimal | number | string | null | undefined;

const cents = (value: Amount) => Math.round(Number(value ?? 0) * 100);

export type RefundableOrder = {
  status: OrderStatus;
  totalAmount: Amount;
  fees: Amount;
  posOps?: unknown;
  event?: { status: EventStatus } | null;
  refunds: { amount: Amount; status: RefundStatus; reason: RefundReason }[];
};

export type RefundPlan = {
  reasonCode: RefundReason;
  /** Lo que falta devolver. */
  amount: number;
  /** El cargo por servicio que se queda; cero si también se devuelve. */
  keptFee: number;
  /** Tope de lo que se devuelve en total: al llegar, la compra queda reembolsada. */
  limit: number;
};

/** Se cobró y no hubo boleto que entregar (ver `markPaidUnfulfilled`). */
export function isPaidUnfulfilled(order: { status: OrderStatus; posOps?: unknown }): boolean {
  const ops = order.posOps as { paidUnfulfilled?: unknown } | null | undefined;
  return order.status === OrderStatus.FAILED && Boolean(ops && typeof ops === 'object' && ops.paidUnfulfilled);
}

/** Lo que se devuelve en total por este motivo, en pesos. */
export function refundLimit(order: { totalAmount: Amount; fees: Amount }, reasons: readonly RefundReason[]): number {
  const total = cents(order.totalAmount);
  const withFee = reasons.some((reason) => WITH_FEE.includes(reason));
  return (withFee ? total : Math.max(0, total - cents(order.fees))) / 100;
}

/** Hay una devolución pedida que cierra la compra: mientras el banco devuelve el dinero, sus boletos no deben servir. */
export function fullRefundPending(order: Pick<RefundableOrder, 'totalAmount' | 'fees' | 'refunds'>): boolean {
  if (!order.refunds.some((r) => r.status === RefundStatus.PENDING)) return false;
  const live = order.refunds.filter((r) => r.status === RefundStatus.PENDING || r.status === RefundStatus.COMPLETED);
  const asked = live.reduce((sum, r) => sum + cents(r.amount), 0);
  return asked >= cents(refundLimit(order, live.map((r) => r.reason)));
}

/** El motivo que manda aunque quien reembolsa elija otro. */
export function forcedReason(order: Pick<RefundableOrder, 'status' | 'posOps' | 'event'>): RefundReason | null {
  if (isPaidUnfulfilled(order)) return RefundReason.TICKET_NOT_RECEIVED;
  return order.event?.status === EventStatus.CANCELLED ? RefundReason.EVENT_CANCELLED : null;
}

export function refundPlan(order: RefundableOrder, requested?: RefundReason): RefundPlan {
  const forced = forcedReason(order);
  if (requested === RefundReason.EVENT_CANCELLED && order.event && order.event.status !== EventStatus.CANCELLED) {
    throw new BadRequestException('El evento no está cancelado. Cancélalo primero para devolver también el cargo por servicio.');
  }
  const reasonCode = forced ?? requested ?? RefundReason.CUSTOMER_REQUEST;
  const done = order.refunds.filter((r) => r.status === RefundStatus.COMPLETED);
  const limit = refundLimit(order, [reasonCode, ...done.map((r) => r.reason)]);
  const returned = done.reduce((sum, r) => sum + cents(r.amount), 0);
  return {
    reasonCode,
    amount: Math.max(0, cents(limit) - returned) / 100,
    keptFee: (cents(order.totalAmount) - cents(limit)) / 100,
    limit,
  };
}

/** Lo que el panel necesita para enseñar cuánto se devuelve antes de confirmar. */
export function refundOptions(order: RefundableOrder) {
  const refundable =
    order.status === OrderStatus.COMPLETED ||
    order.status === OrderStatus.PARTIALLY_REFUNDED ||
    isPaidUnfulfilled(order);
  if (!refundable) return null;
  const normal = refundPlan(order);
  return {
    /** Lo que falta devolver con la regla normal (o todo, si el motivo ya está decidido). */
    amount: normal.amount,
    keptFee: normal.keptFee,
    /** Lo que falta devolver si se cobró y no hubo boleto. */
    amountWithFee: refundPlan(order, RefundReason.TICKET_NOT_RECEIVED).amount,
    forcedReason: forcedReason(order),
    pending: order.refunds.some((r) => r.status === RefundStatus.PENDING),
  };
}
