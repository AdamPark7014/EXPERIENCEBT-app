import { generateEventMap, type EventZoneInput } from '@boletera/venue-engine';

/** Controles para mover el recinto fuera de la app (revisión en el teléfono). Usa el mismo puente que las apps. */
type Caso = { nombre: string; evento: string; centro: string; colores: [string, string]; zonas: Array<[string, string, number, boolean, EventZoneInput['position']]> };
const CASOS: Caso[] = [
  { nombre: 'Básquet', evento: 'Final de Liga', centro: 'basquet', colores: ['#1f4fd8', '#f2542d'], zonas: [['cancha', 'Cancha', 300, true, 'front'], ['preferente', 'Preferente', 1800, true, 'center'], ['general', 'General', 4000, true, 'balcony']] },
  { nombre: 'Box', evento: 'Noche de Campeones', centro: 'box', colores: ['#e0272f', '#f2b233'], zonas: [['ringside', 'Ringside', 380, true, 'front'], ['preferente', 'Preferente', 1800, true, 'center'], ['general', 'General', 3000, true, 'back']] },
  { nombre: 'Concierto', evento: 'Noche Neón', centro: 'concierto', colores: ['#8b3dff', '#ff3d9a'], zonas: [['oro', 'Pista Oro', 500, false, 'front'], ['pista', 'Pista General', 1500, false, 'center'], ['baja', 'Grada baja', 2000, true, 'back'], ['alta', 'Grada alta', 3000, true, 'balcony']] },
];
type Recinto = { cargar: (e: unknown) => void; ver: (o: string | null) => void; girar: (s: number) => void; acercar: (f: number) => void; inicio: () => void };
const R = () => (window as unknown as { recinto: Recinto }).recinto;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let caso = CASOS[0]!;
let sentado: string | null = null;

function pintar() {
  $('casos').replaceChildren(...CASOS.map((c) => boton(c.nombre, c === caso, () => cargar(c))));
  $('zonas').replaceChildren(boton('Todo el recinto', !sentado, () => ver(null)), ...caso.zonas.map(([z, n]) => boton(n, sentado === z, () => ver(z))));
  $('aviso').textContent = sentado ? 'Arrastra para voltear desde tu lugar' : 'Arrastra para girar, pellizca para acercar, toca una zona';
}
function boton(texto: string, activo: boolean, fn: () => void) {
  const b = document.createElement('button');
  b.textContent = texto;
  b.setAttribute('aria-pressed', String(activo));
  b.onclick = fn;
  return b;
}
function ver(z: string | null) {
  sentado = z;
  R().ver(z);
  pintar();
}
function cargar(c: Caso) {
  caso = c;
  sentado = null;
  $('espera').hidden = false;
  pintar();
  setTimeout(() => {
    const { mapData } = generateEventMap(
      { shape: 'coliseo', ficha: { centro: c.centro, colores: c.colores }, zones: c.zonas.map(([zone, name, capacity, seated, position], i) => ({ zone, name, capacity, seated, position, priceRank: i + 1 })) },
      { accent: c.colores[0], idPrefix: 'demo' },
    );
    R().ver(null);
    R().cargar({ mapa: mapData, ofertas: c.zonas.map(([zone, name, n], i) => ({ id: zone, name, zone, basePrice: String(1500 - i * 400), remainingQuantity: n })), acento: c.colores[0], nombre: c.evento, cartel: null });
  }, 60);
}
(window as unknown as { RecintoApp: unknown }).RecintoApp = {
  aviso(m: string) {
    const a = JSON.parse(m) as { t: string; oferta?: string; motivo?: string };
    if (a.t === 'listo') $('espera').hidden = true;
    if (a.t === 'zona' && a.oferta && !sentado) ver(a.oferta);
    if (a.t === 'error') $('espera').textContent = 'Este teléfono no pudo abrir el 3D. Vuelve a cargar la página.';
  },
};
$('izq').onclick = () => R().girar(-1);
$('der').onclick = () => R().girar(1);
$('mas').onclick = () => R().acercar(0.75);
$('menos').onclick = () => R().acercar(1.33);
window.addEventListener('load', () => cargar(caso));
