import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { publicSaleSettings } from '@boletera/shared';
import { PRICED_EVENT_SELECT, PRICED_OFFER_SELECT, unitPrice } from '../pricing/unit-price';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';
import { LlmClientService, usageCostUsd } from '../ai-studio/llm/llm-client.service';
import { readPageState } from '../tenant/storefront-page.service';
import { verifyOrderCapabilityToken } from '../auth/order-capability';
import type { AskAssistantDto } from './assistant.dto';
import { RESPUESTA_FUERA_DE_TEMA, faqShortcut, isOffTopic } from './assistant-guard';
import {
  ANSWER_SCHEMA,
  ASSISTANT_MODEL,
  CACHE_TTL_SEC,
  DEVICE_DAILY_LIMIT,
  UNANSWERED_KEEP,
  buildContext,
  hashKey,
  monthlyBudgetUsd,
  normalizeQuestion,
  sanitizeAnswer,
  systemPrompt,
  userPrompt,
  type AssistantAnswer,
  type EventFacts,
  type OrderFacts,
  type PageFacts,
} from './assistant-context';

export type AssistantReply = AssistantAnswer & { cached: boolean };

/** 429 o 503 que la app entiende: cae a la búsqueda local en la FAQ y a «Contactar soporte». */
function limit(message: string): HttpException {
  return new HttpException({ code: 'ASSISTANT_LIMIT', message }, HttpStatus.TOO_MANY_REQUESTS);
}
function off(message: string): HttpException {
  return new HttpException({ code: 'ASSISTANT_OFF', message }, HttpStatus.SERVICE_UNAVAILABLE);
}

const INCR_WITH_TTL = `local v = redis.call('INCR', KEYS[1]); if v == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return v`;
const ADD_USD = `local v = redis.call('INCRBYFLOAT', KEYS[1], ARGV[1]); redis.call('EXPIRE', KEYS[1], ARGV[2]); return v`;
const SET_EX = `redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2]); return 1`;
const PUSH_CAPPED = `redis.call('LPUSH', KEYS[1], ARGV[1]); redis.call('LTRIM', KEYS[1], 0, ARGV[2]); redis.call('EXPIRE', KEYS[1], ARGV[3]); return 1`;

