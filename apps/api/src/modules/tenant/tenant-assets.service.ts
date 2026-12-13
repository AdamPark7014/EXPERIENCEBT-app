import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Arte del evento (cartel/portada) y logo de cada cliente. Se guardan en un
 * volumen del servidor (`TENANT_ASSETS_DIR`, en producción
 * `/opt/experiencebt/tenant-assets`) y se sirven públicos por
 * `GET /api/v1/tenant/assets/:orgId/:file`: son la cara del login y de la
 * tienda, no hay nada privado en ellos.
 *
 * El navegador reduce la imagen antes de subirla (≤1600 px, webp/jpeg), así
 * que cabe en el límite de 1 MB del body JSON.
 */
/** `photo`: fotos de la página de venta (no cambian logo ni portada; las lista la ficha). */
export type TenantAssetKind = 'logo' | 'cover' | 'photo';

export const TENANT_ASSET_KINDS: TenantAssetKind[] = ['logo', 'cover', 'photo'];

const MAX_BYTES = 700 * 1024;
const FILE_PATTERN = /^(logo|cover|photo)-[a-f0-9]{16}\.(png|jpg|webp)$/;
const ORG_PATTERN = /^[a-z0-9]{8,40}$/i;

const MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;
type Ext = keyof typeof MIME_BY_EXT;

/** Detecta el formato por los bytes, no por lo que diga el data URL. */
export function sniffImage(bytes: Buffer): Ext | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

/** data:image/...;base64,XXXX → bytes validados (formato y tamaño). */
export function decodeImageDataUrl(dataUrl: string): { bytes: Buffer; ext: Ext } {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) throw new BadRequestException('La imagen debe ser PNG, JPG o WebP.');
  const bytes = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (bytes.length === 0) throw new BadRequestException('La imagen está vacía.');
  if (bytes.length > MAX_BYTES) {
    throw new BadRequestException('La imagen pesa demasiado (máximo 700 KB ya reducida).');
  }
  const ext = sniffImage(bytes);
  if (!ext) throw new BadRequestException('El archivo no es una imagen PNG, JPG o WebP válida.');
  return { bytes, ext };
}

export function tenantAssetPublicPath(orgId: string, file: string): string {
  return `/api/v1/tenant/assets/${orgId}/${file}`;
}

@Injectable()
export class TenantAssetsService {
  constructor(private readonly prisma: PrismaService) {}

  private dir(): string | null {
    return process.env.TENANT_ASSETS_DIR?.trim() || null;
  }

  isConfigured(): boolean {
    return Boolean(this.dir());
  }

  /**
   * Guarda la imagen y la deja puesta como logo (TenantTheme + Organization) o
   * como portada (Organization.bannerUrl). Devuelve la ruta pública.
   */
  async save(orgId: string, kind: TenantAssetKind, dataUrl: string) {
    const root = this.dir();
    if (!root) {
      throw new ServiceUnavailableException(
        'Falta TENANT_ASSETS_DIR en el servidor: no hay dónde guardar el arte del evento.',
      );
    }
    if (!TENANT_ASSET_KINDS.includes(kind)) throw new BadRequestException('Tipo de imagen inválido.');
    if (!ORG_PATTERN.test(orgId)) throw new BadRequestException('Cliente inválido.');
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, tenantTheme: { select: { id: true } } },
    });
    if (!org) throw new NotFoundException('Cliente no encontrado.');

    const { bytes, ext } = decodeImageDataUrl(dataUrl);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    const file = `${kind}-${hash}.${ext}`;
    const folder = path.join(root, org.id);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, file), bytes);
    const url = tenantAssetPublicPath(org.id, file);

    if (kind === 'logo') {
      await this.prisma.organization.update({
        where: { id: org.id },
        data: {
          logoUrl: url,
          ...(org.tenantTheme ? { tenantTheme: { update: { logoUrl: url } } } : {}),
        },
      });
    } else if (kind === 'cover') {
      await this.prisma.organization.update({ where: { id: org.id }, data: { bannerUrl: url } });
    }
    return { kind, url, bytes: bytes.length };
  }

  async read(orgId: string, file: string): Promise<{ bytes: Buffer; type: string }> {
    const root = this.dir();
    if (!root || !ORG_PATTERN.test(orgId) || !FILE_PATTERN.test(file)) {
      throw new NotFoundException();
    }
    const ext = file.split('.').pop() as Ext;
    try {
      const bytes = await readFile(path.join(root, orgId, file));
      return { bytes, type: MIME_BY_EXT[ext] };
    } catch {
      throw new NotFoundException();
    }
  }
}
