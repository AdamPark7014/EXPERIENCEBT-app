import { NotFoundException } from '@nestjs/common';
import { DiscoveryService, PUBLIC_EVENT_SELECT } from './discovery.service';

const PAST = new Date('2020-01-01T00:00:00Z');
const FUTURE = new Date('2099-01-01T00:00:00Z');
const SEAT_MAP = { snapshotData: { version: 1, sections: [] } };

function eventRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ev-1',
    slug: 'feria',
    organizationId: 'org-a',
    title: 'Feria',
    status: 'SCHEDULED',
    startsAt: FUTURE,
    endsAt: null,
    announceAt: null,
    publishAt: null,
    salesStartAt: null,
    salesEndAt: null,
    metadata: null,
    venue: { id: 'v1', name: 'Recinto', city: 'Puebla' },
    organization: { id: 'org-a', name: 'Org', slug: 'org' },
    offers: [],
    seatMap: SEAT_MAP,
    salePhases: [],
    series: null,
    ...overrides,
  };
}

function setup(event: Record<string, unknown> | null, orgSettings: unknown = {}) {
  // Como en la base: el evento trae solo la referencia del mapa; los asientos se piden aparte.
  const seatMap = event?.seatMap ?? null;
  const row = seatMap ? { ...event, seatMap: { id: 'map-1', publishedAt: PAST } } : event;
  const prisma = {
    eventSeatMap: { findUnique: jest.fn().mockResolvedValue(seatMap) },
    event: {
      findFirst: jest.fn().mockResolvedValue(row),
      findMany: jest.fn().mockResolvedValue([]),
    },
    organization: {
      findUnique: jest.fn().mockResolvedValue({ settings: orgSettings }),
      findMany: jest.fn().mockResolvedValue([{ id: 'org-a', settings: orgSettings, bannerUrl: null }]),
    },
  };
  return { service: new DiscoveryService(prisma as never), prisma };
}

