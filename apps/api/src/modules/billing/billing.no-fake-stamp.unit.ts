import { ServiceUnavailableException } from '@nestjs/common';
import { BillingService } from './billing.service';

describe('CFDI sin PAC', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  function svc(pacMode: string) {
    const order = {
      id: 'o1', organizationId: 'org', status: 'COMPLETED', subtotal: 100, taxAmount: 16, totalAmount: 116,
      fees: 0, discountAmount: 0, currency: 'MXN',
    };
    const prisma = {
      fiscalProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'f1', organizationId: 'org', pacMode, active: true }), findFirst: jest.fn().mockResolvedValue({ id: 'f1', organizationId: 'org', pacMode }) },
      order: { findFirst: jest.fn().mockResolvedValue(order), findUnique: jest.fn().mockResolvedValue(order) },
      cfdiInvoice: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(),
    };
    const tenant = { current: () => ({ privileged: true }), resolveOrganization: (o: string) => o, assertOrganization: jest.fn() };
    const s = new (BillingService as any)(prisma, { log: jest.fn() }, tenant);
    jest.spyOn(s, 'assertMoneyConsistency').mockImplementation(() => undefined);
    return { s, prisma };
  }

  it('en modo producción no inventa una factura timbrada', async () => {
    const { s, prisma } = svc('production');
    await expect(
      s.stampOrderInvoice('org', { orderId: 'o1', receptorRfc: 'XAXX010101000', receptorNombre: 'P' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('en el servidor real tampoco entrega la de prueba', async () => {
    process.env.NODE_ENV = 'production';
    const { s, prisma } = svc('sandbox');
    await expect(
      s.stampOrderInvoice('org', { orderId: 'o1', receptorRfc: 'XAXX010101000', receptorNombre: 'P' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
