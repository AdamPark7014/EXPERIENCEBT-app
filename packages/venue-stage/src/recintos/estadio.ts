import * as THREE from 'three';
import { ANILLOS_ESTADIO, CAMPO, medidasEstadio, rutaColiseo, TARIMA_ESTADIO } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import { cielo, escenarioAbierto, focos, gentes, luzPlena, Malla, mate, pon, viendo } from './armado';
import { cinta, lienzo, sombra, tex } from './lienzos';
import { banda, gradas, pasillos } from './obra';
import { azar, barra, cajas, CORRE, DEFIENDE, PARADA, SENTADA, TONO, type Caja, type Lugar, type V3 } from './piezas';
import { porRumbo, vistaAnillo, type Contexto, type Plantilla3D } from './plantilla';

/** Estadio de futbol con dos anillos y visera; también para conciertos grandes. */

/** Pasto con franjas de corte y líneas reglamentarias. */
function pasto(largo: number, ancho: number, lineas: boolean): THREE.Texture {
  const E = 17;
  const { c, g } = lienzo(largo * E, ancho * E);
  const r = azar(9);
  g.fillStyle = '#33652f';
  g.fillRect(0, 0, c.width, c.height);
  const paso = 5.25 * E;
  const cero = ((largo - CAMPO[0]) / 2) * E;
  for (let i = -2; i < 24; i++) {
    g.fillStyle = i % 2 ? '#3f7538' : '#31632d';
    g.fillRect(cero + i * paso, 0, paso, c.height);
  }
  // Pasto fino y manchas suaves de uso.
  const grano = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < grano.data.length; i += 4) {
    const q = (r() - 0.5) * 20;
    grano.data[i]! += q;
    grano.data[i + 1]! += q * 1.2;
    grano.data[i + 2]! += q * 0.7;
  }
  g.putImageData(grano, 0, 0);
  for (let i = 0; i < 70; i++) {
    const [x, y, q] = [r() * c.width, r() * c.height, 50 + r() * 160];
    const d = g.createRadialGradient(x, y, 0, x, y, q);
    d.addColorStop(0, i % 2 ? 'rgba(150,160,80,.07)' : 'rgba(12,40,12,.09)');
    d.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = d;
    g.fillRect(x - q, y - q, q * 2, q * 2);
  }
  if (!lineas) return tex(c);
  g.translate(c.width / 2, c.height / 2);
  g.scale(E, E);
  g.strokeStyle = g.fillStyle = 'rgba(255,255,255,.95)';
  g.lineWidth = 0.17;
  const [L, A] = CAMPO;
  g.strokeRect(-L / 2, -A / 2, L, A);
  g.beginPath();
  g.moveTo(0, -A / 2);
  g.lineTo(0, A / 2);
  g.stroke();
  const arco = (x: number, y: number, q: number, a = 0, b = Math.PI * 2) => (g.beginPath(), g.arc(x, y, q, a, b), g.stroke());
  arco(0, 0, 9.15);
  g.beginPath();
  g.arc(0, 0, 0.25, 0, 7);
  g.fill();
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    g.strokeRect(L / 2 - 16.5, -20.16, 16.5, 40.32);
    g.strokeRect(L / 2 - 5.5, -9.16, 5.5, 18.32);
    g.beginPath();
    g.arc(L / 2 - 11, 0, 0.22, 0, 7);
    g.fill();
    arco(L / 2 - 11, 0, 9.15, Math.PI - 0.925, Math.PI + 0.925);
    arco(L / 2, -A / 2, 1, Math.PI / 2, Math.PI);
    arco(L / 2, A / 2, 1, Math.PI, Math.PI * 1.5);
    g.restore();
  }
  return tex(c);
}

const luz = (y: number) => 1.04 - Math.min(0.26, Math.max(0, y - 1) * 0.012);

