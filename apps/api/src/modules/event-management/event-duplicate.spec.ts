import { planDuplicate, type DuplicateSource } from './event-duplicate';

const d = (s: string) => new Date(s);

function source(): DuplicateSource {
  return {
    title: 'Noche de Rock 2026',
    startsAt: d('2026-12-15T02:00:00Z'),
    endsAt: d('2026-12-15T06:00:00Z'),
    doorsAt: d('2026-12-15T01:00:00Z'),
    announceAt: null,
    publishAt: null,
    salesStartAt: d('2026-11-01T18:00:00Z'),
    salesEndAt: d('2026-12-15T02:00:00Z'),
    metadata: {
      saleSettings: { status: 'coming_soon_countdown', countdownTo: '2026-11-01T18:00:00.000Z' },
      campaigns: [{ code: 'ROCK20' }],
      createdFrom: 'admin_panel',
      tagline: 'Sube el volumen',
    },
    offers: [{ startDate: d('2026-11-01T18:00:00Z'), endDate: d('2026-12-15T02:00:00Z'), totalQuantity: 500 }],
    salePhases: [{ startsAt: d('2026-11-01T18:00:00Z'), endsAt: d('2026-11-08T18:00:00Z'), code: 'FAN' }],
  };
}

describe('planDuplicate', () => {
  const now = d('2027-01-10T00:00:00Z');
  const target = d('2027-03-15T02:00:00Z'); // 90 días después

  it('recorre todas las fechas lo mismo que el inicio', () => {
    const p = planDuplicate(source(), { startsAt: target, title: 'Noche de Rock 2027', now });
    const days = p.shiftMs / 86_400_000;
    expect(days).toBe(90);
    expect(p.dates.endsAt?.toISOString()).toBe('2027-03-15T06:00:00.000Z');
    expect(p.dates.doorsAt?.toISOString()).toBe('2027-03-15T01:00:00.000Z');
    expect(p.dates.salesStartAt?.toISOString()).toBe('2027-01-30T18:00:00.000Z');
    expect(p.offers[0].endDate.toISOString()).toBe('2027-03-15T02:00:00.000Z');
    expect(p.salePhases[0].startsAt.toISOString()).toBe('2027-01-30T18:00:00.000Z');
  });

  it('copia la configuración pero no la historia ni las campañas', () => {
    const p = planDuplicate(source(), { startsAt: target, title: 'Noche de Rock 2027', now });
    expect(p.metadata.tagline).toBe('Sube el volumen');
    expect(p.metadata.campaigns).toBeUndefined();
    expect(p.metadata.createdFrom).toBeUndefined();
    expect((p.metadata.saleSettings as { countdownTo: string }).countdownTo).toBe('2027-01-30T18:00:00.000Z');
    expect(p.offers[0].remainingQuantity).toBe(500);
    expect(p.notes.join(' ')).toMatch(/campañas/);
  });

  it('no hereda «Agotado»', () => {
    const src = source();
    (src.metadata as { saleSettings: Record<string, unknown> }).saleSettings = { status: 'sold_out', statusText: 'Ya no hay' };
    const p = planDuplicate(src, { startsAt: target, title: 'Otro', now });
    expect((p.metadata.saleSettings as { status: string }).status).toBe('auto');
    expect(p.notes.join(' ')).toMatch(/Agotado/);
  });

  it('avisa si el título no cambió o una fase quedó en el pasado', () => {
    const p = planDuplicate(source(), { startsAt: d('2027-01-12T02:00:00Z'), now });
    expect(p.title).toBe('Noche de Rock 2026');
    expect(p.notes.join(' ')).toMatch(/mismo que el original/);
    expect(p.notes.join(' ')).toMatch(/pasado/);
  });
});
