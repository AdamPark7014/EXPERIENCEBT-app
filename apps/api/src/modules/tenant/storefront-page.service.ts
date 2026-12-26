import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger, NotFoundException, Optional, type OnApplicationBootstrap } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PRICED_EVENT_SELECT, PRICED_OFFER_SELECT, unitPrice } from '../pricing/unit-price';
import { conEncuadre, conTonos, identidadDeTienda, limpiarEncuadre, limpiarFicha, publicSaleSettings, recetaVigente, type AjusteLogo, type ArteLeido, type PageIssue, type StorefrontEventFacts, type RecetaLogo, type StorefrontPage } from '@boletera/shared';
import { PrismaService } from '../prisma/prisma.service';
import { TenantAssetsService } from './tenant-assets.service';

/**
 * Ficha de la página de venta guardada en `Organization.settings.storefrontPage`
 * (sin migración, igual que `settings.storefront` y `settings.domains`).
 *
 * - `draft`: lo último que armó la IA o se editó. Se ve con la liga de vista previa.
 * - `published`: lo que ve el público. Publicar copia el borrador.
 * - `history`: versiones anteriores (máximo 10) para regresar a una.
 */
export type PageUsageSummary = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearches: number;
  usd: number;
};

export type PageVersion = {
  id: string;
  page: StorefrontPage;
  createdAt: string;
  by: string | null;
  kind: 'generate' | 'edit' | 'restore';
  note: string;
  usage: PageUsageSummary | null;
  warnings: PageIssue[];
};

export type PageJob = {
  status: 'running' | 'done' | 'error';
  kind: 'generate' | 'edit';
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
};

export type PagePhoto = { url: string; addedAt: string };

export type StorefrontPageState = {
  previewToken: string;
  photos: PagePhoto[];
  /** Encuadre de cada imagen por su URL (el nombre del archivo es su contenido: nunca se lee dos veces). */
  arte: Record<string, ArteLeido>;
  draft: PageVersion | null;
  /** `photos`: las que había al publicar. Subir o quitar fotos después no cambia lo que ve el público. */
  published: (PageVersion & { publishedAt: string; photos?: PagePhoto[] }) | null;
  history: PageVersion[];
  job: PageJob | null;
  /** Lo último que se le pidió a la IA (para volver a generar con lo mismo). */
  input: { instructions: string; links: string[]; research: boolean } | null;
};

export const PAGE_HISTORY_MAX = 10;
export const PAGE_PHOTOS_MAX = 12;
/** Un trabajo que lleva más de esto «corriendo» se cayó con el servidor. */
export const PAGE_JOB_STALE_MS = 10 * 60_000;

const SLUG = /^[a-z0-9-]{1,63}$/;

export function emptyPageState(): StorefrontPageState {
  return {
    previewToken: randomBytes(18).toString('base64url'),
    photos: [],
    arte: {},
    draft: null,
    published: null,
    history: [],
    job: null,
    input: null,
  };
}

function settingsObject(settings: unknown): Record<string, unknown> {
  return settings && typeof settings === 'object' && !Array.isArray(settings) ? (settings as Record<string, unknown>) : {};
}

function readArte(raw: unknown): Record<string, ArteLeido> {
  const out: Record<string, ArteLeido> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [url, v] of Object.entries(raw as Record<string, Partial<ArteLeido>>)) {
    const e = limpiarEncuadre(v);
    if (!e || !(Number(v.ancho) > 0) || !(Number(v.alto) > 0)) continue;
    out[url] = {
      ...e,
      caras: Array.isArray(v.caras) ? v.caras.slice(0, 4) : [],
      ancho: Number(v.ancho),
      alto: Number(v.alto),
      usd: Number(v.usd) || 0,
      por: v.por === 'persona' ? 'persona' : 'ia',
    };
  }
  return out;
}

export function readPageState(settings: unknown): StorefrontPageState {
  const raw = settingsObject(settings).storefrontPage;
  if (!raw || typeof raw !== 'object') return emptyPageState();
  const s = raw as Partial<StorefrontPageState>;
  const base = emptyPageState();
  const job = s.job ?? null;
  // Un trabajo viejo que sigue «corriendo» murió con un reinicio del servidor.
  const stale =
    job?.status === 'running' && Date.now() - new Date(job.startedAt).getTime() > PAGE_JOB_STALE_MS
      ? { ...job, status: 'error' as const, error: 'Se interrumpió (reinicio del servidor). Vuelve a intentarlo.' }
      : job;
  return {
    previewToken: typeof s.previewToken === 'string' && s.previewToken.length >= 16 ? s.previewToken : base.previewToken,
    photos: Array.isArray(s.photos) ? s.photos.slice(0, PAGE_PHOTOS_MAX) : [],
    arte: readArte(s.arte),
    draft: s.draft ?? null,
    published: s.published ?? null,
    history: Array.isArray(s.history) ? s.history.slice(0, PAGE_HISTORY_MAX) : [],
    job: stale,
    input: s.input ?? null,
  };
}

