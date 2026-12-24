import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

/**
 * Cliente de la IA universal del servidor: la Puerta IA (repo PUERTA-IA-app),
 * que expone la API de Claude con un token por proyecto, tope de gasto y
 * registro de uso. Variables (las mismas que leen los SDK oficiales):
 *
 *   ANTHROPIC_BASE_URL   entre contenedores del Hetzner: http://puerta-ia:8080
 *                        (desde fuera: https://ia.zynoratek.com)
 *   ANTHROPIC_API_KEY    token del proyecto `pia_experiencebt_…` (nunca la llave real)
 *   AI_MODEL             por omisión claude-opus-5-5 (debe estar permitido en la puerta)
 *   AI_EFFORT            low | medium | high (por omisión medium)
 *
 * Sin token las funciones de IA siguen funcionando con heurísticas
 * deterministas; `isConfigured()` le dice a la UI qué modo está activo.
 */
export type LlmImage = { dataUrl?: string; url?: string };

export type LlmJsonRequest = {
  /** Nombre corto de la función para el registro de la puerta (`x-proceso`). */
  proceso: string;
  system: string;
  user: string;
  /** JSON Schema de la salida (structured outputs). */
  schema: Record<string, unknown>;
  images?: LlmImage[];
  maxTokens?: number;
  /** Profundidad de razonamiento; por omisión `AI_EFFORT` (medium). */
  effort?: 'low' | 'medium' | 'high';
  /** Modelo de esta llamada (por omisión `AI_MODEL`): una ficha de plantilla usa el más barato que pase su eval. */
  model?: string;
  /**
   * Marca el system prompt para caché (1 h). Úsalo cuando el mismo system se repite entre
   * llamadas (generar, corregir y editar la página): las lecturas cuestan 10 %.
   */
  cacheSystem?: boolean;
  /** Imágenes con nombre (`label`) para que la IA sepa cuál es cuál. */
  labeledImages?: Array<LlmImage & { label: string }>;
};

/** Tokens y búsquedas de una llamada, para medir el costo por función. */
export type LlmUsage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearches: number;
};

/** Se acabó el espacio de la respuesta. Lleva lo gastado para que el costo por página lo cuente. */
export class LlmIncompleteError extends ServiceUnavailableException {
  constructor(readonly usage: LlmUsage) {
    super('La respuesta de la IA quedó incompleta.');
  }
}

/** Precios por millón de tokens (US$), consultados el 13-12-2026 en platform.claude.com. */
const PRICES: Record<string, { input: number; output: number }> = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-fable-5-2': { input: 8, output: 40 },
};
const WEB_SEARCH_USD = 0.01;

/** Costo estimado en dólares (caché de 1 h: escritura 2×, lectura 0.1×). */
export function usageCostUsd(u: LlmUsage | LlmUsage[]): number {
  const list = Array.isArray(u) ? u : [u];
  let usd = 0;
  for (const x of list) {
    const p = PRICES[x.model] ?? PRICES['claude-opus-5-5'];
    usd +=
      (x.inputTokens * p.input +
        x.cacheWriteTokens * p.input * 2 +
        x.cacheReadTokens * p.input * 0.1 +
        x.outputTokens * p.output) /
        1_000_000 +
      x.webSearches * WEB_SEARCH_USD;
  }
  return Math.round(usd * 1_000_000) / 1_000_000;
}

function toUsage(model: string, u: Anthropic.Beta.BetaUsage | undefined): LlmUsage {
  return {
    model,
    inputTokens: u?.input_tokens ?? 0,
    outputTokens: u?.output_tokens ?? 0,
    cacheReadTokens: u?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u?.cache_creation_input_tokens ?? 0,
    webSearches: u?.server_tool_use?.web_search_requests ?? 0,
  };
}

function addUsage(a: LlmUsage, b: LlmUsage): LlmUsage {
  return {
    model: a.model,
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
    webSearches: a.webSearches + b.webSearches,
  };
}

const DEFAULT_MODEL = 'claude-opus-5-5';
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const;
type ImageMediaType = (typeof IMAGE_TYPES)[number];

@Injectable()
export class LlmClientService {
  private readonly logger = new Logger(LlmClientService.name);
  private client: Anthropic | null = null;

  isConfigured(): boolean {
    return (process.env.ANTHROPIC_API_KEY ?? '').trim().length > 0;
  }

  model(): string {
    return (process.env.AI_MODEL ?? '').trim() || DEFAULT_MODEL;
  }

  status(): { configured: boolean; model: string; gateway: string | null } {
    return {
      configured: this.isConfigured(),
      model: this.model(),
      gateway: (process.env.ANTHROPIC_BASE_URL ?? '').trim() || null,
    };
  }

  private getClient(): Anthropic {
    if (!this.client) {
      // baseURL y apiKey salen de ANTHROPIC_BASE_URL / ANTHROPIC_API_KEY.
      this.client = new Anthropic({ timeout: 120_000, maxRetries: 1 });
    }
    return this.client;
  }

  /** Pide una respuesta con esquema JSON estricto y la devuelve parseada. */
  async json<T = unknown>(req: LlmJsonRequest): Promise<T> {
    return (await this.jsonWithUsage<T>(req)).data;
  }

