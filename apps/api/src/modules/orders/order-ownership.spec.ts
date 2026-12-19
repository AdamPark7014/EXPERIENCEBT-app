import { buyerOrdersWhere, buyerOwnsOrder } from './order-ownership';

const order = (over: Record<string, unknown> = {}) => ({
  userId: 'victima-guest',
  buyerEmail: 'Victima@Correo.mx',
  posOps: null,
  ...over,
});

describe('buyerOwnsOrder', () => {
  it('cuenta sin verificar con el correo de otra persona no ve su compra de invitado', () => {
    const atacante = { id: 'atk', email: 'victima@correo.mx', emailVerified: false };
    expect(buyerOwnsOrder(order(), atacante)).toBe(false);
    // Aunque la compra de invitado se haya ligado a su cuenta por el correo.
    expect(buyerOwnsOrder(order({ userId: 'atk' }), atacante)).toBe(false);
  });

  it('quien compró con su sesión abierta es dueño aunque no haya verificado', () => {
    const yo = { id: 'u1', email: 'yo@correo.mx', emailVerified: false };
    expect(buyerOwnsOrder(order({ userId: 'u1', posOps: { placedBy: 'u1' } }), yo)).toBe(true);
  });

  it('correo verificado (Google) es dueño de lo comprado con ese correo', () => {
    const victima = { id: 'v', email: 'victima@correo.mx', emailVerified: true };
    expect(buyerOwnsOrder(order(), victima)).toBe(true);
  });

  it('la lista sin verificar solo trae lo comprado con sesión', () => {
    expect(buyerOrdersWhere('u1', { email: 'a@b.mx', emailVerified: false })).toEqual({
      posOps: { path: ['placedBy'], equals: 'u1' },
    });
    const verified = buyerOrdersWhere('u1', { email: 'A@b.mx', emailVerified: true }) as { OR: unknown[] };
    expect(verified.OR).toHaveLength(3);
  });
});