describe('DiscoveryService.getBySlug: visibilidad', () => {
  it('evento publicado: lo devuelve con seatMap por omisión', async () => {
    const { service, prisma } = setup(eventRow());
    const out = await service.getBySlug('feria', ['org-a']);
    expect(out.id).toBe('ev-1');
    expect(out).toHaveProperty('seatMap', SEAT_MAP);
    expect(out.hasSeatMap).toBe(false); // el snapshot de prueba no es un mapa legible
    // Sede con columnas públicas, nunca el registro completo.
    const include = prisma.event.findFirst.mock.calls[0][0].include;
    expect(include.venue.select.email).toBeUndefined();
    expect(include.venue.select.externalId).toBeUndefined();
    expect(include.venue.select.organizationId).toBeUndefined();
    expect(include.venue.select.latitude).toBe(true);
  });

  it('borrador: 404 para el público', async () => {
    const { service } = setup(eventRow({ status: 'DRAFT' }));
    await expect(service.getBySlug('feria', ['org-a'])).rejects.toBeInstanceOf(NotFoundException);
  });

  it('anuncio programado a futuro: 404 para el público', async () => {
    const { service } = setup(eventRow({ announceAt: FUTURE }));
    await expect(service.getBySlug('feria', ['org-a'])).rejects.toBeInstanceOf(NotFoundException);
  });

  it('anuncio ya pasado: visible', async () => {
    const { service } = setup(eventRow({ announceAt: PAST }));
    await expect(service.getBySlug('feria', ['org-a'])).resolves.toMatchObject({ id: 'ev-1' });
  });

  it('cancelado sigue visible (la app muestra la franja «cancelado»)', async () => {
    const { service } = setup(eventRow({ status: 'CANCELLED' }));
    await expect(service.getBySlug('feria', ['org-a'])).resolves.toMatchObject({ status: 'CANCELLED' });
  });

  it('borrador: visible para personal de la misma organización', async () => {
    const { service } = setup(eventRow({ status: 'DRAFT' }));
    const out = await service.getBySlug('feria', ['org-a'], {
      viewer: { user: { role: 'PROMOTER', organizationId: 'org-a' } as never },
    });
    expect(out.id).toBe('ev-1');
  });

  it('borrador: 404 para personal de otra organización, comprador o personal limitado a eventos', async () => {
    for (const user of [
      { role: 'PROMOTER', organizationId: 'org-b' },
      { role: 'CUSTOMER', organizationId: 'org-a' },
      { role: 'PROMOTER', organizationId: 'org-a', eventScoped: true },
    ]) {
      const { service } = setup(eventRow({ status: 'DRAFT' }));
      await expect(
        service.getBySlug('feria', ['org-a'], { viewer: { user: user as never } }),
      ).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it('borrador: visible para superadmin', async () => {
    const { service } = setup(eventRow({ status: 'DRAFT' }));
    await expect(
      service.getBySlug('feria', ['org-a'], { viewer: { user: { role: 'SUPER_ADMIN' } as never } }),
    ).resolves.toMatchObject({ id: 'ev-1' });
  });

  it('borrador: visible con la liga de vista previa de la ficha, no con otra', async () => {
    const token = 'tok_0123456789abcdefXYZ';
    const settings = { storefrontPage: { previewToken: token } };
    const ok = setup(eventRow({ status: 'DRAFT' }), settings);
    await expect(
      ok.service.getBySlug('feria', ['org-a'], { viewer: { previewToken: token } }),
    ).resolves.toMatchObject({ id: 'ev-1' });
    expect(ok.prisma.organization.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'org-a' } }),
    );

    const bad = setup(eventRow({ status: 'DRAFT' }), settings);
    await expect(
      bad.service.getBySlug('feria', ['org-a'], { viewer: { previewToken: 'tok_0123456789abcdefXYW' } }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const none = setup(eventRow({ status: 'DRAFT' }), {});
    await expect(
      none.service.getBySlug('feria', ['org-a'], { viewer: { previewToken: token } }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('slug inexistente: 404', async () => {
    const { service } = setup(null);
    await expect(service.getBySlug('nada', ['org-a'])).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('DiscoveryService.getBySlug: ?lite=1', () => {
  it('omite seatMap pero conserva saleMode y hasSeatMap', async () => {
    const full = await setup(eventRow()).service.getBySlug('feria', ['org-a']);
    const lite = await setup(eventRow()).service.getBySlug('feria', ['org-a'], { includeSeatMap: false });
    expect(lite).not.toHaveProperty('seatMap');
    expect(lite.saleMode).toBe(full.saleMode);
    expect(lite.hasSeatMap).toBe(full.hasSeatMap);
    expect(lite.sale).toEqual(full.sale);
  });

  it('con mapa usable: lite conserva saleMode «map» y hasSeatMap true', async () => {
    const usable = {
      snapshotData: { sections: [{ slug: 'vip', name: 'VIP', seats: [{ id: 's1', x: 1, y: 1 }] }] },
    };
    const lite = await setup(eventRow({ seatMap: usable })).service.getBySlug('feria', ['org-a'], {
      includeSeatMap: false,
    });
    expect(lite).not.toHaveProperty('seatMap');
    expect(lite.saleMode).toBe('map');
    expect(lite.hasSeatMap).toBe(true);
  });

  it('dice qué accesos salen en el mapa y no vuelve a leer los asientos en cada visita', async () => {
    const seatMap = {
      snapshotData: { sections: [{ slug: 'vip', name: 'VIP', seats: [{ id: 's1', x: 1, y: 1 }, { id: 's2', x: 2, y: 1 }] }] },
    };
    const offers = ['vip', 'general'].map((zone) => ({ id: zone, name: zone, zone, basePrice: '50', remainingQuantity: 3, isAvailable: true }));
    const { service, prisma } = setup(eventRow({ seatMap, offers }));
    const lite = await service.getBySlug('feria', ['org-a'], { includeSeatMap: false });
    await service.getBySlug('feria', ['org-a'], { includeSeatMap: false });
    expect(lite.mapZones).toEqual(['vip']);
    expect(lite.saleZones).toEqual([expect.objectContaining({ zone: 'vip', offerId: 'vip', name: 'vip', kind: 'seated' })]);
    expect(prisma.eventSeatMap.findUnique).toHaveBeenCalledTimes(1);
    const full = await service.getBySlug('feria', ['org-a']);
    expect(full).toHaveProperty('seatMap', seatMap);
  });
});

describe('DiscoveryService.publicRowsByIds', () => {
  it('filtra por estados públicos y anuncio, proyecta la fila de cartelera y respeta el orden', async () => {
    const { service, prisma } = setup(null);
    const base = {
      description: null,
      image: null,
      bannerImage: null,
      metadata: { secret: 'x', posterAspect: '4:5' },
      doorsAt: null,
      category: 'MUSIC',
      genre: null,
      currency: 'MXN',
      maxPrice: 100,
      venue: { name: 'R', city: 'Puebla', slug: 'r' },
      organization: { name: 'Org', slug: 'org' },
      offers: [{ id: 'o1', name: 'Gral', zone: 'gral', basePrice: '50', remainingQuantity: 3, isAvailable: true }],
      salePhases: [],
    };
    prisma.event.findMany.mockResolvedValue([
      { ...eventRow(), ...base, id: 'a', slug: 'a' },
      { ...eventRow(), ...base, id: 'b', slug: 'b' },
    ]);
    const rows = await service.publicRowsByIds('org-a', ['b', 'missing', 'a']);
    expect(rows.map((r) => r.id)).toEqual(['b', 'a']);
    expect(rows[0]).not.toHaveProperty('metadata');
    expect(rows[0].posterAspect).toBe('4:5');
    expect(rows[0].minPrice).toBe(50);
    const args = prisma.event.findMany.mock.calls[0][0];
    expect(args.select).toBe(PUBLIC_EVENT_SELECT);
    expect(args.where.status).toEqual({ in: ['SCHEDULED', 'LIVE', 'RESCHEDULED'] });
    expect(args.where.organizationId).toBe('org-a');
    expect(JSON.stringify(args.where.AND)).toContain('announceAt');
  });

  it('sin ids no consulta', async () => {
    const { service, prisma } = setup(null);
    await expect(service.publicRowsByIds('org-a', [])).resolves.toEqual([]);
    expect(prisma.event.findMany).not.toHaveBeenCalled();
  });
});

describe('DiscoveryService: arte heredado de la ficha', () => {
  const ficha = (publicada: boolean) => ({
    storefrontPage: {
      photos: [{ url: '/a/0.webp' }, { url: '/a/1.webp' }],
      published: publicada ? { page: { hero: { image: { asset: 'photo:1', alt: '' } } } } : null,
    },
  });

  it('evento sin cartel: usa la portada de la ficha publicada', async () => {
    const { service } = setup(eventRow({ image: null, bannerImage: null }), ficha(true));
    const out = await service.getBySlug('feria', ['org-a']);
    expect(out.image).toBe('/a/1.webp');
    expect(out.bannerImage).toBe('/a/1.webp');
  });

  it('evento con cartel propio: no se toca', async () => {
    const { service, prisma } = setup(eventRow({ image: '/propio.webp', bannerImage: null }), ficha(true));
    const out = await service.getBySlug('feria', ['org-a']);
    expect(out.image).toBe('/propio.webp');
    expect(prisma.organization.findMany).not.toHaveBeenCalled();
  });

  it('ficha en borrador: sus fotos no se publican', async () => {
    const { service } = setup(eventRow({ image: null, bannerImage: null }), ficha(false));
    expect((await service.getBySlug('feria', ['org-a'])).image).toBeNull();
  });
});
