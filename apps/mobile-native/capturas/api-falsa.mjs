// API de mentira para tomar capturas de la app del equipo en CI. Solo datos inventados: ninguna cuenta, llave ni cliente
// real. Responde con las mismas formas que la API de verdad para que la app recorra su código de siempre.
//   node api-falsa.mjs [puerto] [poco]   (el emulador la ve en http://10.0.2.2:4000/api/v1/)
// `poco`: una boletera que apenas empieza, con una venta en el mes y casi todas las compras sin terminar.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { rechazo } from './contrato.mjs';

const PUERTO = Number(process.argv[2] || 4000);
const POCO = process.argv[3] === 'poco';
const DIA = 86_400_000;
const ahora = Date.now();
const fecha = (dias, hora = 20) => { const d = new Date(ahora + dias * DIA); d.setUTCHours(hora, 0, 0, 0); return d.toISOString(); };
const hace = (min) => new Date(ahora - min * 60_000).toISOString();

const PERMISOS = [
  ['event:read', 'Ver eventos', 'Eventos', 'Consultar datos, fechas e inventario'],
  ['event:write', 'Editar eventos', 'Eventos', 'Cambiar datos y precios'],
  ['order:read', 'Ver órdenes', 'Ventas', 'Consultar compras y compradores'],
  ['order:write', 'Vender en taquilla', 'Ventas', 'Cobrar y emitir boletos'],
  ['price:write', 'Cambiar precios', 'Ventas', 'Precio de cada boleto'],
  ['data:export', 'Descargar ventas', 'Reportes', 'Archivo para Excel'],
  ['payment:refund', 'Reembolsar', 'Ventas', 'Devolver el dinero de una orden'],
  ['ticket:scan', 'Escanear boletos', 'Accesos', 'Validar en la puerta'],
  ['access:manage', 'Configurar accesos', 'Accesos', 'Crear zonas y puertas'],
  ['analytics:read', 'Ver reportes', 'Reportes', 'Ingresos y ritmo de venta'],
  ['role:write', 'Administrar equipo', 'Equipo', 'Crear cuentas y permisos'],
  ['audit:read', 'Ver auditoría', 'Equipo', 'Historial de acciones'],
  ['tenant:manage', 'Administrar dominio', 'Marca', 'Subdominio y marca'],
];
const TODOS = PERMISOS.map((p) => p[0]);

const marca = (primary, accent) => ({ primary, secondary: '#ffffff', accent });
const MARCAS = { feriapuebla: marca('#1a0b3b', '#e6007e'), 'prueba-noche': marca('#0b1026', '#f2a33a'), pruebapayasos: marca('#7a1020', '#ffd400') };
const org = (id, name, slug) => ({ id, name, slug, logoUrl: null, brand: MARCAS[slug] ?? null });
const ORGS = [org('org-feria', 'Feria de Puebla', 'feriapuebla'), org('org-noche', 'Prueba Noche', 'prueba-noche'), org('org-risas', 'Prueba Payasos', 'pruebapayasos')];
// Como la ve quien pregunta: 10.0.2.2 en el emulador, 127.0.0.1 en el simulador.
let anfitrion = `127.0.0.1:${PUERTO}`;
const hosts = (slug) => ({
  storefront: `${slug}.ejemplo.test`, boxoffice: `taquilla-${slug}.ejemplo.test`, manager: `panel-${slug}.ejemplo.test`,
  admin: 'admin.ejemplo.test', access: `acceso-${slug}.ejemplo.test`, publicUrl: `http://${anfitrion}/tienda/${slug}`,
});
const EVENTOS = [
  { id: 'ev-feria', foto: 'feria-1', slug: 'feria-puebla-2027', title: 'Feria de Puebla 2027', status: 'LIVE', dias: 122, venue: { id: 've-expo', name: 'Centro Expositor de Puebla', city: 'Puebla' }, org: ORGS[0], total: 12000, sold: 7430, held: 86, min: 60, max: 450 },
  { id: 'ev-noche', propia: true, foto: 'concierto-1', slug: 'noche-de-bandas', title: 'Noche de bandas en la explanada', status: 'LIVE', dias: 18, venue: { id: 've-expl', name: 'Explanada', city: 'Puebla' }, org: ORGS[1], total: 3200, sold: 2964, held: 24, min: 350, max: 900 },
  { id: 'ev-risas', foto: 'circo-1', slug: 'gran-circo-de-risas', title: 'Gran circo de risas', status: 'DRAFT', dias: 47, venue: { id: 've-carpa', name: 'Carpa principal', city: 'Cholula' }, org: ORGS[2], total: 900, sold: 0, held: 0, min: 120, max: 280 },
];
if (POCO) EVENTOS.forEach((e) => { e.sold = e.id === 'ev-noche' ? 2 : 0; e.held = 0; });
const evento = (id) => EVENTOS.find((e) => e.id === id) || EVENTOS[0];
const tarjeta = (e) => ({ id: e.id, slug: e.slug, title: e.title, status: e.status, startsAt: fecha(e.dias), endsAt: fecha(e.dias + 1, 6), image: e.propia ? `/muestra/${e.foto}.webp` : null, venue: e.venue, organization: e.org, station: null, permissions: TODOS, hosts: hosts(e.org.slug) });

// Como en producción: un evento sin cartel propio llega sin foto a la lista del equipo, y solo la cartelera pública
// trae la que hereda de su cliente. El borrador no está en la cartelera: se queda sin foto.
const cartelera = () => EVENTOS.filter((e) => e.status === 'LIVE').map((e) => ({
  id: e.id, slug: e.slug, title: e.title, status: e.status, image: `/muestra/${e.foto}.webp`, bannerImage: null,
  sale: e.id === 'ev-feria' ? { state: 'ANNOUNCED', canPurchase: false } : { state: 'ON_SALE', canPurchase: true },
  salesStartAt: e.id === 'ev-feria' ? fecha(19) : null,
  tenant: { slug: e.org.slug, name: e.org.name, logoUrl: null, brand: e.org.brand },
}));

