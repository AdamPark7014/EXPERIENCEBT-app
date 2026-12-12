import { DomainAutomationService } from './domain-automation.service';
import { GoDaddyDns } from './godaddy-dns';

/**
 * GoDaddy por la puerta universal (Puerta IA, `/godaddy/*`) y las otras dos formas de autenticar.
 * `fetch` está sustituido: nada sale a la red y no hay credenciales reales.
 */
const KEYS = [
  'GODADDY_GATEWAY_TOKEN',
  'GODADDY_PAT',
  'GODADDY_API_KEY',
  'GODADDY_API_SECRET',
  'GODADDY_API_BASE',
  'GODADDY_DOMAIN',
  'DNS_PROVIDER',
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_ZONE_ID',
] as const;

type Call = { method: string; url: string; auth: string; body?: string };

describe('GoDaddy: modo puerta, token personal y llave clásica', () => {
  const realFetch = global.fetch;
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  let calls: Call[];

  /** `respond` decide la respuesta según método y URL; por omisión GET → [] y lo demás → 200 vacío. */
  function mockFetch(respond?: (c: Call) => Response) {
    calls = [];
    global.fetch = (async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      const call: Call = { method: init.method ?? 'GET', url, auth: headers.authorization, body: init.body as string | undefined };
      calls.push(call);
      if (respond) return respond(call);
      return call.method === 'GET' ? new Response('[]', { status: 200 }) : new Response('', { status: 200 });
    }) as unknown as typeof fetch;
  }

  beforeEach(() => {
    for (const k of KEYS) delete process.env[k];
    process.env.GODADDY_DOMAIN = 'experiencebt.com.mx';
  });
  afterEach(() => {
    global.fetch = realFetch;
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it('modo puerta: Bearer con el token pia_ a la puerta, sin llaves de GoDaddy en el entorno', async () => {
    process.env.GODADDY_GATEWAY_TOKEN = 'pia_experiencebt_de-mentira';
    mockFetch();
    const gd = new GoDaddyDns();
    expect(gd.mode).toBe('gateway');
    expect(gd.configured()).toBe(true);
    expect(await gd.upsertA('taquilla.feriapuebla.experiencebt.com.mx', '5.78.215.109')).toBe('created');
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET http://puerta-ia:8080/godaddy/v1/domains/experiencebt.com.mx/records/A/taquilla.feriapuebla',
      'PUT http://puerta-ia:8080/godaddy/v1/domains/experiencebt.com.mx/records/A/taquilla.feriapuebla',
    ]);
    expect(calls.every((c) => c.auth === 'Bearer pia_experiencebt_de-mentira')).toBe(true);
    expect(JSON.parse(calls[1].body!)).toEqual([{ data: '5.78.215.109', ttl: 600 }]);
  });

  it('GODADDY_API_BASE manda sobre la base por omisión de la puerta (p. ej. por el dominio público)', async () => {
    process.env.GODADDY_GATEWAY_TOKEN = 'pia_experiencebt_de-mentira';
    process.env.GODADDY_API_BASE = 'https://ia.zynoratek.com/godaddy/';
    mockFetch();
    await new GoDaddyDns().findA('feriapuebla.experiencebt.com.mx');
    expect(calls[0].url).toBe('https://ia.zynoratek.com/godaddy/v1/domains/experiencebt.com.mx/records/A/feriapuebla');
  });

  it('el modo puerta gana sobre las llaves directas: no se mezclan ni se mandan a la vez', async () => {
    process.env.GODADDY_GATEWAY_TOKEN = 'pia_experiencebt_de-mentira';
    process.env.GODADDY_PAT = 'gd_pat_de-mentira';
    process.env.GODADDY_API_KEY = 'k';
    process.env.GODADDY_API_SECRET = 's';
    mockFetch();
    await new GoDaddyDns().findA('x.experiencebt.com.mx');
    expect(calls[0].auth).toBe('Bearer pia_experiencebt_de-mentira');
    expect(calls[0].url.startsWith('http://puerta-ia:8080/godaddy/')).toBe(true);
  });

  it('nunca manda un token pia_ a GoDaddy: modo puerta con la base de GoDaddy falla antes de llamar', async () => {
    process.env.GODADDY_GATEWAY_TOKEN = 'pia_experiencebt_de-mentira';
    for (const base of ['https://api.godaddy.com', 'https://api.ote-godaddy.com/']) {
      process.env.GODADDY_API_BASE = base;
      mockFetch();
      await expect(new GoDaddyDns().findA('x.experiencebt.com.mx')).rejects.toThrow(/apunta a GoDaddy/);
      expect(calls).toHaveLength(0);
    }
  });

  it('sigue como hoy sin modo puerta: token personal → Bearer a api.godaddy.com; llave clásica → sso-key', async () => {
    process.env.GODADDY_API_KEY = 'gd_pat_de-mentira';
    mockFetch();
    let gd = new GoDaddyDns();
    expect(gd.mode).toBe('pat');
    await gd.findA('x.experiencebt.com.mx');
    expect(calls[0]).toMatchObject({ url: 'https://api.godaddy.com/v1/domains/experiencebt.com.mx/records/A/x', auth: 'Bearer gd_pat_de-mentira' });

    process.env.GODADDY_API_KEY = 'LLAVE';
    process.env.GODADDY_API_SECRET = 'SECRETO';
    mockFetch();
    gd = new GoDaddyDns();
    expect(gd.mode).toBe('sso-key');
    await gd.findA('x.experiencebt.com.mx');
    expect(calls[0].auth).toBe('sso-key LLAVE:SECRETO');
  });

  it('sin ninguna credencial no está configurado', () => {
    const gd = new GoDaddyDns();
    expect(gd.mode).toBeNull();
    expect(gd.configured()).toBe(false);
  });

  it('un rechazo de la puerta se explica con su mensaje, no como «el token no tiene permiso de DNS»', async () => {
    process.env.GODADDY_GATEWAY_TOKEN = 'pia_experiencebt_de-mentira';
    mockFetch(
      () =>
        new Response(JSON.stringify({ code: 'dominio_no_permitido', message: 'El dominio otro.com no está permitido para el proyecto experiencebt', origen: 'puerta-ia' }), {
          status: 403,
          headers: { 'content-type': 'application/json', 'x-puerta-rechazo': 'dominio_no_permitido' },
        }),
    );
    const error = await new GoDaddyDns().findA('x.experiencebt.com.mx').catch((e: Error) => e);
    expect((error as Error).message).toContain('la puerta rechazó la llamada (dominio_no_permitido, HTTP 403)');
    expect((error as Error).message).toContain('otro.com');
    expect((error as Error).message).not.toContain('permiso de DNS');
  });

  it('un 403 de GoDaddy (sin x-puerta-rechazo) conserva su explicación de siempre', async () => {
    process.env.GODADDY_API_KEY = 'gd_pat_de-mentira';
    mockFetch(() => new Response('{"code":"ACCESS_DENIED"}', { status: 403 }));
    await expect(new GoDaddyDns().findA('x.experiencebt.com.mx')).rejects.toThrow('GoDaddy: HTTP 403 (el token no tiene permiso de DNS sobre este dominio)');
  });

  it('solo un GET puede decir «no existe»: un PUT o DELETE con 404 es falla, no éxito en silencio', async () => {
    process.env.GODADDY_PAT = 'gd_pat_de-mentira';
    mockFetch((c) => (c.method === 'GET' ? new Response('[]', { status: 200 }) : new Response('{"code":"NOT_FOUND"}', { status: 404 })));
    await expect(new GoDaddyDns().upsertA('x.experiencebt.com.mx', '5.78.215.109')).rejects.toThrow('GoDaddy: HTTP 404');
    mockFetch((c) => (c.method === 'GET' ? new Response('[{"data":"1.1.1.1","name":"x","ttl":600,"type":"A"}]', { status: 200 }) : new Response('', { status: 404 })));
    await expect(new GoDaddyDns().deleteA('x.experiencebt.com.mx')).rejects.toThrow('GoDaddy: HTTP 404');
    mockFetch(() => new Response('{"code":"NOT_FOUND"}', { status: 404 }));
    expect(await new GoDaddyDns().findA('x.experiencebt.com.mx')).toBeNull();
  });

  it('una puerta sin el módulo /godaddy (404 de la IA) no se confunde con «no existe el registro»', async () => {
    process.env.GODADDY_GATEWAY_TOKEN = 'pia_experiencebt_de-mentira';
    mockFetch(() => new Response('{"type":"error","error":{"type":"not_found_error","message":"Ruta no disponible en la puerta."}}', { status: 404 }));
    await expect(new GoDaddyDns().upsertA('x.experiencebt.com.mx', '5.78.215.109')).rejects.toThrow(/no tiene el módulo \/godaddy/);
  });

  it('borra por nombre solo si existe', async () => {
    process.env.GODADDY_GATEWAY_TOKEN = 'pia_experiencebt_de-mentira';
    mockFetch((c) => (c.method === 'GET' ? new Response('[{"data":"5.78.215.109","name":"x","ttl":600,"type":"A"}]', { status: 200 }) : new Response(null, { status: 204 })));
    expect(await new GoDaddyDns().deleteA('x.experiencebt.com.mx')).toBe(true);
    expect(calls.map((c) => c.method)).toEqual(['GET', 'DELETE']);
    mockFetch(() => new Response('[]', { status: 200 }));
    expect(await new GoDaddyDns().deleteA('x.experiencebt.com.mx')).toBe(false);
    expect(calls.map((c) => c.method)).toEqual(['GET']);
  });
});

