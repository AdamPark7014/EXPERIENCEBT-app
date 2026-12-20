process.env.JWT_SECRET = process.env.JWT_SECRET || 'prueba-unitaria-llave-de-ordenes-0123456789abcdef';
import { issueOrderCapabilityToken } from '../auth/order-capability';
import { OrdersService } from './orders.service';

describe('ligar a la cuenta las compras del teléfono', () => {
  const rows: Record<string, { id: string; posOps: unknown }> = {
    A1: { id: 'o-a1', posOps: null },
    B2: { id: 'o-b2', posOps: { placedBy: 'otra-cuenta' } },
    C3: { id: 'o-c3', posOps: { placedBy: 'u1', kiosk: true } },
    D4: { id: 'o-d4', posOps: { kiosk: true } },
  };
  const prisma = {
    order: {
      findFirst: jest.fn(async ({ where }: { where: { publicId: string } }) => rows[where.publicId] ?? null),
      update: jest.fn(async (a: unknown) => a),
    },
  };
  const svc = new (OrdersService as any)(prisma) as OrdersService;
  const llave = (publicId: string, id = `o-${publicId.toLowerCase()}`) => issueOrderCapabilityToken({ id, publicId });

  beforeEach(() => jest.clearAllMocks());

  it('liga solo las de llave válida, sin dueño, y respeta lo que ya tenía posOps', async () => {
    const res = await svc.claimForUser('u1', [
      { publicId: 'A1', token: llave('A1') },
      { publicId: 'A1', token: llave('A1') },
      { publicId: 'B2', token: llave('B2') },
      { publicId: 'C3', token: llave('C3') },
      { publicId: 'D4', token: llave('D4') },
      { publicId: 'ZZ', token: llave('A1') },
    ]);
    expect(res).toEqual({ claimed: 3 });
    expect(prisma.order.update.mock.calls.map((c) => c[0])).toEqual([
      { where: { id: 'o-a1' }, data: { posOps: { placedBy: 'u1' } } },
      { where: { id: 'o-d4' }, data: { posOps: { kiosk: true, placedBy: 'u1' } } },
    ]);
  });

  it('una llave falsa no liga nada', async () => {
    const res = await svc.claimForUser('u1', [{ publicId: 'A1', token: 'x'.repeat(40) }]);
    expect(res).toEqual({ claimed: 0 });
    expect(prisma.order.findFirst).not.toHaveBeenCalled();
  });
});
