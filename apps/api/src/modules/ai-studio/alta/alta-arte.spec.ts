import sharp from 'sharp';
import { FONDOS_LOGO, LETRAS_LOGO, SIMBOLO_IDS } from '@boletera/shared';
import { AltaArteService } from './alta-arte.service';
import { limpiarLectura } from './lectura-arte';

const NOW = new Date('2026-12-25T18:00:00Z');
const cruda = {
  title: '  El show de  Chispitas ',
  date: '2027-03-14',
  showtimes: ['16:00', '13:00', '25:00'],
  durationMinutes: 0,
  venueName: 'Teatro Principal',
  address: '',
  city: 'Puebla',
  state: 'Puebla',
  category: 'FAMILY',
  prices: [
    { name: 'General', price: 150 },
    { name: 'general', price: 180 },
    { name: 'VIP', price: -3 },
  ],
  description: 'Payasos y magia.',
  yearWritten: true,
  organizer: 'Producciones Risa',
  email: 'Hola@Risa.mx',
  website: 'risa.mx/show',
  files: ['cartel', 'gif'],
};

describe('lectura del arte adjunto', () => {
  it('limpia horas, precios repetidos, correo y liga', () => {
    const l = limpiarLectura(cruda, 3, NOW);
    expect(l.evento).toMatchObject({ title: 'El show de Chispitas', date: '2027-03-14', showtimes: ['13:00', '16:00'], durationMinutes: null });
    expect(l.evento.tickets).toEqual([{ name: 'General', price: 150 }]);
    expect(l.contacto).toEqual({ organizador: 'Producciones Risa', correo: 'hola@risa.mx', sitio: 'https://risa.mx/show' });
    expect(l.archivos).toEqual(['cartel', 'foto', 'foto']);
    expect(l.avisos).toEqual([]);
  });

  it('avisa si el año no venía escrito y no usa una fecha que ya pasó', () => {
    expect(limpiarLectura({ ...cruda, yearWritten: false }, 1, NOW).avisos[0]).toMatch(/2027/);
    const pasada = limpiarLectura({ ...cruda, date: '2025-03-14' }, 1, NOW);
    expect(pasada.evento.date).toBe('');
    expect(pasada.avisos[0]).toMatch(/ya pasó/);
  });

  it('avisa si el cartel trae más fechas, porque solo se llena la primera', () => {
    expect(limpiarLectura({ ...cruda, otherDates: 'domingo 15 de marzo, 6 p.m.' }, 1, NOW).avisos).toEqual([expect.stringContaining('domingo 15 de marzo')]);
  });

  it('aguanta una respuesta vacía o rota y lo dice', () => {
    const l = limpiarLectura(null, 1, NOW);
    expect(l.avisos).toEqual([expect.stringMatching(/no trae datos/)]);
    expect(l.evento).toMatchObject({ title: '', date: '', showtimes: [], tickets: [], category: 'OTHER' });
    expect(l.contacto).toEqual({ organizador: '', correo: '', sitio: '' });
  });
});

const jpg = async (width: number, height: number) =>
  `data:image/jpeg;base64,${(await sharp({ create: { width, height, channels: 3, background: '#b3131b' } }).jpeg().toBuffer()).toString('base64')}`;

function servicio(o: { ia?: boolean; json?: () => Promise<unknown>; eventos?: { id: string; organizationId: string }[]; resolve?: () => string } = {}) {
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const save = jest.fn().mockResolvedValue({ url: '/api/v1/tenant/assets/org1/photo-1.jpg' });
  const analyze = jest.fn().mockResolvedValue({ mode: o.ia === false ? 'heuristic' : 'ai', suggestion: { primaryColor: '#b3131b' }, logotipo: null });
  const s = new AltaArteService(
    { isConfigured: () => o.ia !== false, jsonWithUsage: o.json ?? (async () => ({ data: cruda, usage: { model: 'x', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0 } })) } as never,
    { analyze } as never,
    { event: { findMany: async () => o.eventos ?? [{ id: 'evento1', organizationId: 'org1' }], updateMany } } as never,
    { save } as never,
    { resolve: o.resolve ?? (() => 'org1') } as never,
  );
  return { s, updateMany, save, analyze };
}

