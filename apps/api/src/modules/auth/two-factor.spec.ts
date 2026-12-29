import { totpCode } from '@boletera/payments';
import { TwoFactorService } from './two-factor.service';
import { backupHash, BACKUP_CODES, consumeCode, newBackupCodes, newSecret, otpauthUrl } from './two-factor';
import { AuthService } from './auth.service';
import * as bcrypt from 'bcrypt';

const NOW = 1_800_000_000_000;

describe('códigos de la verificación en dos pasos', () => {
  const secret = newSecret();
  const state = { secret, backup: [backupHash('ABCDE-FGHJK')], lastStep: 0 };
  const at = (ms: number) => totpCode(secret, { now: ms });

  it('acepta el código de ahora y el vecino, no uno viejo', () => {
    expect(consumeCode(state, at(NOW), NOW)).not.toBeNull();
    expect(consumeCode(state, at(NOW - 30_000), NOW)).not.toBeNull();
    expect(consumeCode(state, at(NOW + 30_000), NOW)).not.toBeNull();
    expect(consumeCode(state, at(NOW - 120_000), NOW)).toBeNull();
  });

  it('el mismo código no entra dos veces', () => {
    const next = consumeCode(state, at(NOW), NOW)!;
    expect(consumeCode(next, at(NOW), NOW)).toBeNull();
    expect(consumeCode(next, at(NOW + 30_000), NOW + 30_000)).not.toBeNull();
  });

  it('un código de respaldo sirve una vez, escrito como sea', () => {
    const next = consumeCode(state, 'abcde fghjk', NOW)!;
    expect(next.backup).toHaveLength(0);
    expect(consumeCode(next, 'ABCDE-FGHJK', NOW)).toBeNull();
    expect(consumeCode(state, '', NOW)).toBeNull();
  });

  it('la llave y los códigos tienen el formato que esperan las apps', () => {
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(new Set(newBackupCodes()).size).toBe(BACKUP_CODES);
    expect(otpauthUrl(secret, 'a+b@c.mx')).toContain('ExperienceBT:a%2Bb%40c.mx?secret=');
  });
});

describe('entrar con la verificación activa', () => {
  const previous = process.env.PAYMENT_CREDENTIALS_KEY;
  beforeAll(() => {
    process.env.PAYMENT_CREDENTIALS_KEY = 'llave-de-prueba-que-no-es-real-0000000000';
  });
  afterAll(() => {
    if (previous === undefined) delete process.env.PAYMENT_CREDENTIALS_KEY;
    else process.env.PAYMENT_CREDENTIALS_KEY = previous;
  });

  function setup() {
    const row: Record<string, unknown> = {
      id: 'u1', email: 'a@b.mx', role: 'PROMOTER', active: true, organizationId: 'o1',
      password: bcrypt.hashSync('valor-de-prueba', 4), twoFactorEnabled: false, twoFactorSecret: null,
    };
    const actions: string[] = [];
    const prisma = {
      user: {
        findUnique: jest.fn(async () => ({ ...row })),
        update: jest.fn(async ({ data }) => Object.assign(row, data)),
        updateMany: jest.fn(async ({ where, data }) => {
          if (Object.entries(where).some(([k, v]) => row[k] !== v)) return { count: 0 };
          Object.assign(row, data);
          return { count: 1 };
        }),
      },
      session: { deleteMany: jest.fn(), create: jest.fn() },
      auditEvent: { count: jest.fn(async () => 0) },
    };
    const audit = { log: jest.fn(async ({ action }) => void actions.push(action)) };
    const protection = { assertAllowed: jest.fn(), recordFailure: jest.fn(), recordSuccess: jest.fn() };
    const two = new TwoFactorService(prisma as never, audit as never);
    const auth = new AuthService(prisma as never, { sign: () => 'token' } as never, {} as never, audit as never, protection as never, two);
    return { row, two, auth, prisma, protection, actions };
  }
  const code = (error: unknown) => (error as { getResponse(): { code?: string } }).getResponse().code;

  it('activar, entrar y apagar', async () => {
    const { two, auth, row, prisma, protection } = setup();
    await expect(two.begin({ sub: 'u1' }, 'otra', {})).rejects.toThrow('contraseña no es correcta');
    const { secret } = await two.begin({ sub: 'u1' }, 'valor-de-prueba', {});
    expect(row.twoFactorEnabled).toBe(false);
    expect(row.twoFactorSecret).not.toContain(secret);
    await expect(two.enable({ sub: 'u1' }, 'ABCDEF', {})).rejects.toThrow('no es correcto');
    const { backupCodes } = await two.enable({ sub: 'u1', sid: 's1' }, totpCode(secret), {});
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1', id: { not: 's1' } } });

    const none = await auth.login('a@b.mx', 'valor-de-prueba').catch((e) => e);
    expect(code(none)).toBe('TWO_FACTOR_REQUIRED');
    expect(protection.recordFailure).not.toHaveBeenCalled();
    expect(protection.recordSuccess).not.toHaveBeenCalled();

    const bad = await auth.login('a@b.mx', 'valor-de-prueba', {}, 'ZZZZZ-ZZZZZ').catch((e) => e);
    expect(code(bad)).toBe('TWO_FACTOR_INVALID');
    expect(protection.recordFailure).toHaveBeenCalledTimes(1);

    await expect(auth.login('a@b.mx', 'valor-de-prueba', {}, backupCodes[0])).resolves.toMatchObject({ accessToken: 'token' });
    expect((await two.status('u1')).backupLeft).toBe(BACKUP_CODES - 1);
    await two.disable({ sub: 'u1' }, 'valor-de-prueba', backupCodes[1]!, {});
    expect(row).toMatchObject({ twoFactorEnabled: false, twoFactorSecret: null });
  });

  it('dos entradas a la vez con el mismo código: pasa una', async () => {
    const { two, row } = setup();
    const { secret } = await two.begin({ sub: 'u1' }, 'valor-de-prueba', {});
    await two.enable({ sub: 'u1' }, totpCode(secret, { now: Date.now() - 30_000 }), {});
    const user = { id: 'u1', twoFactorSecret: row.twoFactorSecret as string };
    const now = totpCode(secret);
    const results = await Promise.all([two.consume(user, now), two.consume(user, now)]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('un comprador no la usa', async () => {
    const { two, row } = setup();
    row.role = 'CUSTOMER';
    expect((await two.status('u1')).available).toBe(false);
    await expect(two.begin({ sub: 'u1' }, 'valor-de-prueba', {})).rejects.toThrow('no puede usar');
  });
});
