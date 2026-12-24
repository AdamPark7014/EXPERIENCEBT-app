'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button, Input } from '@boletera/ui';
import { downscaleToDataUrl } from '@/components/ai-studio/image-tools';
import page from '@/components/gallery/page.module.scss';
import { useToast } from '@/components/Toast/ToastProvider';
import type { PlanReadOverlay as PlanRead } from '@/lib/queries/ai-studio';
import type { CatalogVenue, ChatTurn, useCatalogVenueActions } from '@/lib/queries/venue-catalog';
import styles from './recintos.module.scss';

type Actions = ReturnType<typeof useCatalogVenueActions>;
type Line = ChatTurn & { done?: string[]; skipped?: string[]; error?: boolean };

export const errorText = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'No se pudo completar. Intenta de nuevo.';

/** Cambiar el plano con palabras. El cambio se ve de inmediato; se guarda aparte. */
export function ChatPanel({
  act,
  busy,
  zones,
  hecho3D,
  onChanged,
  on3D,
}: {
  act: Actions;
  busy: boolean;
  zones: string[];
  /** Cuándo se armó el 3D que ya hay; si cambia, el chat hizo uno nuevo. */
  hecho3D?: string;
  onChanged: () => void;
  on3D: () => void;
}) {
  const [text, setText] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const logRef = useRef<HTMLUListElement>(null);
  const ideas = useMemo(() => {
    const en3D = 'Hazme este mapa en 3D realista';
    const [a, b] = zones;
    const free = ['Preferente', 'Platea', 'VIP', 'Gradas'].find((x) => !zones.some((z) => z.toLowerCase() === x.toLowerCase()));
    return [en3D, a ? `${a} son 300 lugares` : null, b ? `Quita ${b}` : null, a && free ? `${a} ahora se llama ${free}` : null].filter(
      (x): x is string => Boolean(x),
    );
  }, [zones]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines, act.chat.isPending]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const ask = text.trim();
    if (ask.length < 2 || busy) return;
    const history = lines
      .filter((l) => !l.error)
      .slice(-8)
      .map(({ role, text: t }) => ({ role, text: t.slice(0, 1000) }));
    setLines((l) => [...l, { role: 'user', text: ask }]);
    setText('');
    try {
      const r = await act.chat.mutateAsync({ message: ask, history });
      if (r.done.length) onChanged();
      if (r.vista3D && r.vista3D.hecho !== hecho3D) on3D();
      setLines((l) => [...l, { role: 'assistant', text: r.reply, done: r.done, skipped: r.skipped }]);
    } catch (err) {
      setLines((l) => [...l, { role: 'assistant', text: errorText(err), error: true }]);
      setText(ask);
    }
  }

  return (
    <section className={page.panel} aria-label="Cambiar con palabras">
      <div className={page.panelHead}>
        <h2>Pide un cambio</h2>
      </div>
      {lines.length ? (
        <ul className={styles.log} ref={logRef} aria-live="polite" tabIndex={0} aria-label="Conversación">
          {lines.map((l, i) => (
            <li key={i} data-role={l.role}>
              {l.text}
              {l.done?.length || l.skipped?.length ? (
                <ul>
                  {[...(l.done ?? []), ...(l.skipped ?? [])].map((d, k) => (
                    <li key={k}>{d}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
          {act.chat.isPending ? <li data-role="assistant">{/3\s*d|realista/i.test(lines.at(-1)?.text ?? '') ? 'Armando el recinto en 3D…' : 'Cambiando el plano…'}</li> : null}
        </ul>
      ) : (
        <div className={styles.ideas} role="group" aria-label="Ejemplos">
          <p className={styles.hint}>Ejemplos que puedes tocar y ajustar:</p>
          {ideas.map((idea) => (
            <button key={idea} type="button" onClick={() => setText(idea)}>
              {idea}
            </button>
          ))}
        </div>
      )}
      <form className={styles.composer} onSubmit={(e) => void send(e)}>
        <label htmlFor="recinto-chat">¿Qué quieres cambiar?</label>
        <textarea
          id="recinto-chat"
          value={text}
          maxLength={1000}
          placeholder="Escríbelo con tus palabras. Lo ves antes de guardar."
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) void send(e);
          }}
        />
        <div className={styles.actions}>
          <Button type="submit" loading={act.chat.isPending} disabled={busy || text.trim().length < 2}>
            Ver el cambio
          </Button>
        </div>
      </form>
    </section>
  );
}

/** Adjuntar el plano nuevo del mismo recinto: se lee y se compara antes de guardar. */
export function PlanPanel({
  act,
  busy,
  onRead,
}: {
  act: Actions;
  busy: boolean;
  onRead: (r: { image: string; read: PlanRead }) => void;
}) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [over, setOver] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const pending = act.plan.isPending;

  useEffect(() => {
    if (!pending) return;
    const t0 = Date.now();
    setElapsed(0);
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [pending]);

  async function take(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error('Sube el plano como imagen. Si lo tienes en PDF, toma una captura de la página.');
      return;
    }
    try {
      setImage(await downscaleToDataUrl(file, 1200));
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  async function readPlan() {
    if (!image) return;
    try {
      const r = await act.plan.mutateAsync({ imageDataUrl: image, prompt: notes.trim() || undefined });
      onRead({ image, read: r.read });
      setImage(null);
      setNotes('');
      toast.success('Plano leído. Revísalo antes de guardar.');
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  return (
    <section className={page.panel} aria-label="Subir el plano nuevo">
      <div className={page.panelHead}>
        <h2>Sube el plano nuevo</h2>
      </div>
      <button
        type="button"
        className={styles.pick}
        data-over={over}
        disabled={pending}
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void take(e.dataTransfer.files?.[0]);
        }}
      >
        {image ? <img src={image} alt="Plano elegido" /> : <span>Elige una foto o captura del plano</span>}
        <small>{image ? 'Toca para cambiarla' : 'Lo ves antes de guardar'}</small>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="Imagen del plano nuevo"
        hidden
        onChange={(e) => {
          void take(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {image ? (
        <div className={styles.composer}>
          <label htmlFor="recinto-notas">Indicaciones (opcional)</label>
          <textarea
            id="recinto-notas"
            value={notes}
            maxLength={1500}
            placeholder="Ej. Los palcos ya no se venden"
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className={styles.actions}>
            <Button
              loading={pending}
              loadingLabel={`Leyendo el plano… ${elapsed} s`}
              disabled={busy}
              onClick={() => void readPlan()}
            >
              Leer plano
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => setImage(null)}>
              Quitar imagen
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Nombre, dirección y aforo. Cambiar el aforo lo reparte entre las zonas. */
export function DataPanel({ venue, act, locked }: { venue: CatalogVenue; act: Actions; locked: boolean }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: venue.name,
    address: venue.address ?? '',
    city: venue.city ?? '',
    state: venue.state ?? '',
    capacity: String(venue.totalCapacity || ''),
  });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const capacity = Number(form.capacity);
  const badName = form.name.trim().length < 2;
  const badCapacity = !Number.isInteger(capacity) || capacity < 1 || capacity > 120_000;
  const capacityChanged = capacity !== venue.totalCapacity;
  const dirty =
    capacityChanged ||
    form.name.trim() !== venue.name ||
    form.address.trim() !== (venue.address ?? '') ||
    form.city.trim() !== (venue.city ?? '') ||
    form.state.trim() !== (venue.state ?? '');

  async function save(e: FormEvent) {
    e.preventDefault();
    if (badName || badCapacity || !dirty) return;
    try {
      await act.update.mutateAsync({
        name: form.name.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        ...(capacityChanged ? { totalCapacity: capacity } : {}),
      });
      toast.success('Datos guardados');
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  return (
    <section className={`${page.panel} ${styles.data}`} aria-label="Datos del recinto">
      <div className={page.panelHead}>
        <h2>Datos</h2>
      </div>
      <form className={styles.form} onSubmit={(e) => void save(e)}>
        <Input
          label="Nombre"
          name="recinto-nombre"
          autoComplete="off"
          maxLength={120}
          value={form.name}
          onChange={set('name')}
          error={badName ? 'Escribe el nombre.' : undefined}
        />
        <Input
          label="Dirección"
          name="recinto-direccion"
          autoComplete="off"
          maxLength={240}
          value={form.address}
          onChange={set('address')}
        />
        <div className={styles.row2}>
          <Input label="Ciudad" name="recinto-ciudad" autoComplete="off" maxLength={80} value={form.city} onChange={set('city')} />
          <Input label="Estado" name="recinto-estado" autoComplete="off" maxLength={80} value={form.state} onChange={set('state')} />
        </div>
        <Input
          label="Lugares en total"
          name="recinto-aforo"
          type="number"
          inputMode="numeric"
          min={1}
          max={120000}
          value={form.capacity}
          onChange={set('capacity')}
          disabled={locked}
          error={badCapacity ? 'Escribe un número entre 1 y 120,000.' : undefined}
          hint={
            locked
              ? 'Primero guarda o descarta los cambios del plano.'
              : capacityChanged
                ? 'Se reparte entre las zonas.'
                : undefined
          }
        />
        <div className={styles.actions}>
          <Button type="submit" variant="outline" loading={act.update.isPending} disabled={!dirty || badName || badCapacity}>
            Guardar datos
          </Button>
        </div>
      </form>
    </section>
  );
}
