'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SaleZone, SeatMapData } from '@boletera/shared';
import { Badge, Button, Input, Section, SegmentedControl, Skeleton } from '@boletera/ui';
import { ZonePreview } from './ZonePreview';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { useSession } from '@/lib/use-session';
import styles from './SaleModePanel.module.scss';

type Check = { ok: boolean; problems: string[]; warnings: string[] };
type Choice = { shape: string; ficha?: { centro: string; colores: string[] }; zones: Array<{ zone: string; seated: boolean; position: string }> };
type StateView = {
  saleMode: 'general' | 'map';
  map: SeatMapData | null;
  zones: SaleZone[];
  check: Check | null;
  ai: boolean;
  offers: Array<{ id: string; zone: string; name: string; basePrice: string; totalQuantity: number }>;
};
type Preview = {
  mode: 'ai' | 'heuristic';
  aiError?: string;
  choice: Choice;
  map: SeatMapData;
  zones: SaleZone[];
  check: Check;
};

const SHAPES = [
  { value: '', label: 'Que decida la IA' },
  { value: 'teatro', label: 'Teatro o auditorio' },
  { value: 'coliseo', label: 'Coliseo (básquet, box o concierto)' },
  { value: 'palenque', label: 'Palenque (al centro)' },
  { value: 'estadio', label: 'Estadio (futbol o concierto)' },
  { value: 'foro', label: 'Foro (casi todo de pie)' },
  { value: 'explanada', label: 'Explanada o festival al aire libre' },
  { value: 'feria', label: 'Feria con juegos y puestos' },
  { value: 'salon', label: 'Salón con mesas' },
];
const SHAPE_NAME: Record<string, string> = {
  teatro: 'teatro',
  coliseo: 'coliseo',
  arena: 'arena',
  palenque: 'palenque',
  estadio: 'estadio',
  foro: 'foro',
  explanada: 'explanada al aire libre',
  feria: 'feria',
  salon: 'salón con mesas',
};
const POSITION: Record<string, string> = {
  front: 'al frente',
  center: 'al centro',
  back: 'atrás',
  balcony: 'en balcón',
  left: 'lateral izquierdo',
  right: 'lateral derecho',
};

function money(n: number) {
  return `$${n.toLocaleString('es-MX', { maximumFractionDigits: 0 })}`;
}

/**
 * Modo de venta del evento. Todo evento vende por acceso general; el mapa de zonas es un segundo
 * modo opcional: la IA acomoda los boletos del evento en un recinto y la página del evento lo
 * muestra en 3D, con cada zona llevando a su compra.
 */
