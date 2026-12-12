import { ForbiddenException, NotFoundException } from '@nestjs/common';
// El servicio de pagos no participa: se sustituye para no cargar @boletera/payments.
jest.mock('../payment/payment.service', () => ({ PaymentService: class {} }));
jest.mock('../notification/notification.service', () => ({ NotificationService: class {} }));
import { AdminService } from './admin.service';

function setup(event: { id: string; organizationId: string; metadata: unknown } | null, privileged = false) {
  const update = jest.fn().mockResolvedValue({});
  const prisma = { event: { findUnique: jest.fn().mockResolvedValue(event), update } };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const tenant = {
    current: () => ({ userId: 'u1', organizationId: 'org-a', privileged }),
    assertOrganization: (org: string) => {
      if (!privileged && org !== 'org-a') throw new ForbiddenException();
    },
  };
  const service = new AdminService(prisma as never, {} as never, {} as never, audit as never, tenant as never);
  return { service, update, audit };
}

describe('AdminService.setEventArchived', () => {
  it('archiva guardando metadata.archivedAt sin perder el resto', async () => {
    const { service, update, audit } = setup({ id: 'ev1', organizationId: 'org-a', metadata: { access: { allowReentry: false } } });
    const res = await service.setEventArchived('ev1', true);
    expect(res.archivedAt).toEqual(expect.any(String));
    const data = update.mock.calls[0][0].data.metadata;
    expect(data.access).toEqual({ allowReentry: false });
    expect(typeof data.archivedAt).toBe('string');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'EVENT_ARCHIVED' }));
  });

  it('desarchiva quitando archivedAt', async () => {
    const { service, update } = setup({ id: 'ev1', organizationId: 'org-a', metadata: { archivedAt: '2026-12-12T00:00:00Z', x: 1 } });
    const res = await service.setEventArchived('ev1', false);
    expect(res.archivedAt).toBeNull();
    expect(update.mock.calls[0][0].data.metadata).toEqual({ x: 1 });
  });

  it('no deja a un promotor archivar eventos de otra organización', async () => {
    const { service, update } = setup({ id: 'ev2', organizationId: 'org-b', metadata: null });
    await expect(service.setEventArchived('ev2', true)).rejects.toBeInstanceOf(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });

  it('404 si el evento no existe', async () => {
    const { service } = setup(null);
    await expect(service.setEventArchived('nope', true)).rejects.toBeInstanceOf(NotFoundException);
  });
});