const USUARIO = { id: 'us-prueba', email: 'equipo@ejemplo.test', firstName: 'Mariana', lastName: 'Torres', role: 'SUPER_ADMIN', organizationId: null };
// Lo que cada puesto puede (apps/api/src/modules/auth/role-permissions.ts). La sesión «prueba-TAQUILLA» entra como taquilla.
const PUESTOS = {
  SCANNER: ['event:read', 'ticket:scan'],
  TAQUILLA: ['event:read', 'order:read', 'order:write', 'payment:read', 'ticket:scan'],
  VENUE_MANAGER: ['analytics:read', 'event:read', 'ticket:scan', 'venue:manage'],
  PROMOTER: ['analytics:read', 'data:export', 'event:read', 'order:read', 'payment:read'],
  ADMIN: TODOS,
};
const bootstrap = (_, __, sesion) => {
  const puesto = sesion.replace(/^prueba-/, '');
  const permisos = PUESTOS[puesto];
  const app = { apiVersion: 'prueba', minSupportedVersion: '1.0.0' };
  if (!permisos) return { user: { ...USUARIO, eventScoped: false }, permissions: TODOS, isPlatformOperator: true, organization: null, events: EVENTOS.map(tarjeta), app };
  const estacion = { SCANNER: 'Puerta norte', TAQUILLA: 'Taquilla 1' }[puesto] ?? null;
  return {
    user: { ...USUARIO, role: puesto, organizationId: ORGS[0].id, eventScoped: Boolean(estacion) }, permissions: permisos, isPlatformOperator: false, organization: ORGS[0],
    events: EVENTOS.filter((e) => e.org === ORGS[0]).map((e) => ({ ...tarjeta(e), station: estacion, permissions: permisos })), app,
  };
};

// Recintos: el mapa de muestra de la app de boletos, con el 3D ya armado.
const MAPA = JSON.parse(readFileSync(new URL('../../mobile-public/recinto/muestra.json', import.meta.url)));
// Cuentas inventadas; se recortan al cliente o al evento que se pide, como en la API.
const CUENTAS = JSON.parse(readFileSync(new URL('cuentas.json', import.meta.url)));
function cuentas(_, q) {
  const org = q.get('organizationId'), ev = q.get('eventId');
  if (!org) return CUENTAS;
  const cliente = CUENTAS.clients.find((c) => c.organizationId === org) ?? CUENTAS.clients[0];
  const eventos = cliente.events.filter((e) => !ev || e.eventId === ev);
  const de = ev ? eventos[0] : cliente;
  const { orders, gross, serviceFees, commission, margin, net, refunds, refundCount } = de;
  return {
    ...CUENTAS,
    scope: { organization: { id: org, name: cliente.name }, event: ev ? { id: ev, title: de.title } : null },
    totals: { orders, collected: de.total, gross, serviceFees, commission, margin, net, owedToClients: cliente.balance, refunds, refundCount },
    clients: [{ ...cliente, events: eventos }],
    movements: CUENTAS.movements.filter((m) => m.organization?.id === org && (!ev || m.event?.id === ev)),
  };
}
const RECINTOS = [['ve-expo', 'Centro Expositor de Puebla', 'Puebla', 'Puebla', 12000], ['ve-arena', 'Arena de muestra', 'Monterrey', 'Nuevo León', 8400], ['ve-teatro', 'Teatro de muestra', 'Cholula', 'Puebla', 1250], ['ve-expl', 'Explanada', 'Puebla', 'Puebla', 3200]]
  .map(([id, name, city, state, totalCapacity]) => ({ id, name, address: null, city, state, totalCapacity }));
const recinto = (id) => {
  const zonas = new Map();
  for (const s of MAPA.sections) {
    const k = s.slug.replace(/~\d+$/, '');
    const z = zonas.get(k) ?? { slug: k, name: s.name, kind: s.seats?.length ? 'seated' : 'standing', capacity: 0, color: s.color, level: 0 };
    z.capacity += s.capacity ?? s.seats?.length ?? 0;
    zonas.set(k, z);
  }
  const venue = RECINTOS.find((v) => v.id === id) ?? RECINTOS[0];
  return { venue, mapData: MAPA, zones: [...zonas.values()], capacity: venue.totalCapacity, draft: null, vista3D: { mapData: MAPA, hecho: 'Vista de muestra', uso: null } };
};

const lecturaDeArte = () => ({
  mode: 'ai', aviso: null,
  marca: {
    suggestion: { displayName: 'Producciones Ágora', wordmark: 'ÁGORA', primaryColor: '#120a1f', secondaryColor: '#f6f1ff', accentColor: '#f26b3a', description: 'Conciertos al aire libre en Puebla.' },
    logotipo: { modelo: 'muestra' },
  },
  lectura: {
    archivos: ['cartel'],
    evento: {
      title: 'Noche de Rock en la Explanada', description: 'Tres bandas en vivo al aire libre.', category: 'MUSIC', date: fecha(60).slice(0, 10), showtimes: ['20:00'], durationMinutes: 180,
      venueName: 'Explanada', address: null, city: 'Puebla', state: 'Puebla', tickets: [{ name: 'General', price: 350 }, { name: 'VIP', price: 900 }],
    },
    contacto: { organizador: 'Producciones Ágora', correo: 'hola@ejemplo.test', sitio: null }, avisos: [],
  },
});