describe('interpretar', () => {
  it('manda todas las imágenes a la marca y regresa marca y lectura', async () => {
    const { s, analyze } = servicio();
    const r = await s.interpretar({ images: ['a', 'b'] });
    expect(analyze).toHaveBeenCalledWith(expect.objectContaining({ imageDataUrls: ['a', 'b'] }));
    expect(r).toMatchObject({ mode: 'ai', aviso: null, lectura: { contacto: { organizador: 'Producciones Risa' } } });
  });

  it('la marca del cliente lleva el nombre de quien presenta, no el del evento', async () => {
    const { s, analyze } = servicio();
    const receta = { simbolo: SIMBOLO_IDS[0], letra: LETRAS_LOGO[0], lineas: ['Chispitas'], fondo: FONDOS_LOGO[0] };
    analyze.mockResolvedValue({ mode: 'ai', suggestion: { wordmark: 'CHISPITAS', displayName: 'Chispitas' }, logotipo: receta });
    const r = await s.interpretar({ images: ['a'] });
    expect(r.marca).toMatchObject({ suggestion: { displayName: 'Producciones Risa', wordmark: 'PRODUCCIONES RISA' }, logotipo: null });
    expect((await s.interpretar({ images: ['a'], nameHint: 'Chispitas' })).marca).toMatchObject({ suggestion: { wordmark: 'CHISPITAS' }, logotipo: receta });
  });

  it('si la lectura falla conserva la marca y lo dice', async () => {
    const r = await servicio({ json: async () => Promise.reject(new Error('sin red')) }).s.interpretar({ images: ['a'] });
    expect(r.marca).not.toBeNull();
    expect(r.lectura).toBeNull();
    expect(r.aviso).toMatch(/no se pudieron leer/);
  });

  it('sin IA mide colores y no promete datos', async () => {
    const r = await servicio({ ia: false }).s.interpretar({ images: ['a'] });
    expect(r).toMatchObject({ mode: 'heuristic', lectura: null });
    expect(r.aviso).toMatch(/apagada/);
  });

  it('sin marca no llama al estudio de marca', async () => {
    const { s, analyze } = servicio();
    expect((await s.interpretar({ images: ['a'], marca: false })).marca).toBeNull();
    expect(analyze).not.toHaveBeenCalled();
  });
});

describe('arte del evento', () => {
  it('cartel vertical: se guarda completo y sin portada horizontal', async () => {
    const { s, updateMany } = servicio();
    const r = await s.ponerArteDeEvento({ eventIds: ['evento1'], dataUrl: await jpg(600, 900), tipo: 'cartel' });
    expect(r.image).toContain('tipo=cartel');
    expect(r.image).toContain('px=600x900');
    expect(updateMany.mock.calls[0][0].data.bannerImage).toBeNull();
  });

  it('no toca eventos de dos clientes ni de otra organización', async () => {
    const mezcla = servicio({ eventos: [{ id: 'evento1', organizationId: 'org1' }, { id: 'evento2', organizationId: 'org2' }] });
    await expect(mezcla.s.ponerArteDeEvento({ eventIds: ['evento1', 'evento2'], dataUrl: await jpg(10, 10), tipo: 'foto' })).rejects.toThrow(/no encontrado/);
    const ajeno = servicio({
      resolve: () => {
        throw new Error('ajeno');
      },
    });
    await expect(ajeno.s.ponerArteDeEvento({ eventIds: ['evento1'], dataUrl: await jpg(10, 10), tipo: 'foto' })).rejects.toThrow('ajeno');
    expect(ajeno.save).not.toHaveBeenCalled();
  });
});
