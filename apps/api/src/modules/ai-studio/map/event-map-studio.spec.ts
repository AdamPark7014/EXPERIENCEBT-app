import { ForbiddenException } from '@nestjs/common';
import { EventMapStudioService, heuristicPlacement, mergeChoice, momentoDe } from './event-map-studio.service';

const dec = (n: number) => ({ toString: () => String(n), valueOf: () => n }) as never;

function offers() {
  return [
    { id: 'o1', zone: 'vip', name: 'VIP', description: null, basePrice: dec(1500), totalQuantity: 200, remainingQuantity: 200, isAvailable: true },
    { id: 'o2', zone: 'pista', name: 'Pista general', description: 'De pie', basePrice: dec(600), totalQuantity: 1500, remainingQuantity: 1500, isAvailable: true },
    { id: 'o3', zone: 'gradas', name: 'Gradas', description: null, basePrice: dec(350), totalQuantity: 900, remainingQuantity: 900, isAvailable: true },
  ];
}

function eventRow(extra: Record<string, unknown> = {}) {
  return {
    id: 'ev1',
    slug: 'show-prueba',
    title: 'Concierto de prueba',
    description: null,
    category: 'MUSIC',
    organizationId: 'org1',
    metadata: {},
    venueId: 'v1',
    venue: { id: 'v1', name: 'Arena de prueba', city: 'Puebla' },
    offers: offers(),
    seatMap: null,
    organization: { tenantTheme: { primaryColor: '#123456', accentColor: '#e4572e', wordmark: null } },
    ...extra,
  };
}

