/**
 * Ajustes de venta y compra de un evento (fase 1 del plan Palco4 vs ExperienceBT).
 *
 * Viven en Event.metadata.saleSettings para no exigir migración. Un solo lugar
 * valida lo que escribe el panel, lo que lee la tienda y lo que aplica el API
 * al crear la orden, para que las tres partes digan lo mismo.
 */

export const ONLINE_SALE_STATUSES = [
  'auto',
  'coming_soon',
  'coming_soon_countdown',
  'box_office_only',
  'sold_out',
  'custom_closed',
] as const;
export type OnlineSaleStatus = (typeof ONLINE_SALE_STATUSES)[number];

export const ONLINE_SALE_STATUS_LABELS: Record<OnlineSaleStatus, string> = {
  auto: 'Según fechas e inventario',
  coming_soon: 'Próximamente',
  coming_soon_countdown: 'Próximamente con cuenta atrás',
  box_office_only: 'Solo en taquilla',
  sold_out: 'Agotado',
  custom_closed: 'Cerrado con aviso propio',
};

export interface BuyerQuestion {
  label: string;
  required: boolean;
}

export interface SaleSettings {
  status: OnlineSaleStatus;
  /** Texto que ve el comprador cuando la venta en línea no está abierta. */
  statusText: string;
  /** ISO 8601; solo con coming_soon_countdown. */
  countdownTo: string | null;
  /** Boletos por compra; null = sin tope propio (manda la oferta). */
  maxPerOrder: number | null;
  /** Boletos por correo en todo el evento; null = sin tope. */
  maxPerEmail: number | null;
  holderName: boolean;
  holderId: boolean;
  verifyEmail: boolean;
  questions: BuyerQuestion[];
  metaDescription: string;
  hashtag: string;
  tracking: {
    metaPixelId: string;
    tiktokPixelId: string;
    ga4Id: string;
    gtmId: string;
  };
  legalText: string;
}

export const SALE_SETTINGS_LIMITS = {
  statusText: 140,
  questionLabel: 80,
  questions: 2,
  metaDescription: 160,
  hashtag: 40,
  legalText: 4000,
  maxTickets: 100,
} as const;

export const DEFAULT_SALE_SETTINGS: SaleSettings = {
  status: 'auto',
  statusText: '',
  countdownTo: null,
  maxPerOrder: null,
  maxPerEmail: null,
  holderName: false,
  holderId: false,
  verifyEmail: false,
  questions: [],
  metaDescription: '',
  hashtag: '',
  tracking: { metaPixelId: '', tiktokPixelId: '', ga4Id: '', gtmId: '' },
  legalText: '',
};

/** Cada error apunta a su campo para que el panel lo muestre en su lugar. */
export interface SaleSettingsError {
  field: string;
  message: string;
}

const TRACKING_PATTERNS: Record<keyof SaleSettings['tracking'], { re: RegExp; example: string }> = {
  metaPixelId: { re: /^\d{10,20}$/, example: '1234567890123456' },
  tiktokPixelId: { re: /^[A-Z0-9]{15,25}$/, example: 'C4ABCDEF1234567890' },
  ga4Id: { re: /^G-[A-Z0-9]{6,12}$/, example: 'G-ABC123XYZ9' },
  gtmId: { re: /^GTM-[A-Z0-9]{5,9}$/, example: 'GTM-ABC1234' },
};

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function optInt(value: unknown): number | null | 'invalid' {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > SALE_SETTINGS_LIMITS.maxTickets) return 'invalid';
  return n;
}

/**
 * Normaliza lo que llegue (panel, IA o metadata vieja) y dice qué está mal.
 * Nunca lanza: con errores devuelve también el valor limpio para no perder lo escrito.
 */
