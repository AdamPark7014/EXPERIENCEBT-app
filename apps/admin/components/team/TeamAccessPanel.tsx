'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  useExpressApply,
  useExpressPlan,
  useSetFieldActive,
  useSetMemberActive,
  useTeam,
  useTeamLog,
  useVaultAction,
  useVaultOpen,
  type ExpressResult,
  type PlanPerson,
  type PlanStation,
  type TeamStation,
  type VaultLogRow,
} from '@/lib/queries/team';
import styles from './team.module.scss';

/** Íconos de trazo, en blanco sobre un mosaico de color (mismo lenguaje que el menú y la conversación). */
const PATH = {
  ticket: 'M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z',
  scan: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 12h8',
  person: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9c-4-1.5-7-4.5-7-9V6z',
  lock: 'M7 10h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM8 10V7a4 4 0 0 1 8 0v3',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5L19 7',
} as const;

type IconName = keyof typeof PATH;

const STATION_LOOK: Record<PlanStation['role'], { color: string; icon: IconName; label: string }> = {
  TAQUILLA: { color: '#ea580c', icon: 'ticket', label: 'Taquilla' },
  SCANNER: { color: '#16a34a', icon: 'scan', label: 'Puerta' },
};

const PERSON_LOOK: Record<string, { color: string; label: string }> = {
  VENUE_MANAGER: { color: '#5856d6', label: 'Supervisión' },
  OFFICE: { color: '#7c5cff', label: 'Oficina del cliente' },
  PROMOTER: { color: '#7c5cff', label: 'Oficina del cliente' },
  ADMIN: { color: '#7c5cff', label: 'Dirección del cliente' },
};

const LOG_TEXT: Record<string, string> = {
  VAULT_OPENED: 'abrió la bóveda',
  VAULT_OPEN_FAILED: 'intentó abrir la bóveda con otra contraseña',
  VAULT_REVEALED: 'vio la contraseña de',
  VAULT_ROTATED: 'cambió la contraseña de',
  TEAM_EXPRESS_CREATED: 'creó accesos con el alta exprés',
  TEAM_MEMBER_ENABLED: 'habilitó',
  TEAM_MEMBER_DISABLED: 'apagó',
  TEAM_FIELD_ENABLED: 'habilitó todas las estaciones',
  TEAM_FIELD_DISABLED: 'apagó todas las estaciones',
};

const EXAMPLE = '3 taquillas, puerta General y puerta VIP, un supervisor; la contadora es Ana Pérez, ana@cliente.mx';

function Glyph({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATH[name]} />
    </svg>
  );
}

