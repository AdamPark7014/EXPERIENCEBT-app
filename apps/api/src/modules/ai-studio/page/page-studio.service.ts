import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  limpiarEncuadre,
  STOREFRONT_INFO_JSON_SCHEMA,
  STOREFRONT_PAGE_JSON_SCHEMA,
  datosQueFaltan,
  eventDays,
  fitChars,
  leerEncuadre,
  llenaPortada,
  validateStorefrontPage,
  type PageIssue,
  type StorefrontEventFacts,
  type StorefrontPage,
} from '@boletera/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantAssetsService } from '../../tenant/tenant-assets.service';
import {
  PAGE_HISTORY_MAX,
  PAGE_PHOTOS_MAX,
  StorefrontPageService,
  congelarPublicadas,
  pageAssets,
  reubicarFotos,
  type PagePhoto,
  type PageUsageSummary,
  type PageVersion,
  type StorefrontPageState,
} from '../../tenant/storefront-page.service';
import { safeFetchText } from '../brand/safe-fetch';
import { LlmClientService, LlmIncompleteError, usageCostUsd, type LlmUsage } from '../llm/llm-client.service';
import { PAGE_SYSTEM_PROMPT, RESEARCH_SYSTEM_PROMPT } from './page-prompt';
import { planShows, saveShows } from '../../../common/show-plan';
import { leerArte, medirArte } from './arte';
import { EXTRACT_SCHEMA, EXTRACT_SYSTEM_PROMPT, parseMapsLink, planEventDraft, type ExtractedEvent, type MapsInfo } from './event-draft';

export type GeneratePageInput = { instructions?: string; links?: string[]; research?: boolean };

/** Texto legible de una página (sin scripts, estilos ni menús), recortado para no gastar tokens. */
export function readableText(html: string, maxChars = 9000): string {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const desc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ?? '';
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|section|article|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 2);
  // Quita renglones repetidos (menús y pies que se repiten).
  const seen = new Set<string>();
  const lines = body.filter((l) => (seen.has(l) ? false : (seen.add(l), true)));
  return [title.trim(), desc.trim(), ...lines].filter(Boolean).join('\n').slice(0, maxChars);
}

function sumUsage(list: LlmUsage[]): PageUsageSummary {
  const sum = (k: keyof Omit<LlmUsage, 'model'>) => list.reduce((n, u) => n + u[k], 0);
  return {
    inputTokens: sum('inputTokens'),
    outputTokens: sum('outputTokens'),
    cacheReadTokens: sum('cacheReadTokens'),
    cacheWriteTokens: sum('cacheWriteTokens'),
    webSearches: sum('webSearches'),
    usd: usageCostUsd(list),
  };
}

/** Datos del evento en una línea por dato: menos tokens que el JSON y la IA los lee igual. */
export function factsBrief(f: StorefrontEventFacts): string {
  const days = eventDays(f.startsAt, f.endsAt);
  const offers = f.offers.filter((o) => o.available);
  return [
    `Evento: ${f.eventName} (cliente: ${f.orgName})`,
    days.length ? `Días: ${days[0]} a ${days[days.length - 1]} (${days.length} días)` : 'Días: aún sin fecha en la base',
    f.showtimes && f.showtimes.length > 1
      ? `Funciones: ${f.showtimes.join(', ')} (${f.showtimes.length} funciones el mismo día)`
      : f.showtimes?.length
        ? `Hora: ${f.showtimes[0]}`
        : '',
    f.venue ? `Sede: ${f.venue.name}, ${f.venue.address}, ${f.venue.city}, ${f.venue.state}` : 'Sede: aún sin sede en la base',
    offers.length
      ? `Boletos a la venta (los pinta la tienda con su precio): ${offers.map((o) => `${o.name}${o.description ? ` — ${o.description}` : ''}`).join('; ')}`
      : 'Boletos: aún sin inventario',
  ].join('\n');
}