/**
 * Asistente del evento en la app del comprador («Pregúntale a {evento}», ronda 9 §4.6). Contesta con la ficha del
 * cliente, los datos públicos del evento y, si el teléfono manda la llave de sus compras, el estado de esas
 * compras. Topes: 10/min por IP (controlador), 40 al día por teléfono y US$2 al mes por cliente (o lo que diga
 * `settings.assistant.monthlyUsd`); `ASSISTANT_ENABLED=false` lo apaga para todos.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly llm: LlmClientService,
  ) {}

  async ask(orgId: string, body: AskAssistantDto, deviceId: string | undefined, now = new Date()): Promise<AssistantReply> {
    if ((process.env.ASSISTANT_ENABLED ?? '').trim().toLowerCase() === 'false' || !this.llm.isConfigured()) {
      throw off('El asistente no está disponible por ahora.');
    }
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true, settings: true },
    });
    if (!org) throw off('El asistente no está disponible por ahora.');

    // Gratis, sin modelo: fuera de tema → frase fija; la FAQ ya lo responde → la FAQ (aunque el mes llegue al tope).
    if (isOffTopic(body.question, 'publico')) {
      return { answer: RESPUESTA_FUERA_DE_TEMA.publico, actions: [], sources: ['filtro'], confidence: 'alta', cached: false };
    }
    const page = this.loadPage(org.settings);
    if (!(body.orders ?? []).length && !(body.history ?? []).length && page) {
      const faq = (page.faq ?? []).concat(...(page.arrive ?? []).map((a) => a.faq ?? []));
      const hit = faqShortcut(body.question, faq);
      if (hit) return { answer: hit.a, actions: [], sources: [`faq:${hit.index + 1}`], confidence: 'alta', cached: true };
    }

    const budget = monthlyBudgetUsd(org.settings);
    const month = now.toISOString().slice(0, 7);
    const spentKey = `asistente:usd:${org.id}:${month}`;
    const spent = Number((await this.redis.get(spentKey)) ?? 0);
    if (budget <= 0 || spent >= budget) throw limit('El asistente llegó a su límite de este mes.');

    if (deviceId) {
      const day = now.toISOString().slice(0, 10);
      const n = Number(
        (await this.redis.eval(INCR_WITH_TTL, [`asistente:tel:${hashKey(deviceId)}:${day}`], [String(2 * 86400)])) ?? 0,
      );
      if (n > DEVICE_DAILY_LIMIT) throw limit('Llegaste al límite de preguntas de hoy.');
    }

    const event = await this.loadEvent(org.id, body.eventSlug, now);
    const orders = await this.loadOrders(org.id, body.orders ?? []);
    const history = body.history ?? [];

    // Sin compras ni conversación previa, la misma pregunta tiene la misma respuesta para todos.
    const cacheable = orders.length === 0 && history.length === 0;
    const cacheKey = `asistente:cache:${org.id}:${hashKey(body.eventSlug ?? '', normalizeQuestion(body.question))}`;
    if (cacheable) {
      const hit = await this.redis.get(cacheKey);
      if (hit) {
        try {
          return { ...(JSON.parse(hit) as AssistantAnswer), cached: true };
        } catch {
          /* caché ilegible: se pregunta de nuevo */
        }
      }
    }

    const context = buildContext({ orgName: org.name, event: event?.facts ?? null, page, orders, now });
    let raw: AssistantAnswer;
    try {
      const { data, usage } = await this.llm.jsonWithUsage<AssistantAnswer>({
        proceso: 'asistente-comprador',
        model: ASSISTANT_MODEL,
        effort: 'low',
        cacheSystem: true,
        maxTokens: 400,
        system: systemPrompt(context),
        user: userPrompt(body.question, history),
        schema: ANSWER_SCHEMA,
      });
      raw = data;
      await this.redis.eval(ADD_USD, [spentKey], [String(usageCostUsd(usage)), String(40 * 86400)]);
    } catch (error) {
      this.logger.warn(`asistente sin respuesta (${org.id}): ${(error as Error).message}`);
      throw off('El asistente no respondió. Intenta de nuevo en un momento.');
    }

    const answer = sanitizeAnswer(raw, new Set(orders.map((o) => o.publicId)));
    if (cacheable) {
      await this.redis.eval(SET_EX, [cacheKey], [JSON.stringify(answer), String(CACHE_TTL_SEC)]);
    }
    if (answer.confidence === 'baja') {
      // Solo la pregunta (sin folios ni correo), para «Preguntas que tu FAQ no responde» en el panel.
      const entry = JSON.stringify({ q: body.question.slice(0, 300), evento: body.eventSlug ?? null, at: now.toISOString() });
      await this.redis.eval(PUSH_CAPPED, [`asistente:sinrespuesta:${org.id}`], [entry, String(UNANSWERED_KEEP - 1), String(90 * 86400)]);
    }
    return { ...answer, cached: false };
  }

  /** Resumen para el panel: gasto del mes, tope y lo que la ficha no supo contestar. */
  async overview(orgId: string, now = new Date()) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { id: true, settings: true } });
    if (!org) throw new NotFoundException('Cliente no encontrado');
    const month = now.toISOString().slice(0, 7);
    const spentUsd = Number((await this.redis.get(`asistente:usd:${org.id}:${month}`)) ?? 0);
    return {
      enabled: (process.env.ASSISTANT_ENABLED ?? '').trim().toLowerCase() !== 'false' && this.llm.isConfigured(),
      month,
      spentUsd: Math.round(spentUsd * 10000) / 10000,
      monthlyUsd: monthlyBudgetUsd(org.settings),
      unanswered: await this.unanswered(org.id),
    };
  }

  /** Tope mensual propio del cliente (`settings.assistant.monthlyUsd`); 0 lo apaga solo para él. */
  async setBudget(orgId: string, monthlyUsd: number) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
    if (!org) throw new NotFoundException('Cliente no encontrado');
    const settings =
      org.settings && typeof org.settings === 'object' && !Array.isArray(org.settings)
        ? (org.settings as Record<string, unknown>)
        : {};
    const prev = settings.assistant && typeof settings.assistant === 'object' ? (settings.assistant as Record<string, unknown>) : {};
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { settings: { ...settings, assistant: { ...prev, monthlyUsd } } as never },
    });
    return this.overview(orgId);
  }

  /** Preguntas recientes que la ficha no pudo contestar (las más nuevas primero). */
  async unanswered(orgId: string): Promise<{ q: string; evento: string | null; at: string }[]> {
    const raw = await this.redis.eval(`return redis.call('LRANGE', KEYS[1], 0, 199)`, [`asistente:sinrespuesta:${orgId}`], []);
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((s) => {
      try {
        return [JSON.parse(String(s))];
      } catch {
        return [];
      }
    });
  }

  private async loadEvent(orgId: string, slug: string | undefined, now: Date): Promise<{ facts: EventFacts } | null> {
    const select = {
      title: true,
      description: true,
      ...PRICED_EVENT_SELECT,
      doorsAt: true,
      timezone: true,
      refundable: true,
      transferAllowed: true,
      venue: { select: { name: true, address: true, city: true, state: true } },
      offers: {
        orderBy: { basePrice: 'asc' as const },
        select: { name: true, zone: true, isAvailable: true, description: true, ...PRICED_OFFER_SELECT },
      },
    };
    const event = slug
      ? await this.prisma.event.findFirst({
          where: { slug, organizationId: orgId, status: { not: 'DRAFT' } },
          select,
        })
      : await this.prisma.event.findFirst({
          where: {
            organizationId: orgId,
            status: { notIn: ['DRAFT', 'CANCELLED'] },
            OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }],
          },
          orderBy: { startsAt: 'asc' },
          select,
        });
    if (!event) return null;
    return {
      facts: {
        title: event.title,
        description: event.description,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        doorsAt: event.doorsAt,
        timezone: event.timezone,
        status: String(event.status),
        refundable: event.refundable,
        transferAllowed: event.transferAllowed,
        venue: event.venue,
        offers: event.offers.map((o) => ({
          name: o.name,
          zone: o.zone,
          price: unitPrice(event, o, { now }).unit,
          available: o.isAvailable,
          description: o.description,
        })),
        legalText: publicSaleSettings(event.metadata).legalText,
      },
    };
  }

  private loadPage(settings: unknown): PageFacts | null {
    const page = readPageState(settings).published?.page;
    if (!page) return null;
    const info = page.info;
    const arrive = page.sections.flatMap((s) =>
      s.type === 'arrive' ? [{ hours: s.hours, transport: s.transport, faq: s.faq }] : [],
    );
    return {
      about: info?.about,
      audience: info?.audience,
      program: info?.program,
      transport: info?.transport,
      rules: info?.rules,
      services: info?.services,
      faq: info?.faq,
      arrive,
    };
  }

  /** Solo compras con llave válida y de este cliente; nunca llaves HMAC, códigos ni datos del comprador. */
  private async loadOrders(orgId: string, claimed: { publicId: string; token: string }[]): Promise<OrderFacts[]> {
    const valid = claimed.filter((o) => verifyOrderCapabilityToken(o.token, o.publicId)).slice(0, 5);
    if (!valid.length) return [];
    const rows = await this.prisma.order.findMany({
      where: { organizationId: orgId, publicId: { in: valid.map((o) => o.publicId) } },
      select: {
        publicId: true,
        status: true,
        event: { select: { title: true, startsAt: true } },
        items: { select: { quantity: true, tickets: { select: { status: true } } } },
      },
    });
    return rows.map((r) => ({
      publicId: r.publicId,
      status: String(r.status),
      tickets: r.items.reduce((n, i) => n + i.quantity, 0),
      usedTickets: r.items.reduce((n, i) => n + i.tickets.filter((t) => String(t.status) === 'USED').length, 0),
      event: r.event.title,
      startsAt: r.event.startsAt,
    }));
  }
}
