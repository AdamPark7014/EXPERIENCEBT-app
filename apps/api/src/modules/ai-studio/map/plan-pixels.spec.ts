import sharp from 'sharp';
import { generateFromPlan, sanitizePlanBrief } from '@boletera/venue-engine';
import { decodeImage, snapZones, visualMatch, type Pt, type SnapZone } from './plan-pixels';

/** Plano de prueba: dos bloques azules, uno rojo y un escenario negro. */
async function plan() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
    <rect width="400" height="400" fill="#fff"/>
    <rect x="120" y="10" width="160" height="30" fill="#000"/>
    <rect x="40" y="80" width="130" height="90" fill="#1f5fbf"/>
    <rect x="230" y="80" width="130" height="90" fill="#1f5fbf"/>
    <rect x="80" y="230" width="240" height="100" fill="#d01c2a"/>
  </svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
}

describe('plan-pixels', () => {
  it('encuentra cada bloque por su color aunque la IA solo haya marcado uno', async () => {
    const img = (await decodeImage(await plan()))!;
    expect(img).toBeTruthy();
    const k = img.width / 400;
    const box = (x: number, y: number, w: number, h: number): Pt[] =>
      ([[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as Pt[]).map(([a, b]) => [a * k, b * k]);
    const zones: SnapZone[] = [
      { name: 'Azul', color: '#1f5fbf', capacity: 200, seated: true, blocks: [box(44, 84, 120, 80)] },
      { name: 'Roja', color: '#d01c2a', capacity: 120, seated: true, blocks: [box(84, 232, 230, 96)] },
    ];
    const snapped = snapZones(img, zones, { x: 120 * k, y: 10 * k, width: 160 * k, height: 30 * k });
    expect(snapped[0]!.blocks).toHaveLength(2);
    expect(snapped[0]!.source).toBe('pixeles');
    const seen = (list: { blocks: Pt[][] }[]) =>
      visualMatch(img, list.map((z, i) => ({ color: zones[i]!.color!, blocks: z.blocks }))).score!;
    expect(seen(snapped)).toBeGreaterThan(0.9);
    expect(seen(zones)).toBeLessThan(0.8);
  });

  it('no toma como butacas los adornos del escenario y ubica la zona que cambió de color', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#fff"/>
      <rect x="120" y="10" width="4" height="30" fill="#1f5fbf"/><rect x="40" y="80" width="300" height="90" fill="#1f5fbf"/>
      <rect x="40" y="200" width="300" height="90" fill="#5a1040"/></svg>`;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const img = (await decodeImage(`data:image/png;base64,${png.toString('base64')}`))!;
    const k = img.width / 400;
    const zones: SnapZone[] = [
      { name: 'Azul', color: '#1f5fbf', capacity: 200, seated: true, blocks: [] },
      { name: 'General', color: '#85c39c', capacity: 900, seated: false, blocks: [] },
    ];
    const got = snapZones(img, zones, { x: 120 * k, y: 10 * k, width: 160 * k, height: 30 * k });
    expect(got[0]!.blocks).toHaveLength(1);
    expect(got[1]!.blocks).toHaveLength(1);
  });

  it('un tramado de puntos con un color que solo está en las orillas no parte la zona en migajas', async () => {
    const dots = Array.from({ length: 12 * 9 }, (_, i) => {
      const [x, y] = [45 + (i % 12) * 25, 85 + Math.floor(i / 12) * 25];
      return `<circle cx="${x}" cy="${y}" r="9" fill="#ff8800"/><rect x="${x + 11}" y="${y}" width="2" height="2" fill="#e05090"/>`;
    }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#fff"/>${dots}</svg>`;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const img = (await decodeImage(`data:image/png;base64,${png.toString('base64')}`))!;
    const k = img.width / 400;
    const box = ([[32, 72], [340, 72], [340, 300], [32, 300]] as Pt[]).map(([x, y]): Pt => [x * k, y * k]);
    const [got] = snapZones(img, [{ name: 'VIP', color: '#e05090', capacity: 300, seated: true, blocks: [box] }], null);
    expect(got!.source).toBe('ia');
    expect(got!.blocks).toEqual([box]);
  });

  it('una imagen que no se puede leer no truena: se queda con lo que dijo la IA', async () => {
    expect(await decodeImage('data:image/png;base64,iVBORw0KGgo=')).toBeNull();
  });
});

describe('plano fiel', () => {
  it('reparte el aforo exacto entre los bloques y conserva el color', () => {
    const brief = sanitizePlanBrief({
      faithful: true,
      aspect: 1,
      stage: { x: 300, y: 25, width: 400, height: 75 },
      zones: [
        {
          name: 'Azul', seated: true, capacity: 201, color: '#1f5fbf', points: [[100, 200], [425, 200], [425, 425], [100, 425]],
          blocks: [
            [[100, 200], [425, 200], [425, 425], [100, 425]],
            [[575, 200], [900, 200], [900, 425], [575, 425]],
          ],
        },
        { name: 'Pista', seated: false, capacity: 500, color: '#d01c2a', points: [[200, 575], [800, 575], [800, 825], [200, 825]] },
      ],
    }, 701)!;
    const mapData = generateFromPlan(brief);
    const azul = mapData.sections.filter((s) => s.slug.startsWith('azul'));
    expect(azul.map((s) => s.slug)).toEqual(['azul', 'azul~2']);
    expect(azul.reduce((n, s) => n + s.seats.length, 0)).toBe(201);
    expect(azul.every((s) => s.color?.toLowerCase() === '#1f5fbf')).toBe(true);
    expect(mapData.sections.find((s) => s.slug === 'pista')?.capacity).toBe(500);
    const ids = mapData.sections.flatMap((s) => s.seats.map((x) => x.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