const NOMBRES = POCO ? ['Jorge Méndez', 'Jorge Méndez', 'Jorge Méndez', 'Lucía Hernández', 'Jorge Méndez', 'Jorge Méndez', 'Ana Sofía Ruiz', 'Ana Sofía Ruiz'] : ['Lucía Hernández', 'Jorge Méndez', 'Ana Sofía Ruiz', 'Carlos Ibarra', 'Fernanda Vega', 'Raúl Castillo', 'Paola Jiménez', 'Diego Luna'];
const CANALES = ['WEB', 'TAQUILLA', 'WEB', 'WEB', 'ADMIN', 'TAQUILLA', 'WEB', 'WEB'];
const ESTADOS = POCO ? ['PENDING', 'PENDING', 'PENDING', 'COMPLETED', 'FAILED', 'FAILED', 'PENDING', 'PENDING'] : ['COMPLETED', 'COMPLETED', 'PENDING', 'COMPLETED', 'REFUNDED', 'COMPLETED', 'FAILED', 'COMPLETED'];
// Repartidas en varios días, como las ve quien abre la consola.
const haceDe = (i) => 7 + i * 43 + (i > 2 ? 1440 * Math.ceil((i - 2) / 2) : 0);
const ORDENES = NOMBRES.map((n, i) => {
  const e = EVENTOS[POCO ? 1 : i % 2]; const cantidad = 1 + (i % 4); const precio = i % 2 ? 550 : 120; const subtotal = cantidad * precio; const fees = Math.round(subtotal * 0.1); const tax = +(fees * 0.16).toFixed(2);
  return {
    id: `or-${i + 1}`, publicId: i % 2 ? `EBT-${(48213 + i * 317).toString(36).toUpperCase()}` : `${(0x3d3df103 + i * 7919).toString(16)}-545e-4b47-9a23-0c1f5e7a90b${i % 10}`, status: ESTADOS[i], channel: CANALES[i], currency: 'MXN',
    buyerName: n, buyerEmail: `comprador${i + 1}@ejemplo.test`, buyerPhone: null, subtotal, fees, discountAmount: 0, taxAmount: tax, totalAmount: subtotal + fees + tax,
    commissionAmount: Math.round(subtotal * 0.05), paymentMethod: i % 2 ? 'CASH' : 'CARD', ticketsCount: cantidad, createdAt: hace(haceDe(i)), completedAt: ESTADOS[i] === 'COMPLETED' ? hace(haceDe(i) - 1) : null,
    refundedAt: ESTADOS[i] === 'REFUNDED' ? hace(20) : null, event: { id: e.id, slug: e.slug, title: e.title },
    payment: { status: ESTADOS[i] === 'FAILED' ? 'FAILED' : 'COMPLETED', gateway: 'Prueba', method: 'CARD', brand: 'Visa', lastFourDigits: '0000', amount: subtotal + fees + tax, processedAt: hace(haceDe(i) - 1), errorMessage: ESTADOS[i] === 'FAILED' ? 'El banco rechazó el cargo' : null },
    items: [{ id: `it-${i}`, quantity: cantidad, unitPrice: precio, subtotal, tickets: Array.from({ length: cantidad }, (_, k) => ({ code: `BOL-${i + 1}${k + 1}`, status: 'ACTIVE', section: 'VIP', row: 'C', seatNumber: String(7 + k) })) }],
    refunds: ESTADOS[i] === 'REFUNDED' ? [{ id: `re-${i}`, amount: subtotal, status: 'COMPLETED', reason: 'CUSTOMER_REQUEST', requestedBy: 'Mariana Torres', requestedAt: hace(40), processedAt: hace(20) }] : [],
    refundOptions: ESTADOS[i] === 'COMPLETED' ? { amount: +(subtotal + tax).toFixed(2), keptFee: fees, amountWithFee: subtotal + fees + tax, forcedReason: null, pending: false } : null,
    fraudFlags: [],
  };
});

// «Zavala» solo sale buscando en el servidor: no viene en la lista.
const VIEJA = { ...ORDENES[0], id: 'or-vieja', publicId: 'EBT-ZAV4', buyerName: 'Rocío Zavala', buyerEmail: 'rocio@ejemplo.test', createdAt: hace(1440 * 21) };
const ordenes = (_, q) => {
  if (q.get('cursor')) return [];
  const de = ORDENES.filter((o) => !q.get('eventId') || o.event.id === q.get('eventId')); const texto = q.get('q')?.toLowerCase();
  return texto ? [...de, VIEJA].filter((o) => `${o.publicId} ${o.buyerName} ${o.buyerEmail} ${o.event.title}`.toLowerCase().includes(texto)) : de;
};

const hub = (e) => ({
  event: {
    ...tarjeta(e), venueId: e.venue.id, currency: 'MXN', timezone: 'America/Mexico_City', description: 'Evento de muestra para revisar la app.', category: 'FESTIVAL', genre: 'Familiar', rating: null,
    doorsAt: fecha(e.dias, 18), durationMinutes: 300, publishedAt: fecha(-20), salesStartAt: fecha(-15), salesEndAt: fecha(e.dias), announceAt: fecha(-25), publishAt: fecha(-20),
    totalCapacity: e.total, holdableCapacity: 400, minPrice: e.min, maxPrice: e.max, metadata: { channels: CANALES_PARTES }, allowResale: false, transferAllowed: true, refundable: true, nonTransferable: false, holdExpiration: 900, enableDynamic: false,
    offers: [
      { id: 'of-gral', name: 'Entrada general', zone: 'General', basePrice: e.min, cashPrice: Math.round(e.min * 0.95), fees: Math.round(e.min * 0.1), currency: 'MXN', remainingQuantity: 1840, minPerOrder: 1, maxPerOrder: 10, isAvailable: true },
      { id: 'of-vip', name: 'VIP', zone: 'Frente al escenario', basePrice: e.max, fees: Math.round(e.max * 0.1), currency: 'MXN', remainingQuantity: 36, minPerOrder: 1, maxPerOrder: 6, isAvailable: true },
      { id: 'of-nino', name: 'Niñas y niños', zone: 'General', basePrice: Math.round(e.min / 2), fees: 0, currency: 'MXN', remainingQuantity: 0, minPerOrder: 1, maxPerOrder: 6, isAvailable: false },
    ],
  },
  inventory: { total: e.total, sold: e.sold, held: e.held, available: e.total - e.sold - e.held, occupancyPercent: +((e.sold / e.total) * 100).toFixed(1) },
  channels: [{ channel: 'WEB', _count: 1912, _sum: { totalAmount: 684200 } }, { channel: 'TAQUILLA', _count: 611, _sum: { totalAmount: 173850 } }, { channel: 'ADMIN', _count: 24, _sum: { totalAmount: 0 } }],
  config: {},
});

const horario = (e) => ({
  eventId: e.id, startsAt: fecha(e.dias), endsAt: fecha(e.dias + 1, 6), status: e.status, windows: {},
  phases: [
    { id: 'fa-1', name: 'Preventa', kind: 'PRESALE', status: 'ENDED', startsAt: fecha(-15), endsAt: fecha(-8), channels: ['WEB'], maxPerOrder: 4, allocationPercent: 20, discountPercent: 15 },
    { id: 'fa-2', name: 'Venta general', kind: 'PUBLIC', status: 'ACTIVE', startsAt: fecha(-8), endsAt: fecha(e.dias), channels: ['WEB', 'TAQUILLA'], maxPerOrder: 10 },
    { id: 'fa-3', name: 'El día del evento', kind: 'DOOR', status: 'SCHEDULED', startsAt: fecha(e.dias, 16), endsAt: fecha(e.dias), channels: ['TAQUILLA'], maxPerOrder: 6 },
  ],
  conflicts: [],
});

