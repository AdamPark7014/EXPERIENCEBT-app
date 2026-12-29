import { JwtService } from '@nestjs/jwt';
import type { ExecutionContext } from '@nestjs/common';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

const SECRET = 'x'.repeat(40);

function makeStore(opts: {
  user?: Record<string, unknown> | null;
  session?: Record<string, unknown> | null;
}) {
  return {
    user: { findUnique: jest.fn().mockResolvedValue(opts.user ?? null) },
    session: { findUnique: jest.fn().mockResolvedValue(opts.session ?? null) },
    eventAssignment: { findUnique: jest.fn().mockResolvedValue(null) },
  };
}

function ctxFor(req: Record<string, unknown>): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
}

const staffRow = {
  id: 'u1',
  email: 'caja@feria.mx',
  role: 'TAQUILLA',
  organizationId: 'org1',
  active: true,
  eventScoped: false,
  accessPolicy: null,
  accessRole: null,
};

describe('OptionalJwtAuthGuard', () => {
  const jwt = new JwtService({ secret: SECRET });

  async function run(store: ReturnType<typeof makeStore>, token?: string) {
    const guard = new OptionalJwtAuthGuard(jwt, store as never);
    const req: Record<string, unknown> = {
      method: 'POST',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      cookies: {},
      params: {},
      query: {},
      body: {},
    };
    await expect(guard.canActivate(ctxFor(req))).resolves.toBe(true);
    return req.user as Record<string, unknown> | undefined;
  }

  it('sin token la petición sigue como anónima', async () => {
    expect(await run(makeStore({}))).toBeUndefined();
  });

  it('toma rol y organización de la base, no del token', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'SUPER_ADMIN', organizationId: 'otra', sid: 's1' });
    const user = await run(
      makeStore({
        user: { ...staffRow, role: 'CUSTOMER', organizationId: null },
        session: { userId: 'u1', expiresAt: new Date(Date.now() + 60_000) },
      }),
      token,
    );
    expect(user?.role).toBe('CUSTOMER');
    expect(user?.organizationId).toBeUndefined();
  });

  it('solo con la cookie y sin prueba CSRF puede comprar, pero como visitante', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'TAQUILLA', sid: 's1' });
    const pide = async (headers: Record<string, string>) => {
      const store = makeStore({ user: staffRow, session: { userId: 'u1', expiresAt: new Date(Date.now() + 60_000) } });
      const req: Record<string, unknown> = {
        method: 'POST',
        headers,
        cookies: { boletera_access: token, boletera_csrf: 'c1' },
        params: {},
        query: {},
        body: {},
      };
      await expect(new OptionalJwtAuthGuard(jwt, store as never).canActivate(ctxFor(req))).resolves.toBe(true);
      return req.user as Record<string, unknown> | undefined;
    };
    expect(await pide({})).toBeUndefined();
    expect(await pide({ 'x-csrf-token': 'otro' })).toBeUndefined();
    expect((await pide({ 'x-csrf-token': 'c1' }))?.role).toBe('TAQUILLA');
  });

  it('un usuario dado de baja cuenta como anónimo', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'TAQUILLA', sid: 's1' });
    const user = await run(
      makeStore({
        user: { ...staffRow, active: false },
        session: { userId: 'u1', expiresAt: new Date(Date.now() + 60_000) },
      }),
      token,
    );
    expect(user).toBeUndefined();
  });

  it('con la sesión cerrada el token ya no vale', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'TAQUILLA', sid: 's1' });
    expect(await run(makeStore({ user: staffRow, session: null }), token)).toBeUndefined();
  });

  it('token falsificado: anónimo', async () => {
    const forged = new JwtService({ secret: 'y'.repeat(40) }).sign({ sub: 'u1', role: 'ADMIN' });
    expect(await run(makeStore({ user: staffRow }), forged)).toBeUndefined();
  });

  it('personal activo con sesión viva sí cuenta como personal', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'TAQUILLA', sid: 's1' });
    const user = await run(
      makeStore({
        user: staffRow,
        session: { userId: 'u1', expiresAt: new Date(Date.now() + 60_000) },
      }),
      token,
    );
    expect(user?.role).toBe('TAQUILLA');
    expect(user?.organizationId).toBe('org1');
  });
});
