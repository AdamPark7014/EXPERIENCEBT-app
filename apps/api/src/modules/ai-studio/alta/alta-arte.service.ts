import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { conEncuadre, sanearReceta, type RecetaLogo } from '@boletera/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { decodeImageDataUrl, TenantAssetsService } from '../../tenant/tenant-assets.service';
import { TenantScopeService } from '../../tenant/tenant-scope.service';
import type { BrandSuggestion } from '../brand/brand-extract';
import { BrandStudioService } from '../brand/brand-studio.service';
import { LlmClientService, usageCostUsd } from '../llm/llm-client.service';
import { leerArte, medirArte } from '../page/arte';
import { LECTURA_SCHEMA, LECTURA_SYSTEM, limpiarLectura, type Lectura, type LecturaCruda } from './lectura-arte';

export type InterpretarInput = { images: string[]; palette?: string[]; nameHint?: string; marca?: boolean };

export type Interpretacion = {
  mode: 'ai' | 'heuristic';
  /** Colores, textos y logotipo propuestos. `null` si no se pidió la marca. */
  marca: { suggestion: BrandSuggestion; logotipo: RecetaLogo | null } | null;
  /** Datos escritos en el arte. `null` si la IA no está encendida o no pudo leerlo. */
  lectura: Lectura | null;
  /** Qué parte no salió, en una frase para la pantalla. */
  aviso: string | null;
};

/** Arte adjunto en las altas de cliente y de evento: se interpreta sin guardar nada y se guarda al crear. */
@Injectable()
export class AltaArteService {
  private readonly logger = new Logger(AltaArteService.name);

  constructor(
    private readonly llm: LlmClientService,
    private readonly brand: BrandStudioService,
    private readonly prisma: PrismaService,
    private readonly assets: TenantAssetsService,
    private readonly scope: TenantScopeService,
  ) {}

  async interpretar(input: InterpretarInput): Promise<Interpretacion> {
    const conIa = this.llm.isConfigured();
    // Dos llamadas cortas a la vez: un solo esquema con marca y evento rebasa la gramática que acepta la Puerta IA.
    const [marca, lectura] = await Promise.all([
      input.marca === false
        ? null
        : this.brand.analyze({ imageDataUrls: input.images, imagePalette: input.palette, nameHint: input.nameHint }),
      conIa ? this.leer(input).catch((e: Error) => void this.logger.warn(`Lectura del arte: ${e.message}`)) : undefined,
    ]);
    const sinMarca = Boolean(marca?.aiError);
    // El cliente es quien presenta, no el evento del cartel: su nombre en pantalla y su logotipo llevan el de la productora.
    const organizador = input.nameHint ? '' : (lectura?.contacto.organizador ?? '');
    const suggestion = marca && organizador ? { ...marca.suggestion, displayName: organizador, wordmark: organizador.toUpperCase() } : marca?.suggestion;
    const logotipo = organizador ? sanearReceta(marca?.logotipo, organizador) : (marca?.logotipo ?? null);
    return {
      mode: conIa && (lectura || marca?.mode === 'ai') ? 'ai' : 'heuristic',
      marca: suggestion ? { suggestion, logotipo } : null,
      lectura: lectura ?? null,
      aviso: !conIa
        ? 'La IA está apagada en este servidor: solo se midieron los colores.'
        : !lectura && (sinMarca || !marca)
          ? 'La IA no respondió. Tu arte sigue aquí: vuelve a intentar o llena los datos a mano.'
          : !lectura
            ? 'Los datos del arte no se pudieron leer. Llénalos a mano o vuelve a intentar.'
            : sinMarca
              ? 'Los colores se midieron sin IA. Revísalos.'
              : null,
    };
  }

  private async leer(input: InterpretarInput): Promise<Lectura> {
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
    const { data, usage } = await this.llm.jsonWithUsage<Partial<LecturaCruda>>({
      proceso: 'ebt-alta-arte',
      system: LECTURA_SYSTEM,
      schema: LECTURA_SCHEMA,
      model: (process.env.ART_AI_MODEL ?? '').trim() || 'claude-haiku-5-5',
      effort: 'low',
      maxTokens: 2500,
      labeledImages: input.images.map((dataUrl, i) => ({ label: String(i + 1), dataUrl })),
      user: [`Hoy es ${hoy}.`, input.nameHint ? `Nombre que ya escribió la persona: ${input.nameHint}` : '', `Son ${input.images.length} imágenes.`]
        .filter(Boolean)
        .join('\n'),
    });
    this.logger.log(`Arte de alta: ${input.images.length} imágenes, US$${usageCostUsd(usage)}`);
    return limpiarLectura(data, input.images.length);
  }

  /**
   * Pone una imagen como arte de uno o varios eventos (una función es un evento). El encuadre viaja en la liga: un
   * cartel se enseña completo y una foto nunca corta la cara.
   */
  async ponerArteDeEvento(input: { eventIds: string[]; dataUrl: string; tipo: 'cartel' | 'foto' }) {
    const ids = [...new Set(input.eventIds)];
    const events = await this.prisma.event.findMany({ where: { id: { in: ids } }, select: { id: true, organizationId: true } });
    const orgId = events[0]?.organizationId;
    if (!orgId || events.length !== ids.length || events.some((e) => e.organizationId !== orgId)) {
      throw new NotFoundException('Evento no encontrado.');
    }
    this.scope.resolve(orgId);

    const { bytes } = decodeImageDataUrl(input.dataUrl);
    // Medir antes de guardar: un archivo que no es imagen de verdad no llega al disco.
    const m = await medirArte(bytes).catch(() => {
      throw new BadRequestException('Esa imagen no se pudo abrir. Prueba con otra.');
    });
    let encuadre: Parameters<typeof conEncuadre>[1] = { x: 50, y: 50, tipo: input.tipo, color: m.color, ancho: m.ancho, alto: m.alto };
    if (input.tipo === 'foto' && this.llm.isConfigured()) {
      encuadre = await leerArte(this.llm, bytes).catch(() => encuadre);
    }
    const saved = await this.assets.save(orgId, 'photo', input.dataUrl);
    const image = conEncuadre(saved.url, encuadre);
    await this.prisma.event.updateMany({
      where: { id: { in: ids }, organizationId: orgId },
      data: { image, bannerImage: m.ancho >= m.alto * 1.2 ? image : null },
    });
    return { image, events: ids.length };
  }
}
