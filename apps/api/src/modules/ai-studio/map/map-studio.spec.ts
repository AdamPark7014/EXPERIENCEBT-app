// El servicio de layouts arrastra módulos de cifrado: aquí basta un doble.
jest.mock('../../venue-layout/venue-layout.service', () => ({ VenueLayoutService: class {} }));

import { MapStudioService, capacityFromNotes, imageSize, normalizePlanRead } from './map-studio.service';

/** PNG mínimo (solo encabezado) de 1000 × 1000: la lectura viene en píxeles de esta imagen. */
function pngOf(width: number, height: number) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return `data:image/png;base64,${b.toString('base64')}`;
}
const PNG = pngOf(1000, 1000);

/** Lo que devolvería la IA al leer un auditorio: escenario arriba, luneta en tres bloques y balcón. */
function planRead(extra: Record<string, unknown> = {}) {
  const z = (name: string, points: number[][], level = 0, priceRank = 2, capacity = 0, price = 0) => ({
    name,
    points,
    seated: true,
    level,
    priceRank,
    capacity,
    price,
  });
  return {
    name: 'Auditorio de prueba',
    capacity: 3000,
    capacitySource: 'estimado',
    stage: { x: 350, y: 40, width: 300, height: 90 },
    stageKind: 'stage',
    levelNames: ['Luneta', 'Balcón'],
    zones: [
      z('Luneta VIP', [[330, 170], [670, 170], [690, 300], [310, 300]], 0, 1, 0, 2500),
      z('Luneta Izquierda', [[120, 170], [310, 170], [300, 520], [60, 470]]),
      z('Luneta Centro', [[310, 310], [690, 310], [700, 540], [300, 540]]),
      z('Luneta Derecha', [[690, 170], [880, 170], [940, 470], [700, 520]]),
      z('Balcón', [[80, 640], [920, 640], [960, 900], [40, 900]], 1, 3),
    ],
    doubts: ['No se lee el nombre del bloque del fondo.'],
    ...extra,
  };
}

function makeService(result: unknown | Error) {
  const calls: Array<Record<string, unknown>> = [];
  const llm = {
    isConfigured: () => true,
    json: jest.fn(async (req: Record<string, unknown>) => {
      calls.push(req);
      if (result instanceof Error) throw result;
      return result;
    }),
  };
  const layouts = {
    getActiveLayout: jest.fn(async () => ({})),
    saveMap: jest.fn(async () => ({})),
  };
  return { svc: new MapStudioService(llm as never, layouts as never), calls, layouts };
}

describe('medidas del plano', () => {
  it('mide PNG y JPEG sin decodificarlos', () => {
    expect(imageSize(pngOf(1200, 886))).toEqual({ width: 1200, height: 886 });
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x75, 0x04, 0xb0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(imageSize(`data:image/jpeg;base64,${jpg.toString('base64')}`)).toEqual({ width: 1200, height: 885 });
  });

  it('pasa píxeles a 0–1000 y no deja nombres repetidos', () => {
    const r = normalizePlanRead(
      {
        stage: { x: 600, y: 0, width: 300, height: 100 },
        zones: [
          { name: 'Balcón Inferior', points: [[0, 0], [1200, 0], [1200, 600]] },
          { name: 'Balcón Inferior', points: [[0, 0], [600, 300], [0, 600]] },
        ],
      },
      { width: 1200, height: 600 },
    );
    expect(r.stage).toMatchObject({ x: 500, y: 0, width: 250 });
    expect(r.stage?.height).toBeCloseTo(166.67, 1);
    expect(r.zones?.[0]?.points).toEqual([[0, 0], [1000, 0], [1000, 1000]]);
    expect(r.zones?.map((z) => z.name)).toEqual(['Balcón Inferior', 'Balcón Inferior 2']);
  });
});

describe('aforo escrito en las indicaciones', () => {
  it('lee «aforo 5,634» y «3000 personas»', () => {
    expect(capacityFromNotes('Aforo 5,634. VIP rojo')).toBe(5634);
    expect(capacityFromNotes('caben 3000 personas')).toBe(3000);
    expect(capacityFromNotes('la zona roja es VIP')).toBeNull();
  });
});

describe('mapa leído del plano', () => {
  it('dibuja cada zona a escala real con el aforo exacto', async () => {
    const { svc, calls } = makeService(planRead());
    const r = await svc.generate('v1', 'org1', { imageDataUrl: PNG });
    expect(r.mode).toBe('ai');
    expect(r.source).toBe('plano');
    expect(r.totalCapacity).toBe(3000);
    expect(r.summary.map((s) => s.name)).toEqual(
      expect.arrayContaining(['Luneta VIP', 'Luneta Centro', 'Balcón']),
    );
    expect(r.summary.find((s) => s.name === 'Luneta VIP')?.price).toBe(2500);
    expect(r.mapData.venue?.levels?.map((l) => l.name)).toEqual(['Luneta', 'Balcón']);
    // Rápido: una sola llamada, razonamiento bajo y system en caché.
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ proceso: 'ebt-mapa-plano', effort: 'low', cacheSystem: true, model: 'claude-sonnet-5-5' });
    expect(String(calls[0].user)).toMatch(/^La imagen mide 1000 x 1000 píxeles\./);
    // Lo que leyó vuelve para pintarlo sobre el plano.
    expect((r as { read?: { zones: unknown[] } }).read?.zones).toHaveLength(5);
    // Aforo estimado y dudas de la IA llegan como avisos.
    expect(r.warnings.join(' ')).toMatch(/Aforo estimado/);
    expect(r.warnings).toContain('No se lee el nombre del bloque del fondo.');
  });

  it('el aforo que escribe el admin manda sobre el de la IA', async () => {
    const { svc, calls } = makeService(planRead());
    const r = await svc.generate('v1', 'org1', { imageDataUrl: PNG, prompt: 'Aforo 2,400' });
    expect(r.totalCapacity).toBe(2400);
    expect(r.warnings.join(' ')).not.toMatch(/Aforo estimado/);
    expect(String(calls[0].user)).toContain('Aforo 2,400');
  });

  it('si la IA falla y hay texto, usa la descripción', async () => {
    const { svc } = makeService(new Error('sin respuesta'));
    const r = await svc.generate('v1', 'org1', { imageDataUrl: PNG, prompt: 'platea de 10 filas de 20' });
    expect(r.source).toBe('descripcion');
    expect(r.totalCapacity).toBeGreaterThan(0);
  });

  it('si la IA falla sin texto, lo dice claro', async () => {
    const { svc } = makeService(new Error('sin respuesta'));
    await expect(svc.generate('v1', 'org1', { imageDataUrl: PNG })).rejects.toThrow(/No se pudo leer el plano/);
  });

  it('guarda solo cuando se pide', async () => {
    const { svc, layouts } = makeService(planRead());
    await svc.generate('v1', 'org1', { imageDataUrl: PNG, save: true });
    expect(layouts.saveMap).toHaveBeenCalledTimes(1);
  });
});