export function normalizeSaleSettings(input: unknown): {
  value: SaleSettings;
  errors: SaleSettingsError[];
} {
  const raw = (input && typeof input === 'object' && !Array.isArray(input) ? input : {}) as Record<string, unknown>;
  const errors: SaleSettingsError[] = [];
  const value: SaleSettings = {
    ...DEFAULT_SALE_SETTINGS,
    tracking: { ...DEFAULT_SALE_SETTINGS.tracking },
    questions: [],
  };

  const status = str(raw.status) as OnlineSaleStatus;
  if (raw.status !== undefined && !ONLINE_SALE_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: 'Estado de venta desconocido.' });
  } else if (status) {
    value.status = status;
  }

  value.statusText = str(raw.statusText);
  if (value.statusText.length > SALE_SETTINGS_LIMITS.statusText) {
    errors.push({ field: 'statusText', message: `Máximo ${SALE_SETTINGS_LIMITS.statusText} caracteres.` });
  }
  if (value.status === 'custom_closed' && !value.statusText) {
    errors.push({ field: 'statusText', message: 'Escriba el aviso que verá el comprador.' });
  }

  const countdown = str(raw.countdownTo);
  if (countdown) {
    const t = new Date(countdown);
    if (Number.isNaN(t.getTime())) {
      errors.push({ field: 'countdownTo', message: 'Fecha inválida.' });
    } else {
      value.countdownTo = t.toISOString();
    }
  }
  if (value.status === 'coming_soon_countdown' && !value.countdownTo) {
    errors.push({ field: 'countdownTo', message: 'Indique cuándo abre la venta.' });
  }

  for (const key of ['maxPerOrder', 'maxPerEmail'] as const) {
    const n = optInt(raw[key]);
    if (n === 'invalid') {
      errors.push({ field: key, message: `Use un número entero de 1 a ${SALE_SETTINGS_LIMITS.maxTickets}, o déjelo vacío.` });
    } else {
      value[key] = n;
    }
  }
  if (value.maxPerOrder && value.maxPerEmail && value.maxPerOrder > value.maxPerEmail) {
    errors.push({ field: 'maxPerOrder', message: 'No puede ser mayor que el tope por correo.' });
  }

  value.holderName = raw.holderName === true;
  value.holderId = raw.holderId === true;
  value.verifyEmail = raw.verifyEmail === true;

  const questions = Array.isArray(raw.questions) ? raw.questions : [];
  if (questions.length > SALE_SETTINGS_LIMITS.questions) {
    errors.push({ field: 'questions', message: `Máximo ${SALE_SETTINGS_LIMITS.questions} preguntas.` });
  }
  questions.slice(0, SALE_SETTINGS_LIMITS.questions).forEach((q, i) => {
    const obj = (q && typeof q === 'object' ? q : {}) as Record<string, unknown>;
    const label = str(obj.label);
    if (!label) return; // una pregunta vacía se descarta, no es error
    if (label.length > SALE_SETTINGS_LIMITS.questionLabel) {
      errors.push({ field: `questions.${i}`, message: `Máximo ${SALE_SETTINGS_LIMITS.questionLabel} caracteres.` });
    }
    value.questions.push({ label: label.slice(0, SALE_SETTINGS_LIMITS.questionLabel), required: obj.required === true });
  });

  value.metaDescription = str(raw.metaDescription);
  if (value.metaDescription.length > SALE_SETTINGS_LIMITS.metaDescription) {
    errors.push({ field: 'metaDescription', message: `Máximo ${SALE_SETTINGS_LIMITS.metaDescription} caracteres.` });
  }
  value.hashtag = str(raw.hashtag).replace(/^#+/, '');
  if (value.hashtag && !/^[\p{L}\p{N}_]{1,40}$/u.test(value.hashtag)) {
    errors.push({ field: 'hashtag', message: 'Solo letras, números y guion bajo, sin espacios.' });
  }

  const tracking = (raw.tracking && typeof raw.tracking === 'object' ? raw.tracking : {}) as Record<string, unknown>;
  for (const key of Object.keys(TRACKING_PATTERNS) as (keyof SaleSettings['tracking'])[]) {
    const v = str(tracking[key]).toUpperCase();
    if (!v) continue;
    const { re, example } = TRACKING_PATTERNS[key];
    if (!re.test(v)) {
      errors.push({ field: `tracking.${key}`, message: `Formato esperado: ${example}` });
    }
    value.tracking[key] = v;
  }

  value.legalText = str(raw.legalText);
  if (value.legalText.length > SALE_SETTINGS_LIMITS.legalText) {
    errors.push({ field: 'legalText', message: `Máximo ${SALE_SETTINGS_LIMITS.legalText} caracteres.` });
  }

  return { value, errors };
}

/** Lee los ajustes guardados en Event.metadata (tolerante a metadata vieja). */
export function saleSettingsFromMetadata(metadata: unknown): SaleSettings {
  const meta = (metadata && typeof metadata === 'object' ? metadata : {}) as Record<string, unknown>;
  return normalizeSaleSettings(meta.saleSettings).value;
}

/** Canales que venden en sitio: el estado de venta en línea no los cierra. */
const ON_SITE_CHANNELS = new Set(['TAQUILLA', 'ADMIN']);

/**
 * Por qué no se puede vender ahora por este canal, o null si sí se puede.
 * El texto va directo al comprador.
 */
export function saleBlockReason(
  settings: SaleSettings,
  channel: string,
  now: Date = new Date(),
): string | null {
  if (ON_SITE_CHANNELS.has(channel.toUpperCase())) return null;
  switch (settings.status) {
    case 'auto':
      return null;
    case 'coming_soon':
      return settings.statusText || 'La venta abre pronto.';
    case 'coming_soon_countdown':
      if (settings.countdownTo && now.getTime() >= new Date(settings.countdownTo).getTime()) return null;
      return settings.statusText || 'La venta abre pronto.';
    case 'box_office_only':
      return settings.statusText || 'Los boletos se venden solo en taquilla.';
    case 'sold_out':
      return settings.statusText || 'Boletos agotados.';
    case 'custom_closed':
      return settings.statusText || 'La venta en línea está cerrada.';
    default:
      return null;
  }
}

