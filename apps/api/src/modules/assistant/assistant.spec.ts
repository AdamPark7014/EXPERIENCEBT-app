import { HttpException } from '@nestjs/common';
import { issueOrderCapabilityToken } from '../auth/order-capability';
import {
  buildContext,
  monthlyBudgetUsd,
  normalizeQuestion,
  sanitizeAnswer,
  systemPrompt,
} from './assistant-context';
import { AssistantService } from './assistant.service';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(64);

describe('asistente: piezas puras', () => {
  it('tope mensual: US$2 por omisión, 0 lo apaga, nunca negativo', () => {
    expect(monthlyBudgetUsd(null)).toBe(2);
    expect(monthlyBudgetUsd({ assistant: { monthlyUsd: 5 } })).toBe(5);
    expect(monthlyBudgetUsd({ assistant: { monthlyUsd: 0 } })).toBe(0);
    expect(monthlyBudgetUsd({ assistant: { monthlyUsd: -3 } })).toBe(2);
  });

  it('normaliza la pregunta para la caché', () => {
    expect(normalizeQuestion('  ¿A qué HORA abren?? ')).toBe('a que hora abren');
  });

  it('solo deja abrir boletos de compras verificadas y fuerza contacto con confianza baja', () => {
    const r = sanitizeAnswer(
      {
        answer: 'Tu compra está lista.',
        actions: [
          { type: 'abrir_boleto', publicId: 'AJENO123' },
          { type: 'abrir_boleto', publicId: 'MIO12345' },
          { type: 'abrir_boleto', publicId: 'MIO12345' },
          { type: 'borrar_todo' as never },
        ],
        sources: ['compra:MIO12345'],
        confidence: 'alta',
      },
      new Set(['MIO12345']),
    );
    expect(r.actions).toEqual([{ type: 'abrir_boleto', publicId: 'MIO12345' }]);
    expect(r.confidence).toBe('alta');

    const baja = sanitizeAnswer({ answer: 'No sé.', actions: [], sources: [], confidence: 'baja' }, new Set());
    expect(baja.actions).toEqual([{ type: 'contacto' }]);
  });

  it('el contexto lleva FAQ con id y nunca llaves ni correos', () => {
    const ctx = buildContext({
      orgName: 'Feria',
      event: null,
      page: { faq: [{ q: '¿Hay estacionamiento?', a: 'Sí, $50.' }], arrive: [{ hours: '10 a 23', transport: '', faq: [{ q: '¿Mascotas?', a: 'No.' }] }] },
      orders: [{ publicId: 'MIO12345', status: 'COMPLETED', tickets: 2, usedTickets: 0, event: 'Feria', startsAt: null }],
      now: new Date('2027-01-01T00:00:00Z'),
    });
    const parsed = JSON.parse(ctx);
    expect(parsed.ficha.preguntas.map((p: { id: string }) => p.id)).toEqual(['faq:1', 'faq:2']);
    expect(parsed.comprasDelComprador[0]).toEqual(expect.objectContaining({ folio: 'MIO12345', boletos: 2 }));
    expect(ctx).not.toMatch(/token|hmac|@/i);
    expect(systemPrompt(ctx)).toContain('CONTEXTO:');
  });
});

function setup(opts: { spent?: string; device?: number; settings?: unknown; cached?: string } = {}) {
  const store: Record<string, string> = {};
  if (opts.spent) store['spent'] = opts.spent;
  const redis = {
    get: jest.fn(async (k: string) => (k.startsWith('asistente:usd') ? opts.spent ?? null : k.startsWith('asistente:cache') ? opts.cached ?? null : null)),
    eval: jest.fn(async (script: string) => (script.includes("'INCR'") ? opts.device ?? 1 : 1)),
  };
  const prisma = {
    organization: {
      findUnique: jest.fn().mockResolvedValue({ id: 'org1', name: 'Feria', settings: opts.settings ?? {} }),
      update: jest.fn().mockResolvedValue({}),
    },
    event: { findFirst: jest.fn().mockResolvedValue(null) },
    order: {
      findMany: jest.fn().mockResolvedValue([
        { publicId: 'MIO12345', status: 'COMPLETED', event: { title: 'Feria', startsAt: null }, items: [{ quantity: 2, tickets: [{ status: 'SOLD' }, { status: 'USED' }] }] },
      ]),
    },
  };
  const llm = {
    isConfigured: () => true,
    jsonWithUsage: jest.fn().mockResolvedValue({
      data: { answer: 'Abren a las 10.', actions: [], sources: ['faq:1'], confidence: 'alta' },
      usage: { model: 'claude-haiku-5-5', inputTokens: 3000, outputTokens: 200, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0 },
    }),
  };
  const svc = new AssistantService(prisma as never, redis as never, llm as never);
  return { svc, redis, prisma, llm };
}

