/**
 * Datos de registro de una orden (`Order.posOps.registro`), listos para enseñarse en el detalle de la orden:
 * solo las llaves conocidas del registro (nunca el resto de `posOps`: terminal, autorización de tarjeta, etc.),
 * con su nombre en español y en un orden fijo.
 */
export type RegistrationField = { label: string; value: string };

const LABELS: Array<[key: string, label: string]> = [
  ['tipo', 'Tipo de registro'],
  ['folio', 'Folio'],
  ['empresa', 'Empresa'],
  ['cargo', 'Cargo'],
  ['sector', 'Sector'],
  ['institucion', 'Escuela'],
  ['carrera', 'Carrera'],
  ['productosInteres', 'Productos de interés'],
  ['areaInteres', 'Área de interés'],
  ['ciudad', 'Ciudad'],
  ['estado', 'Estado'],
  ['pais', 'País'],
  ['edad', 'Edad'],
  ['confirmado', 'Confirmó asistencia'],
  ['altaEnSitio', 'Alta en el lugar'],
  ['impresiones', 'Gafetes impresos'],
  ['origen', 'Origen'],
];

const MAX_VALUE = 300;
const MAX_OTROS = 20;

function text(value: unknown, key?: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    if (key === 'impresiones') return value === 0 ? 'Ninguno' : String(value);
    return String(value);
  }
  if (Array.isArray(value)) {
    const parts = value.map((v) => text(v)).filter((v): v is string => Boolean(v));
    return parts.length ? parts.join(', ').slice(0, MAX_VALUE) : null;
  }
  if (typeof value === 'string') {
    const s = value.replace(/\s+/g, ' ').trim();
    return s ? s.slice(0, MAX_VALUE) : null;
  }
  return null;
}

export function registrationFromPosOps(posOps: unknown): RegistrationField[] {
  if (!posOps || typeof posOps !== 'object' || Array.isArray(posOps)) return [];
  const reg = (posOps as Record<string, unknown>).registro;
  if (!reg || typeof reg !== 'object' || Array.isArray(reg)) return [];
  const data = reg as Record<string, unknown>;

  const out: RegistrationField[] = [];
  for (const [key, label] of LABELS) {
    const value = text(data[key], key);
    if (value) out.push({ label, value });
  }
  const otros = data.otros;
  if (otros && typeof otros === 'object' && !Array.isArray(otros)) {
    for (const [label, raw] of Object.entries(otros as Record<string, unknown>).slice(0, MAX_OTROS)) {
      const value = text(raw);
      const name = label.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (value && name) out.push({ label: name, value });
    }
  }
  return out;
}
