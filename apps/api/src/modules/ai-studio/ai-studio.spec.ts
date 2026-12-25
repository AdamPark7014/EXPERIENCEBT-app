import {
  generateLayoutFromSpec,
  normalizeVenueSpec,
  specFromPromptHeuristic,
} from '@boletera/venue-engine';
import {
  contrastRatio,
  extractBrandSignals,
  normalizeHex,
  rankBrandColors,
  countColors,
  suggestBrandHeuristic,
} from './brand/brand-extract';
import { BrandStudioService, mergeSuggestion } from './brand/brand-studio.service';
import { isPrivateAddress } from './brand/safe-fetch';
import { buildTenantRoutesYaml, customDomainHosts, tenantHosts } from './domains/traefik-routes';
import { computeExpiry, DomainAutomationService, normalizeDomain } from './domains/domain-automation.service';
import { microsToPrice } from './domains/godaddy-registrar';
import { GoDaddyDns } from './domains/godaddy-dns';

describe('mapa desde especificación', () => {
  it('dibuja filas × asientos exactos y es determinista', () => {
    const spec = {
      sections: [
        { name: 'Platea', rows: 10, seatsPerRow: 20, position: 'center' as const },
        { name: 'VIP', rows: 3, seatsPerRow: 12, position: 'front' as const, price: 900 },
        { name: 'Balcón', capacity: 150, position: 'balcony' as const },
      ],
    };
    const a = generateLayoutFromSpec(spec);
    const b = generateLayoutFromSpec(spec);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const platea = a.mapData.sections.find((s) => s.slug === 'platea')!;
    expect(platea.seats).toHaveLength(200);
    expect(new Set(platea.seats.map((s) => s.id)).size).toBe(200);
    expect(a.summary.find((s) => s.slug === 'vip')?.price).toBe(900);
    // El VIP queda más cerca del escenario (y menor) que la platea.
    const vipY = Math.max(...a.mapData.sections.find((s) => s.slug === 'vip')!.seats.map((s) => s.y));
    const plateaY = Math.min(...platea.seats.map((s) => s.y));
    expect(vipY).toBeLessThan(plateaY);
  });

  it('zonas de pie: vende el aforo real, dibuja puntos acotados', () => {
    const r = generateLayoutFromSpec({ sections: [{ name: 'Pista', kind: 'standing', capacity: 5000 }] });
    expect(r.totalCapacity).toBe(5000);
    expect(r.mapData.sections[0].seats.length).toBeLessThanOrEqual(300);
    expect(r.warnings.join(' ')).toMatch(/zona de pie/);
  });

  it('mesas: sillas por mesa con etiqueta de mesa', () => {
    const r = generateLayoutFromSpec({
      sections: [{ name: 'Terraza', kind: 'tables', tables: 4, seatsPerTable: 6 }],
    });
    const seats = r.mapData.sections[0].seats;
    expect(seats).toHaveLength(24);
    expect(seats[0].row).toBe('M1');
    expect(r.totalCapacity).toBe(24);
  });

  it('slugs únicos aunque se repita el nombre', () => {
    const r = generateLayoutFromSpec({ sections: [{ name: 'Gradas', capacity: 50 }, { name: 'Gradas', capacity: 50 }] });
    expect(r.mapData.sections.map((s) => s.slug)).toEqual(['gradas', 'gradas-2']);
  });

  it('heurística en español entiende filas, laterales, pista y mesas', () => {
    const spec = specFromPromptHeuristic(
      'Teatro con platea de 20 filas de 30, balcón 400, 2 laterales de 120, pista general 3000 de pie y 12 mesas de 10',
    );
    const names = spec.sections.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(['Platea', 'Balcón', 'Lateral izquierdo', 'Lateral derecho', 'Mesas']));
    expect(spec.sections.find((s) => s.name === 'Platea')).toMatchObject({ rows: 20, seatsPerRow: 30 });
    expect(spec.sections.find((s) => s.kind === 'tables')).toMatchObject({ tables: 12, seatsPerTable: 10 });
    expect(spec.sections.find((s) => s.kind === 'standing')?.capacity).toBe(3000);
  });

  it('heurística sin secciones cae a General con el aforo', () => {
    const spec = specFromPromptHeuristic('auditorio para 450 personas');
    expect(spec.sections).toEqual([expect.objectContaining({ name: 'General', capacity: 450 })]);
  });

  it('normaliza la salida del modelo (ceros fuera, color inválido fuera)', () => {
    const s = normalizeVenueSpec({
      name: 'X',
      stage: 'top',
      sections: [
        {
          name: 'A',
          kind: 'seated',
          position: 'center',
          rows: 0,
          seatsPerRow: 0,
          capacity: 100,
          tables: 0,
          seatsPerTable: 0,
          tier: 'standard',
          color: 'rojo',
          curved: false,
          price: 0,
        },
      ],
    });
    expect(s.sections[0]).toEqual({ name: 'A', kind: 'seated', position: 'center', tier: 'standard', capacity: 100 });
  });
});

