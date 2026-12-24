jest.mock('../payment/payment.service', () => ({ PaymentService: class {} }));
jest.mock('../notification/notification.service', () => ({ NotificationService: class {} }));
import { AdminService } from './admin.service';

function setup(resolved: string | undefined) {
  const findMany = jest.fn().mockResolvedValue([]);
  const prisma = { event: { findMany } };
  const tenant = {
    resolveOrganizationOrAll: jest.fn().mockReturnValue(resolved),
    allowedEventIds: () => undefined,
  };
  const service = new AdminService(prisma as never, {} as never, {} as never, {} as never, tenant as never);
  return { service, findMany, tenant };
}

describe('AdminService.listEvents', () => {
  it('superadmin sin cliente: lista eventos de todos los clientes', async () => {
    const { service, findMany } = setup(undefined);
    await service.listEvents(undefined);
    expect(findMany.mock.calls[0][0].where).toEqual({});
    expect(findMany.mock.calls[0][0].select.organization).toBeTruthy();
    expect(findMany.mock.calls[0][0].select.image).toBe(true);
  });

  it('con cliente resuelto: filtra por ese cliente', async () => {
    const { service, findMany, tenant } = setup('org-a');
    await service.listEvents('org-a');
    expect(tenant.resolveOrganizationOrAll).toHaveBeenCalledWith('org-a');
    expect(findMany.mock.calls[0][0].where).toEqual({ organizationId: 'org-a' });
  });
});
