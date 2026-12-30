import type { AuditEntry } from '@/lib/queries/audit';

/** Los cuatro temas por los que alguien busca en el historial, más lo que solo le importa al sistema. */
export type AuditTopic = 'money' | 'event' | 'gate' | 'people' | 'system';

export const TOPICS: ReadonlyArray<{ value: 'all' | Exclude<AuditTopic, 'system'>; label: string }> = [
  { value: 'all', label: 'Todo' },
  { value: 'money', label: 'Dinero' },
  { value: 'event', label: 'Eventos' },
  { value: 'gate', label: 'Puerta y boletos' },
  { value: 'people', label: 'Cuentas' },
];

/** Qué pasó, en palabras. `sensitive` marca lo que conviene revisar. */
const ACTIONS: Record<string, readonly [label: string, topic: AuditTopic, sensitive?: true]> = {
  // Cuentas
  AUTH_LOGIN_SUCCEEDED: ['Entró al panel', 'people'],
  AUTH_OAUTH_LOGIN_SUCCEEDED: ['Entró con Google', 'people'],
  USER_LOGIN: ['Entró al panel', 'people'],
  AUTH_LOGIN_FAILED: ['Intento de entrada fallido', 'people', true],
  AUTH_OAUTH_LINK_REJECTED: ['Entrada con Google rechazada', 'people', true],
  AUTH_LOGOUT: ['Cerró sesión', 'people'],
  AUTH_ALL_SESSIONS_REVOKED: ['Cerró sesión en todos sus equipos', 'people', true],
  AUTH_PASSWORD_CHANGED: ['Cambió su contraseña', 'people', true],
  AUTH_PASSWORD_CHANGE_FAILED: ['Falló al cambiar su contraseña', 'people', true],
  PLATFORM_ACCOUNT_PASSWORD_RESET: ['Dio una contraseña nueva', 'people', true],
  AUTH_PASSWORD_RESET: ['Cambió su contraseña', 'people', true],
  AUTH_REFRESH_REUSE_DETECTED: ['Sesión copiada: se cerró por seguridad', 'people', true],
  AUTH_ACCOUNT_DELETED: ['Borró su cuenta', 'people', true],
  TEAM_MEMBER_INVITED: ['Agregó a una persona al equipo', 'people', true],
  TEAM_MEMBER_CREATED_WITH_SCOPE: ['Agregó a una persona al equipo', 'people', true],
  TEAM_EXPRESS_CREATED: ['Creó cuentas de equipo en lote', 'people', true],
  TEAM_MEMBER_UPDATED: ['Cambió una cuenta del equipo', 'people', true],
  TEAM_MEMBER_ENABLED: ['Reactivó una cuenta del equipo', 'people', true],
  TEAM_MEMBER_DISABLED: ['Desactivó una cuenta del equipo', 'people', true],
  TEAM_FIELD_ENABLED: ['Activó al personal de campo', 'people', true],
  TEAM_FIELD_DISABLED: ['Desactivó al personal de campo', 'people', true],
  PLATFORM_ACCOUNT_ACTIVATED: ['Reactivó una cuenta', 'people', true],
  PLATFORM_ACCOUNT_DEACTIVATED: ['Desactivó una cuenta', 'people', true],
  TEAM_MEMBER_SCOPE_UPDATED: ['Cambió a qué eventos entra una persona', 'people', true],
  EVENT_ASSIGNMENT_UPSERTED: ['Dio acceso a un evento', 'people'],
  EVENT_ASSIGNMENT_REMOVED: ['Quitó el acceso a un evento', 'people'],
  ACCESS_ROLE_CREATED: ['Creó un tipo de cuenta', 'people'],
  ACCESS_ROLE_UPDATED: ['Cambió un tipo de cuenta', 'people', true],
  ACCESS_ROLE_DELETED: ['Borró un tipo de cuenta', 'people', true],
  API_KEY_CREATED: ['Creó una llave de conexión', 'people', true],
  API_KEY_REVOKED: ['Quitó una llave de conexión', 'people', true],
  VAULT_REVEALED: ['Vio una contraseña guardada', 'people', true],
  VAULT_OPENED: ['Abrió las contraseñas guardadas', 'people', true],
  VAULT_ROTATED: ['Cambió una contraseña guardada', 'people', true],
  VAULT_OPEN_FAILED: ['No pudo abrir las contraseñas guardadas', 'people', true],
  ORG_UPDATED: ['Cambió los datos de la organización', 'people'],
  BRANDING_UPDATED: ['Cambió la marca', 'event'],
  PLATFORM_CLIENT_CREATED: ['Creó un cliente', 'people'],
  PLATFORM_CLIENT_UPDATED: ['Cambió los datos de un cliente', 'people'],
  PLATFORM_CLIENT_DELETED: ['Borró un cliente', 'people', true],
  PLATFORM_CLIENT_GO_LIVE: ['Puso un cliente a la venta', 'event'],
  PLATFORM_STOREFRONT_ONLINE: ['Encendió la tienda de un cliente', 'event'],
  PLATFORM_STOREFRONT_OFFLINE: ['Apagó la tienda de un cliente', 'event', true],
  PLATFORM_MARKETPLACE_ON: ['Mostró un cliente en la cartelera', 'event'],
  PLATFORM_MARKETPLACE_OFF: ['Quitó un cliente de la cartelera', 'event', true],
  PLATFORM_SERVICE_PLAN_UPDATED: ['Cambió el contrato de un cliente', 'money', true],
  'domains.provision': ['Activó una dirección web', 'event'],
  'domains.register': ['Registró una dirección web', 'event'],
  'domains.custom': ['Conectó una dirección web propia', 'event'],
  'domains.remove': ['Quitó una dirección web', 'event', true],

  // Eventos
  EVENT_CREATED: ['Creó un evento', 'event'],
  EVENT_PUBLISHED: ['Publicó un evento', 'event'],
  EVENT_SCHEDULED: ['Programó un evento', 'event'],
  EVENT_DUPLICATED: ['Duplicó un evento', 'event'],
  EVENT_ARCHIVED: ['Archivó un evento', 'event', true],
  EVENT_UNARCHIVED: ['Recuperó un evento archivado', 'event'],
  EVENT_PUBLISH: ['Publicó un evento', 'event'],
  EVENT_CANCELLED: ['Canceló un evento', 'event', true],
  EVENT_RESCHEDULED: ['Cambió la fecha de un evento', 'event', true],
  EVENT_SERIES_CREATED: ['Creó varias fechas', 'event'],
  EVENT_SERIES_LEGACY_CREATED: ['Creó varias fechas', 'event'],
  EVENT_SERIES_EXTENDED: ['Agregó fechas', 'event'],
  EVENT_RESIDENCY_CREATED: ['Creó una temporada', 'event'],
  EVENT_SALE_WINDOWS_UPDATED: ['Cambió cuándo abre o cierra la venta', 'event', true],
  EVENT_QUEUE_UPDATED: ['Cambió la fila virtual', 'event'],
  EVENT_SALE_SETTINGS_UPDATED: ['Cambió las reglas de compra', 'event'],
  EVENT_CHANNELS_ALLOCATED: ['Cambió el reparto por canal', 'event'],
  EVENT_CAMPAIGN_CREATED: ['Creó una campaña', 'event'],
  SALE_PHASE_CREATED: ['Creó una etapa de venta', 'event'],
  SALE_PHASE_UPDATED: ['Cambió una etapa de venta', 'event'],
  CAMPAIGN_CREATED: ['Creó una campaña', 'event'],
  SALE_PHASE_DELETED: ['Borró una etapa de venta', 'event'],
  CHANNELS_CONFIGURED: ['Cambió los canales de venta', 'event'],
  CHANNEL_API_PARTNER_ADDED: ['Agregó un canal de venta', 'event'],
  CHANNEL_INVENTORY_ALLOCATED: ['Cambió el reparto por canal', 'event'],
  CHANNEL_REALLOCATED: ['Cambió el reparto por canal', 'event'],
  DATA_IMPORT_COMMITTED: ['Importó datos', 'event'],
  VENUE_CREATED: ['Creó un recinto', 'event'],
  VENUE_BLACKOUT_CREATED: ['Bloqueó fechas de un recinto', 'event'],
  VENUE_BLACKOUT_DELETED: ['Liberó fechas de un recinto', 'event'],
  'event.publish_layout': ['Creó los boletos del mapa', 'event'],
  'layout.create': ['Creó un mapa', 'event'],
  'venue_layout.save': ['Guardó el mapa de un recinto', 'event'],
  'layout.seats_hold': ['Apartó asientos del mapa', 'event'],
  'layout.seats_release': ['Liberó asientos del mapa', 'event'],
  'layout.sightlines': ['Revisó la vista de los asientos', 'system'],
  WAITLIST_JOIN: ['Se apuntó a la lista de espera', 'event'],
  WAITLIST_NOTIFY_BATCH: ['Avisó a la lista de espera', 'event'],

  // Ventas y dinero
  'payment.order.failed': ['Pago rechazado', 'money'],
  'payment.order.reversed': ['Pago devuelto por el banco', 'money', true],
  'payment.order.paid_unfulfilled': ['Pago recibido sin boletos entregados', 'money', true],
  'payment_gateway.saved': ['Cambió la cuenta de cobro', 'money', true],
  'payment_gateway.removed': ['Quitó la cuenta de cobro', 'money', true],
  'pos.void': ['Anuló una venta de taquilla', 'money', true],
  'pos.exchange': ['Cambió boletos en taquilla', 'money'],
  'pos.session.start': ['Abrió caja', 'money'],
  'pos.session.end': ['Cerró caja', 'money'],
  'pos.session.handoff': ['Entregó la caja a otra persona', 'money'],
  'pos.session.cash_drop': ['Retiró efectivo de la caja', 'money', true],
  'pos.manager_pin.set': ['Cambió el PIN de encargado', 'money', true],
  'pos.manager_pin.failed': ['PIN de encargado incorrecto', 'money', true],
  'pos.offline.sync': ['Subió ventas hechas sin internet', 'money'],
  'pos.terminal.init': ['Preparó una caja', 'money'],
  'pos.terminal.offline_enable': ['Permitió vender sin internet', 'money'],
  'pos.printer.save': ['Dio de alta una impresora de boletos', 'gate'],
  'pos.printer.remove': ['Quitó una impresora de boletos', 'gate'],
  'pos.ticket.printed': ['Imprimió boletos desde el teléfono', 'gate'],
  TERMINAL_REGISTERED: ['Registró una terminal', 'money'],
  TAQUILLA_LOCATION_ADDED: ['Agregó una taquilla', 'money'],
  PRICE_UPDATE: ['Cambió un precio', 'money', true],
  EVENT_OFFER_CREATED: ['Agregó un tipo de boleto', 'money', true],
  EVENT_OFFER_UPDATED: ['Cambió un precio o cupo', 'money', true],
  EVENT_BULK_PRICING_UPDATED: ['Cambió varios precios', 'money', true],
  EVENT_PRICING_RULES_UPDATED: ['Cambió las reglas de precio', 'money', true],
  PLATFORM_OFFER_QUANTITY_SET: ['Cambió el cupo de una zona', 'money', true],
  'pricing.recommendations.generated': ['Pidió sugerencias de precio', 'money'],
  'pricing.recommendations.applied': ['Aplicó precios sugeridos', 'money', true],
  'pricing.recommendation.approved': ['Aceptó un precio sugerido', 'money', true],
  'pricing.recommendation.rejected': ['Descartó un precio sugerido', 'money'],
  ORDER_CANCELLED: ['Canceló una compra', 'money', true],
  ORDER_REFUND: ['Reembolsó una compra', 'money', true],
  ORDER_REFUND_REQUESTED: ['Pidió un reembolso', 'money', true],
  REFUND_REQUESTED: ['Reembolso por terminar en el banco', 'money', true],
  REFUND_COMPLETED: ['Reembolso hecho', 'money', true],
  REFUND_MANUAL_COMPLETED: ['Hizo un reembolso', 'money', true],
  REFUND_WITHDRAWN: ['Retiró un reembolso pedido', 'money', true],
  PAYOUT_APPROVE: ['Aprobó un pago al organizador', 'money', true],
  PAYOUT_PROCESSING: ['Pago al organizador en camino', 'money'],
  PAYOUT_COMPLETED: ['Pago al organizador hecho', 'money'],
  REPORTING_SALES_CSV_EXPORT: ['Descargó las ventas', 'money'],
  // Se guarda con solo abrir la pantalla: no es un cambio y llenaba la lista.
  REPORTING_SETTLEMENT_GENERATED: ['Consultó una liquidación', 'system'],
  BILLING_FISCAL_PROFILE_UPSERT: ['Cambió los datos fiscales', 'money'],
  CFDI_STAMPED: ['Emitió una factura', 'money'],
  SEASON_PASS_CREATED: ['Creó un abono', 'money'],
  SEASON_PASS_PURCHASED: ['Venta de un abono', 'money'],
  LOYALTY_POINTS_AWARDED: ['Dio puntos', 'money'],

  // Puerta y boletos
  SCAN_OVERRIDE: ['Dejó pasar sin validar', 'gate', true],
  EVENT_COMPS_SENT: ['Envió cortesías', 'gate', true],
  ORDER_EMAIL_RESENT: ['Reenvió los boletos', 'gate'],
  ORDER_EMAIL_RESEND_OVERRIDE: ['Reenvió boletos ya usados', 'gate', true],
  ORDER_EMAIL_FORCE_RESENT: ['Reenvió boletos ya usados', 'gate', true],
  ORDER_BUYER_EMAIL_UPDATED: ['Cambió el correo de una compra', 'gate', true],
  'pos.order.email_resent': ['Reenvió los boletos', 'gate'],
  'pos.order.buyer_email_updated': ['Cambió el correo de una compra', 'gate', true],
  'pos.willcall.fulfill': ['Entregó boletos en taquilla', 'gate'],
  RESALE_LISTING_CREATE: ['Puso un boleto en reventa', 'gate'],
  RESALE_LISTING_CANCEL: ['Quitó un boleto de la reventa', 'gate'],
  RESALE_OFFER_CREATE: ['Ofreció por un boleto en reventa', 'gate'],
  RESALE_OFFER_ACCEPT: ['Aceptó una oferta de reventa', 'gate'],
  RESALE_OFFER_REJECT: ['Rechazó una oferta de reventa', 'gate'],
  TICKET_TRANSFER_INITIATED: ['Mandó un boleto a otra persona', 'gate'],
  TICKET_TRANSFER_ACCEPTED: ['Recibió un boleto', 'gate'],
  TICKET_TRANSFER_CANCELLED: ['Canceló el envío de un boleto', 'gate'],
  'access_zone.create': ['Creó una zona de acceso', 'gate'],
  'access.zone.create': ['Creó una zona de acceso', 'gate'],
  'access_zone.update': ['Cambió una zona de acceso', 'gate'],
  'access_zone.delete': ['Borró una zona de acceso', 'gate', true],
  'fraud.flag.created': ['Compra marcada como sospechosa', 'money', true],
  'fraud.flag.resolved': ['Revisó una compra sospechosa', 'money'],

  // Cada venta está en Ventas y cada lectura en Accesos: aquí tapaban lo que alguien cambió.
  'order.completed': ['Venta en línea', 'system'],
  'payment.order.completed': ['Pago recibido', 'system'],
  'pos.checkout': ['Venta en taquilla', 'system'],
  'ticket.scan': ['Boleto escaneado', 'system'],
  'ticket.scan.denied': ['Boleto rechazado en la puerta', 'system'],

  // Pasos internos de una compra: no son algo que alguien «hizo».
  'inventory.hold.created': ['Boletos apartados', 'system'],
  'inventory.hold.released': ['Boletos liberados', 'system'],
  'payment.intent.created': ['Empezó un pago', 'system'],
  'fraud.aml.checked': ['Revisión automática', 'system'],
  'fraud.kyc.checked': ['Revisión automática', 'system'],
};