export function SaleModePanel({ eventId }: { eventId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const canWrite = can('event:write') || can('tenant:manage');

  const [view, setView] = useState<StateView | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [mode, setMode] = useState<'general' | 'map'>('general');
  const [note, setNote] = useState('');
  const [shape, setShape] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<'' | 'generate' | 'publish' | 'mode'>('');

  const base = `/ai-studio/events/${encodeURIComponent(eventId)}/seat-map`;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const next = await http<StateView>(base);
      setView(next);
      setMode(next.saleMode);
    } catch (error) {
      setLoadError(error);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  const title = 'Modo de venta';
  const description =
    'Todo evento vende por acceso general. Si quieres, la IA arma además un mapa de zonas en 3D con los boletos de este evento y su página lo muestra.';

  if (loadError) {
    return (
      <Section title={title} description={description}>
        <QueryError error={loadError} onRetry={() => void load()} />
      </Section>
    );
  }
  if (!view) {
    return (
      <Section title={title} description={description}>
        <Skeleton height={200} radius={12} />
      </Section>
    );
  }

  async function generate() {
    setBusy('generate');
    try {
      const r = await http<Preview>(`${base}/generate`, {
        method: 'POST',
        body: { ...(note.trim() ? { note: note.trim() } : {}), ...(shape ? { shape } : {}) },
      });
      setPreview(r);
      if (r.aiError) toast.error('La IA no respondió; el acomodo salió de reglas fijas. Puedes publicarlo o volver a intentar.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo armar el mapa');
    } finally {
      setBusy('');
    }
  }

  async function publish() {
    if (!preview) return;
    setBusy('publish');
    try {
      const next = await http<StateView>(base, { method: 'PUT', body: { choice: preview.choice } });
      setView(next);
      setMode(next.saleMode);
      setPreview(null);
      toast.success('Mapa publicado: la página del evento ya muestra sus zonas');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo publicar el mapa');
    } finally {
      setBusy('');
    }
  }

  async function switchMode(next: 'general' | 'map') {
    setMode(next);
    // Pasar a «mapa» sin mapa publicado solo abre el armado; no cambia nada todavía.
    if (next === 'map' && !view?.map) return;
    if (next === view?.saleMode) return;
    setBusy('mode');
    try {
      const r = await http<StateView>(`${base}/mode`, { method: 'PUT', body: { mode: next } });
      setView(r);
      setMode(r.saleMode);
      toast.success(next === 'map' ? 'La página del evento muestra el mapa' : 'El evento vende solo por acceso general');
    } catch (error) {
      setMode(view?.saleMode ?? 'general');
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el modo de venta');
    } finally {
      setBusy('');
    }
  }

  const shown = preview ?? (view.map ? { map: view.map, zones: view.zones, check: view.check } : null);

  return (
    <Section
      title={title}
      description={description}
      actions={
        <Badge tone={view.saleMode === 'map' ? 'success' : 'neutral'} variant="soft" dot>
          {view.saleMode === 'map' ? 'Mapa de zonas activo' : 'Acceso general'}
        </Badge>
      }
    >
      <div className={styles.panel}>
        <SegmentedControl
          label="Modo de venta"
          options={[
            { value: 'general', label: 'Acceso general' },
            { value: 'map', label: 'Mapa de zonas' },
          ]}
          value={mode}
          onValueChange={(v) => canWrite && void switchMode(v as 'general' | 'map')}
        />

        {mode === 'general' ? (
          <p className={styles.lead}>
            El comprador elige su boleto en una lista, sin mapa. Es lo normal en ferias y festivales.
            {view.map ? ' El mapa armado se guarda por si lo vuelves a encender.' : ''}
          </p>
        ) : null}

        {mode === 'map' ? (
          <>
            {view.offers.length === 0 ? (
              <p className={styles.lead}>Primero da de alta los boletos del evento: cada boleto será una zona del mapa.</p>
            ) : (
              <div className={styles.form}>
                <Input
                  label="Indicaciones para la IA (opcional)"
                  placeholder="Ej.: es un palenque, el VIP pegado al ruedo y la general arriba"
                  value={note}
                  maxLength={400}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={!canWrite}
                />
                <label className={styles.selectField}>
                  <span>Forma del recinto</span>
                  <select value={shape} onChange={(e) => setShape(e.target.value)} disabled={!canWrite}>
                    {SHAPES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={styles.actions}>
                  <Button onClick={() => void generate()} loading={busy === 'generate'} disabled={!canWrite || Boolean(busy)}>
                    {view.map || preview ? 'Volver a armar con IA' : 'Armar mapa con IA'}
                  </Button>
                  {!view.ai ? <span className={styles.hint}>Sin IA en este servidor: se acomoda con reglas fijas.</span> : null}
                </div>
              </div>
            )}

            {shown ? (
              <div className={styles.result}>
                <div className={styles.preview}>
                  <ZonePreview map={shown.map} zones={shown.zones} />
                </div>
                <div className={styles.side}>
                  {preview ? (
                    <p className={styles.lead}>
                      Vista previa ({preview.mode === 'ai' ? 'la IA lo acomodó' : 'reglas fijas'}) como{' '}
                      <strong>{SHAPE_NAME[preview.choice.shape] ?? preview.choice.shape}</strong>. Aún no se publica.
                    </p>
                  ) : (
                    <p className={styles.lead}>Mapa publicado en la página del evento.</p>
                  )}
                  <ul className={styles.zones}>
                    {shown.zones.map((z) => {
                      const placed = preview?.choice.zones.find((c) => c.zone === z.zone);
                      return (
                        <li key={z.zone}>
                          <i style={{ background: z.color }} aria-hidden="true" />
                          <span>
                            <strong>{z.name}</strong>
                            <small>
                              {z.kind === 'standing' ? 'De pie' : z.kind === 'tables' ? 'Mesas' : 'Butacas'}
                              {placed ? ` · ${POSITION[placed.position] ?? placed.position}` : ''} · lleva a /boletos?zona={z.zone}
                            </small>
                          </span>
                          <em>{money(z.price)}</em>
                        </li>
                      );
                    })}
                  </ul>
                  {shown.check?.problems.length ? (
                    <ul className={styles.problems} role="alert">
                      {shown.check.problems.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  ) : null}
                  {shown.check?.warnings.length ? (
                    <ul className={styles.warnings}>
                      {shown.check.warnings.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  ) : null}
                  {preview ? (
                    <div className={styles.actions}>
                      <Button
                        onClick={() => void publish()}
                        loading={busy === 'publish'}
                        disabled={!canWrite || Boolean(busy) || !preview.check.ok}
                      >
                        Publicar mapa
                      </Button>
                      <Button variant="ghost" onClick={() => setPreview(null)} disabled={Boolean(busy)}>
                        Descartar
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Section>
  );
}
