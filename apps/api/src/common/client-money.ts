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
 * Se usa con sumas de órdenes COMPLETED. Una orden reembolsada ya no está en ese estado: restar además el
 * reembolso lo descontaría dos veces.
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
