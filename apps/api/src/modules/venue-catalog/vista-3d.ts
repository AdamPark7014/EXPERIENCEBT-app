import { sectionZoneKey, type SeatMapData } from '@boletera/shared';
import { generateEventMap, listZones, type EventZonePosition } from '@boletera/venue-engine';
import type { LlmClientService } from '../ai-studio/llm/llm-client.service';
import { askMapChoice, mergeChoice, type EventMapChoice, type Vista3DMeta } from '../ai-studio/map/map-ficha';

/**
 * Vista 3D de un recinto del catálogo. La persona escribe algo corto («hazme este mapa en 3D realista»); lo que hace
 * falta para que salga bien (nombre, aforo, zonas y dónde está cada una en su plano) lo pone el sistema.
 */

export type Zona3D = { zone: string; name: string; capacity: number; hoy: { seated: boolean; position: EventZonePosition }; mesas: boolean };
export type Lugar3D = { name: string; address?: string | null; city?: string | null; state?: string | null };

/** Con más zonas el 3D no se lee: se juntan las de la misma familia y las muy chicas. */
const MAX_ZONAS = 14;

/** ¿Pide verlo en 3D? «Hazme este mapa en 3D realista», «en 3 d», «realista», «maqueta». */
export const pide3D = (message: string) => /\b3\s*-?\s*d\b|tres dimensiones|tridimensional|realista|maqueta/i.test(message);

const slugDe = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'zona';

