import { planShows, ShowPlanError } from '../../../common/show-plan';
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

  it('dos funciones: dos eventos en borrador del mismo día, cada uno sabe las dos horas', () => {
    const draft = planEventDraft({ orgName: 'Chispitas', extracted: base, maps: null, now })!;
    const plan = planShows(draft.show, { orgSlug: 'pruebapayasos', now, suffix: 'x1' });
    expect(plan.shows.map((s) => s.event.startsAt)).toEqual([
      new Date('2027-08-30T21:00:00.000Z'),
      new Date('2027-08-30T22:00:00.000Z'),
    ]);
    expect(plan.shows[1].event.endsAt).toEqual(new Date('2027-08-30T23:00:00.000Z'));
    expect(plan.shows.every((s) => s.event.status === 'DRAFT' && s.event.category === 'FAMILY')).toBe(true);
    expect((plan.shows[0].event.metadata as { showtimes: string[] }).showtimes).toEqual(['15:00', '16:00']);
    expect(new Set(plan.shows.map((s) => s.event.slug)).size).toBe(2);
    expect(plan.venue.name).toBe('Auditorio Metropolitano');
    expect(draft.pending).toEqual(expect.arrayContaining(['Precios y cupo de los boletos', 'Dirección exacta del recinto']));
  });

  it('con link del mapa: el recinto guarda el link y las coordenadas', () => {
    const maps = parseMapsLink('https://www.google.com/maps/place/Auditorio+Metropolitano/@19.0335,-98.2337,17z');
    const draft = planEventDraft({ orgName: 'C', extracted: { ...base, venueName: '' }, maps, now })!;
    const plan = planShows(draft.show, { orgSlug: 'c', now });
    expect(plan.venue.name).toBe('Auditorio Metropolitano');
    expect(plan.venue.latitude).toBeCloseTo(19.0335);
    expect(plan.venue.website).toContain('google.com/maps');
    expect(draft.pending).not.toContain('Dirección exacta del recinto');
  });

  it('precios del pedido: boletos con precio y en pausa (cupo 0) en cada función', () => {
    const draft = planEventDraft({ orgName: 'C', extracted: { ...base, prices: [{ name: 'General', price: 150 }] }, maps: null, now })!;
    const plan = planShows(draft.show, { orgSlug: 'c', now });
    expect(plan.shows.map((s) => s.offers.map((o) => [o.name, o.basePrice, o.isAvailable]))).toEqual([
      [['General', 150, false]],
      [['General', 150, false]],
    ]);
  });

  it('sin fecha o con fecha pasada no crea nada', () => {
    expect(planEventDraft({ orgName: 'C', extracted: { ...base, date: '' }, maps: null, now })).toBeNull();
    expect(planEventDraft({ orgName: 'C', extracted: { ...base, date: '2025-01-01' }, maps: null, now })).toBeNull();
  });
});

describe('alta de evento del panel', () => {
  const show = {
    title: 'Show de Payasos',
    date: '2027-08-30',
    showtimes: ['15:00', '16:00'],
    durationMinutes: 50,
    venue: { name: 'Auditorio Metropolitano', address: 'Blvd. Héroes del 5 de Mayo', city: 'Puebla', state: 'Puebla' },
    tickets: [
      { name: 'General', price: 180, quantity: 300 },
      { name: 'Niños', price: 120, quantity: 200 },
    ],
  };

  it('cupo por función y boletos a la venta cuando tienen cupo', () => {
    const plan = planShows(show, { orgSlug: 'p', now });
    expect(plan.shows).toHaveLength(2);
    expect(plan.shows[0].event.totalCapacity).toBe(500);
    expect(plan.shows[0].event.endsAt).toEqual(new Date('2027-08-30T21:50:00.000Z'));
    expect(plan.shows[0].offers.map((o) => [o.zone, o.totalQuantity, o.isAvailable])).toEqual([
      ['general', 300, true],
      ['ninos', 200, true],
    ]);
    expect(plan.shows[1].offers[0].endDate).toEqual(new Date('2027-08-30T22:00:00.000Z'));
  });

  it('rechaza datos que no sirven', () => {
    expect(() => planShows({ ...show, date: '30-08-2027' }, { orgSlug: 'p', now })).toThrow(ShowPlanError);
    expect(() => planShows({ ...show, date: '2026-01-01' }, { orgSlug: 'p', now })).toThrow('ya pasó');
    expect(() => planShows({ ...show, venue: { name: '' } }, { orgSlug: 'p', now })).toThrow('recinto');
    expect(() => planShows({ ...show, title: ' ' }, { orgSlug: 'p', now })).toThrow('nombre');
  });
});