describe('branding desde sitio', () => {
  const html = `<!doctype html><html><head>
    <title>Feria de Puebla 2027 | Gobierno del Estado</title>
    <meta name="description" content="La fiesta m&aacute;s grande de Puebla">
    <meta property="og:site_name" content="Feria de Puebla">
    <meta property="og:image" content="/img/cartel.jpg">
    <meta name="theme-color" content="#5B2A86">
    <link rel="icon" href="/favicon.png">
    <style>:root{--brand-primary:#5b2a86;--accent:#ffd400} body{background:#ffffff;font-family:"Montserrat",sans-serif}
    .btn{background:#ffd400;color:#222} header{background:#5b2a86}</style>
    </head><body><img class="site-logo" src="/img/logo.svg" alt="Logo Feria"></body></html>`;

  it('extrae nombre, colores, logo, favicon y tipografía', () => {
    const s = extractBrandSignals(html, 'a{color:#cccccc}', 'https://feria.example.mx/');
    expect(s.siteName).toBe('Feria de Puebla');
    expect(s.themeColor).toBe('#5b2a86');
    expect(s.colors[0].hex).toBe('#5b2a86');
    expect(s.colors.map((c) => c.hex)).toContain('#ffd400');
    expect(s.colors.map((c) => c.hex)).not.toContain('#cccccc');
    expect(s.logoCandidates[0]).toBe('https://feria.example.mx/img/logo.svg');
    expect(s.favicon).toBe('https://feria.example.mx/favicon.png');
    expect(s.fonts[0]).toBe('Montserrat');
    expect(s.background).toBe('light');

    const sug = suggestBrandHeuristic(s);
    expect(sug.primaryColor).toBe('#5b2a86');
    expect(sug.secondaryColor).toBe('#ffd400');
    expect(sug.displayName).toBe('Feria de Puebla');
    expect(sug.heroMode).toBe('light');
  });

  it('agrupa tonos casi iguales', () => {
    const ranked = rankBrandColors(countColors('a{color:#ff0000}b{color:#fe0101}c{color:#00aa00}'));
    expect(ranked).toHaveLength(2);
  });

  it('paleta de imagen sola produce sugerencia', () => {
    const sug = suggestBrandHeuristic(null, ['#E30613', '#ffffff', '#1d1d1b', '#ffcc00']);
    expect(sug.primaryColor).toBe('#e30613');
    expect(sug.palette).toContain('#ffcc00');
  });

  it('la IA no puede meter colores inválidos ni acentos sin contraste', () => {
    const base = suggestBrandHeuristic(null, ['#5b2a86', '#ffd400']);
    const merged = mergeSuggestion(base, { primaryColor: 'morado', accentColor: '#5b2a87', displayName: '  Feria  ' });
    expect(merged.primaryColor).toBe('#5b2a86');
    expect(merged.accentColor).toBe(base.accentColor);
    expect(merged.displayName).toBe('Feria');
  });

  it('utilidades de color', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
  });
});