/** Imágenes con su tamaño, para que la IA no ponga de portada una que saldría borrosa o con la cara gigante. */
export function imagesBrief(assets: Record<string, string>): string {
  return (
    Object.entries(assets)
      .map(([k, url]) => {
        const e = leerEncuadre(url);
        const datos = [e.ancho && e.alto ? `${e.ancho}×${e.alto}` : '', e.conocido ? e.tipo : '', llenaPortada(e) ? '' : 'no llena la portada'].filter(Boolean);
        return datos.length ? `${k} (${datos.join(', ')})` : k;
      })
      .join('; ') || 'ninguna'
  );
}

/**
 * Estudio de páginas de venta con IA.
 *
 * Cómo se cuida el gasto sin bajar la calidad:
 * 1. Un solo llamado de diseño con Opus 5.5 (esfuerzo alto) y salida con esquema: no hay
 *    reintentos por JSON roto.
 * 2. El system prompt (reglas del capataz y catálogo) es idéntico siempre y va en caché de
 *    1 h: corregir y editar lo leen al 10 %.
 * 3. Los links del cliente los lee el servidor y se mandan como texto limpio (≈2 mil tokens
 *    por link) en vez de búsquedas web; la búsqueda web es opcional y con tope.
 * 4. Lo mecánico (largos, emojis, conteos de tarjetas, ids, contraste, precios y fechas) lo
 *    arregla el validador en código, gratis. Solo lo que pide criterio vuelve a la IA, una
 *    vez y con esfuerzo bajo.
 * 5. No hay revisión con capturas: el diseño vive en las secciones de la tienda, que se
 *    auditan una vez con el capataz; la ficha solo trae contenido dentro de los límites.
 * 6. Editar manda la ficha actual (≈2–3 mil tokens) y la instrucción, sin volver a investigar.
 */
