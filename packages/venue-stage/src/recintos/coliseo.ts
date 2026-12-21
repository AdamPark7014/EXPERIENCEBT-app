import { ANILLOS, ESCENARIO, medidasColiseo } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import * as THREE from 'three';
import { mixHex } from '../theme';
import { centro } from './centro';
import { luzEn, obra } from './obra';
import { azar } from './piezas';
import { porRumbo, vistaAnillo, type Plantilla3D } from './plantilla';

/** Coliseo techado de dos anillos: basquetbol, box o concierto. */
export function coliseo(ficha: FichaRecinto): Plantilla3D {
  const concierto = ficha.centro === 'concierto';
  const box = ficha.centro === 'box';
  const casa = concierto ? { a: Math.PI / 2 - 0.36, k: 0.36, h: 4.4 } : box ? { a: 0.8, k: 0.24, h: 5.6 } : { a: 0.72, k: 0.55, h: 5.2 };
  const rumbo = concierto ? Math.PI / 2 - 0.5 : 1.15;
  return {
    arma: (c) => {
      const grupo = new THREE.Group();
      const o = obra(ficha, c.nombre, c.arte);
      const medio = centro(ficha, c.gl, c.gente, c.nombre, c.arte, azar(3));
      grupo.add(o.grupo, medio);
      const pantalla = (medio.getObjectByName('pantalla') as THREE.Mesh | undefined)?.material as THREE.MeshBasicMaterial | undefined;
      return {
        grupo,
        pantallas: [o.marcador, pantalla].filter((m): m is THREE.MeshBasicMaterial => !!m),
        anima: (_, dt) => (o.cinta.offset.x -= dt * 0.05),
      };
    },
    luz: luzEn,
    trozo: porRumbo(28, ANILLOS[1].z0 - 0.2),
    vista: vistaAnillo(medidasColiseo(ficha.centro), {
      casa,
      llega: { a: casa.a + 0.55, k: 1, h: 6.5 },
      frente: concierto ? 1.75 : undefined,
      d: [-3, 21.5],
      piso: [0.9, 0.62],
      tope: 17.4,
      alto: [2.4, 8],
      meta: (c, s, k) => (concierto ? [-c * 2, 4.2, -11] : [-c * 4, 2.6 + k * 1.1, -s * 3]),
    }),
    mira: concierto ? [0, 4.4, ESCENARIO.y + 3] : box ? [0, 2.2, 0] : [-2.5, 3, 0],
    // Media altura de la zona, en diagonal a la cancha como en la foto de un partido.
    tipico: (a, m) => Math.abs(a.y - m.y) + Math.abs(Math.atan2(a.z, Math.abs(a.x)) - rumbo) * 6 + (a.x < 0 ? 0.5 : 0),
    tapa: concierto ? { y: ESCENARIO.alto + 5.6, z: ESCENARIO.y + 1, w: 7.6, h: 3.8 } : { y: 11.6, z: 0, w: 4.4, h: 2.4 },
    luces: concierto
      ? { cielo: ['#c3c9ee', '#6a5a78', 2.3], sol: [[10, 26, 8], 1.3, mixHex(ficha.colores[0], '#ffffff', 0.45)], relleno: [[-14, 22, -10], 1.3, mixHex(ficha.colores[1], '#ffffff', 0.4)] }
      : { cielo: ['#dfe8ff', '#6b5a4c', 2.1], sol: [[10, 26, 8], 2.1, '#fff4e4'], relleno: [[-14, 22, -10], 1, '#e6edff'] },
    fondo: '#07080b',
    silla: 'butaca',
  };
}