const kpi = (value, previous) => ({ value, previous });
// Las mismas ventas en el resumen, el ritmo y la gráfica: así las sumas de las capturas cuadran.
const VENTAS = POCO ? { 'ev-feria': 0, 'ev-noche': 700, 'ev-risas': 0 } : { 'ev-feria': 684200, 'ev-noche': 1630200, 'ev-risas': 0 };
const ejecutivo = (e) => {
  const v = VENTAS[e.id];
  const ordenes = Math.ceil(e.sold / 2.4);
  return { kpis: { grossRevenue: kpi(v, v * 0.85), netRevenue: kpi(v * 0.95, v * 0.8), ticketsSold: kpi(e.sold, Math.round(e.sold * 0.88)), ordersCompleted: kpi(ordenes, Math.round(ordenes * 0.87)), averageTicketPrice: kpi(e.sold ? Math.round(v / e.sold) : 0, 0) } };
};
const deCliente = (q, orgId) => !q.get('organizationId') || q.get('organizationId') === orgId;
const ritmo = (_, q) => ({
  events: EVENTOS.map((e, i) => ({
    eventId: e.id, title: e.title, status: e.status, startsAt: fecha(e.dias), daysUntilEvent: e.dias, totalCapacity: e.total, ticketsSold: e.sold, occupancyPercent: +((e.sold / e.total) * 100).toFixed(1),
    remainingCapacity: e.total - e.sold, grossRevenue: VENTAS[e.id], actualPace: [0.62, 0.93, 0][i], expectedPace: [0.48, 0.81, 0.12][i], paceDelta: [0.14, 0.12, -0.12][i], riskLevel: POCO ? 'on_track' : ['on_track', 'on_track', 'watch'][i],
  })).filter((r) => deCliente(q, evento(r.eventId).org.id)),
});
// Lo que pide la consola: por hora, del cliente entero y entre dos fechas. Vende de 10 a 21 h de México, más en fin de semana.
const porHora = (q) => {
  const desde = Date.parse(q.get('from')), hasta = Date.parse(q.get('to'));
  const total = EVENTOS.filter((e) => deCliente(q, e.org.id)).reduce((s, e) => s + VENTAS[e.id], 0);
  const horas = [];
  for (let t = Math.ceil(desde / 3_600_000) * 3_600_000; t <= hasta; t += 3_600_000) {
    const local = new Date(t - 6 * 3_600_000), h = local.getUTCHours(), dia = Math.floor((t - 6 * 3_600_000) / DIA);
    if (h < 10 || h > 21) continue;
    horas.push([t, POCO ? 0 : ([5, 6].includes(local.getUTCDay()) ? 2.2 : 1) * (1 + ((dia * 7) % 5) / 6)]);
  }
  if (POCO && horas.length) horas[Math.floor(horas.length * 0.8)][1] = 1;
  const suma = horas.reduce((s, x) => s + x[1], 0) || 1;
  return { series: [{ label: 'Ingresos', unit: 'mxn', points: horas.filter((x) => x[1]).map(([t, p]) => ({ bucket: new Date(t).toISOString(), value: Math.round((total * p) / suma) })) }] };
};
const porEstado = (q) => {
  const n = POCO ? [['PENDING', 9], ['COMPLETED', 1], ['FAILED', 3]] : [['COMPLETED', 1912], ['PENDING', 214], ['FAILED', 96], ['REFUNDED', 12]];
  return { volumeByStatus: { metric: 'orders_by_status', rows: POCO && q.get('organizationId') !== 'org-noche' ? [] : n.map(([key, value]) => ({ key, label: key, value })) } };
};
const serie = (metrica, e) => {
  const dinero = /revenue/i.test(metrica);
  const total = (dinero ? VENTAS[e.id] : e.sold) * 0.6;
  const pesos = Array.from({ length: 14 }, (_, i) => 1 + Math.sin(i / 2) * 0.4 + i / 20);
  const suma = pesos.reduce((a, b) => a + b, 0);
  return { series: [{ label: dinero ? 'Ingresos' : 'Boletos', unit: dinero ? 'mxn' : 'count', points: pesos.map((p, i) => ({ bucket: fecha(i - 13, 6), value: Math.round((total * p) / suma) })) }] };
};

const enVivo = () => ({
  currentlyInside: 2184, entriesToday: 2460, exitsToday: 276, reEntriesToday: 41, deniesToday: 19, denyRate: 0.8,
  byZone: [
    { zoneId: 'zo-norte', zoneName: 'Puerta norte', currentlyInside: 1240, capacity: 1500, entries: 1390, exits: 150, denies: 8 },
    { zoneId: 'zo-sur', zoneName: 'Puerta sur', currentlyInside: 812, capacity: 1200, entries: 918, exits: 106, denies: 9 },
    { zoneId: 'zo-vip', zoneName: 'Zona VIP', currentlyInside: 132, capacity: 140, entries: 152, exits: 20, denies: 2 },
  ],
  recentScans: ['Puerta norte', 'Zona VIP', 'Puerta sur', 'Puerta norte', 'Puerta sur'].map((z, i) => ({ id: `es-${i}`, scannedAt: hace(i + 1), success: i !== 2, direction: i === 3 ? 'EXIT' : 'ENTRY', reason: i === 2 ? 'ALREADY_INSIDE' : null, ticketCode: `BOL-${410 + i}`, zoneName: z })),
  latency: { avgMsToday: 212, p95MsToday: 480, sampleCountToday: 2460 },
});

const politica = (grants = [], revokes = []) => ({ grants, revokes, note: null });
const EQUIPO = [
  ['us-prueba', 'Mariana', 'Torres', 'ADMIN', 'Administración', TODOS, true],
  ['us-2', 'Luis', 'Ortega', 'MANAGER', 'Gerencia', ['event:read', 'event:write', 'order:read', 'analytics:read'], true],
  ['us-3', 'Karla', 'Peña', 'TAQUILLA', 'Taquilla', ['order:read', 'order:write'], true],
  ['us-4', 'Iván', 'Rosas', 'SCANNER', 'Accesos', ['ticket:scan'], true],
  ['us-5', 'Sergio', 'Nava', 'SCANNER', 'Accesos', ['ticket:scan'], false],
].map(([id, firstName, lastName, role, roleLabel, permissions, active], i) => ({
  id, email: `equipo${i + 1}@ejemplo.test`, firstName, lastName, role, roleLabel, active, eventScoped: i > 1, lastLogin: i === 4 ? null : hace(30 + i * 400), createdAt: fecha(-60 + i),
  basePermissions: permissions, policy: politica(), permissions,
  events: i > 1 ? [{ eventId: 'ev-feria', title: 'Feria de Puebla 2027', slug: 'feria-puebla-2027', startsAt: fecha(122), station: i === 2 ? 'Taquilla 1' : 'Puerta norte', grants: [], revokes: [], permissions }] : [],
}));
const catalogo = () => ({
  permissions: PERMISOS.map(([key, label, group, hint]) => ({ key, label, group, hint })),
  roles: [['ADMIN', 'Administración', TODOS], ['MANAGER', 'Gerencia', EQUIPO[1].permissions], ['TAQUILLA', 'Taquilla', EQUIPO[2].permissions], ['SCANNER', 'Accesos', ['ticket:scan']]].map(([role, label, basePermissions]) => ({ role, label, basePermissions })),
});
const ROLES = [
  { id: 'ro-1', name: 'Jefatura de puerta', description: 'Escanea y ve el aforo', permissions: ['ticket:scan', 'access:manage', 'analytics:read'], usersCount: 2 },
  { id: 'ro-2', name: 'Caja con reembolsos', description: 'Vende y devuelve', permissions: ['order:read', 'order:write', 'payment:refund'], usersCount: 1 },
];