describe('seguridad del lector de links', () => {
  it.each(['127.0.0.1', '10.0.0.8', '172.20.1.1', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:10.1.1.1'])(
    'bloquea %s',
    (ip) => expect(isPrivateAddress(ip)).toBe(true),
  );
  it('permite IP pública', () => expect(isPrivateAddress('5.78.215.109')).toBe(false));
});

describe('dominios automáticos', () => {
  it('hosts por superficie', () => {
    expect(tenantHosts('feriapuebla', 'experiencebt.com.mx', ['storefront', 'boxoffice'])).toEqual([
      { surface: 'storefront', host: 'feriapuebla.experiencebt.com.mx' },
      { surface: 'boxoffice', host: 'taquilla.feriapuebla.experiencebt.com.mx' },
    ]);
  });

  it('YAML de Traefik con api, web y certificados', () => {
    const yaml = buildTenantRoutesYaml('feriapuebla', [
      { surface: 'storefront', host: 'feriapuebla.experiencebt.com.mx' },
      { surface: 'manager', host: 'manager.feriapuebla.experiencebt.com.mx' },
    ]);
    expect(yaml).toContain('rule: "Host(`feriapuebla.experiencebt.com.mx`) && PathPrefix(`/api`)"');
    expect(yaml).toContain('service: ebt-web@docker');
    expect(yaml).toContain('service: ebt-manager@docker');
    expect(yaml).toContain('certResolver: letsencrypt');
    expect(yaml).not.toContain('{}');
  });

  it('descarta hosts con caracteres raros', () => {
    const yaml = buildTenantRoutesYaml('x', [{ surface: 'storefront', host: 'a`) || Host(`evil.com' }]);
    expect(yaml).not.toContain('evil');
  });

  it('vigencia: indefinida, fin de evento + gracia, fecha fija', () => {
    const events = [
      { startsAt: new Date('2027-04-22T18:00:00Z'), endsAt: new Date('2027-05-09T23:00:00Z') },
      { startsAt: new Date('2027-04-30T18:00:00Z'), endsAt: null },
    ];
    expect(computeExpiry({ mode: 'indefinite', graceDays: 3, until: null }, events)).toBeNull();
    expect(computeExpiry({ mode: 'event_end', graceDays: 3, until: null }, events)?.toISOString()).toBe(
      '2027-05-12T23:00:00.000Z',
    );
    expect(computeExpiry({ mode: 'date', graceDays: 0, until: '2027-06-01T00:00:00Z' }, events)?.toISOString()).toBe(
      '2027-06-01T00:00:00.000Z',
    );
    expect(computeExpiry({ mode: 'event_end', graceDays: 3, until: null }, [])).toBeNull();
  });

  it('valida nombres de dominio', () => {
    expect(normalizeDomain('https://FeriaPuebla.mx/boletos')).toBe('feriapuebla.mx');
    expect(() => normalizeDomain('no es dominio')).toThrow();
  });
});

describe('DNS en GoDaddy', () => {
  it('nombra registros relativos a la zona', () => {
    const prev = process.env.GODADDY_DOMAIN;
    process.env.GODADDY_DOMAIN = 'experiencebt.com.mx';
    const gd = new GoDaddyDns();
    expect(gd.relativeName('taquilla.feriapuebla.experiencebt.com.mx')).toBe('taquilla.feriapuebla');
    expect(gd.relativeName('Feriapuebla.experiencebt.com.mx.')).toBe('feriapuebla');
    expect(gd.relativeName('experiencebt.com.mx')).toBe('@');
    expect(() => gd.relativeName('feria.otrodominio.com')).toThrow();
    if (prev === undefined) delete process.env.GODADDY_DOMAIN;
    else process.env.GODADDY_DOMAIN = prev;
  });
});

describe('autenticación de GoDaddy', () => {
  const keys = ['GODADDY_PAT', 'GODADDY_API_KEY', 'GODADDY_API_SECRET'] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  afterEach(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });
  it('usa token personal (Bearer) si no hay secret', () => {
    for (const k of keys) delete process.env[k];
    process.env.GODADDY_API_KEY = 'gd_pat_prueba';
    expect(new GoDaddyDns().mode).toBe('pat');
  });
  it('usa sso-key con llave y secret', () => {
    for (const k of keys) delete process.env[k];
    process.env.GODADDY_API_KEY = 'k';
    process.env.GODADDY_API_SECRET = 's';
    expect(new GoDaddyDns().mode).toBe('sso-key');
  });
  it('sin credenciales no está configurado', () => {
    for (const k of keys) delete process.env[k];
    expect(new GoDaddyDns().configured()).toBe(false);
  });
});

