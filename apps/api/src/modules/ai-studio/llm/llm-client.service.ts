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
};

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
    content.push({ type: 'text', text: req.user });

    const effortRaw = (process.env.AI_EFFORT ?? 'medium').trim();
    const effort = (['low', 'medium', 'high'] as const).find((e) => e === effortRaw) ?? 'medium';

    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await this.getClient().beta.messages.create(
        {
          model: this.model(),
          max_tokens: req.maxTokens ?? 16000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system: req.system,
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
      throw new ServiceUnavailableException('La respuesta de la IA quedó incompleta.');
    }
    const text = response.content
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('');
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ServiceUnavailableException('La IA respondió algo que no es JSON.');
    }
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
