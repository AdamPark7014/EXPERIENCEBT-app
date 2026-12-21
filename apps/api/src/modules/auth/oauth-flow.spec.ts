import { JwtService } from '@nestjs/jwt';
import { createHash, generateKeyPairSync, randomBytes } from 'crypto';
import { challengeOf, OauthFlowService } from './oauth-flow.service';

const env = { ...process.env };
const verifier = randomBytes(32).toString('base64url');
const store = new Map<string, string>();
const redis = {
  setHold: async (k: string, v: string) => {
    store.set(k, v);
    return true;
  },
  eval: async (_script: string, keys: string[]) => {
    const v = store.get(keys[0]!) ?? null;
    store.delete(keys[0]!);
    return v;
  },
};
const jwt = new JwtService({ secret: 'x'.repeat(40) });
const identity = { sub: 'g-1', email: 'a@b.mx', emailVerified: true, firstName: 'Ana', lastName: 'López' };
const auth = {
  oauthAuthorizeUrl: (_p: string, uri: string, state: string) =>
    `https://accounts.google.com/x?redirect_uri=${encodeURIComponent(uri)}&state=${state}`,
  oauthIdentity: jest.fn(async () => identity),
  loginWithIdentity: jest.fn(async (provider: string, who: unknown, _ctx: unknown) => ({ provider, who })),
};
const prisma = {
  tenantTheme: {
    findFirst: async ({ where }: { where: { customDomain: string } }) =>
      where.customDomain === 'feriadepuebla.mx' ? { id: 't' } : null,
  },
};
const flow = () => new OauthFlowService(auth as never, jwt, redis as never, prisma as never);
const STORE = 'https://feriapuebla.experiencebt.com.mx/login';
const stateOf = (url: string) => new URL(url).searchParams.get('state')!;

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
  process.env = {
    ...env,
    NODE_ENV: 'production',
    GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 'valor-de-prueba',
    OAUTH_PUBLIC_API_URL: 'https://admin.experiencebt.com.mx/api/v1/',
    APPLE_AUDIENCES: 'mx.experiencebt.boletos',
  };
});
afterAll(() => {
  process.env = env;
});

