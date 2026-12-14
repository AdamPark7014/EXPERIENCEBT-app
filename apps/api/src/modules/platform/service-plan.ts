/**
 * Modalidad de servicio de cada cliente de ExperienceBT (pedido de Adam, 11-12-2026):
 * «podemos vender el servicio paulatinamente o podemos generar permanencia dentro de su
 * sistema con algún tipo de comisión o algún tipo de pago, pero que se quede fijamente».
 *
 * - `per_event` (paulatino): se contrata por evento. La página de venta vive mientras dura
 *   el evento y se da de baja sola `graceDays` días después del último.
 * - `permanent` (permanencia): el cliente se queda en la plataforma. Su dominio no vence;
 *   paga comisión, cargo fijo por boleto y/o mensualidad mientras el contrato siga vigente.
 *
 * Se guarda en `Organization.settings.servicePlan` (sin migración, igual que `domains` y
 * `storefront`). La comisión también se escribe en `Organization.commissionRate`, que es la
 * que ya usan órdenes, métricas y contabilidad.
 */

export type ServiceMode = 'per_event' | 'permanent';
export type ServicePlanStatus = 'active' | 'paused' | 'ended';

export type ServicePlan = {
  mode: ServiceMode;
  status: ServicePlanStatus;
  /** Comisión sobre la venta de boletos, 0–0.5 (0.08 = 8 %). */
  commissionRate: number;
  /** Cargo fijo por boleto vendido en línea, en MXN. */
  perTicketFee: number;
  /** Mensualidad en MXN (solo tiene sentido en permanencia; 0 = sin mensualidad). */
  monthlyFee: number;
  /** Cuota de arranque o de alta por evento, en MXN. */
  setupFee: number;
  /** Días que la página sigue en línea después del último evento (solo por evento). */
  graceDays: number;
  /** Inicio del contrato (ISO, día). */
  startsAt: string | null;
  /** Fin del contrato (ISO, día). Null = sin fecha de fin (se renueva). */
  endsAt: string | null;
  /** Nota interna (condiciones, quién lo cerró). Nunca la ve el cliente. */
  notes: string | null;
  updatedAt: string | null;
};

export type ServicePlanInput = Partial<Omit<ServicePlan, 'updatedAt'>>;

export const DEFAULT_SERVICE_PLAN: ServicePlan = {
  mode: 'per_event',
  status: 'active',
  commissionRate: 0.08,
  perTicketFee: 0,
  monthlyFee: 0,
  setupFee: 0,
  graceDays: 7,
  startsAt: null,
  endsAt: null,
  notes: null,
  updatedAt: null,
};

const MODES: readonly ServiceMode[] = ['per_event', 'permanent'];
const STATUSES: readonly ServicePlanStatus[] = ['active', 'paused', 'ended'];

export class ServicePlanError extends Error {}

function money(value: unknown, field: string, max: number): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > max) {
    throw new ServicePlanError(`${field} debe ser un número entre 0 y ${max}.`);
  }
  return Math.round(n * 100) / 100;
}

function day(value: unknown, field: string): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new ServicePlanError(`${field} no es una fecha válida.`);
  }
  return new Date(value).toISOString().slice(0, 10);
}

