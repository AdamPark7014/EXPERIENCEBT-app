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

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const timeFmt = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });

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
              <span className={styles.laneDot} aria-hidden />
              {l.label}
              {l.unread > 0 ? (
                <span className={styles.badge} aria-label={`${l.unread} sin leer`}>
                  {l.unread}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <p className={styles.level}>Usted ve esta conversación como: {overview.data.levelLabel}</p>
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
              <span className={styles.threadTitle}>{t.title}</span>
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
                  Hilos
                </button>
                <div>
                  <h2 className={styles.paneTitle}>{row.title}</h2>
                  <p className={styles.audience}>{row.audience}</p>
                </div>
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
                  <p className={styles.state}>{canWrite ? 'Aún no hay mensajes. Escriba el primero.' : 'Aún no hay mensajes en este hilo.'}</p>
                ) : null}
                {detail.data?.messages.map((m) => (
                  <article key={m.id} className={styles.msg} data-mine={m.mine || undefined} data-note={m.internalNote || undefined}>
                    <p className={styles.msgMeta}>
                      {m.internalNote ? <span className={styles.noteTag}>Nota interna</span> : null}
                      <span>{m.mine ? 'Usted' : m.authorName}</span>
                      {!m.mine && m.authorLevel ? <span>{m.authorLevel}</span> : null}
                      <time dateTime={m.createdAt}>{when(m.createdAt)}</time>
                    </p>
                    <p className={styles.msgBody}>{m.body}</p>
                  </article>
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
                    <p id="conv-hint" className={post.isError || tooLong ? styles.error : styles.hint} role={post.isError || tooLong ? 'alert' : undefined}>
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