const AUDITORIA = [
  ['pos.session.end', 'POSSession', 'tu-1', 2, 12], ['pos.checkout', 'Order', 'or-1', 2, 31], ['pos.checkout', 'Order', 'or-2', 2, 34], ['pos.checkout', 'Order', 'or-3', 2, 40],
  ['REFUND_COMPLETED', 'Order', 'or-5', null, 95], ['ORDER_REFUND_REQUESTED', 'Order', 'or-5', 0, 97], ['EVENT_OFFER_UPDATED', 'Event', 'ev-feria', 1, 190],
  ['inventory.hold.created', 'Hold', 'ap-1', null, 200], ['EVENT_PUBLISHED', 'Event', 'ev-feria', 1, 1500], ['TEAM_MEMBER_INVITED', 'User', 'us-4', 0, 1560],
  ['ticket.scan.denied', 'Ticket', 'bo-1', 2, 1700], ['AUTH_LOGIN_SUCCEEDED', 'User', 'us-2', 1, 3100], ['EVENT_SALE_WINDOWS_UPDATED', 'Event', 'ev-noche', 0, 3200],
].map(([action, entityType, entityId, quien, minutos], i) => ({ id: `au-${i}`, action, entityType, entityId, userId: quien === null ? null : EQUIPO[quien].id, userName: quien === null ? null : `${EQUIPO[quien].firstName} ${EQUIPO[quien].lastName}`, ipAddress: `192.0.2.${10 + i}`, createdAt: hace(minutos), metadata: {} }));

const turno = () => ({
  sessionId: 'tu-1', startTime: hace(190), totalTransactions: 38, totalRevenue: 18640, cashSales: 11240, cardSales: 7400, compCount: 2, openingCash: 2000, dropsTotal: 5000, expectedCash: 8240, byMethod: { CASH: 11240, CARD: 7400 },
  cashDrops: [{ amount: 5000, note: 'Retiro a caja fuerte', at: hace(60) }],
  recentSales: ORDENES.filter((o) => o.status === 'COMPLETED').slice(0, 4).map((o, i) => ({ orderId: o.id, publicId: o.publicId, eventTitle: o.event.title, total: o.totalAmount, paymentMethod: o.paymentMethod, quantity: o.ticketsCount, createdAt: hace(6 + i * 17), isComp: false })),
});
// La taquilla cobra con los cargos adentro.
const enTaquilla = (e) => ({
  id: e.id, title: e.title, currency: 'MXN', hasSeatMap: false,
  offers: hub(e).event.offers.map(({ id, name, zone, basePrice, fees, remainingQuantity, isAvailable }) => ({ id, name, zone, basePrice: basePrice + fees, remainingQuantity, isAvailable, prices: { CASH: basePrice + fees, CARD: basePrice + fees } })),
});
// Con un folio, esa venta de la caja; con otra cosa, dos compras en línea: una por entregar y una entregada.
const compra = (o, mas) => ({
  orderId: o.id, publicId: o.publicId, buyerName: o.buyerName, buyerEmail: o.buyerEmail, total: o.totalAmount, eventTitle: o.event.title, eventStartsAt: fecha(122), orderStatus: 'COMPLETED', channel: 'WEB', paymentMethod: o.paymentMethod, pickedUpAt: null,
  tickets: o.items[0].tickets.map((t) => ({ code: t.code, status: 'SOLD', seatInfo: `Fila ${t.row} · ${t.seatNumber}` })), ...mas,
});
const buscarCompra = (_, __, ___, { q }) => {
  const venta = ORDENES.find((o) => o.publicId === q);
  if (!venta) return ORDENES.slice(0, 2).map((o, i) => compra(o, { pickedUpAt: i ? hace(30) : null }));
  return [compra(venta, { channel: 'TAQUILLA', ...(venta.paymentMethod === 'CARD' ? { cardLast4: '4242', cardAuthCode: 'A1B2C3' } : {}) })];
};
const CORTES = [['Taquilla 1', 'Karla Peña', 0], ['Taquilla 2', 'Iván Rosas', -50], ['Taquilla 1', 'Karla Peña', 20]].map(([terminalName, cashierName, variance], i) => ({ sessionId: `tu-${i + 2}`, terminalName, cashierName, endedAt: fecha(-1 - i, 23), report: { totalRevenue: 24310 - i * 3100, totalTransactions: 52 - i * 6, closingCashCounted: 9800 - i * 700, variance } }));

const paginaDeMuestra = (e) => `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e.title}</title>
<style>body{margin:0;font:16px/1.5 system-ui;background:#fff;color:#111}img{width:100%;height:46vh;object-fit:cover;display:block}main{padding:24px}h1{font-size:32px;line-height:1.1;margin:0 0 8px}p{margin:0 0 20px;color:#555}a{display:block;background:#111;color:#fff;text-align:center;padding:16px;border-radius:14px;text-decoration:none;font-weight:600}</style>
<img src="/muestra/${e.foto}.webp" alt=""><main><h1>${e.title}</h1><p>${e.venue.name}, ${e.venue.city}. Desde $${e.min}.</p><a href="/tienda/${e.org.slug}">Comprar boletos</a></main></html>`;

const REGLAS = { status: 'auto', statusText: '', countdownTo: null, maxPerOrder: 8, maxPerEmail: null, holderName: true, holderId: false, verifyEmail: false, questions: [], metaDescription: '', hashtag: '', tracking: {}, legalText: '' };
const CANALES_PARTES = { web: { enabled: true, allocation: 75 }, taquilla: { enabled: true, allocation: 20, locations: [] }, api: { enabled: true, allocation: 5, partners: [] }, phone: { enabled: false, allocation: 0 } };
const ventasCsv = () => ['publicId,event,channel,total,currency,createdAt,buyerEmail', ...ORDENES.filter((o) => o.status === 'COMPLETED').map((o) => [o.publicId, o.event.title, o.channel, o.totalAmount, 'MXN', o.createdAt, o.buyerEmail].join(','))].join('\n');

