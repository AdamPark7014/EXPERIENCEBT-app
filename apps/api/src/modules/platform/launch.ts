/**
 * Lanzamiento de un cliente (Adam, 16-12-2026: «en proceso está demasiado ineficiente»).
 *
 * Antes, para saber qué le faltaba a un cliente había que abrir siete pantallas (marca, evento, boletos, página,
 * dominio, pagos, equipo), y un evento creado desde el panel se quedaba en borrador y sin boletos emitidos: no
 * había forma de ponerlo a la venta sin un programador. Aquí vive la lógica pura: de los hechos de la base sale
 * un tablero con cada paso, qué hace la plataforma sola y qué necesita a una persona.
 *
 * Sin base de datos ni Nest: se prueba en `launch.spec.ts`.
 */

export type LaunchStepKey = 'brand' | 'event' | 'tickets' | 'page' | 'domain' | 'payments' | 'team' | 'plan' | 'sale';

/** done = listo · auto = lo hace «Poner a la venta» · todo = lo hace una persona · warn = se puede lanzar, con aviso. */
export type LaunchStepState = 'done' | 'auto' | 'todo' | 'warn';

export type LaunchStep = {
  key: LaunchStepKey;
  title: string;
  state: LaunchStepState;
  detail: string;
  /** true = sin esto no se puede poner a la venta. */
  blocking: boolean;
  action: { label: string; href: string } | null;
};

export type LaunchOfferFact = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  sold: number;
  available: boolean;
  /** Boletos ya emitidos en inventario (cualquier estado). */
  minted: number;
};

export type LaunchEventFact = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  status: string;
  /** El inventario salió de un mapa con asientos: se publica desde el evento, no aquí. */
  seated: boolean;
  offers: LaunchOfferFact[];
};

export type LaunchFacts = {
  now: Date;
  orgId: string;
  saleHost: string;
  brand: { hasLogo: boolean };
  events: LaunchEventFact[];
  page: { hasDraft: boolean; published: boolean; unpublishedChanges: boolean; running: boolean };
  domain: { status: 'pending_dns' | 'active' | 'removed' | 'error' | null; offline: boolean; lastError: string | null };
  payments: { ready: boolean; reason: string | null };
  team: { active: number };
  plan: { configured: boolean; summary: string };
};

export type LaunchOfferView = LaunchOfferFact & { missing: number };

export type LaunchEventView = {
  id: string;
  title: string;
  startsAt: string;
  status: string;
  seated: boolean;
  onSale: boolean;
  offers: LaunchOfferView[];
};

export type LaunchReport = {
  /** live = ya vende · ready = un clic · blocked = falta algo que solo hace una persona. */
  state: 'live' | 'ready' | 'blocked';
  percent: number;
  /** Pasos que alguien tiene que resolver (los automáticos no cuentan). */
  open: number;
  headline: string;
  steps: LaunchStep[];
  blockers: string[];
  warnings: string[];
  /** Lo que hará «Poner a la venta», en palabras. Vacío si no hay nada que hacer. */
  autoActions: string[];
  events: LaunchEventView[];
};

const PUBLIC_STATUSES = new Set(['SCHEDULED', 'LIVE', 'RESCHEDULED']);
const DEAD_STATUSES = new Set(['CANCELLED', 'COMPLETED']);

