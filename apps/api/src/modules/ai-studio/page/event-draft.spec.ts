import { cleanShowtimes, mxInstant, parseMapsLink, planEventDraft, type ExtractedEvent } from './event-draft';

const base: ExtractedEvent = {
  title: 'Show de Payasos Chispitas',
  date: '2027-08-30',
  showtimes: ['16:00', '15:00'],
  durationMinutes: 0,
  venueName: 'Auditorio Metropolitano',
  address: '',
  city: 'Puebla',
  state: 'Puebla',
  category: 'FAMILY',
  prices: [],
};
const now = new Date('2026-12-13T12:00:00Z');

describe('evento en borrador desde el pedido', () => {
  it('lee búsquedas, lugares y coordenadas de Google Maps', () => {
    expect(parseMapsLink('https://www.google.com/maps/search/?api=1&query=Auditorio+Metropolitano+Puebla')?.query).toBe(
      'Auditorio Metropolitano Puebla',
    );
    const place = parseMapsLink('https://www.google.com/maps/place/Auditorio+Metropolitano/@19.0335,-98.2337,17z');
    expect(place?.query).toBe('Auditorio Metropolitano');
    expect(place?.lat).toBeCloseTo(19.0335);
    expect(place?.lng).toBeCloseTo(-98.2337);
    expect(parseMapsLink('https://maps.app.goo.gl/AbCd123')?.query).toBe('');
    expect(parseMapsLink('https://feriapuebla.experiencebt.com.mx/')).toBeNull();
    expect(parseMapsLink('no es link')).toBeNull();
  });

  it('pone la hora en el centro de México y ordena las funciones', () => {
    expect(mxInstant('2027-08-30', '15:00')?.toISOString()).toBe('2027-08-30T21:00:00.000Z');
    expect(mxInstant('30/08/2027', '15:00')).toBeNull();
    expect(cleanShowtimes(['16:00', '3:00', '15:00', '15:00', '25:00'])).toEqual(['03:00', '15:00', '16:00']);
  });

  it('dos funciones: un evento del día con sus dos horas y la salida una hora después de la última', () => {
    const plan = planEventDraft({ orgId: 'o1', orgName: 'Chispitas', orgSlug: 'pruebapayasos', extracted: base, maps: null, now })!;
    expect(plan.event.startsAt).toEqual(new Date('2027-08-30T21:00:00.000Z'));
    expect(plan.event.endsAt).toEqual(new Date('2027-08-30T23:00:00.000Z'));
    expect((plan.event.metadata as { showtimes: string[] }).showtimes).toEqual(['15:00', '16:00']);
    expect(plan.event.status).toBe('DRAFT');
    expect(plan.event.category).toBe('FAMILY');
    expect(plan.venue.name).toBe('Auditorio Metropolitano');
    expect(plan.offers).toEqual([]);
    expect(plan.pending).toEqual(expect.arrayContaining(['Precios de los boletos', 'Dirección exacta de la sede']));
  });

  it('con link del mapa: la sede guarda el link y las coordenadas', () => {
    const maps = parseMapsLink('https://www.google.com/maps/place/Auditorio+Metropolitano/@19.0335,-98.2337,17z');
    const plan = planEventDraft({ orgId: 'o1', orgName: 'C', orgSlug: 'c', extracted: { ...base, venueName: '' }, maps, now })!;
    expect(plan.venue.name).toBe('Auditorio Metropolitano');
    expect(plan.venue.latitude).toBeCloseTo(19.0335);
    expect(plan.venue.website).toContain('google.com/maps');
    expect(plan.pending).not.toContain('Dirección exacta de la sede');
  });

  it('precios escritos: un boleto por precio y por función, en pausa', () => {
    const plan = planEventDraft({
      orgId: 'o1',
      orgName: 'C',
      orgSlug: 'c',
      extracted: { ...base, prices: [{ name: 'General', price: 150 }] },
      maps: null,
      now,
    })!;
    expect(plan.offers.map((o) => o.name)).toEqual(['General · función 15:00', 'General · función 16:00']);
    expect(plan.offers.every((o) => o.isAvailable === false)).toBe(true);
    expect(new Set(plan.offers.map((o) => o.zone)).size).toBe(2);
  });

  it('sin fecha o con fecha pasada no crea nada', () => {
    expect(planEventDraft({ orgId: 'o1', orgName: 'C', orgSlug: 'c', extracted: { ...base, date: '' }, maps: null, now })).toBeNull();
    expect(planEventDraft({ orgId: 'o1', orgName: 'C', orgSlug: 'c', extracted: { ...base, date: '2025-01-01' }, maps: null, now })).toBeNull();
  });
});