/** Mapa de imágenes que la ficha puede usar: `cover` y `photo:N` → URL pública, con su encuadre en el fragmento. */
export function pageAssets(bannerUrl: string | null, state: Pick<StorefrontPageState, 'photos'> & { arte?: StorefrontPageState['arte'] }): Record<string, string> {
  const out: Record<string, string> = {};
  const con = (url: string) => conEncuadre(url, state.arte?.[url]);
  if (bannerUrl) out.cover = con(bannerUrl);
  state.photos.forEach((p, i) => {
    out[`photo:${i}`] = con(p.url);
  });
  return out;
}

/** Fotos de la página en vivo. Las publicadas antes del 26-12-2026 no las traen: valen las de la ficha. */
export const fotosPublicadas = (s: Pick<StorefrontPageState, 'photos' | 'published'>): PagePhoto[] => s.published?.photos ?? s.photos;

/** Congela las fotos de una página publicada antes de que se guardaran con ella. Va antes de cambiar `photos`. */
export function congelarPublicadas(s: StorefrontPageState): void {
  if (s.published && !s.published.photos) s.published.photos = [...s.photos];
}

/** La ficha nombra sus fotos por posición (`photo:N`): si la lista cambia, cada una sigue a su foto y la que ya no está se quita. */
export function reubicarFotos(page: StorefrontPage, antes: readonly PagePhoto[], ahora: readonly PagePhoto[]): StorefrontPage {
  const cambia = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(cambia);
    if (!v || typeof v !== 'object') return v;
    const o = v as Record<string, unknown>;
    const n = typeof o.asset === 'string' ? /^photo:(\d+)$/.exec(o.asset) : null;
    if (n) {
      const url = antes[Number(n[1])]?.url;
      const i = ahora.findIndex((p) => p.url === url);
      return i === -1 ? null : { ...o, asset: `photo:${i}` };
    }
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, cambia(x)]));
  };
  return cambia(page) as StorefrontPage;
}

