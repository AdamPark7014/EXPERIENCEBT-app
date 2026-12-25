import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { iconoSvg, inferScene, paletaDePixeles, papelesDeColor, propuestasDeLogo, recetaVigente, sanearReceta, type AjusteLogo, type PapelesDeColor, type RecetaLogo } from '@boletera/shared';
import type { Prisma } from '@prisma/client';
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

  /** Datos del cliente con los que se arma o se revisa su logotipo. */
  private async marca(orgId: string) {
    if (!ORG_PATTERN.test(orgId)) throw new BadRequestException('Cliente inválido.');
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        name: true,
        settings: true,
        logoUrl: true,
        tenantTheme: { select: { primaryColor: true, secondaryColor: true, accentColor: true, logoUrl: true, displayName: true, wordmark: true, description: true } },
        events: { where: { status: { not: 'CANCELLED' } }, orderBy: { startsAt: 'desc' }, take: 5, select: { title: true } },
      },
    });
    if (!org?.tenantTheme) throw new NotFoundException('Cliente no encontrado.');
    const t = org.tenantTheme;
    const nombre = t.displayName?.trim() || org.name;
    const nombres = [...new Set([nombre, org.name, t.wordmark ?? '', ...org.events.map((e) => e.title)].filter(Boolean))];
    const scene = inferScene(nombre, [t.description ?? '', ...org.events.map((e) => e.title)].join('. '));
    const papeles = papelesDeColor({ primary: t.primaryColor, secondary: t.secondaryColor, accent: t.accentColor }, [], scene, 'claro');
    return { org, t, nombre, nombres, scene, papeles };
  }

  /** Tres logotipos armados por la plataforma para este cliente y, si ya usa uno, cuál. */
  async logotipos(orgId: string) {
    const { org, t, nombre, scene, papeles } = await this.marca(orgId);
    return {
      actual: recetaVigente(org.settings, t.logoUrl ?? org.logoUrl),
      propuestas: propuestasDeLogo({ nombre, descripcion: t.description ?? '', scene }),
      papeles,
    };
  }

  /** Pone un logotipo del catálogo. El dibujo lo hace el servidor con la receta ya revisada; nunca recibe trazos. */
  async ponerLogotipo(orgId: string, raw: unknown): Promise<AjusteLogo> {
    const { org, nombres, papeles } = await this.marca(orgId);
    const receta = nombres.map((n) => sanearReceta(raw, n)).find((r): r is RecetaLogo => Boolean(r));
    if (!receta) throw new BadRequestException('Ese logotipo no es del catálogo o no lleva el nombre del evento.');
    return this.guardarLogotipo(org.id, receta, papeles);
  }

  /** Dibuja la receta, la deja como logo del cliente y guarda de cuál salió. `auto`: nadie la escogió. */
  async guardarLogotipo(orgId: string, receta: RecetaLogo, papeles: PapelesDeColor, auto = false): Promise<AjusteLogo> {
    const sharp = (await import('sharp')).default;
    const png = await sharp(Buffer.from(iconoSvg(receta, papeles, 512))).png().toBuffer();
    const { url } = await this.save(orgId, 'logo', `data:image/png;base64,${png.toString('base64')}`);
    const ajuste: AjusteLogo = { receta, url, ...(auto ? { auto: true as const } : {}) };
    await this.prisma.$transaction(async (tx) => {
      const o = await tx.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
      const base = o?.settings && typeof o.settings === 'object' && !Array.isArray(o.settings) ? o.settings : {};
      await tx.organization.update({ where: { id: orgId }, data: { settings: { ...base, logotipo: ajuste } as unknown as Prisma.InputJsonValue } });
    });
    return ajuste;
  }

  /** El nombre del archivo es su contenido: cada foto se mide una vez por arranque del servidor. */
  private readonly tonosDe = new Map<string, Promise<string[]>>();

  /** Tonos vivos de una imagen ya subida, medidos con código. Si no se puede leer, ninguno: la página usa su marca. */
  tonos(url: string): Promise<string[]> {
    const m = /\/tenant\/assets\/([^/]+)\/([^/#?]+)/.exec(url);
    if (!m) return Promise.resolve([]);
    const clave = `${m[1]}/${m[2]}`;
    let t = this.tonosDe.get(clave);
    if (!t) {
      t = this.read(m[1], m[2])
        .then(async ({ bytes }) => {
          const sharp = (await import('sharp')).default;
          const px = await sharp(bytes).flatten({ background: '#ffffff' }).toColourspace('srgb').resize(72, 72, { fit: 'fill' }).removeAlpha().raw().toBuffer();
          return paletaDePixeles(px);
        })
        .catch(() => {
          this.tonosDe.delete(clave);
          return [];
        });
      if (this.tonosDe.size > 2000) this.tonosDe.clear();
      this.tonosDe.set(clave, t);
    }
    return t;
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