// Conversaciones del evento: los avisos, un tema del equipo y dos estaciones.
const HILOS = [
  ['hi-avisos', 'Avisos del evento', 'BROADCAST', 'Los leen todos', 1, 34], ['hi-equipo', 'Montaje y proveedores', 'TOPIC', 'Administración y operación', 0, 180],
  ['hi-taq', 'Taquilla 1', 'STATION', 'Taquilla y supervisión', 2, 6], ['hi-puerta', 'Puerta norte', 'STATION', 'Puerta y supervisión', 0, 1500],
];
const hiloDe = ([id, title, kind, audience, unread, min]) => ({ id, title, kind, audience, canWrite: kind !== 'BROADCAST', closed: false, unread, lastMessageAt: hace(min) });
const conversacion = (m) => ({
  event: { id: evento(m[1]).id, title: evento(m[1]).title }, level: 'PLATFORM', levelLabel: 'ExperienceBT', canWriteInternalNote: true,
  lanes: [{ id: 'team', label: 'Equipo', canCreateTopic: true, unread: 1, threads: HILOS.slice(0, 2).map(hiloDe) }, { id: 'stations', label: 'Estaciones', canCreateTopic: false, unread: 2, threads: HILOS.slice(2).map(hiloDe) }],
});
const MENSAJES = [
  ['Karla Peña', 'Taquilla', false, 'Buenas tardes, ya abrí la taquilla con el fondo completo.', 1490], ['Mariana Torres', 'Administración', true, 'Perfecto. Hoy se venden también los pases de niños.', 1482],
  ['Karla Peña', 'Taquilla', false, 'Me estoy quedando sin cambio, ¿me pueden mandar billetes de 50?', 14], ['Luis Ortega', 'Gerencia', false, 'Va en camino, llega en diez minutos.', 9], ['Karla Peña', 'Taquilla', false, 'Gracias, aquí espero.', 6],
].map(([authorName, authorLevel, mine, body, min], i) => ({ id: `ms-${i}`, body, internalNote: false, authorKind: 'USER', authorName, authorLevel, mine, createdAt: hace(min) }));
const EN_ESPERA = [['Lucía', 'Hernández', 2, 'PENDING'], ['Jorge', 'Méndez', 4, 'PENDING'], ['Ana Sofía', 'Ruiz', 1, 'NOTIFIED'], ['Carlos', 'Ibarra', 2, 'CONVERTED'], ['Fernanda', 'Vega', 3, 'PENDING'], ['Raúl', 'Castro', 2, 'PENDING']]
  .map(([firstName, lastName, quantity, status], i) => ({ id: `es-${i}`, firstName, lastName, email: `espera${i + 1}@ejemplo.test`, quantity, status, createdAt: hace(9000 - i * 700) }));
const INVITADOS = [['Lucía Hernández', 2], ['Jorge Méndez', 1], ['Ana Sofía Ruiz', 2]].map(([name, quantity], i) => ({ line: i + 1, name, email: `invitado${i + 1}@ejemplo.test`, quantity }));

const NO_ESTA = Symbol('404');
// Como en producción: sin cliente (ni evento), estas rutas responden 400.
const PIDEN_CLIENTE = /^(metrics\/|admin\/payouts$|admin\/orders\/)/;