describe('GoDaddy con token personal: API v1 con Bearer', () => {
  const realFetch = global.fetch;
  const keys = ['GODADDY_PAT', 'GODADDY_API_KEY', 'GODADDY_API_SECRET', 'GODADDY_API_BASE', 'GODADDY_DOMAIN'] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  afterEach(() => {
    global.fetch = realFetch;
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });
  it('crea el registro A con PUT a v1 y cabecera Bearer', async () => {
    for (const k of keys) delete process.env[k];
    process.env.GODADDY_PAT = 'gd_pat_prueba';
    process.env.GODADDY_DOMAIN = 'experiencebt.com.mx';
    const calls: { method: string; url: string; auth: string; body?: string }[] = [];
    global.fetch = (async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      calls.push({ method: init.method ?? 'GET', url, auth: headers.authorization, body: init.body as string });
      if ((init.method ?? 'GET') === 'GET') return new Response('[]', { status: 200 });
      return new Response('', { status: 200 });
    }) as unknown as typeof fetch;
    const r = await new GoDaddyDns().upsertA('taquilla.feriapuebla.experiencebt.com.mx', '5.78.215.109');
    expect(r).toBe('created');
    expect(calls.map((c) => c.method)).toEqual(['GET', 'PUT']);
    expect(calls[1].url).toBe('https://api.godaddy.com/v1/domains/experiencebt.com.mx/records/A/taquilla.feriapuebla');
    expect(calls[1].auth).toBe('Bearer gd_pat_prueba');
    expect(JSON.parse(calls[1].body!)).toEqual([{ data: '5.78.215.109', ttl: 600 }]);
  });
});

describe('dominio propio para la venta de boletos', () => {
  it('dominio y www, sin duplicar el subdominio de siempre', () => {
    expect(customDomainHosts('feriadepuebla.mx', 'feriapuebla.experiencebt.com.mx')).toEqual([
      { surface: 'custom', host: 'feriadepuebla.mx' },
      { surface: 'custom-www', host: 'www.feriadepuebla.mx' },
    ]);
    expect(customDomainHosts('www.feriadepuebla.mx', 'x.experiencebt.com.mx')[0].host).toBe('feriadepuebla.mx');
    expect(customDomainHosts('feriapuebla.experiencebt.com.mx', 'feriapuebla.experiencebt.com.mx')).toEqual([]);
    expect(customDomainHosts(null, 'feriapuebla.experiencebt.com.mx')).toEqual([]);
  });

  it('el www del dominio propio va a la tienda con su propio router', () => {
    const yaml = buildTenantRoutesYaml('feriapuebla', customDomainHosts('feriadepuebla.mx', 'feriapuebla.experiencebt.com.mx'));
    expect(yaml).toContain('ebt-t-feriapuebla-custom:');
    expect(yaml).toContain('ebt-t-feriapuebla-custom-www:');
    expect(yaml).toContain('Host(`www.feriadepuebla.mx`) && PathPrefix(`/api`)');
    expect(yaml.match(/service: ebt-web@docker/g)).toHaveLength(2);
  });
});

