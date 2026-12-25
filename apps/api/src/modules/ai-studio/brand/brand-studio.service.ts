import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { FONDOS_LOGO, LARGO_RENGLON, LETRAS_LOGO, sanearReceta, SIMBOLO_IDS, SIMBOLOS, type RecetaLogo } from '@boletera/shared';
import { LlmClientService } from '../llm/llm-client.service';
import {
  contrastRatio,
  extractBrandSignals,
  normalizeHex,
  suggestBrandHeuristic,
  type BrandSignals,
  type BrandSuggestion,
} from './brand-extract';
import { safeFetchText } from './safe-fetch';

const SYSTEM = `Eres director de arte de ExperienceBT, una boletera mexicana que hace la página de compra de
boletos de cada cliente idéntica a su marca. Recibes señales extraídas del sitio del cliente (colores con su
peso, tipografías, textos) y/o imágenes de su branding (logo, cartel, captura de su página).

Devuelve la identidad para la página de compra, el panel y la taquilla:
- primaryColor: el color dominante de la marca (botones, encabezado). secondaryColor: el segundo color
  reconocible. accentColor: color de llamadas a la acción que contraste bien con primaryColor.
  Usa sólo colores que aparezcan en las señales o en las imágenes; hex #rrggbb.
- themeColor: color de la barra del navegador (normalmente primaryColor).
- heroMode: "light" si la marca usa fondos claros, "dark" si oscuros, "immersive" si es muy visual/fotográfica,
  "minimal" si es sobria.
- displayName corto (nombre del evento o marca), wordmark en MAYÚSCULAS para encabezados.
- description: una frase de venta en español de México (máx. 200 caracteres), sin inventar fechas ni precios.
- adminSubtitle y boxofficeSubtitle: subtítulos cortos para el panel y la taquilla.
- fontFamily: la tipografía principal si se reconoce, si no "".
- notes: observaciones útiles para el diseñador (contraste, logo con fondo, etc.), máximo 4.
- logotipo: el cliente que no trae logo lleva uno que dibuja la plataforma. Tú solo ESCOGES del catálogo:
  simbolo (el que mejor dice de qué trata el evento), letra (festiva: circo y fiesta; elegante: teatro y gala; moderna: deporte
  y charlas; urbana: conciertos; editorial: comida y cultura), fondo (luz: color claro y vivo; noche: oscuro; bloque: color
  pleno; papel: blanco) y lineas: el nombre del evento en uno o dos renglones de máximo ${LARGO_RENGLON} letras, solo con palabras del
  nombre y en su orden, sin «Gran show de», año ni ciudad. Símbolos:
${SIMBOLO_IDS.map((id) => `  ${id} (${SIMBOLOS[id].nombre}; ${SIMBOLOS[id].escenas.join(', ')})`).join('\n')}`;

const BRAND_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: [
    'displayName',
    'wordmark',
    'primaryColor',
    'secondaryColor',
    'accentColor',
    'themeColor',
    'heroMode',
    'description',
    'adminSubtitle',
    'boxofficeSubtitle',
    'fontFamily',
    'notes',
    'logotipo',
  ],
  properties: {
    displayName: { type: 'string' },
    wordmark: { type: 'string' },
    primaryColor: { type: 'string' },
    secondaryColor: { type: 'string' },
    accentColor: { type: 'string' },
    themeColor: { type: 'string' },
    heroMode: { type: 'string', enum: ['dark', 'light', 'immersive', 'minimal'] },
    description: { type: 'string' },
    adminSubtitle: { type: 'string' },
    boxofficeSubtitle: { type: 'string' },
    fontFamily: { type: 'string' },
    notes: { type: 'array', items: { type: 'string' } },
    logotipo: {
      type: 'object',
      additionalProperties: false,
      required: ['simbolo', 'letra', 'lineas', 'fondo'],
      properties: {
        simbolo: { type: 'string', enum: [...SIMBOLO_IDS] },
        letra: { type: 'string', enum: [...LETRAS_LOGO] },
        lineas: { type: 'array', items: { type: 'string' } },
        fondo: { type: 'string', enum: [...FONDOS_LOGO] },
      },
    },
  },
};

type AiBrand = Omit<BrandSuggestion, 'logoUrl' | 'faviconUrl' | 'palette'> & { logotipo?: unknown };

@Injectable()
export class BrandStudioService {
  private readonly logger = new Logger(BrandStudioService.name);

  constructor(private readonly llm: LlmClientService) {}