function Tile({ color, icon, size = 32 }: { color: string; icon: IconName; size?: number }) {
  return (
    <span className={styles.tile} style={{ background: color, width: size, height: size }} aria-hidden>
      <Glyph name={icon} size={Math.round(size * 0.55)} />
    </span>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function statusOf(error: unknown): number | null {
  return error && typeof error === 'object' && 'status' in error ? ((error as { status: number | null }).status ?? null) : null;
}

const timeFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function lastSeen(iso: string | null): string {
  return iso ? `Entró ${timeFmt.format(new Date(iso))}` : 'Aún no entra';
}

function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (next: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={styles.switch}
      data-on={on || undefined}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span className={styles.knob} />
    </button>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={styles.iconButton}
      aria-label={label}
      title={label}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      <Glyph name={done ? 'check' : 'copy'} size={15} />
    </button>
  );
}

/** Cuenta regresiva mm:ss hasta `until`; llama `onEnd` al llegar a cero. */
function useCountdown(until: number | null, onEnd: () => void): string {
  const [now, setNow] = useState(() => Date.now());
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  useEffect(() => {
    if (!until) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= until) endRef.current();
    }, 1000);
    return () => window.clearInterval(id);
  }, [until]);
  if (!until) return '';
  const left = Math.max(0, Math.round((until - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

// ── Alta exprés ─────────────────────────────────────────────────────────

type Draft = { stations: PlanStation[]; people: PlanPerson[]; notes: string[]; source: 'ia' | 'reglas' };

function ExpressComposer({ eventId, aiReady, onCreated }: { eventId: string; aiReady: boolean; onCreated: (r: ExpressResult) => void }) {
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const plan = useExpressPlan(eventId);
  const apply = useExpressApply(eventId);

  const review = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    plan.mutate(text, { onSuccess: (d) => setDraft(d) });
  };

  const total = draft ? draft.stations.length + draft.people.length : 0;
  const missingEmail = draft?.people.filter((p) => !p.email?.trim()).length ?? 0;
  const emptyName = draft?.stations.some((s) => !s.name.trim()) ?? false;

  const create = () => {
    if (!draft || total === 0) return;
    apply.mutate(
      {
        // Solo lo que la API acepta: la revisión trae campos de más (`kind`).
        stations: draft.stations.map((st) => ({ role: st.role, name: st.name.trim() })),
        people: draft.people.map((p) => ({ role: p.role, name: p.name.trim(), email: p.email?.trim() || null })),
      },
      {
        onSuccess: (r) => {
          setDraft(null);
          setText('');
          onCreated(r);
        },
      },
    );
  };

  if (draft) {
    return (
      <section className={styles.card} aria-labelledby="alta-titulo">
        <header className={styles.cardHead}>
          <Tile color="#7c5cff" icon="spark" />
          <div>
            <h2 id="alta-titulo" className={styles.cardTitle}>Revisa antes de crear</h2>
            <p className={styles.cardSub}>
              {draft.source === 'ia' ? 'Lo interpretó la IA.' : 'Interpretado con reglas.'} Puede cambiar nombres, tipo y correos, o quitar lo que sobre.
            </p>
          </div>
        </header>

        {draft.notes.length > 0 && (
          <ul className={styles.notes}>
            {draft.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}

        {draft.stations.length > 0 && (
          <div className={styles.group}>
            <p className={styles.groupLabel}>Estaciones · {draft.stations.length}</p>
            <ul className={styles.list}>
              {draft.stations.map((s, i) => (
                <li key={i} className={styles.row}>
                  <Tile color={STATION_LOOK[s.role].color} icon={STATION_LOOK[s.role].icon} size={28} />
                  <input
                    className={styles.input}
                    aria-label={`Nombre de la estación ${i + 1}`}
                    value={s.name}
                    maxLength={60}
                    aria-invalid={!s.name.trim() || undefined}
                    onChange={(e) => setDraft({ ...draft, stations: draft.stations.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                  />
                  <div className={styles.segment} role="group" aria-label="Tipo">
                    {(['TAQUILLA', 'SCANNER'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        data-active={s.role === r || undefined}
                        aria-pressed={s.role === r}
                        onClick={() => setDraft({ ...draft, stations: draft.stations.map((x, j) => (j === i ? { ...x, role: r } : x)) })}
                      >
                        {STATION_LOOK[r].label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`Quitar ${s.name || 'estación'}`}
                    onClick={() => setDraft({ ...draft, stations: draft.stations.filter((_, j) => j !== i) })}
                  >
                    <Glyph name="close" size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {draft.people.length > 0 && (
          <div className={styles.group}>
            <p className={styles.groupLabel}>Personas · {draft.people.length}</p>
            <ul className={styles.list}>
              {draft.people.map((p, i) => (
                <li key={i} className={styles.row} data-wide>
                  <Tile color={PERSON_LOOK[p.role]?.color ?? '#5856d6'} icon="person" size={28} />
                  <input
                    className={styles.input}
                    aria-label={`Nombre de la persona ${i + 1}`}
                    value={p.name}
                    maxLength={60}
                    placeholder={PERSON_LOOK[p.role]?.label}
                    onChange={(e) => setDraft({ ...draft, people: draft.people.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                  />
                  <input
                    className={styles.input}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    aria-label={`Correo de ${p.name || 'la persona'}`}
                    placeholder="correo@cliente.mx"
                    value={p.email ?? ''}
                    aria-invalid={!p.email?.trim() || undefined}
                    onChange={(e) => setDraft({ ...draft, people: draft.people.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)) })}
                  />
                  <span className={styles.roleChip}>{PERSON_LOOK[p.role]?.label}</span>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`Quitar ${p.name || 'persona'}`}
                    onClick={() => setDraft({ ...draft, people: draft.people.filter((_, j) => j !== i) })}
                  >
                    <Glyph name="close" size={15} />
                  </button>
                </li>
              ))}
            </ul>
            {missingEmail > 0 && <p className={styles.fieldHint}>Sin correo no se crea la cuenta de esa persona; el resto sí.</p>}
          </div>
        )}

        {apply.isError && <p className={styles.error} role="alert">{errorText(apply.error, 'No se pudieron crear los accesos')}</p>}

        <footer className={styles.cardFoot}>
          <button type="button" className={styles.ghost} onClick={() => setDraft(null)} disabled={apply.isPending}>
            Volver al texto
          </button>
          <button type="button" className={`${styles.cta} ebt-cta`} onClick={create} disabled={total === 0 || emptyName || apply.isPending}>
            {apply.isPending ? 'Creando…' : `Crear ${total} ${total === 1 ? 'acceso' : 'accesos'}`}
          </button>
        </footer>
      </section>
    );
  }

  return (
    <form className={styles.card} onSubmit={review} aria-labelledby="alta-titulo">
      <header className={styles.cardHead}>
        <Tile color="#7c5cff" icon="spark" />
        <div>
          <h2 id="alta-titulo" className={styles.cardTitle}>Alta exprés</h2>
          <p className={styles.cardSub}>Escribe el equipo del evento en una frase. Nada se crea hasta que lo revises.</p>
        </div>
        {aiReady && <span className={styles.aiChip}>Con IA</span>}
      </header>
      <textarea
        className={styles.textarea}
        rows={3}
        maxLength={2000}
        value={text}
        placeholder={`Por ejemplo: ${EXAMPLE}`}
        aria-label="Equipo del evento"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) review(e);
        }}
      />
      {plan.isError && <p className={styles.error} role="alert">{errorText(plan.error, 'No se pudo leer el texto')}</p>}
      <footer className={styles.cardFoot}>
        {!text && (
          <button type="button" className={styles.ghost} onClick={() => setText(EXAMPLE)}>
            Usar el ejemplo
          </button>
        )}
        <button type="submit" className={`${styles.cta} ebt-cta`} disabled={!text.trim() || plan.isPending}>
          {plan.isPending ? 'Leyendo…' : 'Revisar'}
        </button>
      </footer>
    </form>
  );
}

/** Lo que se acaba de crear, en un boleto con talón: se muestra una sola vez. */
function CreatedTicket({ result, onClose }: { result: ExpressResult; onClose: () => void }) {
  return (
    <section className={styles.ticket} aria-labelledby="creados-titulo">
      <div className={styles.ticketBody}>
        <header className={styles.cardHead}>
          <Tile color="#16a34a" icon="check" />
          <div>
            <h2 id="creados-titulo" className={styles.cardTitle}>
              Listo: {result.stations.length + result.people.length} {result.stations.length + result.people.length === 1 ? 'acceso creado' : 'accesos creados'}
            </h2>
            <p className={styles.cardSub}>
              {result.vaultReady
                ? 'Las contraseñas de estaciones quedan en la bóveda. Las de personas se muestran solo aquí: cópielas ahora.'
                : 'La bóveda no está configurada en el servidor: copie todas las contraseñas ahora, no se volverán a mostrar.'}
            </p>
          </div>
        </header>
        <ul className={styles.credList}>
          {result.stations.map((s) => (
            <li key={s.userId} className={styles.cred}>
              <span className={styles.credName}>{s.name}</span>
              <code className={styles.mono}>{s.login}</code>
              <CopyButton value={s.login} label={`Copiar usuario de ${s.name}`} />
              <code className={styles.mono} data-strong>{s.password}</code>
              <CopyButton value={s.password} label={`Copiar contraseña de ${s.name}`} />
            </li>
          ))}
          {result.people.map((p) => (
            <li key={p.userId} className={styles.cred}>
              <span className={styles.credName}>{p.name}</span>
              <code className={styles.mono}>{p.email}</code>
              <CopyButton value={p.email} label={`Copiar correo de ${p.name}`} />
              <code className={styles.mono} data-strong>{p.tempPassword}</code>
              <CopyButton value={p.tempPassword} label={`Copiar contraseña temporal de ${p.name}`} />
            </li>
          ))}
        </ul>
        {result.notes.length > 0 && (
          <ul className={styles.notes}>
            {result.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.stub}>
        <span className={styles.stubLabel}>Una sola vez</span>
        <button type="button" className={styles.stubButton} onClick={onClose}>
          Ya las guardé
        </button>
      </div>
    </section>
  );
}

// ── Bóveda ──────────────────────────────────────────────────────────────

type Vault = { pass: string; until: number } | null;

function VaultLock({
  eventId,
  vault,
  setVault,
}: {
  eventId: string;
  vault: Vault;
  setVault: (v: Vault) => void;
}) {
  const [password, setPassword] = useState('');
  const open = useVaultOpen(eventId);
  const left = useCountdown(vault?.until ?? null, () => setVault(null));

  if (vault) {
    return (
      <div className={styles.vaultOpen} role="status">
        <Tile color="#0b0c0f" icon="lock" size={28} />
        <span className={styles.vaultText}>
          Contraseñas visibles · se cierran en <strong className={styles.countdown}>{left}</strong>
        </span>
        <button type="button" className={styles.ghost} onClick={() => setVault(null)}>
          Cerrar
        </button>
      </div>
    );
  }

  return (
    <form
      className={styles.vaultForm}
      onSubmit={(e) => {
        e.preventDefault();
        if (!password) return;
        open.mutate(password, {
          onSuccess: (r) => {
            setPassword('');
            setVault({ pass: r.pass, until: new Date(r.expiresAt).getTime() });
          },
        });
      }}
    >
      <Tile color="#0b0c0f" icon="lock" size={28} />
      <label className={styles.vaultLabel} htmlFor="vault-pass">
        Para ver o cambiar las contraseñas de las estaciones, escribe la tuya. Queda abierto 10 minutos y se registra.
      </label>
      <div className={styles.vaultControls}>
        <input
          id="vault-pass"
          className={styles.input}
          type="password"
          autoComplete="current-password"
          placeholder="Tu contraseña"
          value={password}
          aria-invalid={open.isError || undefined}
          aria-describedby={open.isError ? 'vault-error' : undefined}
          onChange={(e) => {
            setPassword(e.target.value);
            if (open.isError) open.reset();
          }}
        />
        <button type="submit" className={styles.dark} disabled={!password || open.isPending}>
          {open.isPending ? 'Abriendo…' : 'Abrir'}
        </button>
      </div>
      {open.isError && (
        <p id="vault-error" className={styles.error} role="alert">
          {errorText(open.error, 'No se pudo abrir la bóveda')}
        </p>
      )}
    </form>
  );
}

// ── Estaciones ──────────────────────────────────────────────────────────

function StationRow({
  eventId,
  station,
  canManage,
  vault,
  onLocked,
  onToggle,
}: {
  eventId: string;
  station: TeamStation;
  canManage: boolean;
  vault: Vault;
  onLocked: () => void;
  onToggle: (s: TeamStation, active: boolean) => void;
}) {
  const action = useVaultAction(eventId);
  const [shown, setShown] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const look = STATION_LOOK[station.role];

  // Lo que se ve se esconde solo a los 30 segundos y al cerrar la bóveda.
  useEffect(() => {
    if (!shown) return;
    const id = window.setTimeout(() => setShown(null), 30_000);
    return () => window.clearTimeout(id);
  }, [shown]);
  useEffect(() => {
    if (!vault) {
      setShown(null);
      setConfirmRotate(false);
    }
  }, [vault]);

  const run = (kind: 'reveal' | 'rotate') => {
    if (!vault) return;
    action.mutate(
      { userId: station.userId, pass: vault.pass, action: kind },
      {
        onSuccess: (r) => {
          setShown(r.password);
          setConfirmRotate(false);
        },
        onError: (e) => {
          if (statusOf(e) === 423) onLocked();
        },
      },
    );
  };

  return (
    <li className={styles.station} data-off={!station.active || undefined}>
      <div className={styles.stationMain}>
        <Tile color={look.color} icon={look.icon} />
        <div className={styles.who}>
          <span className={styles.name}>{station.name}</span>
          <span className={styles.meta}>
            {look.label} · {station.active ? lastSeen(station.lastLogin) : 'Apagada'}
          </span>
        </div>
        {canManage && <Switch on={station.active} label={`${station.active ? 'Apagar' : 'Habilitar'} ${station.name}`} onChange={(next) => onToggle(station, next)} />}
      </div>
      <div className={styles.stationLogin}>
        <code className={styles.mono} data-clip title={station.login}>
          {station.login}
        </code>
        <CopyButton value={station.login} label={`Copiar usuario de ${station.name}`} />
      </div>
      {canManage && vault && (
        <div className={styles.stationVault}>
          {shown ? (
            <>
              <code className={styles.mono} data-strong>
                {shown}
              </code>
              <CopyButton value={shown} label={`Copiar contraseña de ${station.name}`} />
              <button type="button" className={styles.link} onClick={() => setShown(null)}>
                Ocultar
              </button>
            </>
          ) : confirmRotate ? (
            <>
              <span className={styles.warn}>Quien use esta estación tendrá que volver a entrar.</span>
              <button type="button" className={styles.link} onClick={() => setConfirmRotate(false)}>
                No
              </button>
              <button type="button" className={styles.link} data-danger onClick={() => run('rotate')} disabled={action.isPending}>
                Cambiar
              </button>
            </>
          ) : (
            <>
              {station.inVault ? (
                <button type="button" className={styles.link} onClick={() => run('reveal')} disabled={action.isPending}>
                  Ver contraseña
                </button>
              ) : (
                <span className={styles.meta}>Sin contraseña en la bóveda</span>
              )}
              <button type="button" className={styles.link} onClick={() => setConfirmRotate(true)} disabled={action.isPending}>
                {station.inVault ? 'Cambiar' : 'Poner una nueva'}
              </button>
            </>
          )}
          {action.isError && statusOf(action.error) !== 423 && (
            <span className={styles.error} role="alert">
              {errorText(action.error, 'No se pudo')}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

// ── Registro ────────────────────────────────────────────────────────────

function LogList({ rows }: { rows: VaultLogRow[] }) {
  if (!rows.length) return <p className={styles.meta}>Aún no hay movimientos.</p>;
  return (
    <ol className={styles.log}>
      {rows.map((r) => (
        <li key={r.id} data-alert={r.action === 'VAULT_OPEN_FAILED' || undefined}>
          <time className={styles.logTime} dateTime={r.at}>
            {timeFmt.format(new Date(r.at))}
          </time>
          <span>
            <strong className={r.actorIsEbt ? styles.ebtName : undefined}>{r.actor}</strong> {LOG_TEXT[r.action] ?? r.action}
            {r.subject ? <> <code className={styles.mono}>{r.subject}</code></> : null}
            {r.count != null ? ` (${r.count})` : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

// ── Panel ───────────────────────────────────────────────────────────────

type Undo = { text: string; run: () => void } | null;

export function TeamAccessPanel({ eventId }: { eventId: string }) {
  const team = useTeam(eventId);
  const setMember = useSetMemberActive(eventId);
  const setField = useSetFieldActive(eventId);
  const [vault, setVault] = useState<Vault>(null);
  const [vaultNotice, setVaultNotice] = useState<string | null>(null);
  const [created, setCreated] = useState<ExpressResult | null>(null);
  const [undo, setUndo] = useState<Undo>(null);
  const [confirmField, setConfirmField] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const data = team.data;
  const log = useTeamLog(eventId, Boolean(data?.canManage) && showLog);

  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(null), 8000);
    return () => window.clearTimeout(id);
  }, [undo]);

  const counts = useMemo(() => {
    const stations = data?.stations ?? [];
    return { total: stations.length, on: stations.filter((s) => s.active).length };
  }, [data]);

  if (team.isLoading) return <div className={styles.skeleton} aria-busy="true" aria-label="Cargando equipo" />;
  if (team.isError || !data) {
    return (
      <p className={styles.error} role="alert">
        {statusOf(team.error) === 403 ? 'Su nivel no administra el equipo de este evento.' : errorText(team.error, 'No se pudo cargar el equipo')}
      </p>
    );
  }

  const toggle = (who: { userId: string; name: string }, active: boolean) => {
    setMember.mutate(
      { userId: who.userId, active },
      {
        onSuccess: () =>
          setUndo({
            text: `${who.name} ${active ? 'habilitada' : 'apagada'}${active ? '' : '; sus sesiones se cerraron'}.`,
            run: () => setMember.mutate({ userId: who.userId, active: !active }),
          }),
      },
    );
  };

  const fieldAll = (active: boolean) => {
    setField.mutate(active, {
      onSuccess: (r) => {
        setConfirmField(false);
        setUndo(
          active
            ? null
            : { text: `${r.count} ${r.count === 1 ? 'estación apagada' : 'estaciones apagadas'}.`, run: () => setField.mutate(true) },
        );
      },
    });
  };

  const locked = () => {
    setVault(null);
    setVaultNotice('Las contraseñas se volvieron a cerrar. Escribe la tuya otra vez.');
  };

  const allOff = counts.total > 0 && counts.on === 0;

  return (
    <div className={styles.root}>
      <dl className={styles.summary}>
        <div>
          <dt>Estaciones</dt>
          <dd>
            <a href="#estaciones-titulo" className={styles.jump}>
              <span className={styles.big}>{counts.on}</span>
              <span className={styles.of}> de {counts.total} encendidas</span>
            </a>
          </dd>
        </div>
        <div>
          <dt>Personas</dt>
          <dd>
            <a href="#personas-titulo" className={styles.jump}>
              <span className={styles.big}>{data.people.length}</span>
              <span className={styles.of}> con acceso al evento</span>
            </a>
          </dd>
        </div>
        <div>
          <dt>Contraseñas</dt>
          <dd className={styles.of}>{data.vaultReady ? 'Guardadas con cifrado' : 'Aún sin cifrado activo'}</dd>
        </div>
      </dl>

      {data.canManage && (created ? <CreatedTicket result={created} onClose={() => setCreated(null)} /> : <ExpressComposer eventId={eventId} aiReady={data.aiReady} onCreated={setCreated} />)}

      {undo && (
        <div className={styles.undo} role="status">
          <span>{undo.text}</span>
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              undo.run();
              setUndo(null);
            }}
          >
            Deshacer
          </button>
        </div>
      )}
      {(setMember.isError || setField.isError) && (
        <p className={styles.error} role="alert">
          {errorText(setMember.error ?? setField.error, 'No se pudo cambiar el acceso')}
        </p>
      )}

      <section className={styles.section} aria-labelledby="estaciones-titulo">
        <header className={styles.sectionHead}>
          <h2 id="estaciones-titulo" className={styles.sectionTitle}>
            Estaciones
          </h2>
          {data.canManage && counts.total > 0 && (
            <div className={styles.sectionActions}>
              {confirmField ? (
                <>
                  <span className={styles.warn}>Se cierran sus sesiones al momento.</span>
                  <button type="button" className={styles.link} onClick={() => setConfirmField(false)}>
                    No
                  </button>
                  <button type="button" className={styles.link} data-danger onClick={() => fieldAll(false)} disabled={setField.isPending}>
                    Apagar todas
                  </button>
                </>
              ) : allOff ? (
                <button type="button" className={styles.link} onClick={() => fieldAll(true)} disabled={setField.isPending}>
                  Habilitar todas
                </button>
              ) : (
                <button type="button" className={styles.link} data-danger onClick={() => setConfirmField(true)}>
                  Apagar todas
                </button>
              )}
            </div>
          )}
        </header>

        {data.canManage && (
          <>
            <VaultLock
              eventId={eventId}
              vault={vault}
              setVault={(v) => {
                setVault(v);
                if (v) setVaultNotice(null);
              }}
            />
            {vaultNotice && !vault && <p className={styles.fieldHint}>{vaultNotice}</p>}
          </>
        )}

        {data.stations.length === 0 ? (
          <p className={styles.empty}>Aún no hay estaciones. {data.canManage ? 'Créalas con el alta exprés de arriba.' : ''}</p>
        ) : (
          <ul className={styles.stations}>
            {data.stations.map((s) => (
              <StationRow key={s.userId} eventId={eventId} station={s} canManage={data.canManage} vault={vault} onLocked={locked} onToggle={toggle} />
            ))}
          </ul>
        )}
      </section>

      <section className={styles.section} aria-labelledby="personas-titulo">
        <header className={styles.sectionHead}>
          <h2 id="personas-titulo" className={styles.sectionTitle}>
            Personas
          </h2>
        </header>
        {data.people.length === 0 ? (
          <p className={styles.empty}>Nadie más tiene acceso propio a este evento.</p>
        ) : (
          <ul className={styles.people}>
            {data.people.map((p) => {
              const look = PERSON_LOOK[p.role] ?? { color: '#5856d6', label: p.role };
              return (
                <li key={p.userId} className={styles.person} data-off={!p.active || undefined}>
                  <span className={styles.avatar} aria-hidden>
                    {initials(p.name)}
                  </span>
                  <div className={styles.who}>
                    <span className={styles.name}>{p.name}</span>
                    <span className={styles.meta}>
                      {p.email}
                      <span className={styles.roleInline}> · {look.label}</span>
                    </span>
                  </div>
                  <span className={styles.roleChip} style={{ ['--chip' as string]: look.color }}>
                    {look.label}
                  </span>
                  {data.canManage && !p.isSelf && p.role !== 'ADMIN' && (
                    <Switch on={p.active} label={`${p.active ? 'Apagar' : 'Habilitar'} a ${p.name}`} onChange={(next) => toggle(p, next)} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className={styles.fieldHint}>
          Las contraseñas de personas no se guardan. Si alguien la olvida, se le restablece desde su correo.
        </p>
      </section>

      {data.canManage && (
        <section className={styles.section} aria-labelledby="registro-titulo">
          <header className={styles.sectionHead}>
            <h2 id="registro-titulo" className={styles.sectionTitle}>
              Registro
            </h2>
            <button type="button" className={styles.link} aria-expanded={showLog} onClick={() => setShowLog((v) => !v)}>
              {showLog ? 'Ocultar' : 'Ver quién vio, cambió o apagó qué'}
            </button>
          </header>
          {showLog && (log.isLoading ? <div className={styles.skeleton} aria-busy="true" /> : <LogList rows={log.data ?? []} />)}
        </section>
      )}
    </div>
  );
}
