import { ForbiddenException, HttpException } from '@nestjs/common';
import { createHash } from 'crypto';
import { ManagerPinService } from './manager-pin.service';

const hash = (pin: string) => createHash('sha256').update(`boletera-mgr:${pin}`).digest('hex');

function svc(failures: number) {
  const prisma = {
    organization: { findFirst: jest.fn().mockResolvedValue({ settings: { managerPinHash: hash('4321') } }) },
    auditEvent: { count: jest.fn().mockResolvedValue(failures) },
  };
  const audit = { log: jest.fn() };
  const tenant = { current: () => ({ userId: 'cajero1', organizationId: 'o1' }), assertOrganization: jest.fn() };
  return { s: new ManagerPinService(prisma as never, {} as never, audit as never, tenant as never), audit };
}

describe('PIN de gerente', () => {
  it('un fallo queda registrado', async () => {
    const { s, audit } = svc(0);
    await expect(s.assertManagerPin('o1', '0000')).rejects.toBeInstanceOf(ForbiddenException);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'pos.manager_pin.failed', userId: 'cajero1' }));
  });

  it('tras 5 fallos en 15 minutos se bloquea, aunque el PIN sea correcto', async () => {
    const { s } = svc(5);
    const err = await s.assertManagerPin('o1', '4321').catch((e) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(429);
  });

  it('el PIN correcto pasa', async () => {
    const { s } = svc(2);
    await expect(s.assertManagerPin('o1', '4321')).resolves.toBeUndefined();
  });
});