describe('estado de dominios (/ai-studio/status) con GoDaddy', () => {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  beforeEach(() => {
    for (const k of KEYS) delete process.env[k];
  });
  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });
  const capabilities = () => new DomainAutomationService({} as never, {} as never).capabilities();

  it('dice godaddy en los tres modos y cuál es', () => {
    process.env.GODADDY_GATEWAY_TOKEN = 'pia_experiencebt_de-mentira';
    expect(capabilities()).toMatchObject({ dnsProvider: 'godaddy', dnsMode: 'gateway' });
    delete process.env.GODADDY_GATEWAY_TOKEN;
    process.env.GODADDY_API_KEY = 'gd_pat_de-mentira';
    expect(capabilities()).toMatchObject({ dnsProvider: 'godaddy', dnsMode: 'pat' });
    process.env.GODADDY_API_SECRET = 's';
    expect(capabilities()).toMatchObject({ dnsProvider: 'godaddy', dnsMode: 'sso-key' });
  });

  it('sin credenciales no hay proveedor ni modo', () => {
    expect(capabilities()).toMatchObject({ dnsProvider: null, dnsMode: null });
  });

  it('con Cloudflare como DNS no se anuncia modo de GoDaddy', () => {
    process.env.CLOUDFLARE_API_TOKEN = 't';
    process.env.CLOUDFLARE_ZONE_ID = 'z';
    process.env.DNS_PROVIDER = 'cloudflare';
    expect(capabilities()).toMatchObject({ dnsProvider: 'cloudflare', dnsMode: null });
  });
});
