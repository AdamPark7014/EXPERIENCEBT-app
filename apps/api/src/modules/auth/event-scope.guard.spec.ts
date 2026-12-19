import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { EventScopeGuard } from './event-scope.guard';
import type { AuthenticatedUser } from './auth.types';

type ScopeRequest = {
  user?: Partial<AuthenticatedUser>;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  headers?: Record<string, unknown>;
  body?: Record<string, unknown>;
};

function mockContext(req: ScopeRequest): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as ExecutionContext;
}

describe('EventScopeGuard', () => {
  const findUnique = jest.fn();
  const prisma = { eventAssignment: { findUnique } } as never;
  let guard: EventScopeGuard;

  beforeEach(() => {
    findUnique.mockReset();
    guard = new EventScopeGuard(prisma);
  });

  it('passes when eventScoped is false (org-wide user)', async () => {
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'ADMIN', eventScoped: false },
          params: { eventId: 'evt-other' },
        }),
      ),
    ).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('passes when eventScoped is undefined (treat as not scoped)', async () => {
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'TAQUILLA' },
          params: { eventId: 'evt-1' },
        }),
      ),
    ).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('passes scoped user assigned to the eventId', async () => {
    findUnique.mockResolvedValue({ id: 'asg-1' });
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'SCANNER', eventScoped: true },
          params: { eventId: 'evt-assigned' },
        }),
      ),
    ).resolves.toBe(true);
    expect(findUnique).toHaveBeenCalledWith({
      where: { userId_eventId: { userId: 'u1', eventId: 'evt-assigned' } },
      select: { id: true },
    });
  });

  it('throws 403 when scoped user is not assigned to the event', async () => {
    findUnique.mockResolvedValue(null);
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'SCANNER', eventScoped: true },
          params: { eventId: 'evt-foreign' },
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws 403 when foreign eventId comes from X-Event-Id header', async () => {
    findUnique.mockResolvedValue(null);
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'SCANNER', eventScoped: true },
          headers: { 'x-event-id': 'evt-foreign-header' },
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(findUnique).toHaveBeenCalledWith({
      where: { userId_eventId: { userId: 'u1', eventId: 'evt-foreign-header' } },
      select: { id: true },
    });
  });

  it('SUPER_ADMIN bypasses even when eventScoped is true', async () => {
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'sa', role: 'SUPER_ADMIN', eventScoped: true },
          params: { eventId: 'evt-any' },
        }),
      ),
    ).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('passes when scoped but no eventId in params/query/body', async () => {
    // Sin id de evento no hay nada que acotar; el guard no inventa un deniego.
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'TAQUILLA', eventScoped: true },
          params: {},
          query: {},
          body: {},
        }),
      ),
    ).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('reads eventId from query and body (event_id alias)', async () => {
    findUnique.mockResolvedValue({ id: 'asg-2' });
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'SCANNER', eventScoped: true },
          query: { event_id: '  evt-q  ' },
        }),
      ),
    ).resolves.toBe(true);
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_eventId: { userId: 'u1', eventId: 'evt-q' } },
      }),
    );

    findUnique.mockResolvedValue({ id: 'asg-3' });
    await expect(
      guard.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'SCANNER', eventScoped: true },
          body: { eventId: 'evt-body' },
        }),
      ),
    ).resolves.toBe(true);
  });

  it('passes when there is no user on the request', async () => {
    await expect(guard.canActivate(mockContext({}))).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('personal de otra organización: 403 aunque no esté limitado por evento', async () => {
    const event = { findUnique: jest.fn().mockResolvedValue({ organizationId: 'org-b' }) };
    const g = new EventScopeGuard({ eventAssignment: { findUnique }, event } as never);
    await expect(
      g.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'ADMIN', organizationId: 'org-a', eventScoped: false },
          params: { eventId: 'evt-b' },
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('personal de la misma organización pasa', async () => {
    const event = { findUnique: jest.fn().mockResolvedValue({ organizationId: 'org-a' }) };
    const g = new EventScopeGuard({ eventAssignment: { findUnique }, event } as never);
    await expect(
      g.canActivate(
        mockContext({
          user: { sub: 'u1', role: 'TAQUILLA', organizationId: 'org-a' },
          params: { eventId: 'evt-a' },
        }),
      ),
    ).resolves.toBe(true);
  });
});