  async analyze(input: {
    url?: string;
    imageDataUrl?: string;
    /** Varias imágenes del mismo branding (alta con arte adjunto). */
    imageDataUrls?: string[];
    /** Paleta que el navegador ya sacó de la imagen (funciona sin IA). */
    imagePalette?: string[];
    nameHint?: string;
  }): Promise<{
    mode: 'ai' | 'heuristic';
    aiError?: string;
    suggestion: BrandSuggestion;
    signals: BrandSignals | null;
    /** Logotipo que la IA escogió del catálogo, ya revisado (null sin IA o si se salió del catálogo). */
    logotipo?: RecetaLogo | null;
  }> {
    const adjuntas = [...(input.imageDataUrl ? [input.imageDataUrl] : []), ...(input.imageDataUrls ?? [])];
    if (!input.url && !adjuntas.length && !input.imagePalette?.length) {
      throw new BadRequestException('Pega el link de la página del evento o sube una imagen de su branding.');
    }

    let signals: BrandSignals | null = null;
    if (input.url) signals = await this.readSite(input.url);

    const heuristic = suggestBrandHeuristic(signals, input.imagePalette ?? [], input.nameHint);
    if (!this.llm.isConfigured()) {
      return { mode: 'heuristic', suggestion: heuristic, signals };
    }

    try {
      const images = [
        ...adjuntas.map((dataUrl) => ({ dataUrl })),
        ...(signals?.ogImage?.startsWith('https://') ? [{ url: signals.ogImage }] : []),
      ];
      const ai = await this.llm.json<AiBrand>({
        proceso: 'ebt-branding',
        system: SYSTEM,
        user: [
          input.nameHint ? `Nombre del evento: ${input.nameHint}` : '',
          signals
            ? `Señales del sitio ${signals.sourceUrl}:\n${JSON.stringify({
                title: signals.title,
                siteName: signals.siteName,
                description: signals.description,
                themeColor: signals.themeColor,
                colors: signals.colors,
                fonts: signals.fonts,
                background: signals.background,
              })}`
            : '',
          input.imagePalette?.length ? `Paleta medida en la imagen: ${input.imagePalette.join(', ')}` : '',
          images.length ? 'Imágenes adjuntas: branding del evento.' : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        images,
        schema: BRAND_SCHEMA,
        maxTokens: 4000,
      });
      return {
        mode: 'ai',
        suggestion: mergeSuggestion(heuristic, ai),
        signals,
        // Sin nombre escrito todavía, vale el que la IA leyó en el arte.
        logotipo: sanearReceta(ai.logotipo, input.nameHint || mergeSuggestion(heuristic, ai).displayName),
      };
    } catch (err) {
      const aiError = (err as Error).message;
      this.logger.warn(`Branding con IA falló, uso heurística: ${aiError}`);
      return { mode: 'heuristic', aiError, suggestion: heuristic, signals };
    }
  }

  private async readSite(url: string): Promise<BrandSignals> {
    const page = await safeFetchText(url);
    const hrefs = [...page.text.matchAll(/<link\b[^>]*rel\s*=\s*["']?stylesheet[^>]*>/gi)]
      .map((m) => m[0].match(/href\s*=\s*["']([^"']+)["']/i)?.[1])
      .filter((h): h is string => Boolean(h))
      .slice(0, 4);
    const cssParts = await Promise.all(
      hrefs.map(async (h) => {
        try {
          const abs = new URL(h, page.url).toString();
          return (await safeFetchText(abs, { maxBytes: 600_000, timeoutMs: 6000, accept: 'text/css' })).text;
        } catch {
          return '';
        }
      }),
    );
    return extractBrandSignals(page.text, cssParts.join('\n'), page.url);
  }
}

/** La IA propone; los colores inválidos o con contraste pobre se quedan con la heurística. */
export function mergeSuggestion(base: BrandSuggestion, ai: Partial<AiBrand>): BrandSuggestion {
  const color = (v: unknown, fallback: string) => (typeof v === 'string' && normalizeHex(v)) || fallback;
  const text = (v: unknown, fallback: string, max: number) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback;
  const primary = color(ai.primaryColor, base.primaryColor);
  let accent = color(ai.accentColor, base.accentColor);
  if (contrastRatio(accent, primary) < 1.5) accent = base.accentColor;
  const heroModes = ['dark', 'light', 'immersive', 'minimal'] as const;
  return {
    ...base,
    displayName: text(ai.displayName, base.displayName, 120),
    wordmark: text(ai.wordmark, base.wordmark, 120),
    primaryColor: primary,
    secondaryColor: color(ai.secondaryColor, base.secondaryColor),
    accentColor: accent,
    themeColor: color(ai.themeColor, primary),
    heroMode: heroModes.find((m) => m === ai.heroMode) ?? base.heroMode,
    description: text(ai.description, base.description, 500),
    adminSubtitle: text(ai.adminSubtitle, base.adminSubtitle, 120),
    boxofficeSubtitle: text(ai.boxofficeSubtitle, base.boxofficeSubtitle, 120),
    fontFamily: text(ai.fontFamily, base.fontFamily ?? '', 80) || null,
    notes: [...base.notes, ...(Array.isArray(ai.notes) ? ai.notes.slice(0, 4) : [])],
  };
}
