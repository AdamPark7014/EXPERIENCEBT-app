import * as THREE from 'three';
import { ANILLOS_RUEDO, corteRuedo, medidasRuedo, radioRuedo, rutaColiseo, tarimaRuedo } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import { mixHex } from '../theme';
import { suelo } from './aire';
import { cielo, escenarioAbierto, focos, gentes, guirnalda, luzPlena, mate, pon, rayos, rotulo, viendo } from './armado';
import { vano } from './entornos';
import { banda, gradas, pasillos } from './obra';
import { azar, barra, cajas, FESTEJA, PARADA, TONO, type Caja, type Lugar, type V3 } from './piezas';
import { porRumbo, vistaAnillo, type Contexto, type Plantilla3D } from './plantilla';

/** Plaza de toros, lienzo charro o palenque: arena redonda, barrera de madera, tendido y arquería. */

const luz = (y: number) => 1.02 - Math.min(0.2, Math.max(0, y - 2) * 0.014);

function arma(c: Contexto) {
  const { ficha, nombre, arte } = c;
  const g = new THREE.Group();
  const [uno, dos] = ficha.colores;
  const noche = ficha.momento !== 'tarde';
  const R = radioRuedo(ficha);
  const m = medidasRuedo(ficha);
  const [a] = ANILLOS_RUEDO(ficha) as [ReturnType<typeof ANILLOS_RUEDO>[0]];
  const palenque = ficha.centro === 'palenque';
  const concierto = ficha.centro === 'concierto';
  const n = noche ? 0.72 : 1;
  const l = (y: number) => luz(y) * n;

  g.add(cielo(noche ? 'noche' : 'tarde'));
  const campo = noche ? suelo('#3b3a36', '#4c4a43', '#2b2a28', 250, 26) : suelo('#a08a66', '#b8a27c', '#87734f', 250, 26);
  campo.position.y = -0.25;
  g.add(campo);

  // Arena rastrillada en círculos, con las dos rayas de cal.
  const arena = suelo('#c9a068', '#dcb67e', '#b48a54', R + 0.1, 3);
  arena.position.y = 0;
  g.add(arena);
  if (!concierto) for (const q of palenque ? [0.94] : [0.62, 0.7]) pon(g, new THREE.RingGeometry(R * q - 0.09, R * q + 0.09, 90).rotateX(-Math.PI / 2), luzPlena(noche ? '#d8d2c4' : '#f6f2e8'), [0, 0.02, 0]);
  // Callejón entre la barrera y el tendido.
  pon(g, new THREE.RingGeometry(R, R + a.d0 + 0.3, 90).rotateX(-Math.PI / 2), mate('#8d7352'), [0, 0.012, 0]);

  // Barrera de tablas: roja, con estribo blanco y su remate.
  const rojo = mixHex(uno, '#8c1c1c', 0.45);
  const alto = palenque ? 1 : 1.55;
  const b0 = rutaColiseo(m, 0);
  g.add(new THREE.Mesh(banda(b0, 0, alto), mate(rojo, noche ? 0.12 : 0)));
  g.add(new THREE.Mesh(banda(rutaColiseo(m, -0.06), 0.42, 0.54), luzPlena(noche ? '#d9d3c6' : '#f7f3ea')));
  g.add(new THREE.Mesh(banda(rutaColiseo(m, 0.02), alto - 0.02, alto + 0.1), mate('#f0e2c4')));
  const tablas: Caja[] = [];
  const nt = Math.round((Math.PI * 2 * R) / 1.6);
  for (let i = 0; i < nt; i++) {
    const t = (i / nt) * Math.PI * 2;
    tablas.push({ p: [Math.cos(t) * (R - 0.03), alto / 2, Math.sin(t) * (R - 0.03)], s: [0.1, alto + 0.14, 0.16], giro: -t, color: mixHex(rojo, '#2a0c0c', 0.45) });
  }
  // Burladeros.
  if (!palenque) for (let i = 0; i < 4; i++) {
    const t = Math.PI / 4 + (i * Math.PI) / 2;
    tablas.push({ p: [Math.cos(t) * (R - 0.75), 0.8, Math.sin(t) * (R - 0.75)], s: [0.14, 1.6, 2.1], giro: -t, color: rojo }, { p: [Math.cos(t) * (R - 0.84), 0.95, Math.sin(t) * (R - 0.84)], s: [0.04, 0.6, 0.6], giro: -t, color: '#f3ead6' });
  }
  g.add(cajas(new THREE.MeshLambertMaterial(), tablas));

  // Tendido de concreto encalado y su muro bajo.
  g.add(gradas(m, [a], l), ...pasillos(m, [a], l, () => false));
  g.add(new THREE.Mesh(banda(rutaColiseo(m, a.d0 - 0.06), 0, a.z0 + 0.62), mate(noche ? '#a58f70' : '#e8d5b0')));
  g.add(new THREE.Mesh(banda(rutaColiseo(m, a.d0 - 0.09), a.z0 + 0.5, a.z0 + 0.68), mate(dos, noche ? 0.25 : 0)));

  // Arquería que corona la plaza, con techo de teja y banderas.
  const fin = a.d0 + a.filas * a.fondo;
  const yf = a.z0 + (a.filas - 1) * a.alza;
  const RA = R + fin + 1.5;
  const luces: V3[] = [];
  if (!palenque) {
    pon(g, new THREE.RingGeometry(R + fin - 0.1, RA + 4.4, 90).rotateX(-Math.PI / 2), mate(noche ? '#8a7c69' : '#cbb999'), [0, yf, 0]);
    const na = Math.round((Math.PI * 2 * RA) / 4.4);
    const e = (Math.PI * 2 * RA) / na / 4.4;
    const arcos: Caja[] = [];
    const astas: Caja[] = [];
    const telas: Caja[] = [];
    for (let i = 0; i < na; i++) {
      const t = ((i + 0.5) / na) * Math.PI * 2;
      const [x, z] = [Math.cos(t), Math.sin(t)];
      arcos.push({ p: [x * RA, yf, z * RA], s: [e, 0.86, 1], giro: Math.PI / 2 - t });
      luces.push([x * (RA + 2), yf + 3, z * (RA + 2)]);
      if (i % 3 === 0) {
        astas.push(barra([x * RA, yf + 4.8, z * RA], [x * RA, yf + 9, z * RA], 0.09));
        telas.push({ p: [x * RA + 0.85, yf + 8.4, z * RA], s: [1.7, 1, 0.03], color: i % 2 ? uno : dos });
      }
    }
    g.add(cajas(mate(noche ? '#c9ae82' : '#f0dcb4', noche ? 0.14 : 0), arcos, vano()), cajas(mate('#e8e4da'), astas));
    const banderas = cajas(new THREE.MeshLambertMaterial(), telas);
    banderas.userData.sinSombra = true;
    g.add(banderas);
    g.add(new THREE.Mesh(banda(rutaColiseo({ ...m, r: m.r }, RA + 4.2 - R), yf - 0.1, yf + 5), mate(noche ? '#7a3a28' : '#c66a45', noche ? 0.1 : 0)));
    // Techo inclinado de teja.
    const techo = new THREE.CylinderGeometry(RA - 0.6, RA + 4.8, 1.5, 90, 1, true);
    pon(g, techo, mate(noche ? '#6d3323' : '#a94f31'), [0, yf + 5.45, 0]);
    g.add(new THREE.Mesh(banda(rutaColiseo(m, RA + 4.4 - R), -0.3, yf + 5), mate(noche ? '#8c5640' : '#d98f63')));
    g.add(focos(luces, '#ffc67a', 0.26, noche ? 2.8 : 0.3));
  } else {
    // Palenque bajo techo: velaria con luces y mamparas.
    g.add(new THREE.Mesh(banda(rutaColiseo(m, fin + 1.2), 0, yf + 6), mate(mixHex(uno, '#20141a', 0.72))));
    const cono = new THREE.ConeGeometry(R + fin + 2.4, 7, 48, 1, true);
    pon(g, cono, mate(mixHex(dos, '#33242a', 0.62), 0.1), [0, yf + 9.4, 0]);
    for (let i = 0; i < 16; i++) {
      const t = (i / 16) * Math.PI * 2;
      luces.push(...guirnalda([Math.cos(t) * (R + fin), yf + 6, Math.sin(t) * (R + fin)], [0, yf + 12, 0], 0.9, 1.3));
    }
    g.add(focos(luces, '#ffd48c', 0.16, 1.3));
  }

  const pantallas: THREE.MeshBasicMaterial[] = [];
  let anima: ((t: number) => void) | undefined;
  if (concierto) {
    const e = escenarioAbierto(c, tarimaRuedo(ficha), noche);
    g.add(e.grupo);
    pantallas.push(...e.pantallas);
    anima = e.anima;
  } else if (palenque) {
    // Escenario redondo al centro con cantante y mariachi.
    const q = R * 0.5;
    pon(g, new THREE.CylinderGeometry(q, q + 0.2, 0.9, 60), mate('#3a2118'), [0, 0.45, 0]);
    pon(g, new THREE.CylinderGeometry(q + 0.02, q + 0.02, 0.1, 60, 1, true), luzPlena('#ffd48c'), [0, 0.86, 0]);
    pon(g, new THREE.CircleGeometry(q, 60).rotateX(-Math.PI / 2), mate('#7a4a28'), [0, 0.91, 0]);
    gentes(g, c, FESTEJA, [{ x: 0, z: 0.5, y: 0.91, giro: Math.PI, luz: 1.5, tono: [TONO.blanco, 1, 0, 1] }]);
    gentes(g, c, PARADA, Array.from({ length: 9 }, (_, i): Lugar => {
      const t = Math.PI + (i / 8) * Math.PI;
      return { ...viendo(Math.cos(t) * q * 0.74, Math.sin(t) * q * 0.6, 0, 6, 0.91, 1.3), tono: [TONO.negro, i % 5, i % 4, 1] };
    }));
    const p: V3[] = Array.from({ length: 10 }, (_, i): V3 => [Math.cos((i / 10) * 6.283) * R * 0.8, yf + 6.4, Math.sin((i / 10) * 6.283) * R * 0.8]);
    g.add(focos(p, '#fff2d6', 0.3, 2.4));
    const h = rayos(g, p.map((k, i) => ({ p: k, largo: yf + 6, ancho: 1.5, rx: -k[2] * 0.045, rz: k[0] * 0.045, color: i % 2 ? uno : dos })), 0.42);
    const giro = h.map((o) => o.rotation.z);
    anima = (t) => h.forEach((o, i) => (o.rotation.z = giro[i]! + Math.sin(t * 0.6 + i) * 0.08));
    const mat = new THREE.MeshBasicMaterial({ map: arte, toneMapped: false });
    pantallas.push(mat);
    for (let i = 0; i < 4; i++) {
      const t = (i * Math.PI) / 2 + Math.PI / 4;
      const w = Math.min(6.4, R * 0.75);
      pon(g, new THREE.BoxGeometry(w + 0.3, (w * 9) / 16 + 0.3, 0.2), mate('#101218'), [Math.cos(t) * w * 0.62, yf + 5.2, Math.sin(t) * w * 0.62], Math.PI / 2 - t);
      pon(g, new THREE.PlaneGeometry(w, (w * 9) / 16), mat, [Math.cos(t) * (w * 0.62 + 0.12), yf + 5.2, Math.sin(t) * (w * 0.62 + 0.12)], Math.PI / 2 - t);
    }
  } else {
    // Corrida: matador con capote al centro y su cuadrilla.
    const oro: Lugar['tono'] = [TONO.uno, 1, 0, TONO.pantUno];
    gentes(g, c, PARADA, [{ ...viendo(1.6, 0.8, 5, 2, 0, 1.25), tono: oro }, { ...viendo(R * 0.5, -R * 0.46, 1, 0, 0, 1.1), tono: [TONO.dos, 2, 1, TONO.pantDos] }, { ...viendo(-R * 0.56, R * 0.4, 1, 0, 0, 1.1), tono: [TONO.negro, 0, 1, 1] }]);
    const capa = new THREE.CircleGeometry(1.25, 20, Math.PI * 1.05, Math.PI * 0.9);
    pon(g, capa, mate('#e0418a'), [2.5, 1.35, 1.1], -0.5);
    // Toro: cuerpo, morrillo, cabeza, patas y astas.
    const T = 5.4;
    const negro = '#1b1614';
    const toro: Caja[] = [];
    for (const [x, z] of [[-0.75, -0.24], [-0.75, 0.24], [0.75, -0.24], [0.75, 0.24]] as const) toro.push(barra([T + x, 0, 2 + z], [T + x, 0.85, 2 + z], 0.17, negro));
    toro.push(barra([T - 1.35, 1.25, 1.8], [T - 1.6, 1.62, 1.55], 0.07, '#efe6d2'), barra([T - 1.35, 1.25, 2.2], [T - 1.6, 1.62, 2.45], 0.07, '#efe6d2'), barra([T + 1.1, 1.3, 2], [T + 1.42, 0.5, 2.1], 0.06, negro));
    g.add(cajas(new THREE.MeshLambertMaterial(), toro));
    const bola = new THREE.SphereGeometry(1, 22, 16);
    const piel = mate(negro);
    for (const [x, y, sx, sy, sz] of [[0.1, 1.06, 1.15, 0.4, 0.36], [-0.55, 1.2, 0.6, 0.42, 0.36], [-1.28, 1.12, 0.36, 0.22, 0.2]] as const) pon(g, bola, piel, [T + x, y, 2]).scale.set(sx, sy, sz);
  }

  // Rótulo de la plaza sobre la arquería, de los dos lados.
  if (!palenque) {
    const t = rotulo(nombre, mixHex(uno, '#1a0d0a', 0.25), '#ffffff', 8);
    const w = Math.min(20, R * 0.95);
    for (const s of concierto ? [1] : [-1, 1]) {
      const z = s * (RA - 0.9);
      // Sin sombra: suelto en la arena, su cuadro parecería un error.
      pon(g, new THREE.BoxGeometry(w + 0.5, w / 8 + 0.4, 0.3), mate('#e8cf9a', noche ? 0.2 : 0), [0, yf + 5.2, z]).userData.sinSombra = true;
      pon(g, new THREE.PlaneGeometry(w, w / 8), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), [0, yf + 5.2, z - s * 0.17], s > 0 ? Math.PI : 0);
    }
    // Torres de luz.
    const poste: Caja[] = [];
    const foco: V3[] = [];
    const r = azar(5);
    for (let i = 0; i < 4; i++) {
      const t = Math.PI / 4 + (i * Math.PI) / 2;
      const [x, z] = [Math.cos(t) * (RA + 6), Math.sin(t) * (RA + 6)];
      const h = yf + 17;
      poste.push(barra([x, 0, z], [x, h, z], 0.5, '#7a828e'), { p: [x, h, z], s: [5, 2.6, 0.3], giro: Math.PI / 2 - t, color: '#3a404a' });
      for (let k = 0; k < 8; k++) foco.push([x - Math.sin(t) * ((k % 4) - 1.5) * 1.15 - Math.cos(t) * 0.3, h + (k < 4 ? 0.6 : -0.6) + r() * 0.01, z + Math.cos(t) * ((k % 4) - 1.5) * 1.15 - Math.sin(t) * 0.3]);
    }
    const torres = cajas(new THREE.MeshLambertMaterial(), poste);
    torres.userData.sinSombra = true;
    g.add(torres, focos(foco, '#fffaf0', 0.7, noche ? 7 : 1.2));
  }
  return { grupo: g, pantallas, anima };
}

