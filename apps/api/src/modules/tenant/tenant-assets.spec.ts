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
});