  /** Igual que `json`, y además devuelve los tokens usados (para el costo por página). */
  async jsonWithUsage<T = unknown>(req: LlmJsonRequest): Promise<{ data: T; usage: LlmUsage }> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'La IA del servidor no está configurada (ANTHROPIC_API_KEY de la Puerta IA).',
      );
    }

    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    for (const img of req.images ?? []) {
      const block = toImageBlock(img);
      if (block) content.push(block);
    }
    for (const img of req.labeledImages ?? []) {
      const block = toImageBlock(img);
      if (!block) continue;
      content.push({ type: 'text', text: `Imagen «${img.label}»:` });
      content.push(block);
    }
    content.push({ type: 'text', text: req.user });

    const effortRaw = (req.effort ?? process.env.AI_EFFORT ?? 'medium').trim();
    const effort = (['low', 'medium', 'high'] as const).find((e) => e === effortRaw) ?? 'medium';
    const system: string | Anthropic.Beta.BetaTextBlockParam[] = req.cacheSystem
      ? [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral', ttl: '1h' } }]
      : req.system;

    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await this.getClient().beta.messages.create(
        {
          model: req.model || this.model(),
          max_tokens: req.maxTokens ?? 16000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system,
          output_config: {
            effort,
            format: { type: 'json_schema', schema: req.schema },
          },
          messages: [{ role: 'user', content }],
        },
        { headers: { 'x-proceso': req.proceso } },
      );
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) {
        throw new ServiceUnavailableException(
          'La IA llegó a su límite (por minuto o presupuesto del mes). Intenta más tarde.',
        );
      }
      if (error instanceof Anthropic.AuthenticationError) {
        this.logger.warn('Puerta IA: token rechazado');
        throw new ServiceUnavailableException('El token de la IA no es válido.');
      }
      if (error instanceof Anthropic.APIError) {
        this.logger.warn(`Puerta IA ${error.status}: ${error.message.slice(0, 300)}`);
        throw new ServiceUnavailableException(`La IA respondió ${error.status ?? 'con error'}.`);
      }
      this.logger.warn(`Puerta IA sin respuesta: ${(error as Error).message}`);
      throw new ServiceUnavailableException('La IA del servidor no respondió.');
    }

    if (response.stop_reason === 'refusal') {
      throw new ServiceUnavailableException('La IA no quiso procesar esta solicitud.');
    }
    if (response.stop_reason === 'max_tokens') {
      throw new LlmIncompleteError(toUsage(response.model || req.model || this.model(), response.usage));
    }
    const text = response.content
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('');
    try {
      return { data: JSON.parse(text) as T, usage: toUsage(response.model || req.model || this.model(), response.usage) };
    } catch {
      throw new ServiceUnavailableException('La IA respondió algo que no es JSON.');
    }
  }

  /**
   * Investigación corta con búsqueda y lectura web del lado de Anthropic. Devuelve notas en
   * texto (con URL por dato). Se usa solo cuando el panel lo pide: cada búsqueda cuesta
   * US$0.01 más los tokens de lo leído, así que se topa con `maxSearches` y `maxFetches`.
   */
  async researchText(req: {
    proceso: string;
    system: string;
    user: string;
    maxSearches: number;
    maxFetches: number;
    maxTokens?: number;
  }): Promise<{ text: string; usage: LlmUsage }> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('La IA del servidor no está configurada.');
    }
    const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: req.user }];
    let usage: LlmUsage = toUsage(this.model(), undefined);
    let text = '';
    // pause_turn: la búsqueda larga se reanuda mandando lo que ya respondió (máximo 3 veces).
    for (let round = 0; round < 4; round++) {
      let response: Anthropic.Beta.BetaMessage;
      try {
        response = await this.getClient().beta.messages.create(
          {
            model: this.model(),
            max_tokens: req.maxTokens ?? 8000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            system: req.system,
            output_config: { effort: 'low' },
            tools: [
              { type: 'web_search_20260318', name: 'web_search', max_uses: req.maxSearches },
              { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: req.maxFetches, max_content_tokens: 6000 },
            ],
            messages,
          },
          { headers: { 'x-proceso': req.proceso } },
        );
      } catch (error) {
        const status = error instanceof Anthropic.APIError ? error.status : 'sin respuesta';
        this.logger.warn(`Investigación web falló (${status}): ${(error as Error).message.slice(0, 200)}`);
        throw new ServiceUnavailableException('La búsqueda en internet no respondió.');
      }
      usage = addUsage(usage, toUsage(response.model || this.model(), response.usage));
      if (response.stop_reason === 'refusal') break;
      text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
      if (response.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: response.content });
    }
    return { text, usage };
  }
}

function toImageBlock(img: LlmImage): Anthropic.Beta.BetaImageBlockParam | null {
  if (img.dataUrl) {
    const m = img.dataUrl.match(/^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return null;
    const mediaType = IMAGE_TYPES.find((t) => t === m[1]) as ImageMediaType | undefined;
    if (!mediaType) return null;
    return { type: 'image', source: { type: 'base64', media_type: mediaType, data: m[2] } };
  }
  if (img.url && /^https:\/\//i.test(img.url)) {
    return { type: 'image', source: { type: 'url', url: img.url } };
  }
  return null;
}