export function ruedo(ficha: FichaRecinto): Plantilla3D {
  const m = medidasRuedo(ficha);
  const R = m.A;
  const [a] = ANILLOS_RUEDO(ficha) as [ReturnType<typeof ANILLOS_RUEDO>[0]];
  const fin = a.d0 + a.filas * a.fondo;
  const yf = a.z0 + a.filas * a.alza;
  const noche = ficha.momento !== 'tarde';
  const concierto = ficha.centro === 'concierto';
  const palenque = ficha.centro === 'palenque';
  const T = tarimaRuedo(ficha);
  return {
    arma,
    luz,
    trozo: porRumbo(28, 1e3),
    vista: vistaAnillo(m, {
      casa: concierto ? { a: Math.PI / 2 - 0.4, k: 0.72, h: 5.4 } : { a: 0.95, k: palenque ? 0.8 : 0.86, h: palenque ? 3.6 : 6.4 },
      llega: { a: concierto ? Math.PI / 2 + 0.3 : 1.6, k: 1, h: 8 },
      frente: concierto ? 1.5 : undefined,
      d: [-R * 0.3, fin - 0.4],
      piso: [1.4, a.alza / a.fondo],
      tope: palenque ? yf + 4.6 : yf + 8,
      alto: [2.2, palenque ? 5 : 10],
      meta: (c, s) => (concierto ? [-c * 2, 4, T.y * 0.75] : [-c * R * 0.12, 1.6, -s * R * 0.12]),
      horiz: 1.24,
    }),
    mira: concierto ? [0, 5, T.y + 3] : [0, 1.6, 0],
    tipico: (p, q) => Math.abs(p.y - q.y) + Math.abs(Math.atan2(p.z, Math.abs(p.x)) - 1.1) * 8 + (p.x < 0 ? 0.5 : 0) + (p.z < corteRuedo(ficha) + 4 ? 40 : 0),
    tapa: concierto ? { y: T.ancho * 0.29, z: T.y + 1, w: T.ancho * 0.33, h: T.ancho * 0.19 } : palenque ? { y: yf + 5, z: 0, w: 5, h: 2.4 } : { y: 1.4, z: 0, w: 5, h: 2 },
    luces: palenque
      ? { cielo: ['#ffe9cf', '#6a4a3a', 1.7], sol: [[6, 26, 10], 1.5, '#ffe6bd'], relleno: [[-14, 20, -10], 0.9, mixHex(ficha.colores[0], '#ffffff', 0.5)] }
      : noche
        ? { cielo: ['#c5cbea', '#5e4c3c', 1.9], sol: [[18, 40, 22], 1.7, '#fff1d8'], relleno: [[-20, 30, -20], 1, mixHex(ficha.colores[0], '#ffffff', 0.55)] }
        : { cielo: ['#e6ecff', '#9a7a52', 1.9], sol: [[-46, 40, 26], 2.6, '#ffd9a6'], relleno: [[30, 34, -20], 0.8, '#d9e4ff'] },
    fondo: palenque ? '#140d0f' : noche ? '#0b1026' : '#e2ab8c',
    silla: 'butaca',
  };
}
