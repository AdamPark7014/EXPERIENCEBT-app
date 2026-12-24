import { avisoDeArte, conEncuadre, leerEncuadre, posicionDe, recorteDe, type ArteLeido } from '@boletera/shared';
import sharp from 'sharp';
import { pageAssets, readPageState } from '../../tenant/storefront-page.service';
import { interpretarArte, medirArte } from './arte';

const arte = (o: Partial<ArteLeido>): ArteLeido => ({ x: 50, y: 50, tipo: 'foto', caras: [], ancho: 1920, alto: 1280, usd: 0, por: 'ia', ...o });

describe('arte del evento', () => {
  it('pasa píxeles a porcentajes y centra el foco en la cara principal', () => {
    const r = interpretarArte({ tipo: 'foto', caras: [{ x1: 600, y1: 100, x2: 800, y2: 300 }], foco: { x: 10, y: 10 } }, 1000, 500);
    expect(r).toEqual({ x: 70, y: 40, tipo: 'foto', caras: [{ x: 60, y: 20, w: 20, h: 40 }] });
  });

  it('aguanta respuestas rotas sin inventar caras', () => {
    expect(interpretarArte(null, 100, 100)).toEqual({ x: 50, y: 50, tipo: 'foto', caras: [] });
    expect(interpretarArte({ caras: [{ x1: 9, y1: 9, x2: 2, y2: 2 }, null] }, 100, 100).caras).toEqual([]);
    expect(interpretarArte({ foco: { x: 500, y: -4 } }, 100, 100)).toMatchObject({ x: 100, y: 0 });
  });

  it('el encuadre viaja en la URL y vuelve igual', () => {
    const e = { x: 62, y: 30, tipo: 'cartel' as const, color: 'b3131b' };
    expect(leerEncuadre(conEncuadre('/a.webp', e))).toEqual({ src: '/a.webp', conocido: true, ...e });
    expect(leerEncuadre('/a.webp#otro')).toMatchObject({ src: '/a.webp', conocido: false, x: 50, y: 50 });
    expect(posicionDe(e)).toBe('68% 20%');
  });

  it('el recorte siempre contiene el punto de foco', () => {
    for (const x of [0, 13, 50, 88, 100])
      for (const caja of [0.5, 0.75, 1.6, 2.4]) {
        const r = recorteDe({ x, y: x }, 1.5, caja);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(100.001);
        expect(r.x).toBeLessThanOrEqual(x);
        expect(r.x + r.w).toBeGreaterThanOrEqual(x - 0.001);
      }
  });

  it('avisa si corta la cara o si la imagen no alcanza', () => {
    const cara = { x: 80, y: 20, w: 12, h: 20 };
    expect(avisoDeArte(arte({ x: 86, y: 30, caras: [cara] }), { proporcion: 0.5, ancho: 1080 })).toBeNull();
    expect(avisoDeArte(arte({ x: 10, y: 30, caras: [cara] }), { proporcion: 0.5, ancho: 1080 })).toBe('Corta la cara principal');
    expect(avisoDeArte(arte({ ancho: 600, alto: 400 }), { proporcion: 1.6, ancho: 1600 })).toBe('Se verá borrosa');
  });

  it('las imágenes públicas llevan su encuadre y una ficha vieja sin arte sigue igual', () => {
    const state = readPageState({ storefrontPage: { photos: [{ url: '/p.jpg', addedAt: '' }], arte: { '/p.jpg': arte({ x: 20 }), '/x': { x: 'no' } } } });
    expect(Object.keys(state.arte)).toEqual(['/p.jpg']);
    expect(pageAssets('/c.jpg', state)).toEqual({ cover: '/c.jpg', 'photo:0': '/p.jpg#foco=20,50&tipo=foto&px=1920x1280' });
    expect(readPageState({ storefrontPage: { photos: [] } }).arte).toEqual({});
  });

  it('mide tamaño real y saca el color de las orillas', async () => {
    const png = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#b3131b' } }).png().toBuffer();
    const m = await medirArte(png);
    expect([m.ancho, m.alto, m.color, m.w, m.h]).toEqual([1200, 1600, 'b3131b', 672, 896]);
  });
});