/** Tope por boleto para que un error de dedo no emita millones de filas. */
export const MAX_QUANTITY_PER_OFFER = 250_000;

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('es-MX')} ${n === 1 ? one : many}`;
}

/** Eventos que siguen por delante (no cancelados ni terminados). */
export function upcomingEvents(events: LaunchEventFact[], now: Date): LaunchEventFact[] {
  return events
    .filter((e) => !DEAD_STATUSES.has(e.status) && (e.endsAt ?? e.startsAt).getTime() >= now.getTime())
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** Boletos que faltan por emitir de un tipo de boleto (nunca negativo; con asientos no aplica). */
export function missingTickets(offer: Pick<LaunchOfferFact, 'quantity' | 'minted'>, seated: boolean): number {
  if (seated) return 0;
  return Math.max(0, Math.min(offer.quantity, MAX_QUANTITY_PER_OFFER) - offer.minted);
}

function eventOnSale(event: LaunchEventFact): boolean {
  if (!PUBLIC_STATUSES.has(event.status)) return false;
  const stocked = event.offers.filter((o) => o.quantity > 0);
  if (!stocked.length) return false;
  return stocked.every((o) => o.available && missingTickets(o, event.seated) === 0);
}

export function buildLaunchReport(facts: LaunchFacts): LaunchReport {
  const base = `/clients/${facts.orgId}`;
  const upcoming = upcomingEvents(facts.events, facts.now);
  const steps: LaunchStep[] = [];
  const autoActions: string[] = [];

  // 1. Marca
  steps.push(
    facts.brand.hasLogo
      ? { key: 'brand', title: 'Marca', state: 'done', detail: 'Logo y colores cargados.', blocking: false, action: null }
      : {
          key: 'brand',
          title: 'Marca',
          state: 'warn',
          detail: 'Sin logo: la tienda y el panel muestran solo el nombre.',
          blocking: false,
          action: { label: 'Ver marca', href: `${base}#marca` },
        },
  );

  // 2. Evento
  steps.push(
    upcoming.length
      ? {
          key: 'event',
          title: 'Evento',
          state: 'done',
          detail:
            upcoming.length === 1
              ? `${upcoming[0]!.title}.`
              : `${plural(upcoming.length, 'función', 'funciones')} por delante.`,
          blocking: false,
          action: null,
        }
      : {
          key: 'event',
          title: 'Evento',
          state: 'todo',
          detail: 'No hay ningún evento con fecha por delante.',
          blocking: true,
          action: { label: 'Nuevo evento', href: `${base}/evento` },
        },
  );

  // 3. Boletos
  const withoutStock = upcoming.filter((e) => !e.seated && !e.offers.some((o) => o.quantity > 0));
  const seatedDraft = upcoming.filter((e) => e.seated && !PUBLIC_STATUSES.has(e.status));
  const totalTickets = upcoming.reduce((s, e) => s + e.offers.reduce((t, o) => t + o.quantity, 0), 0);
  if (!upcoming.length) {
    steps.push({
      key: 'tickets',
      title: 'Boletos',
      state: 'todo',
      detail: 'Se capturan junto con el evento: nombre, precio y cuántos hay.',
      blocking: true,
      action: null,
    });
  } else if (withoutStock.length) {
    steps.push({
      key: 'tickets',
      title: 'Boletos',
      state: 'todo',
      detail:
        withoutStock.length === upcoming.length
          ? 'Falta decir cuántos boletos hay de cada tipo.'
          : `${plural(withoutStock.length, 'función', 'funciones')} sin cupo: falta decir cuántos boletos hay.`,
      blocking: withoutStock.length === upcoming.length,
      action: { label: 'Capturar cupo', href: `${base}#lanzamiento-boletos` },
    });
  } else {
    steps.push({
      key: 'tickets',
      title: 'Boletos',
      state: 'done',
      detail: `${plural(totalTickets, 'boleto', 'boletos')} con precio y cupo.`,
      blocking: false,
      action: null,
    });
  }

  // 4. Página de venta
  if (facts.page.running) {
    steps.push({
      key: 'page',
      title: 'Página de venta',
      state: 'warn',
      detail: 'La IA la está armando; tarda de 1 a 3 minutos.',
      blocking: false,
      action: { label: 'Ver avance', href: `${base}#pagina-venta` },
    });
  } else if (facts.page.unpublishedChanges) {
    steps.push({
      key: 'page',
      title: 'Página de venta',
      state: 'auto',
      detail: facts.page.published ? 'Hay cambios sin publicar.' : 'Está armada y sin publicar.',
      blocking: false,
      action: { label: 'Revisarla antes', href: `${base}#pagina-venta-pendiente` },
    });
    autoActions.push('Publicar la página de venta que está en borrador');
  } else if (facts.page.published) {
    steps.push({ key: 'page', title: 'Página de venta', state: 'done', detail: 'Publicada.', blocking: false, action: null });
  } else {
    steps.push({
      key: 'page',
      title: 'Página de venta',
      state: 'warn',
      detail: 'Sin armar: el público vería la página básica.',
      blocking: false,
      action: { label: 'Armarla con IA', href: `${base}#pagina-venta` },
    });
  }

  // 5. Dirección
  if (facts.domain.offline) {
    steps.push({
      key: 'domain',
      title: 'Dirección',
      state: 'auto',
      detail: `${facts.saleHost} está fuera de internet.`,
      blocking: false,
      action: null,
    });
    autoActions.push(`Volver a abrir ${facts.saleHost}`);
  } else if (facts.domain.status === 'pending_dns' || facts.domain.status === 'error') {
    steps.push({
      key: 'domain',
      title: 'Dirección',
      state: 'warn',
      detail:
        facts.domain.status === 'error'
          ? `${facts.saleHost} tiene un error de DNS${facts.domain.lastError ? `: ${facts.domain.lastError}` : '.'}`
          : `${facts.saleHost} todavía no responde; la plataforma lo reintenta sola.`,
      blocking: false,
      action: { label: 'Ver dominios', href: '/domains' },
    });
  } else if (facts.domain.status === 'removed') {
    steps.push({
      key: 'domain',
      title: 'Dirección',
      state: 'todo',
      detail: `${facts.saleHost} se dio de baja. Hay que darla de alta otra vez.`,
      blocking: true,
      action: { label: 'Ver dominios', href: '/domains' },
    });
  } else {
    steps.push({ key: 'domain', title: 'Dirección', state: 'done', detail: facts.saleHost, blocking: false, action: null });
  }

  // 6. Cobro en línea
  steps.push(
    facts.payments.ready
      ? { key: 'payments', title: 'Cobro en línea', state: 'done', detail: 'Pasarela conectada.', blocking: false, action: null }
      : {
          key: 'payments',
          title: 'Cobro en línea',
          state: 'warn',
          detail: 'Sin pasarela: se vende en taquilla, pero la página no puede cobrar.',
          blocking: false,
          action: { label: 'Conectar pasarela', href: '/settings/payments' },
        },
  );

  // 7. Equipo
  steps.push(
    facts.team.active > 0
      ? {
          key: 'team',
          title: 'Equipo del cliente',
          state: 'done',
          detail: `${plural(facts.team.active, 'cuenta activa', 'cuentas activas')}.`,
          blocking: false,
          action: null,
        }
      : {
          key: 'team',
          title: 'Equipo del cliente',
          state: 'warn',
          detail: 'Nadie del cliente tiene cuenta todavía.',
          blocking: false,
          action: { label: 'Crear cuenta', href: `${base}#equipo` },
        },
  );

  // 8. Modalidad
  steps.push(
    facts.plan.configured
      ? { key: 'plan', title: 'Modalidad y cobro', state: 'done', detail: facts.plan.summary, blocking: false, action: null }
      : {
          key: 'plan',
          title: 'Modalidad y cobro',
          state: 'warn',
          detail: `Sin confirmar; hoy aplica lo de fábrica (${facts.plan.summary}).`,
          blocking: false,
          action: { label: 'Confirmar', href: `${base}#modalidad` },
        },
  );

  // 9. A la venta
  const launchable = upcoming.filter((e) => !e.seated && e.offers.some((o) => o.quantity > 0));
  const pending = launchable.filter((e) => !eventOnSale(e));
  const toMint = pending.reduce((s, e) => s + e.offers.reduce((t, o) => t + missingTickets(o, false), 0), 0);
  const onSale = upcoming.filter(eventOnSale);
  if (pending.length) {
    steps.push({
      key: 'sale',
      title: 'A la venta',
      state: 'auto',
      detail: `${plural(pending.length, 'función lista', 'funciones listas')} para salir a la venta.`,
      blocking: false,
      action: null,
    });
    if (toMint > 0) autoActions.unshift(`Emitir ${plural(toMint, 'boleto', 'boletos')}`);
    autoActions.unshift(`Abrir la venta de ${plural(pending.length, 'función', 'funciones')}`);
  } else if (onSale.length && onSale.length === upcoming.length - seatedDraft.length && !seatedDraft.length) {
    steps.push({
      key: 'sale',
      title: 'A la venta',
      state: 'done',
      detail: `${plural(onSale.length, 'función', 'funciones')} en venta.`,
      blocking: false,
      action: null,
    });
  } else if (seatedDraft.length) {
    steps.push({
      key: 'sale',
      title: 'A la venta',
      state: 'todo',
      detail: `${plural(seatedDraft.length, 'función con asientos numerados', 'funciones con asientos numerados')}: se publica desde su mapa.`,
      blocking: onSale.length === 0,
      action: { label: 'Abrir el evento', href: `/events/${seatedDraft[0]!.id}/hub` },
    });
  } else {
    steps.push({
      key: 'sale',
      title: 'A la venta',
      state: 'todo',
      detail: 'Se abre sola en cuanto haya un evento con boletos.',
      blocking: true,
      action: null,
    });
  }

  const blockers = steps.filter((s) => s.blocking && s.state === 'todo').map((s) => `${s.title}: ${s.detail}`);
  const warnings = steps.filter((s) => s.state === 'warn').map((s) => `${s.title}: ${s.detail}`);
  const done = steps.filter((s) => s.state === 'done').length;
  const percent = Math.round((done / steps.length) * 100);
  // Lo que hace falta que alguien resuelva; lo que la plataforma hace sola no cuenta.
  const open = steps.filter((s) => s.state === 'todo' || s.state === 'warn').length;
  const saleStep = steps.find((s) => s.key === 'sale')!;

  let state: LaunchReport['state'];
  let headline: string;
  if (blockers.length) {
    state = 'blocked';
    headline = blockers.length === 1 ? 'Falta un paso para poder vender' : `Faltan ${blockers.length} pasos para poder vender`;
  } else if (autoActions.length) {
    state = 'ready';
    headline = saleStep.state === 'done'
        ? 'A la venta, con cambios por aplicar'
        : open > 0
          ? `Ya puede salir a la venta, con ${plural(open, 'pendiente', 'pendientes')}`
          : 'Listo para salir a la venta';
  } else {
    state = 'live';
    headline = warnings.length ? 'A la venta, con pendientes' : 'A la venta, todo en orden';
  }

  return {
    state,
    percent,
    open,
    headline,
    steps,
    blockers,
    warnings,
    autoActions: blockers.length ? [] : autoActions,
    events: upcoming.map((e) => ({
      id: e.id,
      title: e.title,
      startsAt: e.startsAt.toISOString(),
      status: e.status,
      seated: e.seated,
      onSale: eventOnSale(e),
      offers: e.offers.map((o) => ({ ...o, missing: missingTickets(o, e.seated) })),
    })),
  };
}

export class LaunchError extends Error {}

/**
 * Cambio de cupo de un boleto. No baja de lo ya vendido o apartado (`committed`); los disponibles son cupo − vendidos,
 * igual que al vender (`remainingQuantity` no descuenta apartados).
 */
export function planQuantityChange(
  offer: { soldQuantity: number },
  committed: number,
  quantity: number,
): { totalQuantity: number; remainingQuantity: number } {
  if (!Number.isInteger(quantity) || quantity < 0) throw new LaunchError('El cupo debe ser un número entero, 0 o más.');
  if (quantity > MAX_QUANTITY_PER_OFFER) {
    throw new LaunchError(`El cupo máximo por tipo de boleto es ${MAX_QUANTITY_PER_OFFER.toLocaleString('es-MX')}.`);
  }
  const floor = Math.max(committed, offer.soldQuantity);
  if (quantity < floor) {
    throw new LaunchError(`Ya hay ${floor.toLocaleString('es-MX')} vendidos o apartados: el cupo no puede ser menor.`);
  }
  return { totalQuantity: quantity, remainingQuantity: quantity - offer.soldQuantity };
}
