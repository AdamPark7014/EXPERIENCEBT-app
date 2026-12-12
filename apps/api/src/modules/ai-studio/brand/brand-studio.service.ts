import { BadRequestException, Injectable, Logger } from '@nestjs/common';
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
- profileCrop: si hay imagen, el rectángulo de la PRIMERA imagen que mejor sirve como foto de perfil circular del
  evento: el logo o el elemento más reconocible, COMPLETO (sin cortar letras, figuras ni bordes del objeto) y sin
  incluir pedazos de otros elementos. x y y son el centro; w y h el ancho y alto; todo como fracción (0 a 1) del
  ancho y alto de la imagen. El sistema lo centra en un círculo con margen. Sin imagen: {"x":0.5,"y":0.5,"w":1,"h":1}.`;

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
    'profileCrop',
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
    profileCrop: {
      type: 'object',
      additionalProperties: false,
      required: ['x', 'y', 'w', 'h'],
      properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } },
    },
  },
};

/** Recorte para la foto de perfil, en fracciones de la imagen: centro (x, y), ancho w y alto h. */
export type ProfileCrop = { x: number; y: number; w: number; h: number };

/** Acepta el recorte de la IA solo si es un rectángulo válido; lo deja dentro de la imagen. */
export function sanitizeProfileCrop(raw: unknown): ProfileCrop | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, w, h } = raw as Record<string, unknown>;
  if (![x, y, w, h].every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const cw = clamp(w as number, 0.05, 1);
  const ch = clamp(h as number, 0.05, 1);
  return {
    x: clamp(x as number, cw / 2, 1 - cw / 2),
    y: clamp(y as number, ch / 2, 1 - ch / 2),
    w: cw,
    h: ch,
  };
}

type AiBrand = Omit<BrandSuggestion, 'logoUrl' | 'faviconUrl' | 'palette'> & { profileCrop?: unknown };

@Injectable()
export class BrandStudioService {
  private readonly logger = new Logger(BrandStudioService.name);

  constructor(private readonly llm: LlmClientService) {}

  async analyze(input: {
    url?: string;
    imageDataUrl?: string;
    /** Paleta que el navegador ya sacó de la imagen (funciona sin IA). */
    imagePalette?: string[];
    nameHint?: string;
  }): Promise<{
    mode: 'ai' | 'heuristic';
    aiError?: string;
    suggestion: BrandSuggestion;
    signals: BrandSignals | null;
    /** Recorte cuadrado que propone la IA para la foto de perfil (null sin IA o sin imagen). */
    profileCrop?: ProfileCrop | null;
  }> {
    if (!input.url && !input.imageDataUrl && !input.imagePalette?.length) {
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
        ...(input.imageDataUrl ? [{ dataUrl: input.imageDataUrl }] : []),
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
        profileCrop: images.length ? sanitizeProfileCrop(ai.profileCrop) : null,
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
