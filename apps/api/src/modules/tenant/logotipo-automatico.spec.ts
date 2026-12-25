import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { iconoSvg, identidadDeTienda } from '@boletera/shared';
import { emptyPageState, StorefrontPageService } from './storefront-page.service';
import { TenantAssetsService } from './tenant-assets.service';

const theme = { fontPair: 'urbana', surface: 'oscuro', hero: 'cartel', motif: 'ninguno', scene: 'concierto' };

describe('logotipo automático al publicar', () => {
  const armar = async (publicada = true) => {
    process.env.TENANT_ASSETS_DIR = await mkdtemp(path.join(tmpdir(), 'ebt-assets-'));
    const evento = { title: 'Noche de Rock de Prueba', slug: 'noche', timezone: 'America/Mexico_City', startsAt: new Date('2027-09-18T02:00:00Z'), endsAt: null, metadata: null, venue: null, offers: [] };
    const page = { theme, hero: { image: null }, sections: [] };
    const org = {
      id: 'cmorg1234567',
      name: 'Prueba Noche',
      bannerUrl: null,
      logoUrl: null as string | null,
      settings: { domains: ['a'], storefrontPage: { ...emptyPageState(), published: publicada ? { id: 'v1', page } : null } } as Record<string, unknown>,
      tenantTheme: { primaryColor: '#7b2cff', secondaryColor: '#111111', accentColor: '#ff8a00', logoUrl: null as string | null },
    };
    const update = jest.fn(async ({ data }) => {
      if (data.logoUrl) org.logoUrl = org.tenantTheme.logoUrl = data.logoUrl;
      if (data.settings) org.settings = data.settings;
      return org;
    });
    const prisma = {
      organization: { findUnique: jest.fn(async () => org), findMany: jest.fn(async () => (org.logoUrl ? [] : [org])), update },
      event: { findFirst: jest.fn(async () => evento) },
      $transaction: (f: (tx: unknown) => unknown) => f(prisma),
    };
    const archivos = new TenantAssetsService(prisma as never);
    return { org, evento, page, update, archivos, svc: new StorefrontPageService(prisma as never, archivos) };
  };

  it('guarda el mismo logotipo y con los mismos colores que pinta la tienda, sin pisar los demás ajustes', async () => {
    const { org, page, svc, archivos } = await armar();
    const { papeles, propuesta } = identidadDeTienda({
      facts: { eventName: 'Noche de Rock de Prueba', orgName: org.name, venue: null },
      page: page as never,
      marca: { primary: '#7b2cff', secondary: '#111111', accent: '#ff8a00' },
      assets: {},
    });
    const a = await svc.asegurarLogotipo(org.id);
    expect(a).toEqual({ receta: propuesta, url: org.logoUrl, auto: true });
    expect(org.tenantTheme.logoUrl).toBe(org.logoUrl);
    expect(org.settings.domains).toEqual(['a']);
    expect(org.settings.storefrontPage).toBeTruthy();
    const sharp = (await import('sharp')).default;
    const esperado = await sharp(Buffer.from(iconoSvg(propuesta, papeles, 512))).png().toBuffer();
    expect((await archivos.read(org.id, org.logoUrl!.split('/').pop()!)).bytes.equals(esperado)).toBe(true);
  });

  it('respeta el logo subido o escogido', async () => {
    const { org, svc, update } = await armar();
    org.logoUrl = org.tenantTheme.logoUrl = '/api/v1/tenant/assets/cmorg1234567/logo-0123456789abcdef.png';
    expect(await svc.asegurarLogotipo(org.id)).toBeNull();
    org.settings.logotipo = { receta: {}, url: org.logoUrl };
    expect(await svc.asegurarLogotipo(org.id)).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it('el que puso la plataforma cambia con el evento', async () => {
    const { org, evento, svc } = await armar();
    const antes = await svc.asegurarLogotipo(org.id);
    evento.title = 'Festival de Jazz';
    const despues = await svc.asegurarLogotipo(org.id);
    expect(despues?.receta.lineas).not.toEqual(antes?.receta.lineas);
  });

  it('al arrancar completa las ya publicadas una sola vez, y solo las publicadas', async () => {
    const { svc } = await armar();
    expect(await svc.completarLogotipos()).toBe(1);
    expect(await svc.completarLogotipos()).toBe(0);
    expect(await (await armar(false)).svc.completarLogotipos()).toBe(0);
  });

  it('si no se puede guardar, no truena', async () => {
    const { org, svc, archivos } = await armar();
    jest.spyOn(archivos, 'guardarLogotipo').mockRejectedValue(new Error('disco lleno'));
    await expect(svc.asegurarLogotipo(org.id)).resolves.toBeNull();
  });
});