export function actionLabel(action: string): string {
  return ACTIONS[action]?.[0] ?? 'Otro cambio';
}

export function actionTopic(action: string): AuditTopic {
  return ACTIONS[action]?.[1] ?? 'event';
}

const names = Object.keys(ACTIONS);

/** Qué acciones pedir al servidor para un tema. Una acción nueva sin nombre aún sale en «Todo» y en «Eventos». */
export function topicActions(topic: string): { actions?: string[]; skip?: string[] } {
  if (topic === 'all') return { skip: names.filter((a) => actionTopic(a) === 'system') };
  if (topic === 'event') return { skip: names.filter((a) => actionTopic(a) !== 'event') };
  return { actions: names.filter((a) => actionTopic(a) === topic) };
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Las acciones cuyo nombre en pantalla contiene lo escrito, con o sin acentos. */
export function actionsNamed(text: string): string[] {
  const needle = plain(text.trim());
  return needle ? names.filter((a) => plain(actionLabel(a)).includes(needle)) : [];
}

/** Lo que conviene revisar, para los avisos de arriba. */
export const SENSITIVE_ACTIONS = names.filter((a) => ACTIONS[a]?.[2]);

/** Un reenvío forzado llega como acción propia o como bandera de un reenvío normal. */
export function isForcedResend(entry: Pick<AuditEntry, 'action' | 'metadata'>): boolean {
  return (
    entry.action === 'ORDER_EMAIL_RESEND_OVERRIDE' ||
    (entry.action.toLowerCase().endsWith('email_resent') && entry.metadata?.override === true)
  );
}

export function isSensitive(entry: Pick<AuditEntry, 'action' | 'metadata'>): boolean {
  return Boolean(ACTIONS[entry.action]?.[2]) || isForcedResend(entry);
}

export function entryLabel(entry: Pick<AuditEntry, 'action' | 'metadata'>): string {
  return isForcedResend(entry) ? 'Reenvió boletos ya usados' : actionLabel(entry.action);
}
