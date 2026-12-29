import { knownVenue, MX_TZ, mxInstant, planShows, zonaDeRecinto } from './show-plan';

describe('hora de la ciudad del recinto', () => {
  it('reconoce los estados que no van con el centro', () => {
    expect(zonaDeRecinto('Puebla', 'Puebla')).toBe(MX_TZ);
    expect(zonaDeRecinto(undefined, undefined)).toBe(MX_TZ);
    expect(zonaDeRecinto('Quintana Roo', 'Cancún')).toBe('America/Cancun');
    expect(zonaDeRecinto('Baja California', 'Tijuana')).toBe('America/Tijuana');
    expect(zonaDeRecinto('Baja California Sur', 'La Paz')).toBe('America/Mazatlan');
    expect(zonaDeRecinto('Sonora', 'Hermosillo')).toBe('America/Hermosillo');
    expect(zonaDeRecinto('Nayarit', 'Tepic')).toBe('America/Mazatlan');
    expect(zonaDeRecinto('Nayarit', 'Bahía de Banderas')).toBe(MX_TZ);
    expect(zonaDeRecinto('Chihuahua', 'Ciudad Juárez')).toBe('America/Denver');
    // Benito Juárez es de la Ciudad de México.
    expect(zonaDeRecinto('Ciudad de México', 'Benito Juárez')).toBe(MX_TZ);
  });

  it('convierte la hora de pared, también con horario de verano', () => {
    expect(mxInstant('2027-08-30', '15:00')?.toISOString()).toBe('2027-08-30T21:00:00.000Z');
    expect(mxInstant('2027-01-15', '20:00', 'America/Cancun')?.toISOString()).toBe('2027-01-16T01:00:00.000Z');
    expect(mxInstant('2027-01-15', '20:00', 'America/Tijuana')?.toISOString()).toBe('2027-01-16T04:00:00.000Z');
    expect(mxInstant('2027-07-15', '20:00', 'America/Tijuana')?.toISOString()).toBe('2027-07-16T03:00:00.000Z');
    expect(mxInstant('mañana', '20:00')).toBeNull();
  });

  it('el evento y su recinto guardan la misma zona', () => {
    const plan = planShows(
      { title: 'Noche en Cancún', date: '2027-01-15', showtimes: ['20:00'], venue: { name: 'Foro del Mar', state: 'Quintana Roo', city: 'Cancún' }, tickets: [{ name: 'General', price: 100, quantity: 10 }] },
      { orgSlug: 'prueba', now: new Date('2026-12-28T00:00:00Z'), suffix: 'x' },
    );
    expect(plan.venue.timezone).toBe('America/Cancun');
    expect(plan.shows[0].event.timezone).toBe('America/Cancun');
    expect((plan.shows[0].event.startsAt as Date).toISOString()).toBe('2027-01-16T01:00:00.000Z');
  });
});

describe('recinto ya registrado', () => {
  const venue = (over: object) => ({ id: 'v', name: 'Centro Expositor de Puebla', address: '', ...over });
  const db = (...venues: object[]) => ({ venue: { findMany: jest.fn(async () => venues) } }) as never;

  it('lo reconoce aunque se escriba sin acentos o sin dirección, y prefiere el que sí la tiene', async () => {
    const rows = db(venue({ id: 'vacio' }), venue({ id: 'bueno', address: 'Calle 5, Puebla' }));
    expect((await knownVenue(rows, 'o', 'centro expositor de puebla'))?.id).toBe('bueno');
    expect((await knownVenue(rows, 'o', 'Centro Expositor de Puebla', 'calle 5 puebla'))?.id).toBe('bueno');
  });

  it('con otra dirección o con otro nombre es otro lugar', async () => {
    const rows = db(venue({ address: 'Calle 5, Puebla' }));
    expect(await knownVenue(rows, 'o', 'Centro Expositor de Puebla', 'Av. Juárez 10')).toBeNull();
    expect(await knownVenue(rows, 'o', 'Teatro Principal')).toBeNull();
  });
});
