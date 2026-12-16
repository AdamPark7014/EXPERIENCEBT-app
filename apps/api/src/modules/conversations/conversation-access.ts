/**
 * Conversación por evento: quién ve y quién escribe en cada carril (16-12-2026).
 *
 * Un evento tiene UNA conversación con cuatro carriles. Nadie recibe un chat por cada persona: cada quien ve solo los
 * carriles y los hilos de su nivel. Este archivo es lógica pura (sin base de datos) para poder probar la matriz de
 * permisos completa; `ConversationService` solo carga filas y pregunta aquí.
 *
 * Niveles (derivados del rol que ya existe, sin columnas nuevas):
 *  - `ebt`          SUPER_ADMIN: dirección y cuenta de ExperienceBT. Ve todo.
 *  - `direccion`    ADMIN o PROMOTER de la organización del evento: el cliente.
 *  - `supervision`  VENUE_MANAGER: supervisión de campo.
 *  - `campo`        TAQUILLA o SCANNER: una estación. Solo su hilo y los avisos.
 *  - `ninguno`      cualquier otro (comprador, artista): la atención al público llega en una fase posterior.
 */

export const LANES = ['INTERNAL', 'TABLE', 'FIELD', 'PUBLIC'] as const;
export type Lane = (typeof LANES)[number];

export const THREAD_KINDS = ['TOPIC', 'STATION', 'BROADCAST', 'CASE'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];

export type Level = 'ebt' | 'direccion' | 'supervision' | 'campo' | 'ninguno';

export const LANE_LABELS: Record<Lane, string> = {
  INTERNAL: 'Interno EBT',
  TABLE: 'Mesa del evento',
  FIELD: 'Operación de campo',
  PUBLIC: 'Atención al público',
};

export type Viewer = {
  userId: string;
  role: string;
  organizationId?: string | null;
};

export type ThreadFact = {
  lane: Lane;
  kind: ThreadKind;
  /** Dueño del hilo de estación (la taquilla o la puerta). */
  stationUserId?: string | null;
  closedAt?: Date | null;
};

export type MessageFact = {
  internalNote: boolean;
};

/** Nivel del usuario frente a un evento de `eventOrgId`. Otra organización nunca entra. */
export function levelOf(viewer: Viewer, eventOrgId: string): Level {
  if (viewer.role === 'SUPER_ADMIN') return 'ebt';
  if (!viewer.organizationId || viewer.organizationId !== eventOrgId) return 'ninguno';
  switch (viewer.role) {
    case 'ADMIN':
    case 'PROMOTER':
      return 'direccion';
    case 'VENUE_MANAGER':
      return 'supervision';
    case 'TAQUILLA':
    case 'SCANNER':
      return 'campo';
    default:
      return 'ninguno';
  }
}

const LANES_BY_LEVEL: Record<Level, readonly Lane[]> = {
  ebt: ['INTERNAL', 'TABLE', 'FIELD', 'PUBLIC'],
  direccion: ['TABLE', 'PUBLIC'],
  supervision: ['FIELD'],
  campo: ['FIELD'],
  ninguno: [],
};

export function visibleLanes(level: Level): Lane[] {
  return [...LANES_BY_LEVEL[level]];
}

/** ¿Este nivel puede leer el hilo? El personal de campo solo lee el suyo y los avisos generales. */
export function canReadThread(level: Level, viewer: Viewer, thread: ThreadFact): boolean {
  if (!LANES_BY_LEVEL[level].includes(thread.lane)) return false;
  if (level !== 'campo') return true;
  if (thread.kind === 'BROADCAST') return true;
  return thread.kind === 'STATION' && !!thread.stationUserId && thread.stationUserId === viewer.userId;
}

/** ¿Puede escribir? Los avisos generales los escriben supervisión y ExperienceBT; el campo solo los lee. */
export function canWriteThread(level: Level, viewer: Viewer, thread: ThreadFact): boolean {
  if (!canReadThread(level, viewer, thread)) return false;
  if (thread.closedAt) return false;
  if (thread.kind === 'BROADCAST') return level === 'ebt' || level === 'supervision';
  return true;
}

/** Las notas internas son de ExperienceBT: nadie más las ve, ni en hilos que sí puede leer. */
export function canReadMessage(level: Level, message: MessageFact): boolean {
  return !message.internalNote || level === 'ebt';
}

export function canWriteInternalNote(level: Level): boolean {
  return level === 'ebt';
}

/** Hilos de tema que cada nivel puede abrir, por carril. Los de estación y los avisos los crea el sistema. */
export function canCreateTopic(level: Level, lane: Lane): boolean {
  if (lane === 'INTERNAL') return level === 'ebt';
  if (lane === 'TABLE') return level === 'ebt' || level === 'direccion';
  return false;
}

/** Frase «Lo ven: …» que acompaña cada hilo, para que nadie escriba sin saber quién lee. */
export function audienceLabel(thread: ThreadFact, stationName?: string | null): string {
  switch (thread.lane) {
    case 'INTERNAL':
      return 'Solo ExperienceBT';
    case 'TABLE':
      return 'Lo ven: ExperienceBT y la dirección del cliente';
    case 'PUBLIC':
      return 'Lo ven: el comprador, ExperienceBT y la dirección del cliente';
    case 'FIELD':
      if (thread.kind === 'BROADCAST') return 'Lo lee todo el campo; escriben supervisión y ExperienceBT';
      return `Lo ven: ${stationName?.trim() || 'la estación'}, supervisión y ExperienceBT`;
  }
}

export type DefaultThread = { lane: Lane; kind: ThreadKind; title: string };

/** Hilos con los que nace la conversación de un evento. Los de estación se suman por cada persona asignada. */
export const DEFAULT_THREADS: readonly DefaultThread[] = [
  { lane: 'INTERNAL', kind: 'TOPIC', title: 'General' },
  { lane: 'TABLE', kind: 'TOPIC', title: 'Operación' },
  { lane: 'TABLE', kind: 'TOPIC', title: 'Pagos y reembolsos' },
  { lane: 'FIELD', kind: 'BROADCAST', title: 'Avisos a todo el campo' },
];

export const MAX_BODY = 4000;
export const MAX_TITLE = 120;

/** Limpia el texto de un mensaje. Devuelve `null` si queda vacío. */
export function cleanBody(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (!text) return null;
  return text.slice(0, MAX_BODY);
}

export function cleanTitle(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length < 2) return null;
  return text.slice(0, MAX_TITLE);
}
