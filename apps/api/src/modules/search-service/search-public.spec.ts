import { SearchService } from './search.service';

function setup() {
  const prisma = {
    event: {
      findMany: jest.fn().mockResolvedValue([]),
      aggregate: jest.fn().mockResolvedValue({ _min: {}, _max: {} }),
    },
    order: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const discovery = {
    publicRowsByIds: jest.fn(async (_org: string, ids: string[]) =>
      ids.map((id) => ({ id, slug: `s-${id}`, title: `T ${id}` })),
    ),
  };
  return { service: new SearchService(prisma as never, discovery as never), prisma, discovery };
}

function expectPublicWhere(where: Record<string, unknown>) {
  expect(where.status).toEqual({ in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] });
  expect(JSON.stringify(where.AND)).toContain('announceAt');
}

describe('SearchService: solo eventos públicos', () => {
  it('trending: filtra anunciados, no pide el registro completo y devuelve la fila pública', async () => {
    const { service, prisma, discovery } = setup();
    prisma.event.findMany.mockResolvedValue([
      { id: 'a', _count: { orders: 1 } },
      { id: 'b', _count: { orders: 5 } },
    ]);
    const out = await service.getTrendingEvents('org-a', 10);
    const args = prisma.event.findMany.mock.calls[0][0];
    expectPublicWhere(args.where);
    expect(args.include).toBeUndefined();
    expect(Object.keys(args.select).sort()).toEqual(['_count', 'id']);
    expect(discovery.publicRowsByIds).toHaveBeenCalledWith('org-a', ['b', 'a'], expect.any(Date));
    expect(out).toEqual([
      { eventId: 'b', title: 'T b', slug: 's-b', score: 5, event: { id: 'b', slug: 's-b', title: 'T b' } },
      { eventId: 'a', title: 'T a', slug: 's-a', score: 1, event: { id: 'a', slug: 's-a', title: 'T a' } },
    ]);
  });

  it('trending: si discovery descarta un evento (dejó de ser público), no sale', async () => {
    const { service, prisma, discovery } = setup();
    prisma.event.findMany.mockResolvedValue([{ id: 'a', _count: { orders: 1 } }]);
    discovery.publicRowsByIds.mockResolvedValue([]);
    await expect(service.getTrendingEvents('org-a')).resolves.toEqual([]);
  });

  it('search/events, facets y autocomplete: mismos filtros de visibilidad', async () => {
    const { service, prisma } = setup();
    await service.searchEvents({ organizationId: 'org-a', query: 'rock' });
    await service.getSearchFacets({ organizationId: 'org-a' });
    await service.getAutocomplete('ro', 'org-a');
    for (const call of prisma.event.findMany.mock.calls) expectPublicWhere(call[0].where);
    expectPublicWhere(prisma.event.aggregate.mock.calls[0][0].where);
  });

  it('recommendations sin sesión: igual que trending', async () => {
    const { service, prisma } = setup();
    prisma.event.findMany.mockResolvedValue([{ id: 'a', _count: { orders: 2 } }]);
    const out = await service.getSmartRecommendations('org-a');
    expect(out).toEqual([
      { eventId: 'a', title: 'T a', slug: 's-a', score: 2, event: { id: 'a', slug: 's-a', title: 'T a' } },
    ]);
  });

  it('recommendations con sesión: misma categoría, fila pública', async () => {
    const { service, prisma, discovery } = setup();
    prisma.order.findFirst.mockResolvedValue({ event: { category: 'MUSIC' } });
    prisma.event.findMany.mockResolvedValue([
      {
        id: 'x',
        title: 'X',
        slug: 'x',
        description: null,
        category: 'MUSIC',
        startsAt: new Date(),
        minPrice: 0,
        currency: 'MXN',
        venue: { name: 'R', city: 'P', slug: 'r' },
        _count: { orders: 0 },
      },
    ]);
    const out = await service.getSmartRecommendations('org-a', 'user-1');
    const where = prisma.event.findMany.mock.calls[0][0].where;
    expectPublicWhere(where);
    expect(where.category).toEqual({ in: ['MUSIC'] });
    expect(discovery.publicRowsByIds).toHaveBeenCalledWith('org-a', ['x']);
    expect(out[0]).toMatchObject({ eventId: 'x', event: { id: 'x' } });
    expect(typeof out[0].score).toBe('number');
  });
});
