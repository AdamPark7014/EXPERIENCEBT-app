import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { decodeImageDataUrl, sniffImage, TenantAssetsService } from './tenant-assets.service';

const PNG_1PX =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('arte del evento (tenant assets)', () => {
  it('detecta el formato por los bytes', () => {
    expect(sniffImage(Buffer.from(PNG_1PX, 'base64'))).toBe('png');
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(sniffImage(Buffer.from('RIFF0000WEBPVP8 ', 'ascii'))).toBe('webp');
    expect(sniffImage(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
  });

  it('rechaza lo que no es imagen aunque diga image/png', () => {
    const fake = Buffer.from('<html>hola</html>').toString('base64');
    expect(() => decodeImageDataUrl(`data:image/png;base64,${fake}`)).toThrow(/no es una imagen/);
    expect(() => decodeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toThrow(/PNG, JPG o WebP/);
  });

  it('rechaza imágenes demasiado pesadas', () => {
    const big = Buffer.concat([Buffer.from(PNG_1PX, 'base64'), Buffer.alloc(800 * 1024)]);
    expect(() => decodeImageDataUrl(`data:image/png;base64,${big.toString('base64')}`)).toThrow(/700 KB/);
  });

  it('guarda la portada con nombre por hash y la deja en bannerUrl', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ebt-assets-'));
    process.env.TENANT_ASSETS_DIR = dir;
    const update = jest.fn().mockResolvedValue({});
    const prisma = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({ id: 'cmorg1234567', tenantTheme: { id: 't1' } }),
        update,
      },
    };
    const svc = new TenantAssetsService(prisma as never);
    const out = await svc.save('cmorg1234567', 'cover', `data:image/png;base64,${PNG_1PX}`);
    expect(out.url).toMatch(/^\/api\/v1\/tenant\/assets\/cmorg1234567\/cover-[a-f0-9]{16}\.png$/);
    expect(update).toHaveBeenCalledWith({ where: { id: 'cmorg1234567' }, data: { bannerUrl: out.url } });
    const file = out.url.split('/').pop()!;
    const saved = await readFile(path.join(dir, 'cmorg1234567', file));
    expect(saved.equals(Buffer.from(PNG_1PX, 'base64'))).toBe(true);
    const served = await svc.read('cmorg1234567', file);
    expect(served.type).toBe('image/png');
    await expect(svc.read('cmorg1234567', '../../etc/passwd')).rejects.toThrow();
    await expect(svc.read('../x', file)).rejects.toThrow();
  });

  it('el logo se pone en la organización y en su tema', async () => {
    process.env.TENANT_ASSETS_DIR = await mkdtemp(path.join(tmpdir(), 'ebt-assets-'));
    const update = jest.fn().mockResolvedValue({});
    const prisma = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({ id: 'cmorg1234567', tenantTheme: { id: 't1' } }),
        update,
      },
    };
    const out = await new TenantAssetsService(prisma as never).save(
      'cmorg1234567',
      'logo',
      `data:image/png;base64,${PNG_1PX}`,
    );
    expect(update).toHaveBeenCalledWith({
      where: { id: 'cmorg1234567' },
      data: { logoUrl: out.url, tenantTheme: { update: { logoUrl: out.url } } },
    });
  });

  describe('logotipo armado', () => {
    const receta = { simbolo: 'payaso', letra: 'festiva', lineas: ['Payasos', 'Chispitas'], fondo: 'luz' };
    const armar = async () => {
      process.env.TENANT_ASSETS_DIR = await mkdtemp(path.join(tmpdir(), 'ebt-assets-'));
      const org = {
        id: 'cmorg1234567',
        name: 'Gran Show de Payasos Chispitas',
        logoUrl: null as string | null,
        settings: { storefront: { offline: false } } as Record<string, unknown>,
        events: [],
        tenantTheme: { primaryColor: '#d3141c', secondaryColor: '#1e40af', accentColor: '#ffc21a', logoUrl: null as string | null, displayName: null, wordmark: null, description: null },
      };
      const update = jest.fn(async ({ data }) => {
        if (data.logoUrl) org.logoUrl = org.tenantTheme.logoUrl = data.logoUrl;
        if (data.settings) org.settings = data.settings;
        return org;
      });
      const prisma = { organization: { findUnique: jest.fn(async () => org), update }, $transaction: (f: (tx: unknown) => unknown) => f(prisma) };
      return { org, svc: new TenantAssetsService(prisma as never) };
    };

    it('dibuja el PNG, conserva los demás ajustes y queda como el actual', async () => {
      const { org, svc } = await armar();
      expect((await svc.logotipos(org.id)).propuestas).toHaveLength(3);
      const { url } = await svc.ponerLogotipo(org.id, receta);
      expect(url).toMatch(/logo-[a-f0-9]{16}\.png$/);
      expect(org.settings).toEqual({ storefront: { offline: false }, logotipo: { receta, url } });
      expect((await svc.read(org.id, url.split('/').pop()!)).bytes.length).toBeGreaterThan(1000);
      expect((await svc.logotipos(org.id)).actual).toEqual(receta);
    });

    it('si el cliente sube el suyo, el armado deja de valer', async () => {
      const { org, svc } = await armar();
      await svc.ponerLogotipo(org.id, receta);
      await svc.save(org.id, 'logo', `data:image/png;base64,${PNG_1PX}`);
      expect((await svc.logotipos(org.id)).actual).toBeNull();
    });

    it('rechaza lo que no es del catálogo o trae otro nombre, sin tocar el logo', async () => {
      const { org, svc } = await armar();
      await expect(svc.ponerLogotipo(org.id, { ...receta, simbolo: 'otro' })).rejects.toThrow(/catálogo/);
      await expect(svc.ponerLogotipo(org.id, { ...receta, lineas: ['Marca', 'Ajena'] })).rejects.toThrow(/catálogo/);
      expect(org.logoUrl).toBeNull();
    });
  });
});