describe('AssistantService.ask', () => {
  it('contesta, suma el gasto del mes y guarda en caché', async () => {
    const { svc, llm, redis } = setup();
    const r = await svc.ask('org1', { question: '¿A qué hora abren?' }, 'tel-1');
    expect(r).toMatchObject({ answer: 'Abren a las 10.', confidence: 'alta', cached: false });
    expect(llm.jsonWithUsage).toHaveBeenCalledWith(expect.objectContaining({ model: 'claude-haiku-5-5', effort: 'low', cacheSystem: true }));
    const scripts = redis.eval.mock.calls.map((c) => c[0] as string);
    expect(scripts.some((s) => s.includes('INCRBYFLOAT'))).toBe(true);
    expect(scripts.some((s) => s.includes("'SET'"))).toBe(true);
  });

  it('respuesta en caché sin llamar a la IA', async () => {
    const { svc, llm } = setup({ cached: JSON.stringify({ answer: 'Sí.', actions: [], sources: [], confidence: 'alta' }) });
    await expect(svc.ask('org1', { question: '¿Hay baños?' }, undefined)).resolves.toMatchObject({ answer: 'Sí.', cached: true });
    expect(llm.jsonWithUsage).not.toHaveBeenCalled();
  });

  it('429 ASSISTANT_LIMIT al pasar el tope del cliente o del teléfono', async () => {
    const caro = setup({ spent: '2.01' });
    await expect(caro.svc.ask('org1', { question: '¿Hay baños?' }, 'tel')).rejects.toMatchObject({ status: 429 });
    const tel = setup({ device: 41 });
    const err = await tel.svc.ask('org1', { question: '¿Hay baños?' }, 'tel').catch((e: HttpException) => e);
    expect((err as HttpException).getResponse()).toMatchObject({ code: 'ASSISTANT_LIMIT' });
  });

  it('solo pasa a la IA las compras con llave válida, y no las cachea', async () => {
    const { svc, prisma, llm, redis } = setup();
    const token = issueOrderCapabilityToken({ id: 'o1', publicId: 'MIO12345' });
    await svc.ask('org1', { question: '¿Ya puedo entrar?', orders: [{ publicId: 'MIO12345', token }, { publicId: 'AJENO123', token: 'x'.repeat(40) }] }, 'tel');
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org1', publicId: { in: ['MIO12345'] } } }));
    const system = llm.jsonWithUsage.mock.calls[0][0].system as string;
    expect(system).toContain('"usados":1');
    expect(system).not.toContain(token);
    expect(redis.eval.mock.calls.some((c) => (c[0] as string).includes("'SET'"))).toBe(false);
  });

  it('apagado con ASSISTANT_ENABLED=false', async () => {
    const { svc } = setup();
    process.env.ASSISTANT_ENABLED = 'false';
    await expect(svc.ask('org1', { question: '¿Hay baños?' }, undefined)).rejects.toMatchObject({ status: 503 });
    delete process.env.ASSISTANT_ENABLED;
  });

  it('el tope general sale de ASSISTANT_MONTHLY_USD y el del cliente manda', () => {
    process.env.ASSISTANT_MONTHLY_USD = '10';
    expect(monthlyBudgetUsd({})).toBe(10);
    expect(monthlyBudgetUsd({ assistant: { monthlyUsd: 3 } })).toBe(3);
    delete process.env.ASSISTANT_MONTHLY_USD;
    expect(monthlyBudgetUsd({})).toBe(2);
  });

  it('el panel ve gasto, tope y guarda un tope propio del cliente', async () => {
    const { svc, prisma } = setup({ spent: '1.23456', settings: { theme: 'x' } });
    const o = await svc.overview('org1', new Date('2026-12-20T12:00:00Z'));
    expect(o).toMatchObject({ month: '2026-12', spentUsd: 1.2346, monthlyUsd: 2, unanswered: [] });
    await svc.setBudget('org1', 15);
    expect(prisma.organization.update).toHaveBeenCalledWith({
      where: { id: 'org1' },
      data: { settings: { theme: 'x', assistant: { monthlyUsd: 15 } } },
    });
  });
});
