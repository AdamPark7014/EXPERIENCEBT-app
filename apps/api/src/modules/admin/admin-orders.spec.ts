import { ForbiddenException } from '@nestjs/common';
// El servicio de pagos no participa: se sustituye para no cargar @boletera/payments.
jest.mock('../payment/payment.service', () => ({ PaymentService: class {} }));
jest.mock('../notification/notification.service', () => ({ NotificationService: class {} }));
import { TenantContextService } from '../../common/tenant-context.service';
import { AdminService } from './admin.service';

function setup(order: Record<string, unknown>) {
  const row = { id: 'o', organizationId: 'org-b', eventId: 'e', status: 'FAILED', posOps: null, ...order };
  const update = jest.fn(async () => row);
  const prisma = {
    order: {
      findFirst: jest.fn(async () => row),
      findFirstOrThrow: jest.fn(async () => row),
      findUnique: jest.fn(async () => row),
      update,
    },
  };
  const tenant = new TenantContextService();
  const service = new AdminService(prisma as never, {} as never, {} as never, { log: jest.fn() } as never, tenant);
  const as = <T>(privileged: boolean, fn: () => T) => tenant.run({ privileged, organizationId: 'org-a', userId: 'u' }, fn);
  return { service, update, as };
}

describe('abrir una compra', () => {
  it('ExperienceBT abre la de cualquier cliente sin elegirlo antes', async () => {
    const { service, as } = setup({});
    await expect(as(true, () => service.getOrder(undefined, 'o'))).resolves.toMatchObject({ id: 'o' });
  });

  it('si ExperienceBT eligió un cliente, solo las de ese cliente', async () => {
    const { service, as } = setup({});
    await expect(as(true, () => service.getOrder('org-a', 'o'))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('un cliente no abre la compra de otro', async () => {
    const { service, as } = setup({});
    await expect(as(false, () => service.getOrder(undefined, 'o'))).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('cancelar una compra', () => {
  it('no se cancela la que se cobró sin entregar boletos: se reembolsa', async () => {
    const { service, as, update } = setup({ organizationId: 'org-a', posOps: { paidUnfulfilled: { externalId: 'x' } } });
    await expect(as(false, () => service.cancelOrderForOrg(undefined, 'o', {}))).rejects.toThrow('reembolsarla');
    expect(update).not.toHaveBeenCalled();
  });

  it('la que no se cobró sí', async () => {
    const { service, as, update } = setup({ organizationId: 'org-a' });
    await as(false, () => service.cancelOrderForOrg(undefined, 'o', {}));
    expect(update).toHaveBeenCalledTimes(1);
  });
});
