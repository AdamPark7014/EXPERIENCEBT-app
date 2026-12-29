/** Cómo se llama cada dato en pantalla. Lo que no esté aquí se dice sin nombre: nunca el del código. */
const FIELD: Record<string, string> = {
  accentColor: 'el color',
  address: 'la dirección',
  amount: 'el monto',
  basePrice: 'el precio',
  body: 'el mensaje',
  buyerEmail: 'el correo del comprador',
  buyerName: 'el nombre del comprador',
  buyerPhone: 'el teléfono del comprador',
  capacity: 'el cupo',
  cardAuthCode: 'la autorización de la terminal',
  cashPrice: 'el precio en efectivo',
  cashReceived: 'el efectivo recibido',
  category: 'la categoría',
  city: 'la ciudad',
  closingCashCounted: 'el efectivo contado',
  code: 'el código',
  codigoPostal: 'el código postal',
  color: 'el color',
  commissionRate: 'la comisión',
  count: 'la cantidad',
  customDomain: 'la dirección web',
  date: 'la fecha',
  description: 'la descripción',
  discountPercent: 'el descuento',
  discountValue: 'el descuento',
  domain: 'la dirección web',
  doorsAt: 'la apertura de puertas',
  durationMinutes: 'la duración',
  email: 'el correo',
  endDate: 'la fecha final',
  endsAt: 'la hora en que termina',
  firstName: 'el nombre',
  from: 'la fecha inicial',
  fullName: 'el nombre',
  imageUrl: 'la imagen',
  lastName: 'el apellido',
  legalName: 'la razón social',
  managerPin: 'el PIN de encargado',
  mapsUrl: 'el enlace de Google Maps',
  maxPerOrder: 'el máximo por compra',
  message: 'el mensaje',
  name: 'el nombre',
  newPassword: 'la contraseña nueva',
  note: 'la nota',
  notes: 'las notas',
  openingCash: 'el fondo inicial',
  password: 'la contraseña',
  phone: 'el teléfono',
  pin: 'el PIN',
  price: 'el precio',
  primaryColor: 'el color',
  q: 'la búsqueda',
  quantity: 'la cantidad',
  query: 'la búsqueda',
  reason: 'el motivo',
  receptorNombre: 'la razón social',
  receptorRfc: 'el RFC',
  rfc: 'el RFC',
  salesEndAt: 'el cierre de la venta',
  salesStartAt: 'la apertura de la venta',
  seatIds: 'los asientos',
  showtimes: 'los horarios',
  startDate: 'la fecha de inicio',
  startsAt: 'la fecha del evento',
  state: 'el estado',
  subdomain: 'la dirección web',
  supportEmail: 'el correo de atención',
  text: 'el texto',
  tickets: 'los boletos',
  title: 'el nombre',
  to: 'la fecha final',
  toEmail: 'el correo',
  totalCapacity: 'el aforo',
  url: 'el enlace',
  venueName: 'el nombre del recinto',
  website: 'el sitio web',
};

const number = (raw: string) => Number(raw).toLocaleString('es-MX');
const letters = (field: string, raw: string) =>
  /contraseña|código|PIN/.test(field) ? `${number(raw)} caracteres` : `${number(raw)} letras`;

type Say = (field: string, m: RegExpMatchArray) => string;

/** Los mensajes de class-validator, con el dato ya en español. El orden importa: gana el primero. */
const RULES: ReadonlyArray<readonly [RegExp, Say]> = [
  [/ should not be (?:empty|null or undefined)/, (f) => `Falta ${f}.`],
  [/ must be shorter than or equal to (\d+) characters/, (f, m) => `Acorta ${f}: máximo ${letters(f, m[1]!)}.`],
  [/ must be longer than or equal to 1 characters/, (f) => `Falta ${f}.`],
  [/ must be longer than or equal to (\d+) characters/, (f, m) => `Completa ${f}: mínimo ${letters(f, m[1]!)}.`],
  [/ must not be less than (-?[\d.]+)/, (f, m) => `Revisa ${f}: lo mínimo es ${number(m[1]!)}.`],
  [/ must not be greater than (-?[\d.]+)/, (f, m) => `Revisa ${f}: lo máximo es ${number(m[1]!)}.`],
  [/ must contain (?:at least|no more than|not more than) (\d+) elements/, (f) => `Revisa cuántos pusiste en ${f}.`],
  [/ must be an email/, (f) => `Revisa ${f}: debe ser como nombre@correo.com.`],
  [/ must be an integer number/, (f) => `Escribe ${f} con números enteros.`],
  [/ must be a number|numeric/, (f) => `Escribe ${f} con números.`],
  [/ must be a (?:valid ISO 8601 date string|Date instance)/, (f) => `Revisa ${f}.`],
  [/ must be an? (?:URL address|valid phone number)/, (f) => `Revisa ${f}.`],
  [/ must (?:be|match|have|contain)\b/, (f) => `Revisa ${f}.`],
];

const UNNAMED = 'Falta un dato o no es válido. Revisa lo que escribiste.';

const VALIDATOR = /^(?:each value in )?((?:[A-Za-z_]\w*|\d+)(?:\.(?:[A-Za-z_]\w*|\d+))*) (?:must|should) /;

/** «tickets.0.price must not be less than 0» → «Revisa el precio (número 1): lo mínimo es 0.» */
export function validationInSpanish(text: string): string | null {
  // Un dato que el servidor no conoce: la pantalla abierta es de otra versión.
  if (/property \S+ should not exist$/.test(text)) {
    return 'Esta pantalla ya no es la más reciente. Vuelve a cargarla e intenta de nuevo.';
  }
  const path = text.match(VALIDATOR)?.[1];
  if (!path) return null;
  const parts = path.split('.');
  const name = FIELD[[...parts].reverse().find((part) => !/^\d+$/.test(part)) ?? ''];
  if (!name) return UNNAMED;
  const position = parts.find((part) => /^\d+$/.test(part));
  const field = position ? `${name} (número ${Number(position) + 1})` : name;
  for (const [rule, say] of RULES) {
    const m = text.match(rule);
    if (m) return say(field, m);
  }
  return `Revisa ${field}.`;
}

/** Sin repetir, y sin la frase general cuando otra ya dice qué dato es. */
export function distinctMessages(messages: readonly string[]): string[] {
  const all = [...new Set(messages)];
  const named = all.filter((text) => text !== UNNAMED);
  return named.length ? named : all;
}