/** En qué parte está cada zona vista desde el escenario, que en los planos puede estar arriba, abajo, a un lado o al centro. */
function posiciones(map: SeatMapData): Map<string, EventZonePosition> {
  type Caja = { x0: number; x1: number; y0: number; y1: number };
  const cajas = new Map<string, Caja>();
  const todo: Caja = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  const suma = (c: Caja, x: number, y: number) => {
    c.x0 = Math.min(c.x0, x);
    c.x1 = Math.max(c.x1, x);
    c.y0 = Math.min(c.y0, y);
    c.y1 = Math.max(c.y1, y);
  };
  for (const s of map.sections) {
    const k = sectionZoneKey(s.slug);
    const c = cajas.get(k) ?? { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    cajas.set(k, c);
    for (const [x, y] of s.seats.length ? s.seats.map((q) => [q.x, q.y] as const) : (s.shape?.points ?? [])) {
      suma(c, x, y);
      suma(todo, x, y);
    }
  }
  const [ancho, alto] = [todo.x1 - todo.x0, todo.y1 - todo.y0];
  const out = new Map<string, EventZonePosition>();
  if (!(ancho > 0) || !(alto > 0)) return out;
  const st = map.venue?.stage;
  const su = st ? (st.x + st.width / 2 - todo.x0) / ancho : 0.5;
  const sv = st ? (st.y + (st.depth ?? 20) / 2 - todo.y0) / alto : 0;
  const deLado = sv > 0.25 && sv < 0.75 && (su < 0.2 || su > 0.8);
  const alCentro = sv > 0.25 && sv < 0.75 && !deLado;
  for (const [k, c] of cajas) {
    if (!(c.x1 >= c.x0)) continue;
    const u = ((c.x0 + c.x1) / 2 - todo.x0) / ancho;
    const v = ((c.y0 + c.y1) / 2 - todo.y0) / alto;
    // `lejos` va del escenario (0) al fondo (1); `lado`, de una orilla a la otra.
    const lejos = alCentro ? Math.hypot(c.x1 - c.x0, c.y1 - c.y0) / Math.hypot(ancho, alto) : deLado ? (su > 0.5 ? 1 - u : u) : sv > 0.5 ? 1 - v : v;
    const lado = deLado ? v : u;
    const ocupa = deLado ? (c.y1 - c.y0) / alto : (c.x1 - c.x0) / ancho;
    // Lateral: cargada a un lado y sin cruzar el centro.
    if (ocupa < 0.45 && (lado < 0.3 || lado > 0.7)) out.set(k, lado < 0.5 ? 'left' : 'right');
    else out.set(k, lejos < 0.36 ? 'front' : lejos < 0.68 ? 'center' : 'back');
  }
  return out;
}

/** «Diamante A1», «Diamante A2» → «Diamante A»; «Oro 1», «Oro 2» → «Oro». */
const familia = (name: string) => name.replace(/[\s-]*(\d{1,3}|(?<=\s)[A-Z])$/i, '').trim() || name;

function junta(zonas: Zona3D[], name: string): Zona3D {
  const mayor = [...zonas].sort((a, b) => b.capacity - a.capacity)[0]!;
  return { ...mayor, zone: slugDe(name), name, capacity: zonas.reduce((n, z) => n + z.capacity, 0) };
}

/** Zonas del plano listas para la plantilla. */
export function zonasPara3D(map: SeatMapData): Zona3D[] {
  const lugar = posiciones(map);
  const todas = listZones(map).filter((z) => z.capacity > 0);
  // El nivel más bajo es el piso, se llame como se llame en el plano.
  const piso = Math.min(...todas.map((z) => z.level));
  let zonas: Zona3D[] = todas
    .map((z) => ({
      zone: z.slug,
      name: z.name,
      capacity: z.capacity,
      hoy: { seated: z.kind !== 'standing', position: z.level > piso ? 'balcony' : (lugar.get(z.slug) ?? 'center') },
      mesas: z.kind === 'tables',
    }));
  if (zonas.length > MAX_ZONAS) {
    const grupos = new Map<string, Zona3D[]>();
    for (const z of zonas) {
      const k = familia(z.name);
      grupos.set(k, [...(grupos.get(k) ?? []), z]);
    }
    zonas = [...grupos].map(([k, g]) => (g.length > 1 ? junta(g, k) : g[0]!));
  }
  if (zonas.length > MAX_ZONAS) {
    const orden = [...zonas].sort((a, b) => b.capacity - a.capacity);
    zonas = [...orden.slice(0, MAX_ZONAS - 1), junta(orden.slice(MAX_ZONAS - 1), 'Otras zonas')];
  }
  const llaves = new Set<string>();
  return zonas.map((z) => {
    let k = z.zone;
    for (let i = 2; llaves.has(k); i++) k = `${z.zone}-${i}`;
    llaves.add(k);
    return { ...z, zone: k };
  });
}

/** Colores por ambiente, para cuando la IA no los da. Cada lugar toma siempre el mismo par. */
const PALETAS: Record<string, Array<[string, string]>> = {
  teatro: [['#8b1e3f', '#d4a536'], ['#1f4e8c', '#e0b04a'], ['#0f6b5c', '#e8c26a'], ['#a63d2f', '#f0c987']],
  salon: [['#1f6f78', '#e6c475'], ['#a8475f', '#f0cf9a'], ['#3b5b92', '#e4d3a8']],
  noche: [['#ff3d6e', '#ffb300'], ['#00a6a6', '#ff6b35'], ['#e63946', '#3ec1d3'], ['#2b7fff', '#ff5e8a']],
  autos: [['#d7261e', '#8a949e'], ['#0a6ebd', '#f2b705'], ['#e85d04', '#5b6770']],
  abierto: [['#ff6b35', '#2ec4b6'], ['#e63946', '#ffc300'], ['#1e88e5', '#ffb300'], ['#2e9e5b', '#ff7f50']],
};

function coloresPara({ shape, ficha }: EventMapChoice, nombre: string): [string, string] {
  const k = ficha?.centro === 'exhibicion' ? 'autos' : shape === 'teatro' || shape === 'salon' ? shape : shape === 'foro' || shape === 'coliseo' ? 'noche' : 'abierto';
  const lista = PALETAS[k]!;
  return lista[[...nombre].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % lista.length]!;
}

/** Dibuja la vista con lo que ya decidió la IA; no gasta. */
export function dibuja3D(lugar: Lugar3D, map: SeatMapData, raw: unknown, idPrefix: string): { choice: EventMapChoice; mapData: SeatMapData } {
  const zonas = zonasPara3D(map);
  const choice = mergeChoice(
    raw,
    zonas.map((z) => ({ zone: z.zone, name: z.name, basePrice: 0, hoy: z.hoy })),
    [lugar.name, lugar.address].filter(Boolean).join(' · '),
  );
  if (choice.ficha && choice.ficha.colores.length < 2) choice.ficha.colores = coloresPara(choice, lugar.name);
  const rango: EventZonePosition[] = ['front', 'center', 'left', 'right', 'back', 'balcony'];
  const de = new Map(choice.zones.map((z) => [z.zone, z]));
  const precio = [...zonas].sort((a, b) => rango.indexOf(de.get(a.zone)!.position) - rango.indexOf(de.get(b.zone)!.position));
  const { centro, entorno } = choice.ficha ?? {};
  // Sin evento no hay hora: la luz sale de lo que se hace ahí.
  const momento = centro === 'toros' || centro === 'exhibicion' || entorno === 'playa' ? 'tarde' : 'noche';
  const { mapData } = generateEventMap(
    {
      shape: choice.shape,
      ficha: choice.ficha && { ...choice.ficha, lugares: zonas.reduce((n, z) => n + z.capacity, 0), momento },
      zones: zonas.map((z) => ({ zone: z.zone, name: z.name, capacity: z.capacity, seated: de.get(z.zone)!.seated, position: de.get(z.zone)!.position, priceRank: precio.indexOf(z) + 1 })),
    },
    { accent: choice.ficha?.colores[0] ?? '#7b3dff', second: choice.ficha?.colores[1] ?? '#28c8ff', idPrefix },
  );
  return { choice, mapData };
}

/** Pide la ficha a la IA y dibuja. `pedido` es lo que escribió la persona. */
export async function hazVista3D(
  llm: Pick<LlmClientService, 'jsonWithUsage'>,
  lugar: Lugar3D,
  map: SeatMapData,
  pedido: string,
  idPrefix: string,
): Promise<{ mapData: SeatMapData; meta: Vista3DMeta }> {
  const zonas = zonasPara3D(map);
  const { data, uso } = await askMapChoice(llm, 'ebt-recinto-3d', {
    recinto: {
      nombre: lugar.name,
      lugar: [lugar.address, lugar.city, lugar.state].filter(Boolean).join(', ').slice(0, 200),
      aforo: zonas.reduce((n, z) => n + z.capacity, 0),
    },
    indicaciones: pedido.slice(0, 600),
    boletos: zonas.map((z) => ({ zone: z.zone, nombre: z.name, cantidad: z.capacity, hoy: { asiento: z.mesas ? 'mesas' : z.hoy.seated ? 'numerado' : 'sin numerar', position: z.hoy.position } })),
  });
  const { choice, mapData } = dibuja3D(lugar, map, data, idPrefix);
  return { mapData, meta: { choice, pedido: pedido.slice(0, 600), hecho: new Date().toISOString(), uso } };
}

const FORMA: Record<string, string> = {
  teatro: 'teatro con butacas',
  coliseo: 'arena techada con gradas',
  arena: 'arena techada con gradas',
  estadio: 'estadio con cancha',
  explanada: 'espacio al aire libre con escenario',
  feria: 'feria con juegos',
  salon: 'salón con mesas',
  palenque: 'ruedo con gradas',
  foro: 'foro',
};
const ENTORNO: Record<string, string> = {
  parque: 'rodeado de árboles',
  plaza: 'en una plaza de centro histórico',
  estacionamiento: 'en un estacionamiento',
  playa: 'junto al mar',
  hacienda: 'en una hacienda con arcos',
  pista: 'en una pista aérea con hangares',
  club: 'tipo antro',
  azotea: 'en una azotea con vista a la ciudad',
  nave: 'tipo centro de exposiciones',
};

/** Lo que contesta el chat. */
export function respuesta3D({ choice }: Vista3DMeta): string {
  const lugar = choice.ficha?.entorno ? ` ${ENTORNO[choice.ficha.entorno]}` : '';
  return `Listo, ya puedes verlo en 3D. Lo armé como ${FORMA[choice.shape]}${lugar}. Si el lugar es distinto, dímelo y lo cambio.`;
}