/**
 * Revisa los topes de boletos. alreadyByEmail = boletos que ese correo ya tiene
 * en órdenes pagadas del evento. Devuelve el mensaje para el comprador o null.
 */
export function ticketLimitReason(
  settings: SaleSettings,
  requested: number,
  alreadyByEmail: number,
): string | null {
  if (settings.maxPerOrder && requested > settings.maxPerOrder) {
    return `Máximo ${settings.maxPerOrder} boletos por compra.`;
  }
  if (settings.maxPerEmail && alreadyByEmail + requested > settings.maxPerEmail) {
    const left = Math.max(0, settings.maxPerEmail - alreadyByEmail);
    return left > 0
      ? `Con este correo solo puede comprar ${left} boleto${left === 1 ? '' : 's'} más.`
      : `Este correo ya llegó al tope de ${settings.maxPerEmail} boletos.`;
  }
  return null;
}

/** Lo que la tienda puede ver: nada de topes por correo ni configuración interna. */
export interface PublicSaleSettings {
  maxPerOrder: number | null;
  buyerFields: CheckoutBuyerFields;
  metaDescription: string;
  hashtag: string;
  tracking: SaleSettings['tracking'];
  legalText: string;
}

export function publicSaleSettings(metadata: unknown): PublicSaleSettings {
  const s = saleSettingsFromMetadata(metadata);
  return {
    maxPerOrder: s.maxPerOrder,
    buyerFields: checkoutBuyerFields(s),
    metaDescription: s.metaDescription,
    hashtag: s.hashtag,
    tracking: { ...s.tracking },
    legalText: s.legalText,
  };
}

/** Lo que el checkout debe pedir por cada boleto. */
export interface CheckoutBuyerFields {
  holderName: boolean;
  holderId: boolean;
  questions: BuyerQuestion[];
}

export function checkoutBuyerFields(s: SaleSettings): CheckoutBuyerFields {
  return { holderName: s.holderName, holderId: s.holderId, questions: s.questions.map((q) => ({ ...q })) };
}

export function needsAttendeeData(f: CheckoutBuyerFields): boolean {
  return f.holderName || f.holderId || f.questions.length > 0;
}

/** Datos de un boleto tal como se guardan en Order.attendees (mismo orden que los boletos). */
export interface Attendee {
  name: string;
  idNumber: string;
  answers: string[];
}

export interface AttendeeError {
  index: number;
  field: 'name' | 'idNumber' | `answers.${number}`;
  message: string;
}

export const ATTENDEE_LIMITS = { name: 120, idNumber: 30, answer: 200 } as const;

/**
 * Revisa los datos por boleto contra lo que pide el evento. count = boletos de la orden.
 * Sin campos pedidos devuelve [] (no se guarda nada). Cada error dice boleto y campo.
 */
export function validateAttendees(
  fields: CheckoutBuyerFields,
  input: unknown,
  count: number,
): { value: Attendee[]; errors: AttendeeError[] } {
  if (!needsAttendeeData(fields)) return { value: [], errors: [] };
  const list = Array.isArray(input) ? input : [];
  const value: Attendee[] = [];
  const errors: AttendeeError[] = [];
  for (let i = 0; i < count; i++) {
    const raw = (list[i] && typeof list[i] === 'object' ? list[i] : {}) as Record<string, unknown>;
    const name = str(raw.name).slice(0, ATTENDEE_LIMITS.name);
    const idNumber = str(raw.idNumber).toUpperCase().slice(0, ATTENDEE_LIMITS.idNumber);
    const rawAnswers = Array.isArray(raw.answers) ? raw.answers : [];
    const answers = fields.questions.map((_, q) => str(rawAnswers[q]).slice(0, ATTENDEE_LIMITS.answer));
    if (fields.holderName && name.length < 3) {
      errors.push({ index: i, field: 'name', message: 'Escriba nombre y apellido.' });
    }
    if (fields.holderId && !/^[A-Z0-9-]{5,30}$/.test(idNumber)) {
      errors.push({ index: i, field: 'idNumber', message: 'Escriba la clave de su INE o el número de pasaporte.' });
    }
    fields.questions.forEach((q, qi) => {
      if (q.required && !answers[qi]) {
        errors.push({ index: i, field: `answers.${qi}`, message: 'Esta respuesta es obligatoria.' });
      }
    });
    value.push({ name: fields.holderName ? name : '', idNumber: fields.holderId ? idNumber : '', answers });
  }
  return { value, errors };
}