/** Lee lo guardado; cualquier dato roto cae al valor por omisión (nunca lanza). */
export function readServicePlan(settings: unknown, commissionRate?: number | null): ServicePlan {
  const raw =
    settings && typeof settings === 'object' && !Array.isArray(settings)
      ? (settings as Record<string, unknown>).servicePlan
      : null;
  const base: ServicePlan = {
    ...DEFAULT_SERVICE_PLAN,
    ...(typeof commissionRate === 'number' && Number.isFinite(commissionRate)
      ? { commissionRate }
      : {}),
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  try {
    return { ...normalizeServicePlan(raw as ServicePlanInput, base), updatedAt: typeof (raw as ServicePlan).updatedAt === 'string' ? (raw as ServicePlan).updatedAt : null };
  } catch {
    return base;
  }
}

/** Valida y completa un cambio parcial sobre el plan actual. Lanza `ServicePlanError`. */
export function normalizeServicePlan(input: ServicePlanInput, current: ServicePlan = DEFAULT_SERVICE_PLAN): ServicePlan {
  const mode = input.mode ?? current.mode;
  if (!MODES.includes(mode)) throw new ServicePlanError('Modalidad desconocida.');
  const status = input.status ?? current.status;
  if (!STATUSES.includes(status)) throw new ServicePlanError('Estado desconocido.');

  const commissionRate =
    input.commissionRate !== undefined ? money(input.commissionRate, 'La comisión', 0.5) : current.commissionRate;
  const perTicketFee =
    input.perTicketFee !== undefined ? money(input.perTicketFee, 'El cargo por boleto', 10_000) : current.perTicketFee;
  const monthlyFee =
    input.monthlyFee !== undefined ? money(input.monthlyFee, 'La mensualidad', 10_000_000) : current.monthlyFee;
  const setupFee =
    input.setupFee !== undefined ? money(input.setupFee, 'La cuota de arranque', 10_000_000) : current.setupFee;
  const graceDays =
    input.graceDays !== undefined ? Math.round(money(input.graceDays, 'Los días de gracia', 365)) : current.graceDays;
  const startsAt = input.startsAt !== undefined ? day(input.startsAt, 'El inicio') : current.startsAt;
  const endsAt = input.endsAt !== undefined ? day(input.endsAt, 'El fin') : current.endsAt;
  if (startsAt && endsAt && endsAt < startsAt) {
    throw new ServicePlanError('El fin del contrato no puede ser antes del inicio.');
  }
  const notes =
    input.notes !== undefined ? (input.notes?.toString().trim().slice(0, 1000) || null) : current.notes;

  return {
    mode,
    status,
    commissionRate,
    perTicketFee,
    // Por evento no hay mensualidad: se cobra comisión/cargo y arranque por evento.
    monthlyFee: mode === 'per_event' ? 0 : monthlyFee,
    setupFee,
    graceDays,
    startsAt,
    endsAt,
    notes,
    updatedAt: current.updatedAt,
  };
}

/**
 * Vigencia del dominio que corresponde al plan:
 * permanencia sin fin = indefinido; con fecha de fin = esa fecha;
 * por evento = fin del último evento + días de gracia.
 */
export function domainLifecycleFor(plan: ServicePlan): {
  mode: 'indefinite' | 'event_end' | 'date';
  graceDays: number;
  until: string | null;
} {
  if (plan.mode === 'permanent') {
    return plan.endsAt
      ? { mode: 'date', graceDays: plan.graceDays, until: plan.endsAt }
      : { mode: 'indefinite', graceDays: plan.graceDays, until: null };
  }
  return { mode: 'event_end', graceDays: plan.graceDays, until: null };
}

/** Lo que nos toca de un periodo con el plan: comisión + cargo por boleto + mensualidad. */
export function estimateEarnings(
  plan: ServicePlan,
  period: { gross: number; ticketsOnline: number; months?: number },
): { commission: number; perTicket: number; monthly: number; total: number } {
  const commission = Math.round(period.gross * plan.commissionRate * 100) / 100;
  const perTicket = Math.round(period.ticketsOnline * plan.perTicketFee * 100) / 100;
  const monthly = plan.mode === 'permanent' && plan.status === 'active' ? plan.monthlyFee * (period.months ?? 1) : 0;
  return { commission, perTicket, monthly, total: Math.round((commission + perTicket + monthly) * 100) / 100 };
}

/** Una línea en español para listas y tarjetas: «Permanente · 6 % + $5/boleto + $2,500/mes». */
export function describeServicePlan(plan: ServicePlan): string {
  const parts: string[] = [];
  if (plan.commissionRate > 0) parts.push(`${+(plan.commissionRate * 100).toFixed(2)} %`);
  if (plan.perTicketFee > 0) parts.push(`$${plan.perTicketFee.toLocaleString('es-MX')}/boleto`);
  if (plan.mode === 'permanent' && plan.monthlyFee > 0) parts.push(`$${plan.monthlyFee.toLocaleString('es-MX')}/mes`);
  const head = plan.mode === 'permanent' ? 'Permanente' : 'Por evento';
  return parts.length ? `${head} · ${parts.join(' + ')}` : head;
}