describe('compra de dominios en GoDaddy (v3)', () => {
  const realFetch = global.fetch;
  const keys = ['GODADDY_PAT', 'GODADDY_API_KEY', 'GODADDY_API_SECRET', 'GODADDY_API_BASE', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  afterEach(() => {
    global.fetch = realFetch;
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it('precios en micro-unidades', () => {
    expect(microsToPrice(11990000)).toBe('11.99');
    expect(microsToPrice('1199990')).toBe('1.20');
    expect(microsToPrice(-1)).toBeNull();
  });

  it('cotiza, exige el mismo precio y compra con consentimiento e Idempotency-Key', async () => {
    for (const k of keys) delete process.env[k];
    process.env.GODADDY_PAT = 'gd_pat_prueba';
    const calls: { method: string; url: string; headers: Record<string, string>; body?: string }[] = [];
    global.fetch = (async (url: string, init: RequestInit) => {
      const method = init.method ?? 'GET';
      calls.push({ method, url, headers: init.headers as Record<string, string>, body: init.body as string });
      if (url.includes('check-availability')) return new Response(JSON.stringify({ available: true }), { status: 200 });
      if (url.endsWith('/registration-quotes')) {
        return new Response(
          JSON.stringify({
            quoteToken: 'qt_abc',
            expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
            requiredAgreements: [{ agreementType: 'API_DPA', title: 'API Domain Purchase Agreement', url: 'https://x' }],
            items: [{ domain: 'feriadepuebla.mx', period: 1, price: 24990000, currency: 'MXN' }],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/registrations')) return new Response(JSON.stringify({ registrationId: 'reg_1' }), { status: 202 });
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    const audit = { log: jest.fn().mockResolvedValue(undefined) };
    const svc = new DomainAutomationService({} as never, audit as never);

    const check = await svc.checkDomain('FeriaDePuebla.mx');
    expect(check).toMatchObject({ name: 'feriadepuebla.mx', registrable: true, registrar: 'godaddy' });
    expect(check.pricing?.registration_cost).toBe('24.99');
    expect(check.agreements?.[0].agreementType).toBe('API_DPA');

    await expect(svc.registerDomain('feriadepuebla.mx', '19.99')).rejects.toThrow(/no coincide/);
    expect(calls.some((c) => c.url.endsWith('/registrations'))).toBe(false);

    const out = await svc.registerDomain('feriadepuebla.mx', '24.99', 'u1');
    expect(out).toMatchObject({ domain: 'feriadepuebla.mx', price: '24.99', registrationId: 'reg_1' });
    const reg = calls.find((c) => c.url.endsWith('/v3/domains/registrations'))!;
    expect(reg.headers.authorization).toBe('Bearer gd_pat_prueba');
    expect(reg.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/);
    const body = JSON.parse(reg.body!);
    expect(body).toMatchObject({ quoteToken: 'qt_abc', domain: 'feriadepuebla.mx', period: 1 });
    expect(body.consent.agreementTypes).toEqual(['API_DPA']);
    expect(Number.isNaN(Date.parse(body.consent.agreedAt))).toBe(false);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'domains.register' }));
  });

  it('no compra sin cotización vigente', async () => {
    for (const k of keys) delete process.env[k];
    process.env.GODADDY_PAT = 'gd_pat_prueba';
    const svc = new DomainAutomationService({} as never, { log: jest.fn() } as never);
    await expect(svc.registerDomain('otro.mx', '10.00')).rejects.toThrow(/cotización venció/);
  });
});

describe('logotipo que escoge la IA', () => {
  const buena = { simbolo: 'payaso', letra: 'festiva', lineas: ['Payasos', 'Chispitas'], fondo: 'luz' };
  const con = async (logotipo: unknown) => {
    const llm = { isConfigured: () => true, json: jest.fn().mockResolvedValue({ logotipo }) };
    const r = await new BrandStudioService(llm as never).analyze({ imagePalette: ['#d3141c'], nameHint: 'Gran Show de Payasos Chispitas' });
    return { r, pedido: llm.json.mock.calls[0][0] };
  };

  it('acepta una del catálogo y le ofrece solo ese catálogo', async () => {
    const { r, pedido } = await con(buena);
    expect(r.mode).toBe('ai');
    expect(r.logotipo).toEqual(buena);
    expect(pedido.schema.properties.logotipo.properties.simbolo.enum).toContain('payaso');
    expect(pedido.schema.properties).not.toHaveProperty('profileCrop');
  });

  it('descarta símbolos inventados, trazos y nombres ajenos', async () => {
    expect((await con({ ...buena, simbolo: 'dragon' })).r.logotipo).toBeNull();
    expect((await con({ ...buena, lineas: ['<svg onload=x>'] })).r.logotipo).toBeNull();
    expect((await con({ ...buena, lineas: ['Circo', 'Fantasía'] })).r.logotipo).toBeNull();
    expect((await con(undefined)).r.logotipo).toBeNull();
  });
});