describe('acceso con Google', () => {
  it('sin llaves vuelve a la tienda con el motivo y no se ofrece', async () => {
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(flow().providers().google).toBe(false);
    expect(await flow().start('google', STORE, challengeOf(verifier))).toBe(`${STORE}?error=no_disponible`);
  });

  it('todas las tiendas y apps usan el mismo regreso registrado', async () => {
    for (const to of [STORE, 'https://www.feriadepuebla.mx/login', 'mx.experiencebt.boletos://cuenta']) {
      const url = new URL(await flow().start('google', to, challengeOf(verifier)));
      expect(url.searchParams.get('redirect_uri')).toBe(
        'https://admin.experiencebt.com.mx/api/v1/auth/oauth/google/return',
      );
    }
  });

  it('no regresa a sitios ajenos', async () => {
    for (const to of [
      'https://malo.com/login',
      'https://experiencebt.com.mx.malo.com/login',
      'https://a@feriapuebla.experiencebt.com.mx/login',
      'http://feriapuebla.experiencebt.com.mx/login',
      'https://feriapuebla.experiencebt.com.mx/otra',
      'https://feriapuebla.experiencebt.com.mx:8443/login',
      'http://localhost/login',
      'com.malo.app://cuenta',
      'mx.experiencebt.boletos://orden',
      'javascript:alert(1)',
      'no es una url',
    ]) {
      await expect(flow().start('google', to, challengeOf(verifier))).rejects.toThrow(/regreso/);
    }
  });

  it('va, vuelve y entra una sola vez, conservando a dónde iba', async () => {
    const f = flow();
    const go = await f.start('google', `${STORE}?next=%2Fcheckout&x=1`, challengeOf(verifier));
    const back = new URL(await f.finish('google', { code: 'c', state: stateOf(go) }));
    expect(back.origin + back.pathname).toBe(STORE);
    expect(back.searchParams.get('next')).toBe('/checkout');
    expect(back.searchParams.get('x')).toBeNull();
    const ticket = back.searchParams.get('ticket')!;
    await expect(f.exchange(ticket, verifier, {})).resolves.toEqual({ provider: 'google', who: identity });
    await expect(f.exchange(ticket, verifier, {})).rejects.toThrow('venció');
  });

  it('un boleto robado no sirve sin el verificador, y se quema', async () => {
    const f = flow();
    for (const wrong of [undefined, randomBytes(32).toString('base64url')]) {
      const go = await f.start('google', 'mx.experiencebt.app://cuenta', challengeOf(verifier));
      const back = await f.finish('google', { code: 'c', state: stateOf(go) });
      expect(back.startsWith('mx.experiencebt.app://cuenta?ticket=')).toBe(true);
      const ticket = new URL(back).searchParams.get('ticket')!;
      await expect(f.exchange(ticket, wrong, {})).rejects.toThrow('venció');
      await expect(f.exchange(ticket, verifier, {})).rejects.toThrow('venció');
    }
    expect(auth.loginWithIdentity).not.toHaveBeenCalled();
  });

  it('cancelar, fallar o traer un estado ajeno', async () => {
    const f = flow();
    const state = stateOf(await f.start('google', STORE, challengeOf(verifier)));
    expect(await f.finish('google', { error: 'access_denied', state })).toBe(`${STORE}?error=cancelado`);
    auth.oauthIdentity.mockRejectedValueOnce(new Error('x'));
    expect(await f.finish('google', { code: 'c', state })).toBe(`${STORE}?error=fallo`);
    await expect(f.finish('microsoft', { code: 'c', state })).rejects.toThrow('venció');
    await expect(f.finish('google', { code: 'c', state: jwt.sign({ sub: 'u', sid: 's' }) })).rejects.toThrow('venció');
    await expect(f.finish('google', { code: 'c' })).rejects.toThrow('venció');
  });
});

describe('acceso con Apple', () => {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const nonce = 'n'.repeat(40);
  const claims = {
    sub: 'a-1',
    email: 'A@b.mx',
    email_verified: 'true',
    nonce: createHash('sha256').update(nonce).digest('hex'),
  };
  const sign = (body: object, over: object = {}, key = pair) =>
    new JwtService({}).sign(body, {
      privateKey: key.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      algorithm: 'RS256',
      keyid: 'k1',
      issuer: 'https://appleid.apple.com',
      audience: 'mx.experiencebt.boletos',
      expiresIn: 300,
      ...over,
    });
  const realFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ keys: [{ ...pair.publicKey.export({ format: 'jwk' }), kid: 'k1' }] }),
    })) as never;
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  it('acepta el token de Apple para nuestra app', async () => {
    await flow().loginWithApple({ identityToken: sign(claims), nonce, firstName: 'Ana' }, {});
    expect(auth.loginWithIdentity).toHaveBeenCalledWith(
      'apple',
      { sub: 'a-1', email: 'a@b.mx', emailVerified: true, firstName: 'Ana', lastName: '-' },
      {},
    );
  });

  it('rechaza otra app, otro emisor, otra firma, vencido, otro intento o correo sin verificar', async () => {
    const bad = [
      sign(claims, { audience: 'com.otra' }),
      sign(claims, { issuer: 'https://malo.com' }),
      sign(claims, {}, other),
      sign(claims, { expiresIn: -10 }),
      sign({ ...claims, nonce: 'otro' }),
      sign({ ...claims, email_verified: 'false' }),
      jwt.sign(claims, { keyid: 'k1' }),
      'basura',
    ];
    for (const identityToken of bad) {
      await expect(flow().loginWithApple({ identityToken, nonce }, {})).rejects.toThrow('Apple');
    }
    expect(auth.loginWithIdentity).not.toHaveBeenCalled();
  });
});