const RUTAS = [
  ['GET', /^events\/([^/]+)\/conversation$/, conversacion],
  ['GET', /^events\/[^/]+\/conversation\/threads\/([^/]+)\/messages$/, (m) => ({ thread: { ...hiloDe(HILOS.find((h) => h[0] === m[1]) ?? HILOS[2]), lane: 'stations', laneLabel: 'Estaciones', canWriteInternalNote: true }, messages: m[1] === 'hi-taq' ? MENSAJES : MENSAJES.slice(1, 2) })],
  ['POST', /^events\/[^/]+\/conversation\/threads\/[^/]+\/messages$/, () => ({ ...MENSAJES[1], id: 'ms-nuevo', body: 'Enterada, gracias.', createdAt: hace(0) })],
  ['POST', /^events\/manage\/[^/]+\/comps$/, () => ({ dryRun: true, offer: { id: 'of-gral', name: 'Entrada general' }, totalTickets: 5, recipients: INVITADOS, errors: [] })],
  ['GET', /^waitlist\/event\/[^/]+$/, () => EN_ESPERA],
  ['GET', /^waitlist\/event\/[^/]+\/stats$/, () => ({ total: 131, byStatus: [['PENDING', 84], ['NOTIFIED', 30], ['CONVERTED', 17]].map(([status, _count]) => ({ status, _count })) })],
  ['POST', /^auth\/(login|refresh)$/, () => ({ accessToken: 'prueba', refreshToken: 'prueba', expiresIn: 86400, user: { ...USUARIO, permissions: TODOS } })],
  ['POST', /^auth\/change-password$/, () => ({ ok: true })],
  ['GET', /^mobile\/bootstrap$/, bootstrap],
  ['GET', /^marketplace\/events$/, cartelera],
  ['GET', /^mobile\/permissions\/catalog$/, catalogo],
  ['GET', /^mobile\/team$/, () => EQUIPO],
  ['GET', /^mobile\/roles$/, () => ROLES],
  ['GET', /^events\/manage\/search$/, () => ({ items: EVENTOS.map((e) => ({ ...tarjeta(e), totalCapacity: e.total, ticketsSold: e.sold })) })],
  ['GET', /^events\/manage\/([^/]+)\/hub$/, (m) => hub(evento(m[1]))],
  ['GET', /^events\/manage\/[^/]+\/sale-settings$/, () => REGLAS],
  ['PUT', /^events\/manage\/[^/]+\/sale-settings$/, () => REGLAS],
  ['GET', /^events\/manage\/[^/]+\/queue$/, () => ({ enabled: false, admitPerMinute: 300, passMinutes: 10 })],
  ['PUT', /^events\/manage\/[^/]+\/queue$/, (_, __, ___, c) => ({ enabled: c.enabled, admitPerMinute: c.admitPerMinute ?? 300, passMinutes: 10 })],
  ['PUT', /^events\/manage\/[^/]+\/offers\/[^/]+$/, () => ({ ok: true })],
  ['PUT', /^events\/schedule\/events\/[^/]+\/windows$/, () => ({ ok: true })],
  ['POST', /^channels\/[^/]+\/(configure|allocate-inventory)$/, () => ({ ok: true })],
  ['GET', /^reports\/export\/sales\/[^/]+$/, ventasCsv],
  ['GET', /^events\/schedule\/events\/[^/]+\/buyers$/, () => ({ people: 4218 })],
  ['GET', /^admin\/events\/[^/]+\/sources$/, () => ({ link: 'https://feriapuebla.experiencebt.com.mx/', sources: POCO ? [] : [
    { source: 'instagram', orders: 412, tickets: 1180, gross: 118000 }, { source: 'whatsapp', orders: 208, tickets: 640, gross: 64000 },
    { source: 'volante-zocalo', orders: 61, tickets: 190, gross: 19000 }, { source: null, orders: 930, tickets: 2410, gross: 241000 }] })],
  ['GET', /^events\/schedule\/events\/([^/]+)$/, (m) => horario(evento(m[1]))],
  ['GET', /^events\/schedule\/calendar$/, () => ({ events: EVENTOS.map(tarjeta) })],
  ['GET', /^channels\/[^/]+\/health$/, () => [['WEB', 9000, 5610], ['TAQUILLA', 2400, 1620], ['ADMIN', 600, 200]].map(([channel, allocated, sold]) => ({ channel, name: channel, allocated, sold, remaining: allocated - sold, status: 'OK' }))],
  ['GET', /^metrics\/executive$/, (_, q) => ejecutivo(q.get('eventId') ? evento(q.get('eventId')) : EVENTOS.find((e) => e.org.id === q.get('organizationId')) ?? EVENTOS[0])],
  ['GET', /^metrics\/orders$/, (_, q) => porEstado(q)],
  ['GET', /^metrics\/events\/sales-pace$/, ritmo],
  ['GET', /^metrics\/timeseries$/, (_, q) => (q.get('granularity') === 'hour' ? porHora(q) : serie(q.get('metric') || '', evento(q.get('eventId'))))],
  ['GET', /^admin\/platform\/money-waiting$/, () => ({ unfulfilled: [], cancelled: [], atBank: POCO ? { orders: 0, amount: 0 } : { orders: 2, amount: 1366.4 } })],
  ['GET', /^metrics\/alerts$/, (_, q) => ({ alerts: POCO || !deCliente(q, 'org-noche') ? [] : [{ id: 'al-1', severity: 'warning', title: 'Quedan 236 lugares en Noche de bandas', explanation: 'Al ritmo actual se agota en 3 días.', suggestedAction: 'Revisa si abres más lugares', entityLabel: 'Noche de bandas en la explanada' }] })],
  ['GET', /^metrics\/access\/live$/, enVivo],
  ['GET', /^access\/events\/[^/]+\/zones$/, () => enVivo().byZone.map((z) => ({ id: z.zoneId, name: z.zoneName, capacity: z.capacity, occupancy: z.currentlyInside }))],
  ['GET', /^venues\/[^/]+\/access-zones$/, () => enVivo().byZone.map((z, i) => ({ id: z.zoneId, name: z.zoneName, slug: z.zoneName.toLowerCase().replace(/\s+/g, '-'), capacity: z.capacity, gateLabels: [['A1', 'A2'], ['B1'], ['VIP']][i], _count: { scans: z.entries } }))],
  ['GET', /^admin\/orders$/, ordenes],
  ['POST', /^admin\/orders\/[^/]+\/(resend-email|cancel)$/, () => ({ ok: true })],
  ['PATCH', /^admin\/orders\/[^/]+\/buyer-email$/, () => ({ ok: true })],
  ['GET', /^admin\/orders\/([^/]+)$/, (m, q) => { const o = [...ORDENES, VIEJA].find((x) => x.id === m[1] || x.publicId === m[1]) || ORDENES[0]; return deCliente(q, evento(o.event.id).org.id) ? o : NO_ESTA; }],
  ['GET', /^admin\/platform\/overview$/, () => ({
    ordersToday: POCO ? 0 : 184, revenueToday: POCO ? 0 : 96420, activeEvents: 2, totalEvents: 3, totalVenues: 3, totalUsers: 5, activeHolds: POCO ? 0 : 27, fraudFlags: POCO ? 0 : 1, taquillaTerminals: 4,
    channelBreakdown: [{ channel: 'WEB', orders: 131, revenue: 71300 }, { channel: 'TAQUILLA', orders: 49, revenue: 25120 }, { channel: 'ADMIN', orders: 4, revenue: 0 }],
    recentOrders: ORDENES.slice(0, 5).map((o) => ({ ...o, eventTitle: o.event.title })),
  })],
  ['GET', /^admin\/platform\/ledger$/, cuentas],
  ['GET', /^admin\/platform\/clients$/, () => ORGS.map((o, i) => ({ organization: { ...o, email: `contacto${i + 1}@ejemplo.test`, country: 'MX', verified: i < 2, createdAt: fecha(-90 + i * 20) }, hosts: hosts(o.slug) }))],
  // Altas: la IA «lee» siempre el cartel de muestra (capturas/cartel.jpg).
  ['POST', /^ai-studio\/arte\/interpretar$/, lecturaDeArte],
  ['POST', /^admin\/platform\/clients$/, () => ({ organization: { id: 'org-nuevo', name: 'Producciones Ágora', slug: 'producciones-agora' }, invite: null })],
  ['GET', /^admin\/platform\/clients\/[^/]+\/venues$/, () => RECINTOS.slice(0, 2)],
  ['POST', /^admin\/platform\/clients\/[^/]+\/events$/, () => ({ venueId: 've-expl', events: [{ id: 'ev-noche', slug: 'noche-de-rock', startsAt: fecha(60), time: '20:00' }] })],
  ['GET', /^admin\/platform\/venue-catalog$/, (_, q) => RECINTOS.filter((r) => r.name.toLowerCase().includes((q.get('q') ?? '').toLowerCase()))],
  ['GET', /^admin\/platform\/venue-catalog\/([^/]+)$/, (m) => recinto(m[1])],
  ['GET', /^admin\/payouts$/, (_, q) => (q.get('organizationId') === 'org-risas' ? { byChannel: [], payouts: [] } : {
    byChannel: [{ channel: 'WEB', currency: 'MXN', _sum: { totalAmount: 684200, commissionAmount: 34210 }, _count: 1912 }, { channel: 'TAQUILLA', currency: 'MXN', _sum: { totalAmount: 173850, commissionAmount: 5215 }, _count: 611 }],
    payouts: [['PENDING', 412300, null], ['PAID', 298640, fecha(-6)], ['PAID', 187900, fecha(-13)]].map(([status, gross, processedAt], i) => ({ id: `pa-${q.get('organizationId')}-${i}`, periodStart: fecha(-7 * (i + 1)), periodEnd: fecha(-7 * i), grossRevenue: gross, commission: Math.round(gross * 0.05), netAmount: Math.round(gross * 0.95), status, method: 'SPEI', referenceId: processedAt ? `PRUEBA-${i}` : null, processedAt, createdAt: fecha(-7 * i) })),
  })],
  ['GET', /^organization\/[^/]+\/audit$/, (_, q) => (q.get('cursor') ? [] : AUDITORIA)],
  ['GET', /^taquilla\/events$/, () => EVENTOS.map(enTaquilla)],
  ['POST', /^taquilla\/terminal\/init$/, () => ({ id: 'te-1', name: 'Taquilla 1', locationName: 'Entrada norte', status: 'ACTIVE' })],
  ['POST', /^taquilla\/session\/start$/, () => ({ sessionId: 'tu-1', status: 'ACTIVE', openingCash: 2000, startedAt: hace(190), resumed: false })],
  ['GET', /^taquilla\/session\/summary$/, turno],
  ['GET', /^taquilla\/z-reports$/, (_, q) => (Number(q.get('skip')) ? [] : CORTES)],
  ['POST', /^taquilla\/holds$/, () => ({ holdId: 'ap-1', expiresAt: new Date(ahora + 15 * 60_000).toISOString(), seats: [] })],
  ['POST', /^taquilla\/checkout$/, () => ({ orderId: 'or-1', publicId: ORDENES[0].publicId, total: ORDENES[0].totalAmount, quantity: 1, paymentMethod: 'CASH', status: 'COMPLETED', isComp: false })],
  ['POST', /^taquilla\/offline\/sync\//, sincronizar],
  ['GET', /^taquilla\/receipt\//, () => ({ receiptNumber: 'R-0001', localizador: ORDENES[0].publicId, eventName: 'Feria de Puebla 2027', eventStartsAt: fecha(122), eventTimezone: 'America/Mexico_City', venueLabel: 'Centro Expositor de Puebla', total: ORDENES[0].totalAmount, timestamp: hace(1), ticketCodes: [{ barcode: 'BOL-11', seatInfo: 'General' }] })],
  ['POST', /^taquilla\/willcall\/lookup$/, buscarCompra],
  ['POST', /^taquilla\/willcall\/fulfill$/, () => ({ orderId: 'or-1', publicId: ORDENES[0].publicId, pickedUpAt: new Date().toISOString() })],
  ['POST', /^taquilla\/session\/cash-drop$/, turno],
  ['POST', /^taquilla\/void$/, (_, __, ___, { orderId }) => ({ orderId, status: 'REFUNDED' })],
  ['POST', /^taquilla\/scan$/, () => ({ valid: true, status: 'SOLD', orderStatus: 'COMPLETED', channel: 'WEB', pickedUpAt: null, orderId: 'or-1', publicId: ORDENES[0].publicId, eventTitle: 'Feria de Puebla 2027', seatInfo: 'General', tickets: ORDENES[0].items[0].tickets })],
  ['POST', /^access\/scan$/, () => ({ success: true, direction: 'ENTRY', scanId: 'es-1', ticket: { code: 'BOL-410', section: 'General', eventTitle: 'Feria de Puebla 2027' }, serverMs: 88 })],
];

/** El primer envío de una venta guardada se rechaza y al insistir entra: así las capturas enseñan los dos avisos. */
const enviadas = new Set();
function sincronizar(_, __, ___, { transactions }) {
  const id = transactions[0].clientSaleId;
  const otraVez = enviadas.has(id);
  enviadas.add(id);
  return otraVez
    ? { synced: 1, failed: 0, errors: [], orders: [{ clientSaleId: id, orderId: 'or-1', publicId: ORDENES[0].publicId }], mode: 'ONLINE' }
    : { synced: 0, failed: 1, errors: ['Ya no quedan boletos VIP.'], orders: [], mode: 'ONLINE' };
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  anfitrion = req.headers.host ?? anfitrion;
  const tienda = url.pathname.match(/^\/tienda\/([a-z-]+)$/);
  if (tienda) {
    const e = EVENTOS.find((x) => x.org.slug === tienda[1]) ?? EVENTOS[0];
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(paginaDeMuestra(e));
  }
  const ruta = url.pathname.replace(/^\/api\/v1\//, '');
  // Un código con «USADO» se rechaza como en producción, para ver el rechazo de la puerta en las capturas.
  let texto = '';
  for await (const parte of req) texto += parte;
  if (req.method === 'POST' && ruta === 'access/scan' && texto.includes('USADO')) {
    res.writeHead(400, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ statusCode: 400, message: 'Entrada denegada: el boleto ya está dentro. Registra su salida antes de dejarlo entrar otra vez.' }));
  }
  const foto = url.pathname.match(/^\/muestra\/([a-z]+-\d)\.webp$/);
  if (foto) {
    res.writeHead(200, { 'content-type': 'image/webp' });
    return res.end(readFileSync(new URL(`../../web/public/auto-banco/${foto[1]}.webp`, import.meta.url)));
  }
  const sesion = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  const archivo = /multipart|octet/.test(req.headers['content-type'] ?? '');
  const pedido = texto && !archivo ? JSON.parse(texto) : {};
  // Lo que producción rechaza se rechaza aquí, y el workflow falla: así un campo mal nombrado no llega a la tienda.
  const no = rechazo(req.method, ruta, url.searchParams, archivo ? null : pedido, sesion.replace(/^prueba-/, ''));
  if (no) {
    console.log(`NO ACEPTA ${req.method} ${ruta}: ${no.message}`);
    res.writeHead(no.statusCode, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(no));
  }
  // Un cobro de un solo VIP se queda sin respuesta, como cuando se cae el wifi a medio cobro.
  if (ruta === 'taquilla/checkout' && !pedido.checkoutData.items && pedido.checkoutData.offerId === 'of-vip') return req.socket.destroy();
  for (const [metodo, patron, responder] of RUTAS) {
    const m = metodo === req.method && ruta.match(patron);
    if (!m) continue;
    if (PIDEN_CLIENTE.test(ruta) && !url.searchParams.get('organizationId') && !url.searchParams.get('eventId')) {
      console.log(`SIN CLIENTE ${req.method} ${ruta}`);
      res.writeHead(400, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ statusCode: 400, message: 'organizationId es requerido para administradores de plataforma' }));
    }
    const cuerpo = responder(m, url.searchParams, sesion, pedido);
    if (cuerpo === NO_ESTA) {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ statusCode: 404, message: 'Order not found' }));
    }
    res.writeHead(200, { 'content-type': typeof cuerpo === 'string' ? 'text/csv' : 'application/json' });
    return res.end(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo));
  }
  // Una ruta sin respuesta deja una pantalla de error en la captura: aquí se ve cuál fue.
  console.log(`SIN RESPUESTA ${req.method} ${ruta}`);
  res.writeHead(req.method === 'GET' ? 404 : 200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(req.method === 'GET' ? { message: 'Sin datos de prueba para esta ruta' } : { ok: true }));
}).listen(PUERTO, '0.0.0.0', () => console.log(`API de prueba en ${PUERTO}`));