@Injectable()
export class PageStudioService {
  private readonly logger = new Logger(PageStudioService.name);
  private readonly running = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmClientService,
    private readonly pages: StorefrontPageService,
    private readonly assets: TenantAssetsService,
  ) {}

  async get(orgId: string) {
    const { state, bannerUrl } = await this.pages.state(orgId);
    return this.view(orgId, state, bannerUrl);
  }

  private async view(orgId: string, state: StorefrontPageState, bannerUrl: string | null) {
    const facts = await this.pages.facts(orgId);
    return {
      ai: this.llm.status(),
      previewToken: state.previewToken,
      photos: state.photos,
      assets: pageAssets(bannerUrl, state),
      cover: bannerUrl,
      arte: state.arte,
      draft: state.draft,
      published: state.published,
      history: state.history.map(({ page: _page, ...rest }) => rest),
      job: state.job,
      input: state.input,
      facts,
    };
  }

  /** Arranca la generación y regresa de inmediato; el panel consulta `get` hasta que termina. */
  async startGenerate(orgId: string, input: GeneratePageInput, userId: string | null) {
    const links = (input.links ?? [])
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 3);
    const clean = { instructions: (input.instructions ?? '').trim().slice(0, 2000), links, research: input.research === true };
    await this.begin(orgId, 'generate', (s) => {
      s.input = clean;
    });
    void this.run(orgId, 'generate', () => this.generate(orgId, clean, userId));
    return this.get(orgId);
  }

  async startEdit(orgId: string, instruction: string, userId: string | null) {
    const text = instruction.trim().slice(0, 1000);
    if (!text) throw new BadRequestException('Escribe qué quieres cambiar.');
    const { state } = await this.pages.state(orgId);
    if (!state.draft) throw new BadRequestException('Primero genera la página.');
    await this.begin(orgId, 'edit');
    void this.run(orgId, 'edit', () => this.edit(orgId, text, userId));
    return this.get(orgId);
  }

  async publish(orgId: string, userId: string | null) {
    const { bannerUrl } = await this.pages.state(orgId);
    const state = await this.pages.update(orgId, (s) => {
      if (!s.draft) throw new BadRequestException('No hay borrador que publicar.');
      s.published = { ...s.draft, publishedAt: new Date().toISOString(), by: userId ?? s.draft.by, photos: [...s.photos] };
    });
    await this.pages.asegurarLogotipo(orgId);
    return this.view(orgId, state, bannerUrl);
  }

  async unpublish(orgId: string) {
    const { bannerUrl } = await this.pages.state(orgId);
    const state = await this.pages.update(orgId, (s) => {
      s.published = null;
    });
    return this.view(orgId, state, bannerUrl);
  }

  /** Regresa el borrador a una versión anterior (no gasta IA). */
  async restore(orgId: string, versionId: string, userId: string | null) {
    const { bannerUrl } = await this.pages.state(orgId);
    const state = await this.pages.update(orgId, (s) => {
      const viva = s.published?.id === versionId ? s.published : null;
      const found = s.history.find((v) => v.id === versionId) ?? viva;
      if (!found) throw new NotFoundException('Esa versión ya no existe.');
      const { photos: conFotos, ...version } = found as PageVersion & { photos?: PagePhoto[] };
      pushDraft(s, {
        ...version,
        page: conFotos ? reubicarFotos(version.page, conFotos, s.photos) : version.page,
        id: newId(),
        createdAt: new Date().toISOString(),
        by: userId,
        kind: 'restore',
        note: `Regresó a la versión del ${found.createdAt.slice(0, 16).replace('T', ' ')}`,
        usage: null,
      });
    });
    return this.view(orgId, state, bannerUrl);
  }

  async addPhoto(orgId: string, dataUrl: string) {
    const { state } = await this.pages.state(orgId);
    if (state.photos.length >= PAGE_PHOTOS_MAX) {
      throw new BadRequestException(`Máximo ${PAGE_PHOTOS_MAX} fotos por página.`);
    }
    const saved = await this.assets.save(orgId, 'photo', dataUrl);
    await this.pages.update(orgId, (s) => {
      congelarPublicadas(s);
      if (!s.photos.some((p) => p.url === saved.url)) s.photos.push({ url: saved.url, addedAt: new Date().toISOString() });
    });
    // Si la IA no contesta, la foto queda subida igual y el panel deja reintentar la lectura.
    await this.leerArteDe(orgId, saved.url).catch((e: Error) => this.logger.warn(`Arte ${orgId}: ${e.message}`));
    return this.get(orgId);
  }

  /** Lee las imágenes que falten (portada y fotos), una sola vez cada una. */
  async leerArteFaltante(orgId: string) {
    const { state, bannerUrl } = await this.pages.state(orgId);
    const urls = [...new Set([bannerUrl, ...state.photos.map((p) => p.url)])].filter((u): u is string => !!u && !state.arte[u]);
    let error: Error | null = null;
    // En serie: cada lectura guarda la ficha y dos a la vez se pisarían.
    for (const url of urls) await this.leerArteDe(orgId, url).catch((e: Error) => void (error = e));
    if (error && urls.length === 1) throw error;
    return this.get(orgId);
  }

  private async leerArteDe(orgId: string, url: string) {
    const { state } = await this.pages.state(orgId);
    if (state.arte[url]) return;
    const bytes = await this.bytesDe(orgId, url);
    const leido = await leerArte(this.llm, bytes);
    this.logger.log(`Arte ${orgId}: ${leido.tipo}, ${leido.caras.length} caras, US$${leido.usd}`);
    await this.pages.update(orgId, (s) => {
      // Alguien pudo mover el punto mientras la IA leía: gana la persona.
      if (s.arte[url]?.por !== 'persona') s.arte[url] = leido;
    });
  }

  private async bytesDe(orgId: string, url: string): Promise<Buffer> {
    const m = /^\/api\/v1\/tenant\/assets\/([^/]+)\/([^/?#]+)$/.exec(url);
    if (!m || m[1] !== orgId) throw new BadRequestException('Esa imagen no está guardada en el servidor: súbela de nuevo.');
    return (await this.assets.read(orgId, m[2])).bytes;
  }

  /** Mueve el punto que nunca se corta o cambia foto/cartel. Funciona sin IA. */
  async ajustarArte(orgId: string, input: { url: string; x: number; y: number; tipo: 'foto' | 'cartel' }) {
    const { state, bannerUrl } = await this.pages.state(orgId);
    const { url } = input;
    if (url !== bannerUrl && !state.photos.some((p) => p.url === url)) throw new NotFoundException('Esa imagen no existe.');
    const e = limpiarEncuadre(input);
    if (!e) throw new BadRequestException('Punto inválido.');
    let previo = state.arte[url];
    if (!previo) {
      const m = await medirArte(await this.bytesDe(orgId, url));
      previo = { ...e, color: m.color, caras: [], ancho: m.ancho, alto: m.alto, usd: 0, por: 'persona' };
    }
    const base = previo;
    await this.pages.update(orgId, (s) => {
      s.arte[url] = { ...(s.arte[url] ?? base), x: e.x, y: e.y, tipo: e.tipo, por: 'persona' };
    });
    return this.get(orgId);
  }

  async removePhoto(orgId: string, index: number) {
    await this.pages.update(orgId, (s) => {
      if (index < 0 || index >= s.photos.length) throw new NotFoundException('Esa foto no existe.');
      congelarPublicadas(s);
      const antes = [...s.photos];
      s.photos.splice(index, 1);
      for (const v of [s.draft, ...s.history]) if (v) v.page = reubicarFotos(v.page, antes, s.photos);
    });
    return this.get(orgId);
  }

  // ---------------------------------------------------------------- trabajo en segundo plano

  private async begin(orgId: string, kind: 'generate' | 'edit', mutate?: (s: StorefrontPageState) => void) {
    if (!this.llm.isConfigured()) {
      throw new BadRequestException('La IA del servidor no está configurada (ANTHROPIC_API_KEY de la Puerta IA).');
    }
    if (this.running.has(orgId)) throw new ConflictException('Ya se está armando la página de este cliente.');
    this.running.add(orgId);
    try {
      await this.pages.update(orgId, (s) => {
        s.job = { status: 'running', kind, startedAt: new Date().toISOString(), finishedAt: null, error: null };
        mutate?.(s);
      });
    } catch (error) {
      this.running.delete(orgId);
      throw error;
    }
  }

  private async run(orgId: string, kind: 'generate' | 'edit', work: () => Promise<PageVersion>) {
    try {
      const version = await work();
      await this.pages.update(orgId, (s) => {
        pushDraft(s, version);
        s.job = {
          status: 'done',
          kind,
          startedAt: s.job?.startedAt ?? version.createdAt,
          finishedAt: new Date().toISOString(),
          error: null,
        };
      });
      this.logger.log(
        `Página ${kind} ${orgId}: ${version.usage?.inputTokens ?? 0} in / ${version.usage?.outputTokens ?? 0} out, US$${version.usage?.usd ?? 0}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error desconocido';
      this.logger.warn(`Página ${kind} ${orgId} falló: ${message}`);
      await this.pages
        .update(orgId, (s) => {
          s.job = {
            status: 'error',
            kind,
            startedAt: s.job?.startedAt ?? new Date().toISOString(),
            finishedAt: new Date().toISOString(),
            error: message,
          };
        })
        .catch(() => undefined);
    } finally {
      this.running.delete(orgId);
    }
  }

  // ---------------------------------------------------------------- IA

  private async generate(
    orgId: string,
    input: { instructions: string; links: string[]; research: boolean },
    userId: string | null,
  ): Promise<PageVersion> {
    // Imágenes de antes sin encuadre (o portada recién puesta): se leen de paso. Si falla, la página sigue.
    await this.leerArteFaltante(orgId).catch(() => undefined);
    const { state, bannerUrl } = await this.pages.state(orgId);
    const assets = pageAssets(bannerUrl, state);
    const usage: LlmUsage[] = [];
    const pending: string[] = [];

    // 0) Links de Google Maps: son la sede, no una página que leer. Los cortos (maps.app.goo.gl) se resuelven.
    const mapsLinks: MapsInfo[] = [];
    const pageLinks: string[] = [];
    for (const link of input.links) {
      let maps = parseMapsLink(link);
      if (maps && !maps.query && maps.lat == null) {
        try {
          maps = parseMapsLink((await safeFetchText(link, { maxBytes: 200_000 })).url) ?? maps;
        } catch {
          // Si no abre, se queda el link tal cual para el botón del mapa.
        }
      }
      if (maps) mapsLinks.push(maps);
      else if (link) pageLinks.push(link);
    }

    // 0b) Cliente sin evento: lo deja en borrador con lo que dice el pedido (fecha, funciones, sede, precios).
    pending.push(...(await this.ensureEventDraft(orgId, input.instructions, mapsLinks[0] ?? null, usage)));
    const facts = await this.pages.facts(orgId);

    // 1) Links del cliente, leídos por el servidor (anti-SSRF) y limpios.
    const excerpts: string[] = [];
    for (const link of pageLinks) {
      try {
        const { url, text } = await safeFetchText(link, { maxBytes: 1_500_000 });
        excerpts.push(`<pagina url="${url}">\n${readableText(text)}\n</pagina>`);
      } catch (error) {
        pending.push(`No se pudo leer ${link}: ${(error as Error).message}`);
      }
    }

    // 2) Investigación web opcional, con tope (≤ 4 búsquedas, ≤ 2 lecturas).
    let notes = '';
    if (input.research) {
      try {
        const r = await this.llm.researchText({
          proceso: 'ebt-pagina-investiga',
          system: RESEARCH_SYSTEM_PROMPT,
          user: `${factsBrief(facts)}\n${input.instructions ? `Indicaciones del cliente: ${input.instructions}` : ''}`,
          maxSearches: 4,
          maxFetches: 2,
        });
        notes = r.text;
        usage.push(r.usage);
      } catch (error) {
        pending.push(`Búsqueda en internet no disponible: ${(error as Error).message}`);
      }
    }

    // 3) Imágenes: el cartel, el logo (solo para leer la marca) y las fotos, con nombre.
    const images = await this.loadImages(orgId, bannerUrl, state);

    const user = [
      '<datos_de_la_base>',
      factsBrief(facts),
      '</datos_de_la_base>',
      `<imagenes_disponibles>${imagesBrief(assets)}</imagenes_disponibles>`,
      input.instructions ? `<indicaciones_del_cliente>\n${input.instructions}\n</indicaciones_del_cliente>` : '',
      excerpts.length ? `<paginas_del_cliente>\n${excerpts.join('\n')}\n</paginas_del_cliente>` : '',
      notes ? `<notas_de_investigacion>\n${notes}\n</notas_de_investigacion>` : '',
      'Arma la ficha de la página de venta.',
    ]
      .filter(Boolean)
      .join('\n');

    const arma = (labeledImages: typeof images, effort: 'high' | 'medium' = 'high') =>
      this.llm.jsonWithUsage<unknown>({
        proceso: 'ebt-pagina-arma',
        system: PAGE_SYSTEM_PROMPT,
        cacheSystem: true,
        model: pageModel(),
        effort,
        user,
        labeledImages,
        schema: STOREFRONT_PAGE_JSON_SCHEMA,
        maxTokens: 32000,
      });
    let first: Awaited<ReturnType<typeof arma>>;
    try {
      first = await arma(images);
    } catch (error) {
      // Se quedó sin espacio (la Puerta IA corta en 16 mil tokens y pensar mucho se los come): otra vez, pensando menos.
      if (error instanceof LlmIncompleteError) {
        usage.push(error.usage);
        first = await arma(images, 'medium');
      }
      // Si la IA no pudo descargar las fotos por URL, se reintenta una vez con las que quepan en el cuerpo.
      else if (images.some((i) => i.url)) first = await arma(await this.loadImages(orgId, bannerUrl, state, true));
      else throw error;
    }
    usage.push(first.usage);

    const repaired = await this.validateAndRepair(first.data, Object.keys(assets), facts, usage, user);
    // 4) Rutas interiores en una llamada aparte (esquema chico): con la ficha la gramática no cabe.
    const { page, warnings } = await this.writeRoutes(repaired, user, null, Object.keys(assets), facts, usage, user);
    page.pending = [...new Set([...page.pending, ...pending, ...datosQueFaltan(page, facts, input.instructions ?? '')])];
    return {
      id: newId(),
      page,
      createdAt: new Date().toISOString(),
      by: userId,
      kind: 'generate',
      note: input.instructions ? fitChars(input.instructions, 140) : 'Primera versión',
      usage: sumUsage(usage),
      warnings,
    };
  }

  private async edit(orgId: string, instruction: string, userId: string | null): Promise<PageVersion> {
    const { state, bannerUrl } = await this.pages.state(orgId);
    if (!state.draft) throw new BadRequestException('Primero genera la página.');
    const facts = await this.pages.facts(orgId);
    const assets = pageAssets(bannerUrl, state);
    const usage: LlmUsage[] = [];
    const { version: _v, ...current } = state.draft.page;
    const res = await this.llm.jsonWithUsage<unknown>({
      proceso: 'ebt-pagina-edita',
      system: PAGE_SYSTEM_PROMPT,
      cacheSystem: true,
      model: pageModel(),
      effort: 'medium',
      user: [
        '<datos_de_la_base>',
        factsBrief(facts),
        '</datos_de_la_base>',
        `<imagenes_disponibles>${imagesBrief(assets)}</imagenes_disponibles>`,
        `<ficha_actual>${JSON.stringify(withoutInfo(current))}</ficha_actual>`,
        `<cambio_pedido>${instruction}</cambio_pedido>`,
        'Aplica solo el cambio pedido y devuelve la ficha completa. Lo que no se pidió se queda igual, palabra por palabra.',
      ].join('\n'),
      schema: STOREFRONT_PAGE_JSON_SCHEMA,
      maxTokens: 16000,
    });
    usage.push(res.usage);
    // Lo que el cliente ya había dicho, lo que pide ahora y lo que la página ya decía.
    const fuente = [factsBrief(facts), state.input?.instructions ?? '', instruction, JSON.stringify(current)].join('\n');
    const repaired = await this.validateAndRepair(withoutInfo(res.data), Object.keys(assets), facts, usage, fuente);
    const { page, warnings } = await this.writeRoutes(
      repaired,
      `<datos_de_la_base>\n${factsBrief(facts)}\n</datos_de_la_base>`,
      { current: current.info ?? null, instruction },
      Object.keys(assets),
      facts,
      usage,
      fuente,
    );
    return {
      id: newId(),
      page,
      createdAt: new Date().toISOString(),
      by: userId,
      kind: 'edit',
      note: fitChars(instruction, 140),
      usage: sumUsage(usage),
      warnings,
    };
  }

  /**
   * Escribe (o edita) `info`, el contenido de «El evento», «Cómo llegar» y «Preguntas», con su propio esquema
   * chico. Si falla, la ficha se queda sin `info` y cada ruta sale con lo que sabe la base (nunca vacía).
   * Una segunda vuelta solo si el validador encuentra algo en las rutas (una corta, un texto que no cabe).
   */
  private async writeRoutes(
    base: { page: StorefrontPage; warnings: PageIssue[] },
    context: string,
    edit: { current: StorefrontPage['info'] | null; instruction: string } | null,
    assets: string[],
    facts: StorefrontEventFacts,
    usage: LlmUsage[],
    fuente: string,
  ): Promise<{ page: StorefrontPage; warnings: PageIssue[] }> {
    const ctx = { assets, facts: { startsAt: facts.startsAt, endsAt: facts.endsAt, offers: facts.offers }, fuente };
    const { version: _v, info: _i, ...page } = base.page;
    const ask = async (problems: string, previa?: StorefrontPage['info']) => {
      const res = await this.llm.jsonWithUsage<{ info?: unknown }>({
        proceso: edit ? 'ebt-pagina-rutas-edita' : 'ebt-pagina-rutas',
        system: PAGE_SYSTEM_PROMPT,
        cacheSystem: true,
        model: pageModel(),
        effort: edit ? 'low' : 'medium',
        user: [
          context,
          `<ficha_de_la_portada>${JSON.stringify(page)}</ficha_de_la_portada>`,
          edit?.current ? `<info_actual>${JSON.stringify(edit.current)}</info_actual>` : '',
          edit ? `<cambio_pedido>${edit.instruction}</cambio_pedido>` : '',
          previa ? `<info_anterior>${JSON.stringify(previa)}</info_anterior>` : '',
          problems ? `<problemas_del_capataz>\n${problems}\n</problemas_del_capataz>` : '',
          edit
            ? 'Devuelve solo "info". Si el cambio pedido toca estas rutas, aplícalo; lo demás se queda igual, palabra por palabra.'
            : 'La portada ya está hecha. Escribe solo "info": el contenido de las rutas «El evento», «Cómo llegar» y «Preguntas», con más información que la portada y sin repetir sus frases, y en "story" lo que la portada cuenta en «De qué se trata».',
        ]
          .filter(Boolean)
          .join('\n'),
        schema: STOREFRONT_INFO_JSON_SCHEMA,
        maxTokens: 8000,
      });
      usage.push(res.usage);
      return validateStorefrontPage({ ...page, info: res.data?.info ?? {} }, ctx);
    };
    try {
      let result = await ask('');
      const propios = result.issues.filter((i) => i.path.startsWith('info'));
      if (propios.length) {
        const second = await ask(
          [...propios.map((i) => `- ${i.path}: ${i.message}`), 'Corrige solo eso; lo demás de <info_anterior> se queda igual.'].join('\n'),
          result.page.info,
        );
        if (second.issues.length <= result.issues.length) result = second;
      }
      return { page: result.page, warnings: [...base.warnings, ...result.issues.filter((i) => i.path.startsWith('info'))] };
    } catch (error) {
      this.logger.warn(`Rutas de la página: ${(error as Error).message}`);
      // En una edición que falla, se conserva el contenido que ya tenía.
      if (edit?.current) return { page: { ...base.page, info: edit.current }, warnings: base.warnings };
      return base;
    }
  }

  /** Valida en código; si queda algo que pide criterio, una sola corrección con esfuerzo bajo. */
  private async validateAndRepair(
    raw: unknown,
    assets: string[],
    facts: StorefrontEventFacts,
    usage: LlmUsage[],
    fuente: string,
  ): Promise<{ page: StorefrontPage; warnings: PageIssue[] }> {
    const ctx = { assets, facts: { startsAt: facts.startsAt, endsAt: facts.endsAt, offers: facts.offers }, fuente };
    let result = validateStorefrontPage(raw, ctx);
    if (result.issues.length) {
      const { version: _v, info: _info, ...current } = result.page;
      try {
        const fix = await this.llm.jsonWithUsage<unknown>({
          proceso: 'ebt-pagina-corrige',
          system: PAGE_SYSTEM_PROMPT,
          cacheSystem: true,
          model: pageModel(),
          effort: 'low',
          user: [
            `<ficha>${JSON.stringify(current)}</ficha>`,
            `<problemas_del_capataz>\n${result.issues.map((i) => `- ${i.path}: ${i.message} (${i.rule})`).join('\n')}\n</problemas_del_capataz>`,
            'Corrige solo esos problemas y devuelve la ficha completa; lo demás se queda igual.',
          ].join('\n'),
          schema: STOREFRONT_PAGE_JSON_SCHEMA,
          maxTokens: 16000,
        });
        usage.push(fix.usage);
        const second = validateStorefrontPage(fix.data, ctx);
        if (second.issues.length <= result.issues.length) result = second;
      } catch (error) {
        this.logger.warn(`Corrección de la página falló: ${(error as Error).message}`);
      }
    }
    return { page: result.page, warnings: result.issues };
  }

  /**
   * Si el cliente aún no tiene evento, saca del pedido lo que viene escrito y lo deja en BORRADOR con su sede.
   * Una llamada corta con Haiku (≈ US$0.001). Regresa lo que falta para «Revisar antes de publicar».
   */
  private async ensureEventDraft(orgId: string, instructions: string, maps: MapsInfo | null, usage: LlmUsage[]): Promise<string[]> {
    const existing = await this.prisma.event.count({ where: { organizationId: orgId, status: { not: 'CANCELLED' } } });
    if (existing > 0 || (!instructions.trim() && !maps)) return [];
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { name: true, slug: true } });
    if (!org) return [];
    let extracted: ExtractedEvent;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await this.llm.jsonWithUsage<ExtractedEvent>({
        proceso: 'ebt-pagina-evento',
        system: EXTRACT_SYSTEM_PROMPT,
        cacheSystem: false,
        model: pageModel(),
        effort: 'low',
        user: [
          `Hoy es ${today}.`,
          `Cliente: ${org.name}`,
          `<pedido>\n${instructions}\n</pedido>`,
          maps ? `<link_del_mapa>${maps.query || maps.url}</link_del_mapa>` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        schema: EXTRACT_SCHEMA,
        maxTokens: 1200,
      });
      usage.push(res.usage);
      extracted = res.data;
    } catch (error) {
      this.logger.warn(`No se pudo leer el evento del pedido de ${orgId}: ${(error as Error).message}`);
      return ['Dar de alta la fecha y la sede del evento (la IA no pudo leerlas del pedido)'];
    }
    const draft = planEventDraft({ orgName: org.name, extracted, maps });
    if (!draft) return ['Dar de alta la fecha del evento: el pedido no trae una fecha futura'];
    let saved: Awaited<ReturnType<typeof saveShows>>;
    try {
      const plan = planShows(draft.show, { orgSlug: org.slug });
      saved = await this.prisma.$transaction((tx) => saveShows(tx, orgId, org.slug, plan));
    } catch (error) {
      this.logger.warn(`No se pudo dejar el evento en borrador para ${orgId}: ${(error as Error).message}`);
      return ['Dar de alta el evento desde «Nuevo evento» en la ficha del cliente'];
    }
    this.logger.log(`Evento en borrador desde el pedido para ${orgId}: ${saved.events.length} función(es)`);
    return ['Confirmar fecha, funciones y recinto del evento que la IA dejó en borrador', ...draft.pending];
  }

  private async loadImages(orgId: string, bannerUrl: string | null, state: StorefrontPageState, inlineOnly = false) {
    const out: Array<{ label: string; dataUrl?: string; url?: string }> = [];
    // La Puerta IA corta los cuerpos de más de 2 MB (413): con 6 fotos de 1920 px ya no caben en base64.
    // Si hay origen público, las fotos van por URL (la API de Anthropic las descarga; el cuerpo queda chico; el robots.txt de la tienda deja leer /api/v1/tenant/assets/);
    // si no, en base64 hasta ~1.4 MB y las que no quepan se quedan fuera.
    const origin = (process.env.ASSETS_PUBLIC_ORIGIN ?? 'https://feriapuebla.experiencebt.com.mx').trim().replace(/\/+$/, '');
    let inlineBytes = 0;
    const add = async (label: string, url: string | null) => {
      const file = url?.match(/\/tenant\/assets\/[^/]+\/([^/?#]+)$/)?.[1];
      if (!file || !url) return;
      if (!inlineOnly && /^https:\/\//.test(origin) && url.startsWith('/')) {
        out.push({ label, url: `${origin}${url}` });
        return;
      }
      try {
        const { bytes, type } = await this.assets.read(orgId, file);
        if (inlineBytes + bytes.length * 1.37 > 1_400_000) return;
        inlineBytes += bytes.length * 1.37;
        out.push({ label, dataUrl: `data:${type};base64,${bytes.toString('base64')}` });
      } catch {
        // Imagen que ya no está en disco: se sigue sin ella.
      }
    };
    await add('cover', bannerUrl);
    const theme = await this.prisma.tenantTheme.findFirst({ where: { organizationId: orgId }, select: { logoUrl: true } });
    await add('logo (solo para leer la marca; la tienda lo pone en el menú)', theme?.logoUrl ?? null);
    for (const [i, p] of state.photos.entries()) await add(`photo:${i}`, p.url);
    return out;
  }
}

/**
 * Modelo del estudio de páginas: el más barato que pasa el eval (regla de Adam, IA-CLAUDE.md). La ficha es
 * corta y el diseño lo pone la plantilla, así que basta Haiku; `PAGE_AI_MODEL` lo sube si el eval falla.
 */
export function pageModel(): string {
  return (process.env.PAGE_AI_MODEL ?? '').trim() || 'claude-haiku-5-5';
}

function newId(): string {
  return `v_${Date.now().toString(36)}${randomBytes(3).toString('hex')}`;
}

/** El borrador anterior pasa al historial (máximo 10, el más nuevo primero). */
function pushDraft(s: StorefrontPageState, version: PageVersion) {
  if (s.draft) s.history = [s.draft, ...s.history.filter((v) => v.id !== s.draft!.id)].slice(0, PAGE_HISTORY_MAX);
  s.draft = version;
}

/** La ficha de la portada va sin `info` (esa parte la escribe `writeRoutes` con su propio esquema). */
function withoutInfo(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const { info: _info, ...rest } = raw as Record<string, unknown>;
  return rest;
}
