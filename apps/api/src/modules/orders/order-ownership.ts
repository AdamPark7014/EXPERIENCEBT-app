import type { Prisma } from '@prisma/client';

/**
 * ¿De quién es una compra? Regla única para ver boletos, PDF, QR, «Mis compras»
 * y transferencias.
 *
 * Registrarse no prueba que el correo sea tuyo (no hay verificación por correo).
 * Antes bastaba con crear una cuenta con el correo de otra persona para ver y
 * transferir sus boletos: las compras como invitado se ligan a la cuenta que
 * tenga ese correo, y además se comparaba el correo del comprador. Ahora:
 *  - una cuenta con correo verificado (Google) es dueña de todo lo comprado
 *    con ese correo;
 *  - una cuenta sin verificar solo es dueña de lo que compró con su sesión
 *    abierta (`posOps.placedBy`).
 */
export type OrderOwnershipFacts = {
  userId: string;
  buyerEmail: string;
  posOps?: unknown;
};

export type AccountFacts = { id: string; email: string; emailVerified: boolean };

export function orderPlacedBy(posOps: unknown): string | undefined {
  if (!posOps || typeof posOps !== 'object' || Array.isArray(posOps)) return undefined;
  const v = (posOps as Record<string, unknown>).placedBy;
  return typeof v === 'string' && v ? v : undefined;
}

export function buyerOwnsOrder(order: OrderOwnershipFacts, account: AccountFacts): boolean {
  if (orderPlacedBy(order.posOps) === account.id) return true;
  if (!account.emailVerified) return false;
  if (order.userId === account.id) return true;
  const email = account.email.trim().toLowerCase();
  return Boolean(email) && order.buyerEmail.trim().toLowerCase() === email;
}

export function buyerOrdersWhere(
  userId: string,
  account: { email: string; emailVerified: boolean } | null,
): Prisma.OrderWhereInput {
  const placed: Prisma.OrderWhereInput = { posOps: { path: ['placedBy'], equals: userId } };
  if (!account?.emailVerified) return placed;
  return {
    OR: [
      placed,
      { userId },
      { buyerEmail: { equals: account.email.trim().toLowerCase(), mode: 'insensitive' } },
    ],
  };
}