function makeService(llmResult: unknown | Error | null) {
  const calls: Record<string, unknown[]> = { layout: [], seatMap: [], event: [] };
  const tx = {
    venueLayout: { create: jest.fn(async (a: unknown) => (calls.layout.push(a), { id: 'lay1' })) },
    eventSeatMap: { upsert: jest.fn(async (a: unknown) => (calls.seatMap.push(a), {})) },
    event: { update: jest.fn(async (a: unknown) => (calls.event.push(a), {})) },
  };
  const prisma = {
    event: { findUnique: jest.fn(async () => eventRow()), update: tx.event.update },
    venueLayout: { findFirst: jest.fn(async () => null) },
    $transaction: jest.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  const llm = {
    isConfigured: () => llmResult !== null,
    jsonWithUsage: jest.fn(async () => {
      if (llmResult instanceof Error) throw llmResult;
      return { data: llmResult, usage: { model: 'claude-haiku-5-5', inputTokens: 1500, outputTokens: 100, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0 } };
    }),
  };
  return { svc: new EventMapStudioService(prisma as never, llm as never), prisma, llm, calls };
}

describe('mapa del evento', () => {
  it('la heurística pone de pie la pista y al frente el VIP', () => {
    const c = heuristicPlacement(offers(), 'concierto');
    expect(c.shape).toBe('arena');
    expect(c.zones.find((z) => z.zone === 'pista')!.seated).toBe(false);
    expect(c.zones.find((z) => z.zone === 'vip')!.position).toBe('front');
  });

  it('mergeChoice ignora llaves inventadas y completa las que falten', () => {
    const c = mergeChoice(
      { shape: 'palenque', zones: [{ zone: 'inventada', seated: true, position: 'front' }, { zone: 'vip', seated: true, position: 'center' }] },
      offers() as never,
      '',
    );
    expect(c.shape).toBe('palenque');
    expect(c.zones.map((z) => z.zone)).toEqual(['vip', 'pista', 'gradas']);
    expect(c.zones[0]!.position).toBe('center');
  });

  it('genera con IA: cada zona del mapa lleva a su boleto y no publica sin save', async () => {
    const { svc, calls, llm } = makeService({
      shape: 'arena',
      zones: [
        { zone: 'vip', seated: true, position: 'front' },
        { zone: 'pista', seated: false, position: 'front' },
        { zone: 'gradas', seated: true, position: 'back' },
      ],
    });
    const r = await svc.generate('ev1', { role: 'ADMIN', organizationId: 'org1' }, {});
    expect(llm.jsonWithUsage).toHaveBeenCalledTimes(1);
    expect(r.mode).toBe('ai');
    expect(r.uso).toMatchObject({ entrada: 1500, salida: 100, usd: 0.0002 });
    expect(r.check.ok).toBe(true);
    expect(r.zones.map((z) => z.href).sort()).toEqual(['/boletos?zona=gradas', '/boletos?zona=pista', '/boletos?zona=vip']);
    expect(r.zones.find((z) => z.zone === 'vip')!.color.toLowerCase()).toBe('#e4572e');
    expect(r.saved).toBe(false);
    expect(calls.seatMap).toHaveLength(0);
  });

  it('si la IA falla usa la heurística y con save publica y enciende el modo mapa', async () => {
    const { svc, calls } = makeService(new Error('puerta caída'));
    const r = await svc.generate('ev1', { role: 'SUPER_ADMIN' }, { save: true });
    expect(r.mode).toBe('heuristic');
    expect(r.saved).toBe(true);
    expect(calls.layout).toHaveLength(1);
    expect((calls.layout[0] as { data: { isActive: boolean } }).data.isActive).toBe(false);
    expect(calls.seatMap).toHaveLength(1);
    expect((calls.event[0] as { data: { metadata: Record<string, unknown> } }).data.metadata.saleMode).toBe('map');
  });

  it('coliseo: la IA solo llena la ficha corta y la plantilla pone lo demás', async () => {
    const { svc } = makeService({
      shape: 'coliseo',
      centro: 'basquet',
      colores: ['#1f4fd8', 'rojo', '#F2542D'],
      zones: [{ zone: 'vip', seated: true, position: 'front' }, { zone: 'pista', seated: false, position: 'center' }, { zone: 'gradas', seated: true, position: 'balcony' }],
    });
    const r = await svc.generate('ev1', { role: 'SUPER_ADMIN' }, {});
    expect(r.choice.ficha).toEqual({ centro: 'basquet', colores: ['#1f4fd8', '#F2542D'] });
    expect(r.map.venue?.plantilla).toMatchObject({ id: 'coliseo', centro: 'basquet', colores: ['#1f4fd8', '#F2542D'] });
    expect(r.check.ok).toBe(true);
    expect(r.zones.map((z) => z.zone).sort()).toEqual(['gradas', 'pista', 'vip']);
    // Lo que regresa el panel al publicar da la misma ficha.
    expect(mergeChoice(r.choice, offers() as never, '').ficha).toEqual(r.choice.ficha);
  });

  it('coliseo sin IA: el centro sale de las palabras del evento y los colores, de la marca', async () => {
    expect(heuristicPlacement(offers(), 'Función de box').ficha?.centro).toBe('box');
    expect(heuristicPlacement(offers(), 'Final de básquetbol').shape).toBe('coliseo');
    const { svc } = makeService(null);
    const r = await svc.generate('ev1', { role: 'SUPER_ADMIN' }, { shape: 'coliseo' });
    expect(r.map.venue?.plantilla).toMatchObject({ centro: 'concierto', colores: ['#e4572e', '#123456'] });
  });

  it.each([
    ['Feria de Puebla con juegos mecánicos', 'feria', 'feria'],
    ['Cena de gala en salón con mesas', 'salon', 'banquete'],
    ['Payasos en el teatro', 'teatro', 'infantil'],
    ['Orquesta sinfónica en el auditorio', 'teatro', 'orquesta'],
    ['Clásico de futbol en el estadio', 'estadio', 'futbol'],
    ['Festival en la explanada', 'explanada', 'concierto'],
  ])('sin IA: «%s» usa %s con %s y se puede vender', async (texto, shape, centro) => {
    const c = heuristicPlacement(offers(), texto);
    expect([c.shape, c.ficha?.centro]).toEqual([shape, centro]);
    const { svc } = makeService(null);
    const r = await svc.generate('ev1', { role: 'SUPER_ADMIN' }, { shape, note: texto });
    expect(r.map.venue?.plantilla).toMatchObject({ centro });
    expect(r.check.ok).toBe(true);
    expect(r.zones.map((z) => z.zone).sort()).toEqual(['gradas', 'pista', 'vip']);
  });

  it('un centro que el recinto no admite se cambia por uno que sí', () => {
    expect(mergeChoice({ shape: 'salon', centro: 'box', colores: [], zones: [] } as never, offers() as never, '').ficha?.centro).toBe('banquete');
    expect(mergeChoice({ shape: 'palenque', centro: 'futbol', colores: [], zones: [] } as never, offers() as never, '').ficha?.centro).toBe('concierto');
    expect(mergeChoice({ shape: 'explanada', centro: 'concierto', entorno: 'club', colores: [], zones: [] } as never, offers() as never, 'Zócalo').ficha?.entorno).toBe('plaza');
    expect(mergeChoice({ shape: 'teatro', centro: 'obra', entorno: 'playa', colores: [], zones: [] } as never, offers() as never, '').ficha?.entorno).toBeUndefined();
  });

  it('la luz al aire libre sale de la hora de México', () => {
    expect(momentoDe(new Date('2027-01-16T22:00:00Z'))).toBe('tarde');
    expect(momentoDe(new Date('2027-01-17T02:30:00Z'))).toBe('noche');
    expect(momentoDe(null)).toBe('noche');
  });

  it('otro cliente no puede tocar el mapa', async () => {
    const { svc } = makeService(null);
    await expect(svc.state('ev1', { role: 'ADMIN', organizationId: 'otra' })).rejects.toBeInstanceOf(ForbiddenException);
  });
});
