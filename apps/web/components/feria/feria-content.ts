/**
 * Copy de apoyo de la portada Feria de Puebla.
 *
 * Solo datos públicos verificables (consultados dic-2026). Lo que es de 2026
 * se dice que es de 2026: la cartelera 2027 aún no se anuncia.
 * Fuentes: chilango.com (cartelera y precios 2026), publimetro.com.mx
 * (visitantes, pabellones), excelsior.com.mx (horarios, +300 artistas).
 */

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
    blurb: 'Boletos por fecha en VIP, Preferente y General. En 2026 fueron de $690 a $6,900.',
    tag: 'Con la cartelera',
  },
  {
    name: 'Terraza VIP · Teatro del Pueblo',
    blurb: 'Vista de frente al escenario y acceso preferente. En 2026, de $1,000 a $3,500.',
    tag: 'Con la cartelera',
  },
] as const;

export const FERIA_FAQ = [
  {
    q: '¿Mi entrada sirve para cualquier día?',
    a: 'Sí. La Entrada General vale para un acceso en cualquier día de la feria; el QR se marca como usado al pasar el torniquete.',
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
