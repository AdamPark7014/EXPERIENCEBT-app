'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  useConversation,
  useConversationThread,
  useCreateConversationTopic,
  usePostConversationMessage,
  type ConversationLane,
  type ConversationLaneId,
} from '@/lib/queries/conversation';
import styles from './conversation.module.scss';

const MAX_BODY = 4000;

/** Íconos de trazo, en blanco sobre un mosaico de color (mismo lenguaje que el menú del panel). */
const PATH = {
  lock: 'M7 10h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM8 10V7a4 4 0 0 1 8 0v3',
  table: 'M5 5h14v10H9l-4 4z',
  ticket: 'M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z',
  person: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7',
  megaphone: 'M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  send: 'M12 19V5M5 12l7-7l7 7',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 6l-6 6l6 6',
} as const;

const LANE_LOOK: Record<ConversationLaneId, { color: string; icon: keyof typeof PATH }> = {
  INTERNAL: { color: '#64748b', icon: 'lock' },
  TABLE: { color: '#7c5cff', icon: 'table' },
  FIELD: { color: '#16a34a', icon: 'ticket' },
  PUBLIC: { color: '#2f6fed', icon: 'person' },
};

function threadLook(laneId: ConversationLaneId, kind: string): { color: string; icon: keyof typeof PATH } {
  if (kind === 'STATION') return { color: '#ea580c', icon: 'ticket' };
  if (kind === 'BROADCAST') return { color: '#e5484d', icon: 'megaphone' };
  if (kind === 'CASE') return { color: '#2f6fed', icon: 'person' };
  return LANE_LOOK[laneId];
}

/** Color del nivel de quien escribe; ExperienceBT va en plata, la marca. */
const LEVEL_TONE: Record<string, string> = {
  ExperienceBT: 'chrome',
  'Dirección del cliente': 'violet',
  'Supervisión de campo': 'indigo',
  'Personal de campo': 'green',
};

function Glyph({ name, size = 16 }: { name: keyof typeof PATH; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATH[name]} />
    </svg>
  );
}

function Tile({ color, icon, size = 28 }: { color: string; icon: keyof typeof PATH; size?: number }) {
  return (
    <span className={styles.tile} style={{ background: color, width: size, height: size }} aria-hidden>
      <Glyph name={icon} size={Math.round(size * 0.56)} />
    </span>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const timeFmt = new Intl.DateTimeFormat('es-MX', {
  hour: 'numeric',
  minute: '2-digit',
});
const dayFmt = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
});

function when(iso: string): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? timeFmt.format(d) : `${dayFmt.format(d)}, ${timeFmt.format(d)}`;
}

/** Borradores por hilo: cambiar de hilo o recargar no borra lo que se estaba escribiendo. */
function draftKey(eventId: string, threadId: string) {
  return `ebt:conv-draft:${eventId}:${threadId}`;
}
function readDraft(eventId: string, threadId: string): string {
  try {
    return window.sessionStorage.getItem(draftKey(eventId, threadId)) ?? '';
  } catch {
    return '';
  }
}
function writeDraft(eventId: string, threadId: string, value: string) {
  try {
    if (value) window.sessionStorage.setItem(draftKey(eventId, threadId), value);
    else window.sessionStorage.removeItem(draftKey(eventId, threadId));
  } catch {
    /* almacenamiento bloqueado: el borrador vive solo en memoria */
  }
}

/**
 * Conversación del evento: un solo lugar con carriles. Cada quien ve solo los carriles y los hilos de su nivel (lo
 * decide la API). Cada hilo dice quién lo lee antes de escribir, y la nota interna se distingue a simple vista para
 * que nadie mande al cliente lo que era para ExperienceBT. `initialThreadId` abre un hilo directo (enlace `?hilo=`).
 */
