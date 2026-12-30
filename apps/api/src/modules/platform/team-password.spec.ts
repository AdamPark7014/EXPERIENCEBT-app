import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PlatformService } from './platform.service';

function build(found: unknown) {
  const update = jest.fn().mockResolvedValue({ id: 'u2', email: 'otra@experiencebt.test' });
  const tx = { user: { update }, session: { deleteMany: jest.fn() }, stationCredential: { deleteMany: jest.fn() } };
  const findFirst = jest.fn().mockResolvedValue(found);
  const prisma = { user: { findFirst }, $transaction: (run: (t: typeof tx) => unknown) => run(tx) };
  const audit = { log: jest.fn() };
  return { service: new PlatformService(prisma as never, audit as never, {} as never), update, tx, findFirst, audit };
}

describe('contraseña nueva para alguien del equipo de ExperienceBT', () => {
  it('apaga sus dos pasos, cierra sus sesiones y queda en el historial', async () => {
    const { service, update, tx, findFirst, audit } = build({ id: 'u2', active: true });
    const result = await service.resetInternalMemberPassword('u2', 'u1');
    expect(findFirst.mock.calls[0][0].where).toEqual({ id: 'u2', role: 'SUPER_ADMIN' });
    expect(update.mock.calls[0][0].data).toMatchObject({ twoFactorEnabled: false, twoFactorSecret: null });
    expect(tx.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u2' } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ entityId: 'u2', userId: 'u1' }));
    expect(result.tempPassword).toBeTruthy();
  });

  it('nadie se la da a sí mismo ni a quien no es del equipo', async () => {
    await expect(build({ id: 'u1', active: true }).service.resetInternalMemberPassword('u1', 'u1')).rejects.toThrow(ForbiddenException);
    await expect(build(null).service.resetInternalMemberPassword('u9', 'u1')).rejects.toThrow(NotFoundException);
  });
});
