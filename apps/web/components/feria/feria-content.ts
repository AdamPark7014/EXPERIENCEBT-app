/**
 * Copy de apoyo de la portada Feria de Puebla.
 *
 * Solo datos públicos verificables (consultados dic-2026). Lo que es de 2026
 * se dice que es de 2026: la cartelera 2027 aún no se anuncia.
 * Fuentes: chilango.com (cartelera y precios 2026), publimetro.com.mx
 * (visitantes, pabellones), excelsior.com.mx (horarios, +300 artistas).
 */

/** Fotos ilustrativas de las atracciones, por id de `EventConfig.attractions` (public/feria, 640 y 1280 px). */
export const FERIA_FOTOS: Record<string, string> = {
  teatro: 'Público con las manos arriba frente al escenario (imagen ilustrativa)',
  palenque: 'Banda tocando en el redondel del palenque (imagen ilustrativa)',
  juegos: 'Carrusel iluminado de noche (imagen ilustrativa)',
  pabellones: 'Visitantes recorriendo un pabellón de artesanías (imagen ilustrativa)',
  cocina: 'Mole, salsas y tacos en cazuelas de barro (imagen ilustrativa)',
  ganadera: 'Ganado en la pista de la expo ganadera (imagen ilustrativa)',
};

export const FERIA_STATS = [
  { value: '+2 M', label: 'visitantes' },
  { value: '18', label: 'días de fiesta' },
  { value: '+300', label: 'artistas' },
  { value: '10', label: 'pabellones' },
] as const;

/** Teatro del Pueblo 2026 (incluido con la entrada). */
export const FERIA_2026_LINEUP = [
  { date: '23 abr', artist: 'Toto' },
  { date: '24 abr', artist: 'Morat' },
  { date: '25 abr', artist: 'Panteón Rococó' },
  { date: '26 abr', artist: 'La Arrolladora Banda El Limón' },
  { date: '27 abr', artist: 'Kevin Roldán' },
  { date: '29 abr', artist: 'Matute' },
  { date: '30 abr', artist: 'Alemán' },
  { date: '1 may', artist: 'Pesado' },
  { date: '2 may', artist: 'Ozuna' },
  { date: '3 may', artist: 'Calvin Harris' },
  { date: '5 may', artist: 'Los Tigres del Norte' },
  { date: '7 may', artist: 'Camila' },
  { date: '9 may', artist: 'Belinda' },
  { date: '10 may', artist: 'Cristian Castro' },
] as const;

/** Productos que se abren con la cartelera (no se venden hasta tener inventario). */
export const FERIA_UPCOMING = [
  {
    name: 'Palenque',
    photo: 'palenque',
    alt: 'Palenque lleno alrededor del redondel (imagen ilustrativa)',
    blurb: 'Boletos por fecha en VIP, Preferente y General. En 2026 fueron de $690 a $6,900.',
    tag: 'Con la cartelera',
  },
  {
    name: 'Terraza VIP · Teatro del Pueblo',
    photo: 'terraza',
    alt: 'Mesas de la terraza con vista al escenario de noche (imagen ilustrativa)',
    blurb: 'Vista de frente al escenario y acceso preferente. En 2026, de $1,000 a $3,500.',
    tag: 'Con la cartelera',
  },
] as const;

export const FERIA_FAQ = [
  {
    q: '¿Mi entrada sirve para cualquier día?',
    a: 'Sí. La entrada general vale para un acceso en cualquier día de la feria; el QR se marca como usado al pasar el torniquete.',
  },
  {
    q: '¿El Teatro del Pueblo tiene costo extra?',
    a: 'No. Los conciertos del Teatro del Pueblo están incluidos con tu entrada general, hasta llenar el aforo del recinto.',
  },
  {
    q: '¿Cómo recibo mis boletos?',
    a: 'Al pagar te llegan por correo y quedan en tu cuenta. Muestra el QR desde tu celular; no hace falta imprimir.',
  },
  {
    q: '¿Puedo pagar en efectivo?',
    a: 'En línea se paga con tarjeta o Mercado Pago. En las taquillas de la sede se acepta efectivo y tarjeta.',
  },
] as const;

export type FeriaNight = { iso: string; weekday: string; day: string; month: string };

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Noches de la feria entre dos fechas locales (YYYY-MM-DD), inclusivas. */
export function feriaNights(startIso: string, endIso: string): FeriaNight[] {
  const out: FeriaNight[] = [];
  const [sy, sm, sd] = startIso.slice(0, 10).split('-').map(Number);
  const [ey, em, ed] = endIso.slice(0, 10).split('-').map(Number);
  const cur = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  while (cur <= end) {
    out.push({
      iso: cur.toISOString().slice(0, 10),
      weekday: WEEKDAYS[cur.getUTCDay()],
      day: String(cur.getUTCDate()),
      month: MONTHS[cur.getUTCMonth()],
    });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

/**
 * Cartelera 2027 por noche. Vacía hasta que el organizador la anuncie:
 * cada tarjeta muestra «Por anunciar» y se llena aquí (iso → artista).
 */
export const FERIA_2027_TEATRO: Record<string, string> = {};
export const FERIA_2027_PALENQUE: Record<string, string> = {};
