import { ForbiddenException } from '@nestjs/common';
import { MobileTeamService } from './mobile-team.service';

function build(actor: { id: string; role: string }, rolePermissions: string[]) {
  const prisma: any = {
    user: {
      findUnique: jest.fn().mockResolvedValue({ ...actor, accessPolicy: null, accessRole: null }),
      findFirst: jest.fn().mockResolvedValue({ id: 'target', role: 'TAQUILLA', eventScoped: false }),
      update: jest.fn(),
    },
    accessRole: { findFirst: jest.fn().mockResolvedValue({ id: 'r1', permissions: rolePermissions }) },
    eventAssignment: { count: jest.fn().mockResolvedValue(1) },
  };
  const scope: any = { resolve: () => 'org1', actorId: () => actor.id };
  const audit: any = { log: jest.fn() };
  return { svc: new MobileTeamService(prisma, scope, audit), prisma };
}

describe('MobileTeamService: nadie se sube permisos', () => {
  it('no deja cambiarse a sí mismo el alcance ni el rol', async () => {
    const { svc, prisma } = build({ id: 'me', role: 'ADMIN' }, []);
    await expect(svc.updateScope('me', { accessRoleId: 'r1' } as any)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('no deja asignar un rol a la medida con permisos que el actor no tiene', async () => {
    const { svc, prisma } = build({ id: 'me', role: 'VENUE_MANAGER' }, ['payment:refund']);
    await expect(svc.updateScope('target', { accessRoleId: 'r1' } as any)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