export function ConversationPanel({ eventId, initialThreadId = null }: { eventId: string; initialThreadId?: string | null }) {
  const overview = useConversation(eventId);
  const lanes = useMemo(() => overview.data?.lanes ?? [], [overview.data]);

  const [laneId, setLaneId] = useState<ConversationLaneId | null>(null);
  const [threadId, setThreadId] = useState<string | null>(initialThreadId);
  /** En pantallas angostas se ve la lista o el hilo, no los dos. */
  const [showThread, setShowThread] = useState(Boolean(initialThreadId));

  const lane: ConversationLane | undefined =
    lanes.find((l) => l.id === laneId) ?? lanes.find((l) => threadId && l.threads.some((t) => t.id === threadId)) ?? lanes[0];
  const row = lane?.threads.find((t) => t.id === threadId) ?? lane?.threads[0];
  const activeThreadId = row?.id ?? null;

  const detail = useConversationThread(eventId, activeThreadId);
  const post = usePostConversationMessage(eventId, activeThreadId);
  const createTopic = useCreateConversationTopic(eventId);

  const [draft, setDraft] = useState('');
  const [note, setNote] = useState(false);
  const [topicOpen, setTopicOpen] = useState(false);
  const [topicTitle, setTopicTitle] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(activeThreadId ? readDraft(eventId, activeThreadId) : '');
    setNote(false);
    post.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, activeThreadId]);

  const messageCount = detail.data?.messages.length ?? 0;
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messageCount, activeThreadId]);

  if (overview.isLoading) return <p className={styles.state}>Cargando la conversación…</p>;
  if (overview.isError || !overview.data) {
    return (
      <div className={styles.state} role="alert">
        <p>{errorText(overview.error, 'No se pudo abrir la conversación.')}</p>
        <button type="button" className={styles.secondary} onClick={() => void overview.refetch()}>
          Reintentar
        </button>
      </div>
    );
  }
  if (!lane) return <p className={styles.state}>Su nivel no tiene carriles en este evento.</p>;

  const thread = detail.data?.thread;
  const canWrite = thread?.canWrite ?? row?.canWrite ?? false;
  const canNote = thread?.canWriteInternalNote ?? false;
  const text = draft.trim();
  const tooLong = draft.length > MAX_BODY;

  const pickLane = (id: ConversationLaneId) => {
    setLaneId(id);
    setThreadId(null);
    setShowThread(false);
    setTopicOpen(false);
  };
  const pickThread = (id: string) => {
    setThreadId(id);
    setShowThread(true);
  };
  const onDraft = (value: string) => {
    setDraft(value);
    if (activeThreadId) writeDraft(eventId, activeThreadId, value);
    if (post.isError) post.reset();
  };
  const send = (e?: FormEvent) => {
    e?.preventDefault();
    if (!activeThreadId || !text || tooLong || post.isPending) return;
    post.mutate(
      { body: text, internalNote: note && canNote },
      {
        onSuccess: () => {
          setDraft('');
          writeDraft(eventId, activeThreadId, '');
        },
      },
    );
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };
  const submitTopic = (e: FormEvent) => {
    e.preventDefault();
    const title = topicTitle.trim();
    if (title.length < 2 || createTopic.isPending || (lane.id !== 'INTERNAL' && lane.id !== 'TABLE')) return;
    createTopic.mutate(
      { lane: lane.id, title },
      {
        onSuccess: (created) => {
          setTopicTitle('');
          setTopicOpen(false);
          pickThread(created.id);
        },
      },
    );
  };

  return (
    <section className={styles.root} aria-label="Conversación del evento">
      <header className={styles.top}>
        {/* Con un solo carril no hay nada que elegir: el talón del hilo ya dice cuál es. */}
        {lanes.length > 1 ? (
          <div role="tablist" aria-label="Carriles" className={styles.lanes}>
            {lanes.map((l) => (
              <button
                key={l.id}
                type="button"
                role="tab"
                aria-selected={l.id === lane.id}
                className={styles.lane}
                data-lane={l.id}
                data-active={l.id === lane.id || undefined}
                onClick={() => pickLane(l.id)}
              >
                <Tile color={LANE_LOOK[l.id].color} icon={LANE_LOOK[l.id].icon} size={22} />
                {l.label}
                {l.unread > 0 ? (
                  <span className={styles.badge} aria-label={`${l.unread} sin leer`}>
                    {l.unread}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}
        <p className={styles.level}>
          <span className={styles.levelLabel}>Usted ve como</span>
          <span className={styles.levelChip} data-tone={LEVEL_TONE[overview.data.levelLabel] ?? 'chrome'}>
            {overview.data.levelLabel}
          </span>
        </p>
      </header>

      <div className={styles.body} data-show-thread={showThread || undefined}>
        <nav className={styles.threads} aria-label={`Hilos de ${lane.label}`}>
          {lane.threads.length === 0 ? <p className={styles.empty}>Todavía no hay hilos en este carril.</p> : null}
          {lane.threads.map((t) => (
            <button
              key={t.id}
              type="button"
              className={styles.thread}
              aria-current={t.id === activeThreadId ? 'true' : undefined}
              onClick={() => pickThread(t.id)}
            >
              <Tile {...threadLook(lane.id, t.kind)} size={30} />
              <span className={styles.threadText}>
                <span className={styles.threadTitle}>{t.title}</span>
                <span className={styles.threadKind}>
                  {t.kind === 'STATION' ? 'Estación' : t.kind === 'BROADCAST' ? 'Avisos' : t.kind === 'CASE' ? 'Caso' : 'Tema'}
                </span>
              </span>
              {t.unread > 0 ? (
                <span className={styles.badge} aria-label={`${t.unread} sin leer`}>
                  {t.unread}
                </span>
              ) : t.lastMessageAt ? (
                <span className={styles.threadTime}>{when(t.lastMessageAt)}</span>
              ) : null}
            </button>
          ))}

          {lane.canCreateTopic ? (
            topicOpen ? (
              <form className={styles.topicForm} onSubmit={submitTopic}>
                <label htmlFor="conv-topic">Nombre del tema</label>
                <input
                  id="conv-topic"
                  value={topicTitle}
                  maxLength={120}
                  autoFocus
                  onChange={(e) => {
                    setTopicTitle(e.target.value);
                    if (createTopic.isError) createTopic.reset();
                  }}
                  placeholder="Ej. Patrocinios"
                  aria-describedby={createTopic.isError ? 'conv-topic-error' : undefined}
                  aria-invalid={createTopic.isError || undefined}
                />
                {createTopic.isError ? (
                  <p id="conv-topic-error" className={styles.error} role="alert">
                    {errorText(createTopic.error, 'No se pudo abrir el tema.')}
                  </p>
                ) : null}
                <div className={styles.topicActions}>
                  <button type="submit" className={styles.primary} disabled={topicTitle.trim().length < 2 || createTopic.isPending}>
                    {createTopic.isPending ? 'Abriendo…' : 'Abrir tema'}
                  </button>
                  <button type="button" className={styles.secondary} onClick={() => setTopicOpen(false)}>
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" className={styles.newTopic} onClick={() => setTopicOpen(true)}>
                <span className={styles.plus} aria-hidden>
                  <Glyph name="plus" size={14} />
                </span>
                Abrir un tema nuevo
              </button>
            )
          ) : null}
        </nav>

        <div className={styles.pane}>
          {!row ? (
            <p className={styles.state}>Elija un hilo para leerlo.</p>
          ) : (
            <>
              <header className={styles.paneHead}>
                <button type="button" className={styles.back} onClick={() => setShowThread(false)}>
                  <Glyph name="back" size={16} />
                  Hilos
                </button>
                <span className={styles.headTile}>
                  <Tile {...threadLook(lane.id, row.kind)} size={40} />
                </span>
                <div className={styles.paneText}>
                  <h2 className={styles.paneTitle}>{row.title}</h2>
                  <p className={styles.audience}>
                    <Glyph name="lock" size={13} />
                    {row.audience}
                  </p>
                </div>
                <span className={styles.stub} aria-hidden>
                  <span className={styles.stubLabel}>Carril</span>
                  <span className={styles.stubValue}>{lane.label}</span>
                </span>
              </header>

              <div className={styles.messages} ref={listRef} role="log" aria-live="polite" aria-label={`Mensajes de ${row.title}`}>
                {detail.isLoading ? <p className={styles.state}>Cargando mensajes…</p> : null}
                {detail.isError ? (
                  <div className={styles.state} role="alert">
                    <p>{errorText(detail.error, 'No se pudieron cargar los mensajes.')}</p>
                    <button type="button" className={styles.secondary} onClick={() => void detail.refetch()}>
                      Reintentar
                    </button>
                  </div>
                ) : null}
                {detail.data && detail.data.messages.length === 0 ? (
                  <div className={styles.emptyThread}>
                    <Tile {...threadLook(lane.id, row.kind)} size={48} />
                    <p>{canWrite ? 'Aún no hay mensajes. Escriba el primero.' : 'Aún no hay mensajes en este hilo.'}</p>
                  </div>
                ) : null}
                {detail.data?.messages.map((m) => (
                  <div key={m.id} className={styles.msgRow} data-mine={m.mine || undefined}>
                    {!m.mine ? (
                      m.authorKind === 'USER' ? (
                        <span className={styles.avatar} aria-hidden>
                          {initials(m.authorName)}
                        </span>
                      ) : (
                        <Tile color="#5856d6" icon="spark" size={32} />
                      )
                    ) : null}
                    <article className={styles.msg} data-mine={m.mine || undefined} data-note={m.internalNote || undefined}>
                      <p className={styles.msgMeta}>
                        {m.internalNote ? (
                          <span className={styles.noteTag}>
                            <Glyph name="lock" size={12} />
                            Nota interna
                          </span>
                        ) : null}
                        <span className={styles.author}>{m.mine ? 'Usted' : m.authorName}</span>
                        {!m.mine && m.authorLevel ? (
                          <span className={styles.levelChip} data-tone={LEVEL_TONE[m.authorLevel] ?? 'chrome'} data-size="sm">
                            {m.authorLevel}
                          </span>
                        ) : null}
                        <time dateTime={m.createdAt}>{when(m.createdAt)}</time>
                      </p>
                      <p className={styles.msgBody}>{m.body}</p>
                    </article>
                  </div>
                ))}
              </div>

              {canWrite ? (
                <form className={styles.composer} data-note={(note && canNote) || undefined} onSubmit={send}>
                  {canNote ? (
                    <div role="group" aria-label="Tipo de mensaje" className={styles.modes}>
                      <button type="button" aria-pressed={!note} onClick={() => setNote(false)}>
                        Mensaje
                      </button>
                      <button type="button" aria-pressed={note} onClick={() => setNote(true)}>
                        <Glyph name="lock" size={13} />
                        Nota interna
                      </button>
                    </div>
                  ) : null}
                  <label htmlFor="conv-draft" className={styles.srOnly}>
                    {note && canNote ? 'Nota interna' : `Mensaje para ${row.title}`}
                  </label>
                  <textarea
                    id="conv-draft"
                    rows={2}
                    value={draft}
                    onChange={(e) => onDraft(e.target.value)}
                    onKeyDown={onKey}
                    placeholder={note && canNote ? 'Nota que solo verá ExperienceBT' : `Escriba en ${row.title}`}
                    aria-describedby="conv-hint"
                    aria-invalid={tooLong || post.isError || undefined}
                  />
                  <div className={styles.composerFoot}>
                    <p
                      id="conv-hint"
                      className={post.isError || tooLong ? styles.error : styles.hint}
                      role={post.isError || tooLong ? 'alert' : undefined}
                    >
                      {tooLong
                        ? `El mensaje pasa de ${MAX_BODY.toLocaleString('es-MX')} caracteres. Recórtelo para enviarlo.`
                        : post.isError
                          ? `${errorText(post.error, 'No se envió.')} Su texto sigue aquí.`
                          : note && canNote
                            ? 'Solo la verá ExperienceBT.'
                            : `${row.audience}. Enter envía; Mayús + Enter hace un salto de línea.`}
                    </p>
                    <button type="submit" className={styles.primary} disabled={!text || tooLong || post.isPending}>
                      {post.isPending ? 'Enviando…' : note && canNote ? 'Guardar nota' : 'Enviar'}
                      <Glyph name="send" size={16} />
                    </button>
                  </div>
                </form>
              ) : (
                <p className={styles.readonly}>{row.closed ? 'Este hilo está cerrado.' : 'Su nivel solo puede leer este hilo.'}</p>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