function arma(c: Contexto): { grupo: THREE.Group; pantallas: THREE.MeshBasicMaterial[]; anima?: (t: number, dt: number) => void } {
  const { ficha, nombre, arte } = c;
  const g = new THREE.Group();
  const m = medidasEstadio(ficha.centro);
  const [uno, dos] = ficha.colores;
  const noche = ficha.momento !== 'tarde';
  const futbol = ficha.centro === 'futbol';
  const [bajo, alto] = ANILLOS_ESTADIO;
  const frente = TARIMA_ESTADIO.y + TARIMA_ESTADIO.fondo;
  g.add(cielo(noche ? 'noche' : 'tarde'));
  pon(g, new THREE.CircleGeometry(250, 48).rotateX(-Math.PI / 2), mate(noche ? '#1a1d25' : '#6d6a63'), [0, -0.4, 0]);
  pon(g, new THREE.PlaneGeometry(m.A * 2 + 6, m.B * 2 + 6).rotateX(-Math.PI / 2), mate('#2c313a'), [0, -0.03, 0]);
  // Campo.
  const [largo, ancho] = [CAMPO[0] + 9, CAMPO[1] + 7];
  const campo = new THREE.PlaneGeometry(largo, ancho).rotateX(-Math.PI / 2);
  if (!futbol) campo.rotateY(Math.PI / 2);
  pon(g, campo, new THREE.MeshLambertMaterial({ map: pasto(largo, ancho, futbol) }), [0, 0, 0]);

  g.add(gradas(m, ANILLOS_ESTADIO, luz), ...pasillos(m, ANILLOS_ESTADIO, luz, (z) => !futbol && z < frente - 2));

  // Vallas de publicidad: el nombre del evento alrededor del campo.
  const led = cinta(uno, nombre, 26);
  g.add(new THREE.Mesh(banda(rutaColiseo(m, -1.6), 0, 0.95), new THREE.MeshBasicMaterial({ map: led, side: THREE.DoubleSide, toneMapped: false })));
  g.add(new THREE.Mesh(banda(rutaColiseo(m, -0.08), 0, 1.75), mate(dos)));
  g.add(new THREE.Mesh(banda(rutaColiseo(m, -0.1), 1.68, 1.78), luzPlena('#f1f3f6')));
  // Entre anillos: palcos con luz tibia y su cinta.
  const y1 = bajo.z0 + bajo.filas * bajo.alza - 0.4;
  g.add(new THREE.Mesh(banda(rutaColiseo(m, 17), y1, alto.z0), mate('#20242d')));
  g.add(new THREE.Mesh(banda(rutaColiseo(m, 16.9), y1 + 0.5, y1 + 1.5), new THREE.MeshBasicMaterial({ color: noche ? '#c99a5c' : '#5d6f86', side: THREE.DoubleSide })));
  const led2 = cinta(uno, nombre, 22);
  g.add(new THREE.Mesh(banda(rutaColiseo(m, 16.4), alto.z0 - 1.35, alto.z0 - 0.15), new THREE.MeshBasicMaterial({ map: led2, side: THREE.DoubleSide, toneMapped: false })));
  g.add(new THREE.Mesh(banda(rutaColiseo(m, 16.5), alto.z0 - 0.15, alto.z0 + 0.8), new THREE.MeshBasicMaterial({ color: '#a9bad0', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })));

  // Muro de atrás y visera de lona sobre costillas.
  const fondo = 33.4;
  g.add(new THREE.Mesh(banda(rutaColiseo(m, fondo), 20, 27.6), mate(noche ? '#2a2f3a' : '#c4c8cf')));
  const visera = new Malla();
  const abierto = (p: { y: number }) => futbol || p.y > TARIMA_ESTADIO.y - 6;
  const [a, b] = [rutaColiseo(m, 13), rutaColiseo(m, fondo + 3)];
  const Y = [29.4, 27.4];
  a.forEach((p, i) => {
    const q = a[(i + 1) % a.length]!;
    const [P, Q] = [b[i]!, b[(i + 1) % b.length]!];
    if (!abierto(p) || !abierto(q)) return;
    const claro = noche ? 0.55 : 1;
    visera.cuadro([p.x, Y[0]!, p.y], [q.x, Y[0]!, q.y], [Q.x, Y[1]!, Q.y], [P.x, Y[1]!, P.y], '#dfe4ea', [claro, claro, claro * 0.62, claro * 0.62]);
  });
  g.add(visera.malla());
  const orilla = a.filter(abierto);
  const costillas: Caja[] = [];
  const lamparas: V3[] = [];
  const largoA = a.map((p, i) => Math.hypot(a[(i + 1) % a.length]!.x - p.x, a[(i + 1) % a.length]!.y - p.y));
  let resto = 0;
  a.forEach((p, i) => {
    const q = a[(i + 1) % a.length]!;
    const [P, Q] = [b[i]!, b[(i + 1) % b.length]!];
    for (; resto < largoA[i]!; resto += 7.4) {
      const t = resto / largoA[i]!;
      const x = p.x + (q.x - p.x) * t;
      const z = p.y + (q.y - p.y) * t;
      if (!abierto({ y: z })) continue;
      const X = P.x + (Q.x - P.x) * t;
      const Z = P.y + (Q.y - P.y) * t;
      costillas.push(barra([x, Y[0]! - 0.25, z], [X, Y[1]! - 0.25, Z], 0.34), barra([x, Y[0]! - 1.7, z], [X, Y[1]! - 0.3, Z], 0.2), barra([x, Y[0]! - 1.7, z], [x, Y[0]! - 0.2, z], 0.16));
      lamparas.push([x, Y[0]! - 1.85, z]);
    }
    resto -= largoA[i]!;
  });
  g.add(cajas(new THREE.MeshLambertMaterial({ color: noche ? '#8b94a3' : '#f0f2f5' }), costillas));
  if (futbol) g.add(new THREE.Mesh(banda(orilla, Y[0]! - 0.1, Y[0]! + 0.35), luzPlena(uno)));
  if (noche) g.add(focos(lamparas, '#ffffff', 1.1, 9));

  const pantallas: THREE.MeshBasicMaterial[] = [];
  if (!futbol) {
    const e = escenarioAbierto(c, TARIMA_ESTADIO, noche);
    g.add(e.grupo);
    // Mantas que cubren el pasto.
    pon(g, new THREE.PlaneGeometry(66, 98).rotateX(-Math.PI / 2), mate('#2a2e37'), [0, 0.02, 5]);
    return { grupo: g, pantallas: e.pantallas, anima: (t, dt) => (e.anima(t), (led.offset.x -= dt * 0.03), (led2.offset.x -= dt * 0.03)) };
  }

  // Pantallas en las cabeceras.
  const mat = new THREE.MeshBasicMaterial({ map: arte, toneMapped: false });
  pantallas.push(mat);
  for (const s of [-1, 1]) {
    pon(g, new THREE.BoxGeometry(0.8, 8.2, 14.2), mate('#101218'), [s * (m.A + 22), 24.2, 0]);
    pon(g, new THREE.PlaneGeometry(13.6, 7.65), mat, [s * (m.A + 21.55), 24.2, 0], -s * (Math.PI / 2));
  }
  // Porterías con su red.
  const blanco: Caja[] = [];
  const red: Caja[] = [];
  for (const s of [-1, 1]) {
    const x = s * (CAMPO[0] / 2);
    const X = x + s * 2.1;
    for (const z of [-3.66, 3.66]) {
      blanco.push(barra([x, 0, z], [x, 2.44, z], 0.13), barra([x, 2.44, z], [X, 1.9, z], 0.05), barra([X, 0, z], [X, 1.9, z], 0.05));
      for (let i = 1; i < 5; i++) red.push(barra([x, (2.44 * i) / 5, z], [X, (1.9 * i) / 5, z], 0.02));
    }
    blanco.push(barra([x, 2.44, -3.66], [x, 2.44, 3.66], 0.13), barra([X, 1.9, -3.66], [X, 1.9, 3.66], 0.05));
    for (let z = -3.4; z < 3.6; z += 0.4) red.push(barra([X, 0, z], [X, 1.9, z], 0.02), barra([x, 2.44, z], [X, 1.9, z], 0.02));
    for (let y = 0.3; y < 1.9; y += 0.4) red.push(barra([X, y, -3.66], [X, y, 3.66], 0.02));
    for (const z of [-CAMPO[1] / 2, CAMPO[1] / 2]) blanco.push(barra([x, 0, z], [x, 1.6, z], 0.05), { p: [x + 0.25, 1.42, z], s: [0.45, 0.32, 0.02], color: dos });
  }
  g.add(cajas(new THREE.MeshLambertMaterial({ emissive: '#555555' }), blanco.map((k) => ({ ...k, color: k.color ?? '#ffffff' }))));
  g.add(cajas(new THREE.MeshBasicMaterial({ color: '#dfe6ee', transparent: true, opacity: 0.4, depthWrite: false }), red));

  // Una jugada por la banda derecha: 11 contra 11 y el árbitro.
  const balon: [number, number] = [21, 13];
  const viste = (t: number, p: number) => (l: Lugar): Lugar => ({ ...l, luz: 1.15, escala: 1.02, tono: [t, Math.floor(c.r() * 5), Math.floor(c.r() * 4), p] });
  const local = viste(TONO.uno, TONO.pantBlanco);
  const visita = viste(TONO.dos, TONO.pantDos);
  const a1: Array<[number, number]> = [[21.8, 12.2], [30, 2], [27, -14], [14, 4], [9, 20], [4, -8], [-12, 14], [-15, -4], [-13, -20], [-18, 5]];
  const d1: Array<[number, number]> = [[23.6, 14.4], [32.5, 4], [30, -10], [18, 7], [36, 12], [36, -3], [17, -12], [7, 1], [3, 15], [-3, -16]];
  const L = a1.map(([x, z]) => local(viendo(x, z, ...balon, 0.02)));
  const V = d1.map(([x, z]) => visita(viendo(x, z, ...balon, 0.02)));
  const porteros = [viendo(-47, 1, ...balon, 0.02), viendo(50, 2.4, ...balon, 0.02)].map((l) => ({ ...l, tono: [TONO.negro, 1, 0, 1] as Lugar['tono'] }));
  gentes(g, c, CORRE, [...L.slice(0, 5), ...V.slice(0, 4)], 'equipo');
  gentes(g, c, DEFIENDE, [...V.slice(4, 7), ...porteros], 'equipo');
  gentes(g, c, PARADA, [...L.slice(5), ...V.slice(7)], 'equipo');
  gentes(g, c, PARADA, [{ ...viendo(15, 15, ...balon, 0.02), tono: [TONO.negro, 2, 0, 1] }]);
  const suelo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sombra(), transparent: true, depthWrite: false }), 24);
  [...L, ...V, ...porteros].forEach((l, i) => suelo.setMatrixAt(i, new THREE.Matrix4().makeTranslation(l.x, 0.03, l.z)));
  suelo.renderOrder = 2;
  g.add(suelo);
  pon(g, new THREE.SphereGeometry(0.15, 16, 12), mate('#ffffff', 0.3), [balon[0], 0.17, balon[1]]);
  // Bancas techadas.
  for (const s of [-1, 1]) {
    pon(g, new THREE.BoxGeometry(9, 0.45, 0.5), mate('#22262e'), [s * 12, 0.23, -37.1]);
    pon(g, new THREE.CylinderGeometry(1.5, 1.5, 9.4, 14, 1, true, Math.PI, Math.PI / 2).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#b9c8d8', transparent: true, opacity: 0.45, side: THREE.DoubleSide }), [s * 12, 0.6, -36.6]);
    gentes(g, c, SENTADA, Array.from({ length: 9 }, (_, i) => ({ x: s * 12 - 3.8 + i * 0.95, y: 0, z: -37.1, giro: Math.PI, luz: 0.95, tono: [s < 0 ? TONO.uno : TONO.dos, i % 5, i % 4, 1] as Lugar['tono'] })), 'equipo', false);
  }
  return { grupo: g, pantallas, anima: (_, dt) => ((led.offset.x -= dt * 0.03), (led2.offset.x -= dt * 0.03)) };
}

