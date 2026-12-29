import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService, deletedAccountData } from './auth.service';

function setup(user: Record<string, unknown> | null) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockReturnValue('u') },
    session: { deleteMany: jest.fn().mockReturnValue('s') },
    cart: { deleteMany: jest.fn().mockReturnValue('c') },
    wishlist: { deleteMany: jest.fn().mockReturnValue('w') },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const svc = new AuthService(prisma as never, {} as never, {} as never, audit as never, {} as never, {} as never);
  return { svc, prisma, audit };
}

describe('AuthService.deleteAccount', () => {
  const customer = { id: 'u1', role: 'CUSTOMER', organizationId: null, active: true, password: null };

  it('anonimiza, cierra sesiones y deja constancia', async () => {
    const { svc, prisma, audit } = setup(customer);
    await expect(svc.deleteAccount('u1', undefined, {})).resolves.toMatchObject({ ok: true });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: deletedAccountData('u1') });
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    expect(prisma.$transaction).toHaveBeenCalledWith(['u', 's', 'c', 'w']);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'AUTH_ACCOUNT_DELETED' }));
  });

  it('pide la contraseña si la cuenta tiene una', async () => {
    const password = await bcrypt.hash('secreto-123', 4);
    const { svc, prisma } = setup({ ...customer, password });
    await expect(svc.deleteAccount('u1', undefined, {})).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(svc.deleteAccount('u1', 'otra-cosa', {})).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    await expect(svc.deleteAccount('u1', 'secreto-123', {})).resolves.toMatchObject({ ok: true });
  });

  it('el personal de un cliente no se da de baja solo', async () => {
    const { svc, prisma } = setup({ ...customer, role: 'TAQUILLA', organizationId: 'org1' });
    await expect(svc.deleteAccount('u1', undefined, {})).rejects.toBeInstanceOf(ForbiddenException);
    const otro = setup({ ...customer, organizationId: 'org1' });
    await expect(otro.svc.deleteAccount('u1', undefined, {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('una cuenta ya dada de baja no se vuelve a tocar', async () => {
    const { svc } = setup({ ...customer, active: false });
    await expect(svc.deleteAccount('u1', undefined, {})).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('la cuenta queda sin datos personales ni forma de entrar', () => {
    const data = deletedAccountData('u1');
    expect(data.email).toBe('baja-u1@cuentas-eliminadas.invalid');
    expect(data).toMatchObject({ password: null, providerId: null, twoFactorSecret: null, active: false, phone: null });
  });
});
