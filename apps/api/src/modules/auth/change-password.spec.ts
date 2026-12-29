import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

async function setup(over: Record<string, unknown> = {}, failed = 0) {
  const user = { id: 'u1', active: true, organizationId: 'org', password: await bcrypt.hash('anterior-1', 4), ...over };
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockReturnValue('u') },
    session: { deleteMany: jest.fn().mockReturnValue('s') },
    stationCredential: { deleteMany: jest.fn().mockReturnValue('c') },
    auditEvent: { count: jest.fn().mockResolvedValue(failed) },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new AuthService(prisma as never, {} as never, {} as never, audit as never, {} as never, {} as never);
  return { svc, prisma, audit };
}

describe('AuthService.changePassword', () => {
  const who = { sub: 'u1', sid: 'esta' };

  it('cambia la contraseña, conserva esta sesión y cierra las demás', async () => {
    const { svc, prisma, audit } = await setup();
    await expect(svc.changePassword(who, 'anterior-1', 'nueva-123', {})).resolves.toEqual({ ok: true });
    const saved = prisma.user.update.mock.calls[0][0].data.password as string;
    expect(await bcrypt.compare('nueva-123', saved)).toBe(true);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1', id: { not: 'esta' } } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'AUTH_PASSWORD_CHANGED' }));
  });

  it('con la actual equivocada no cambia nada, lo registra y no responde 401', async () => {
    const { svc, prisma, audit } = await setup();
    await expect(svc.changePassword(who, 'otra', 'nueva-123', {})).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'AUTH_PASSWORD_CHANGE_FAILED' }));
  });

  it('tras cinco fallos espera, aunque la siguiente sea correcta', async () => {
    const { svc, prisma } = await setup({}, 5);
    await expect(svc.changePassword(who, 'anterior-1', 'nueva-123', {})).rejects.toThrow('Demasiados intentos');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('una cuenta de Google lo dice claro', async () => {
    const { svc } = await setup({ password: null });
    await expect(svc.changePassword(who, 'x', 'nueva-123', {})).rejects.toThrow('no tiene contraseña');
  });
});