export function estadio(ficha: FichaRecinto): Plantilla3D {
  const m = medidasEstadio(ficha.centro);
  const futbol = ficha.centro === 'futbol';
  const noche = ficha.momento !== 'tarde';
  return {
    arma,
    luz,
    trozo: porRumbo(44, ANILLOS_ESTADIO[1].z0 - 0.2),
    vista: vistaAnillo(m, {
      casa: futbol ? { a: 0.98, k: 0.74, h: 6.6 } : { a: Math.PI / 2 - 0.42, k: 0.66, h: 7 },
      llega: { a: futbol ? 1.6 : Math.PI / 2 + 0.3, k: 1, h: 9 },
      frente: futbol ? undefined : 1.5,
      d: [-14, 28],
      piso: [1.7, 0.68],
      tope: 21.5,
      alto: [3, 13],
      meta: (c, s) => (futbol ? [-c * 14, 2.5, -s * 9] : [-c * 4, 7, -44]),
      horiz: 1.2,
    }),
    mira: futbol ? [4, 1, 0] : [0, 10, TARIMA_ESTADIO.y + 4],
    // Media altura, cerca de media cancha y un poco de lado.
    tipico: (a, q) => Math.abs(a.y - q.y) + Math.abs(Math.atan2(a.z, Math.abs(a.x)) - (futbol ? 1.2 : 1.05)) * 12 + (a.x < 0 ? 0.5 : 0) + (a.z < 0 ? 40 : 0),
    tapa: futbol ? { y: 24, z: -500, w: 1, h: 1 } : { y: 12, z: TARIMA_ESTADIO.y + 1, w: 15, h: 8 },
    luces: noche
      ? { cielo: ['#dbe6ff', '#4a5a4a', 1.9], sol: [[20, 60, 20], 1.9, '#ffffff'], relleno: [[-30, 50, -20], 1.1, '#dfe8ff'] }
      : { cielo: ['#dbe8ff', '#6d7a58', 2], sol: [[-60, 42, 30], 2.5, '#ffd9ae'], relleno: [[30, 50, -30], 0.8, '#cfe0ff'] },
    fondo: noche ? '#0a1024' : '#a9bdd6',
    silla: 'butaca',
  };
}