function sameToken(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/**
 * ¿`token` es la liga de vista previa guardada de esta organización? Sirve para que la vista previa de la
 * ficha (`/?preview=`) pueda leer su evento aunque siga en borrador. Sin token guardado nunca coincide.
 */
export function matchesPreviewToken(settings: unknown, token: string | undefined | null): boolean {
  if (!token || token.length < 16 || token.length > 128) return false;
  const raw = settingsObject(settings).storefrontPage as { previewToken?: unknown } | undefined;
  const stored = raw && typeof raw === 'object' ? raw.previewToken : undefined;
  return typeof stored === 'string' && stored.length >= 16 && sameToken(token, stored);
}

export type PublicStorefrontPage = {
  /** Ficha publicada, o el borrador si se pidió con la liga de vista previa. Null: aún no hay página. */
  page: StorefrontPage | null;
  preview: boolean;
  facts: StorefrontEventFacts;
  brand: {
    name: string;
    wordmark: string | null;
    logoUrl: string | null;
    /** Logotipo armado por la plataforma, si es el que el cliente usa hoy. */
    logotipo: RecetaLogo | null;
    primary: string;
    secondary: string;
    accent: string | null;
  };
  /** El cliente vende además otros eventos distintos: encabezado y pie llevan su nombre, no el del principal. */
  severalEvents: boolean;
  assets: Record<string, string>;
  /** Píxeles del promotor del evento principal (Ventas → Venta y compra); la portada los carga igual que la ficha del evento. */
  tracking: ReturnType<typeof publicSaleSettings>['tracking'];
};

@Injectable()
export class StorefrontPageService implements OnApplicationBootstrap {
  private readonly logger = new Logger(StorefrontPageService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly archivos?: TenantAssetsService,
  ) {}

  /** Las páginas publicadas antes de que el logotipo se guardara solo reciben el suyo al arrancar; después ya no hay a quién. */
  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    void this.completarLogotipos().catch((e: Error) => this.logger.warn(`logotipos: ${e.message}`));
  }

  async completarLogotipos(): Promise<number> {
    if (!this.archivos?.isConfigured()) return 0;
    const orgs = await this.prisma.organization.findMany({
      where: { logoUrl: null, tenantTheme: { is: { logoUrl: null } } },
      select: { id: true, settings: true },
    });
    let n = 0;
    for (const o of orgs) if (readPageState(o.settings).published && (await this.asegurarLogotipo(o.id))) n++;
    return n;
  }

  /**
   * Un cliente con página publicada y sin logotipo se queda con el que le pone la tienda, para que también salga en el panel, las
   * apps y los correos. Uno subido o escogido no se toca; el que puso la plataforma se rehace si cambió el evento o su página.
   * Si algo falla no detiene la publicación: la tienda lo sigue dibujando sola.
   */
  async asegurarLogotipo(orgId: string): Promise<AjusteLogo | null> {
    if (!this.archivos?.isConfigured()) return null;
    try {
      const org = await this.prisma.organization.findUnique({
        where: { id: orgId },
        select: {
          bannerUrl: true,
          settings: true,
          logoUrl: true,
          tenantTheme: { select: { primaryColor: true, secondaryColor: true, accentColor: true, logoUrl: true } },
        },
      });
      const t = org?.tenantTheme;
      if (!org || !t) return null;
      const actual = t.logoUrl ?? org.logoUrl;
      const ajuste = settingsObject(org.settings).logotipo as AjusteLogo | undefined;
      if (actual && !(ajuste?.auto && ajuste.url === actual)) return null;
      const state = readPageState(org.settings);
      if (!state.published) return null;
      const { papeles, propuesta } = identidadDeTienda({
        facts: await this.facts(orgId),
        page: state.published.page,
        marca: marcaDe(t),
        assets: await this.imagenes(org.bannerUrl ?? null, { ...state, photos: fotosPublicadas(state) }),
      });
      return await this.archivos.guardarLogotipo(orgId, propuesta, papeles, true);
    } catch (e) {
      this.logger.warn(`logotipo de ${orgId}: ${(e as Error).message}`);
      return null;
    }
  }

  /** Imágenes de la ficha con su encuadre y sus tonos. */
  private async imagenes(bannerUrl: string | null, state: StorefrontPageState): Promise<Record<string, string>> {
    return Object.fromEntries(
      await Promise.all(
        Object.entries(pageAssets(bannerUrl, state)).map(async ([k, url]) => [k, conTonos(url, (await this.archivos?.tonos(url)) ?? [])] as const),
      ),
    );
  }

  async state(orgId: string): Promise<{ state: StorefrontPageState; bannerUrl: string | null; name: string }> {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { settings: true, bannerUrl: true, name: true },
    });
    if (!org) throw new NotFoundException('Cliente no encontrado.');
    return { state: readPageState(org.settings), bannerUrl: org.bannerUrl ?? null, name: org.name };
  }

  /**
   * Lee, cambia y guarda la ficha sin pisar el resto de `settings` (marca, dominios,
   * «Sacar de internet»). La lectura y la escritura van en una transacción.
   */
  async update(orgId: string, mutate: (s: StorefrontPageState) => void): Promise<StorefrontPageState> {
    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
      if (!org) throw new NotFoundException('Cliente no encontrado.');
      const state = readPageState(org.settings);
      mutate(state);
      await tx.organization.update({
        where: { id: orgId },
        data: {
          settings: { ...settingsObject(org.settings), storefrontPage: state } as unknown as Prisma.InputJsonValue,
        },
      });
      return state;
    });
  }

  /**
   * Datos reales del evento principal del cliente: el próximo (o en curso) que no
   * esté cancelado; si ya pasaron todos, el más reciente. La IA los recibe como
   * datos y la tienda los pinta; nunca salen de la ficha.
   */
  async facts(orgId: string): Promise<StorefrontEventFacts> {
    return (await this.factsWithMeta(orgId)).facts;
  }

  private async factsWithMeta(orgId: string): Promise<{ facts: StorefrontEventFacts; metadata: unknown }> {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } });
    if (!org) throw new NotFoundException('Cliente no encontrado.');
    const select = {
      title: true,
      slug: true,
      timezone: true,
      ...PRICED_EVENT_SELECT,
      venue: { select: { name: true, city: true, state: true, address: true, latitude: true, longitude: true, website: true } },
      offers: {
        orderBy: { basePrice: 'asc' as const },
        select: { zone: true, name: true, description: true, isAvailable: true, ...PRICED_OFFER_SELECT },
      },
    } satisfies Prisma.EventSelect;
    const now = new Date();
    const upcoming = await this.prisma.event.findFirst({
      where: {
        organizationId: orgId,
        status: { not: 'CANCELLED' },
        OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }],
      },
      orderBy: { startsAt: 'asc' },
      select,
    });
    const event =
      upcoming ??
      (await this.prisma.event.findFirst({
        where: { organizationId: orgId, status: { not: 'CANCELLED' } },
        orderBy: { startsAt: 'desc' },
        select,
      }));
    const v = event?.venue;
    const mapsQuery =
      v && (v.latitude != null && v.longitude != null ? `${v.latitude},${v.longitude}` : [v.name, v.address, v.city].filter(Boolean).join(', '));
    const facts: StorefrontEventFacts = {
      orgName: org.name,
      eventName: event?.title ?? org.name,
      eventSlug: event?.slug ?? null,
      startsAt: event?.startsAt.toISOString() ?? null,
      endsAt: event?.endsAt?.toISOString() ?? null,
      timezone: event?.timezone ?? 'America/Mexico_City',
      showtimes: showtimesOf(event?.metadata),
      venue: v
        ? {
            name: v.name,
            city: v.city,
            state: v.state,
            address: v.address,
            // El link de Maps que dio el cliente manda; si no hay, se busca por nombre y dirección.
            mapsUrl:
              v.website && /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.app\.goo\.gl|maps\.google\.)/.test(v.website)
                ? v.website
                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery || v.name)}`,
          }
        : null,
      offers: (event?.offers ?? []).map((o) => ({
        zone: o.zone,
        name: o.name,
        price: unitPrice(event!, o, { now }).unit,
        description: o.description ?? null,
        available: o.isAvailable,
      })),
    };
    return { facts, metadata: event?.metadata ?? null };
  }

  /** ¿Hay otro evento distinto (no otra fecha del mismo) que el público ya puede ver? */
  private async hasOtherEvents(orgId: string, title: string): Promise<boolean> {
    const now = new Date();
    const other = await this.prisma.event.findFirst({
      where: {
        organizationId: orgId,
        status: { in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] },
        NOT: { title: { equals: title, mode: 'insensitive' } },
        AND: [
          { OR: [{ announceAt: null }, { announceAt: { lte: now } }] },
          { OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }] },
        ],
      },
      select: { id: true },
    });
    return Boolean(other);
  }

  /** Lo que la tienda necesita para dibujar la página de `slug` (público, sin datos privados). */
  async publicPage(slugRaw: string | undefined, previewRaw?: string): Promise<PublicStorefrontPage> {
    const slug = slugRaw?.trim().toLowerCase();
    if (!slug || !SLUG.test(slug)) throw new NotFoundException('Evento no encontrado');
    const select = {
      id: true,
      name: true,
      bannerUrl: true,
      settings: true,
      tenantTheme: {
        select: { primaryColor: true, secondaryColor: true, accentColor: true, logoUrl: true, wordmark: true },
      },
    } satisfies Prisma.OrganizationSelect;
    const byTheme = await this.prisma.tenantTheme.findFirst({
      where: { subdomain: slug },
      select: { organization: { select } },
    });
    const org = byTheme?.organization ?? (await this.prisma.organization.findUnique({ where: { slug }, select }));
    if (!org) throw new NotFoundException('Evento no encontrado');

    const state = readPageState(org.settings);
    const preview = Boolean(previewRaw && state.draft && sameToken(previewRaw, state.previewToken));
    const version = preview ? state.draft : state.published;
    const t = org.tenantTheme;
    const { facts, metadata } = await this.factsWithMeta(org.id);
    return {
      // Limpia al servir: la tienda y las apps reciben lo mismo, también con fichas guardadas antes del 24-12-2026.
      page: version?.page ? limpiarFicha(version.page) : null,
      preview,
      facts,
      severalEvents: await this.hasOtherEvents(org.id, facts.eventName),
      tracking: publicSaleSettings(metadata).tracking,
      brand: {
        name: org.name,
        wordmark: t?.wordmark ?? null,
        logoUrl: t?.logoUrl ?? null,
        logotipo: recetaVigente(org.settings, t?.logoUrl ?? null),
        ...marcaDe(t),
      },
      assets: await this.imagenes(org.bannerUrl ?? null, preview ? state : { ...state, photos: fotosPublicadas(state) }),
    };
  }
}

const marcaDe = (t: { primaryColor: string | null; secondaryColor: string | null; accentColor: string | null } | null | undefined) => ({
  primary: t?.primaryColor ?? '#1f2a5c',
  secondary: t?.secondaryColor ?? '#1f2a5c',
  accent: t?.accentColor ?? null,
});

/** Horas de cada función (HH:MM, hora de México) guardadas en metadata.showtimes. */
function showtimesOf(metadata: unknown): string[] {
  const list = (metadata as { showtimes?: unknown } | null)?.showtimes;
  return Array.isArray(list) ? list.filter((s): s is string => typeof s === 'string' && /^\d{2}:\d{2}$/.test(s)) : [];
}
