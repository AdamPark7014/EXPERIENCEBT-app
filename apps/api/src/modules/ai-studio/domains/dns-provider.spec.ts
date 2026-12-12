import { CloudflareDns } from './dns-provider';

const KEYS = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_API_KEY', 'CLOUDFLARE_EMAIL', 'CLOUDFLARE_ZONE_ID', 'CLOUDFLARE_ACCOUNT_ID'] as const;

describe('CloudflareDns: credenciales', () => {
  const saved: Record<string, string | undefined> = {};
  const realFetch = global.fetch;
  let calls: Array<{ url: string; headers: Record<string, string> }>;

  beforeEach(() => {
    for (const k of KEYS) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
    calls = [];
    global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), headers: (init?.headers ?? {}) as Record<string, string> });
      return new Response(JSON.stringify({ success: true, result: [] }), { status: 200 });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    global.fetch = realFetch;
  });

  it('sin credenciales no se da por configurado', () => {
    process.env.CLOUDFLARE_ZONE_ID = 'zona';
    process.env.CLOUDFLARE_ACCOUNT_ID = 'cuenta';
    const cf = new CloudflareDns();
    expect(cf.dnsConfigured()).toBe(false);
    expect(cf.registrarConfigured()).toBe(false);
  });

  it('con token usa Authorization: Bearer', async () => {
    process.env.CLOUDFLARE_API_TOKEN = 'tok_prueba';
    process.env.CLOUDFLARE_ZONE_ID = 'zona';
    const cf = new CloudflareDns();
    expect(cf.dnsConfigured()).toBe(true);
    await cf.findA('a.experiencebt.com.mx');
    expect(calls[0].headers.authorization).toBe('Bearer tok_prueba');
    expect(calls[0].headers['x-auth-key']).toBeUndefined();
  });

  it('con Global API Key + correo usa X-Auth-Email / X-Auth-Key', async () => {
    process.env.CLOUDFLARE_API_KEY = 'llave_prueba';
    process.env.CLOUDFLARE_EMAIL = 'cuenta@ejemplo.com';
    process.env.CLOUDFLARE_ZONE_ID = 'zona';
    process.env.CLOUDFLARE_ACCOUNT_ID = 'cuenta';
    const cf = new CloudflareDns();
    expect(cf.dnsConfigured()).toBe(true);
    expect(cf.registrarConfigured()).toBe(true);
    await cf.findA('a.experiencebt.com.mx');
    expect(calls[0].headers['x-auth-key']).toBe('llave_prueba');
    expect(calls[0].headers['x-auth-email']).toBe('cuenta@ejemplo.com');
    expect(calls[0].headers.authorization).toBeUndefined();
  });

  it('la Global API Key sin correo no basta', () => {
    process.env.CLOUDFLARE_API_KEY = 'llave_prueba';
    process.env.CLOUDFLARE_ZONE_ID = 'zona';
    expect(new CloudflareDns().dnsConfigured()).toBe(false);
  });

  it('si hay token y Global Key, gana el token', async () => {
    process.env.CLOUDFLARE_API_TOKEN = 'tok_prueba';
    process.env.CLOUDFLARE_API_KEY = 'llave_prueba';
    process.env.CLOUDFLARE_EMAIL = 'cuenta@ejemplo.com';
    process.env.CLOUDFLARE_ZONE_ID = 'zona';
    await new CloudflareDns().findA('a.experiencebt.com.mx');
    expect(calls[0].headers.authorization).toBe('Bearer tok_prueba');
    expect(calls[0].headers['x-auth-key']).toBeUndefined();
  });
});
