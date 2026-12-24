import { generateFromPlan, listZones, mapCapacity } from '@boletera/venue-engine';
import { briefFromZones, type Palco4Sala } from './palco4';
import { dibuja3D, hazVista3D, pide3D, respuesta3D, zonasPara3D } from './vista-3d';

const mapa = (zonas: Array<[string, number, 0 | 1]>) =>
  generateFromPlan(briefFromZones({ id: 1, n: 'x', aforo: zonas.reduce((n, z) => n + z[1], 0), g: [{ z: zonas.map(([n, c, s]) => [n, c, s, null, 0, '', '']) }] } as Palco4Sala), { idPrefix: 't' });

const uso = { model: 'claude-haiku-5-5', inputTokens: 1700, outputTokens: 120, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0 };

describe('vista 3D del catálogo', () => {
  it.each(['Hazme este mapa en 3D realista', 'ponlo en 3 d', 'lo quiero más realista', 'hazme una maqueta'])('«%s» pide el 3D', (t) => {
    expect(pide3D(t)).toBe(true);
  });
  it.each(['La VIP son 300 lugares', 'Quita la fila D', 'Agrega 3 de Oro'])('«%s» no pide el 3D', (t) => {
    expect(pide3D(t)).toBe(false);
  });

  it('junta las zonas de la misma familia y las chicas, sin perder aforo', () => {
    const m = mapa([
      ...Array.from({ length: 5 }, (_, i): [string, number, 1] => [`Diamante A${i + 1}`, 100, 1]),
      ...Array.from({ length: 30 }, (_, i): [string, number, 0] => [`${String.fromCharCode(65 + (i % 26))}marca${i}x`, 10 + i, 0]),
    ]);
    const z = zonasPara3D(m);
    expect(z.length).toBeLessThanOrEqual(14);
    expect(z.reduce((n, q) => n + q.capacity, 0)).toBe(mapCapacity(m));
    expect(new Set(z.map((q) => q.zone)).size).toBe(z.length);
  });

  it('con el escenario abajo, lo de abajo es lo más cercano', () => {
    const zona = (slug: string, y: number) => ({ id: slug, name: slug, slug, color: '#111111', capacity: 100, seats: [], shape: { points: [[0, y], [300, y], [300, y + 90], [0, y + 90]] as [number, number][] } });
    const m = { sections: [zona('lejos', 0), zona('medio', 100), zona('cerca', 200)] };
    const lugar = (y: number) => Object.fromEntries(zonasPara3D({ ...m, venue: { stage: { x: 100, y, width: 100, depth: 20 } } } as never).map((z) => [z.name, z.hoy.position]));
    expect(lugar(310)).toEqual({ cerca: 'front', medio: 'center', lejos: 'back' });
    expect(lugar(-40)).toEqual({ lejos: 'front', medio: 'center', cerca: 'back' });
  });

  it('con una frase corta manda nombre, aforo y zonas, y dibuja con la plantilla', async () => {
    const m = mapa([['Ruedo VIP', 1000, 0], ['Tendido General', 3000, 0]]);
    const llm = {
      jsonWithUsage: jest.fn(async (req: { user: string }) => {
        const { boletos } = JSON.parse(req.user) as { boletos: Array<{ zone: string }> };
        return {
          data: { shape: 'palenque', centro: 'concierto', entorno: 'ninguno', colores: ['#c8102e', '#f2b233'], zones: boletos.map((b, i) => ({ zone: b.zone, seated: i > 0, position: i ? 'back' : 'front' })) },
          usage: uso,
        };
      }),
    };
    const { mapData, meta } = await hazVista3D(llm as never, { name: 'Plaza de Toros de prueba', city: 'Puebla' }, m, 'hazme este mapa en 3D realista', 'v3');
    const pedido = JSON.parse(llm.jsonWithUsage.mock.calls[0]![0].user);
    expect(pedido.recinto).toMatchObject({ nombre: 'Plaza de Toros de prueba', aforo: 4000 });
    expect(pedido.indicaciones).toBe('hazme este mapa en 3D realista');
    expect(mapData.venue?.plantilla).toMatchObject({ id: 'ruedo', centro: 'concierto', lugares: 4000, colores: ['#c8102e', '#f2b233'] });
    expect(listZones(mapData).map((z) => z.name).sort()).toEqual(['Ruedo VIP', 'Tendido General']);
    expect(meta.uso).toMatchObject({ entrada: 1700, salida: 120, usd: 0.00023 });
    expect(respuesta3D(meta)).toMatch(/ruedo con gradas/);
    // Volver a dibujar con lo guardado da lo mismo, sin IA.
    expect(dibuja3D({ name: 'Plaza de Toros de prueba' }, m, meta.choice, 'v3').mapData).toEqual(mapData);
  });

  it('si la IA contesta algo raro, el nombre del lugar decide', () => {
    const m = mapa([['General', 600, 0]]);
    expect(dibuja3D({ name: 'Zócalo de Val’Quirico' }, m, { shape: 'castillo' }, 'v3').choice).toMatchObject({ shape: 'explanada', ficha: { entorno: 'plaza' } });
  });

  it('el nombre de la zona corrige a la IA: los palcos van arriba y la terraza es azotea', () => {
    const m = mapa([['Luneta', 400, 1], ['Palco 2do Nivel Derecha', 60, 1]]);
    const { choice } = dibuja3D({ name: 'Teatro de prueba' }, m, { shape: 'teatro', centro: 'obra', zones: zonasPara3D(m).map((z) => ({ zone: z.zone, seated: true, position: 'right' })) }, 'v3');
    expect(choice.zones.map((z) => z.position)).toEqual(['right', 'balcony']);
    expect(dibuja3D({ name: 'Rooftop de prueba' }, mapa([['General', 300, 0]]), { shape: 'foro' }, 'v3').choice.ficha).toMatchObject({ entorno: 'azotea' });
  });

  it('sin colores de la IA pone los del ambiente, y con lugares en el ruedo es concierto', () => {
    const m = mapa([['VIP', 500, 1], ['Dance Floor', 900, 0]]);
    const { choice } = dibuja3D({ name: 'Plaza de Toros de prueba' }, m, { shape: 'palenque', centro: 'toros', colores: [], zones: zonasPara3D(m).map((z) => ({ zone: z.zone, seated: z.hoy.seated, position: 'back' })) }, 'v3');
    expect(choice.ficha!.centro).toBe('concierto');
    expect(choice.ficha!.colores).toHaveLength(2);
    expect(choice.zones.find((z) => z.zone.startsWith('dance'))!.position).toBe('front');
  });
});
