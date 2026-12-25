'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SALE_SETTINGS,
  ONLINE_SALE_STATUSES,
  ONLINE_SALE_STATUS_LABELS,
  SALE_SETTINGS_LIMITS,
  normalizeSaleSettings,
  type OnlineSaleStatus,
  type SaleSettings,
} from '@boletera/shared';
import { Button, Input, Section, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { useSession } from '@/lib/use-session';
import styles from './SaleSettingsPanel.module.scss';

type Draft = Omit<SaleSettings, 'maxPerOrder' | 'maxPerEmail' | 'countdownTo'> & {
  maxPerOrder: string;
  maxPerEmail: string;
  /** datetime-local (hora del navegador) */
  countdownTo: string;
};

function toDraft(s: SaleSettings): Draft {
  return {
    ...s,
    maxPerOrder: s.maxPerOrder ? String(s.maxPerOrder) : '',
    maxPerEmail: s.maxPerEmail ? String(s.maxPerEmail) : '',
    countdownTo: s.countdownTo ? toLocalInput(s.countdownTo) : '',
    questions: [...s.questions, { label: '', required: false }, { label: '', required: false }].slice(0, 2),
  };
}

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDraft(d: Draft): unknown {
  return {
    ...d,
    countdownTo: d.countdownTo ? new Date(d.countdownTo).toISOString() : null,
  };
}

const NEEDS_TEXT: OnlineSaleStatus[] = ['coming_soon', 'coming_soon_countdown', 'box_office_only', 'sold_out', 'custom_closed'];

/**
 * Ventas → Venta y compra. Lo que Palco4 reparte en cuatro pestañas (estado de la venta,
 * topes, SEO, analítica y textos legales) en una sola tarjeta. Valida con la misma regla
 * que el API (@boletera/shared sale-settings), así cada error aparece en su campo antes de guardar.
 */
export function SaleSettingsPanel({ eventId }: { eventId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const canWrite = can('event:write');
  const path = `/events/manage/${encodeURIComponent(eventId)}/sale-settings`;

  const [saved, setSaved] = useState<SaleSettings | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const s = await http<SaleSettings>(path);
      setSaved(s);
      setDraft(toDraft(s));
    } catch (error) {
      setLoadError(error);
    }
  }, [path]);

  useEffect(() => {
    void load();
  }, [load]);

  const check = useMemo(() => (draft ? normalizeSaleSettings(fromDraft(draft)) : null), [draft]);
  const errorOf = (field: string) =>
    tried ? check?.errors.find((e) => e.field === field)?.message : undefined;
  const dirty = Boolean(saved && check && JSON.stringify(check.value) !== JSON.stringify(saved));

  const title = 'Reglas de compra';
  const description =
    'Qué ve el comprador cuando la venta no está abierta, cuántos boletos puede llevar, cómo aparece el evento en buscadores y redes, y sus términos.';

  if (loadError) {
    return (
      <Section title={title} description={description}>
        <QueryError error={loadError} onRetry={() => void load()} />
      </Section>
    );
  }
  if (!draft || !check) {
    return (
      <Section title={title} description={description}>
        {/* Alto parecido al del formulario: lo de abajo no brinca al llegar. */}
        <Skeleton height={1500} radius={12} />
      </Section>
    );
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft({ ...draft, [key]: value });
  const setTracking = (key: keyof Draft['tracking'], value: string) =>
    setDraft({ ...draft, tracking: { ...draft.tracking, [key]: value } });
  const setQuestion = (i: number, patch: Partial<Draft['questions'][number]>) =>
    setDraft({
      ...draft,
      questions: draft.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)),
    });

  async function save() {
    setTried(true);
    if (!check || check.errors.length) {
      toast.error('Revisa los campos marcados.');
      return;
    }
    setBusy(true);
    try {
      const next = await http<SaleSettings>(path, { method: 'PUT', body: { ...check.value } });
      setSaved(next);
      setDraft(toDraft(next));
      setTried(false);
      toast.success('Guardado. La página del evento ya lo muestra.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  const status = draft.status;
  const disabled = !canWrite || busy;

  return (
    <Section title={title} description={description}>
      <div className={styles.panel}>
        <fieldset className={styles.group} disabled={disabled}>
          <legend>Estado de la venta en línea</legend>
          <p className={styles.hint}>Taquilla sigue vendiendo en cualquier estado.</p>
          <div className={styles.statusGrid} role="radiogroup" aria-label="Estado de la venta en línea">
            {ONLINE_SALE_STATUSES.map((s) => (
              <label key={s} className={styles.statusOption} data-active={status === s}>
                <input
                  type="radio"
                  name="sale-status"
                  value={s}
                  checked={status === s}
                  onChange={() => set('status', s)}
                />
                <span>{ONLINE_SALE_STATUS_LABELS[s]}</span>
              </label>
            ))}
          </div>
          {NEEDS_TEXT.includes(status) && (
            <Input autoComplete="off"
              label="Aviso para el comprador"
              hint={
                status === 'custom_closed'
                  ? 'Obligatorio en este estado.'
                  : 'Opcional. Si lo deja vacío se usa un texto estándar.'
              }
              maxLength={SALE_SETTINGS_LIMITS.statusText}
              value={draft.statusText}
              error={errorOf('statusText')}
              onChange={(e) => set('statusText', e.target.value)}
              placeholder="Ej. Boletos solo en la taquilla de Los Fuertes"
            />
          )}
          {status === 'coming_soon_countdown' && (
            <Input autoComplete="off"
              type="datetime-local"
              label="La venta abre"
              hint="Al llegar la hora la venta se abre sola."
              value={draft.countdownTo}
              error={errorOf('countdownTo')}
              onChange={(e) => set('countdownTo', e.target.value)}
            />
          )}
        </fieldset>

        <fieldset className={styles.group} disabled={disabled}>
          <legend>Topes de boletos</legend>
          <div className={styles.row}>
            <Input autoComplete="off"
              type="number"
              inputMode="numeric"
              min={1}
              max={SALE_SETTINGS_LIMITS.maxTickets}
              label="Por compra"
              hint="Vacío: sin tope propio."
              value={draft.maxPerOrder}
              error={errorOf('maxPerOrder')}
              onChange={(e) => set('maxPerOrder', e.target.value)}
            />
            <Input autoComplete="off"
              type="number"
              inputMode="numeric"
              min={1}
              max={SALE_SETTINGS_LIMITS.maxTickets}
              label="Por persona, en todo el evento"
              hint="Cuenta todas las compras hechas con el mismo correo."
              value={draft.maxPerEmail}
              error={errorOf('maxPerEmail')}
              onChange={(e) => set('maxPerEmail', e.target.value)}
            />
          </div>
        </fieldset>

        <fieldset className={styles.group} disabled={disabled}>
          <legend>Buscadores y redes</legend>
          <Input autoComplete="off"
            label="Descripción para Google y al compartir"
            hint={`${draft.metaDescription.length}/${SALE_SETTINGS_LIMITS.metaDescription}. Vacío: se toma de la descripción del evento.`}
            maxLength={SALE_SETTINGS_LIMITS.metaDescription}
            value={draft.metaDescription}
            error={errorOf('metaDescription')}
            onChange={(e) => set('metaDescription', e.target.value)}
          />
          <Input autoComplete="off"
            label="Hashtag oficial"
            leading="#"
            value={draft.hashtag}
            error={errorOf('hashtag')}
            onChange={(e) => set('hashtag', e.target.value)}
            placeholder="FeriaPuebla2027"
          />
        </fieldset>

        <fieldset className={styles.group} disabled={disabled}>
          <legend>Medición de campañas</legend>
          <p className={styles.hint}>
            Pega solo el ID. Sin ID no se carga nada de terceros.
          </p>
          <div className={styles.row}>
            <Input autoComplete="off"
              label="Meta Pixel"
              value={draft.tracking.metaPixelId}
              error={errorOf('tracking.metaPixelId')}
              onChange={(e) => setTracking('metaPixelId', e.target.value)}
              placeholder="1234567890123456"
            />
            <Input autoComplete="off"
              label="TikTok Pixel"
              value={draft.tracking.tiktokPixelId}
              error={errorOf('tracking.tiktokPixelId')}
              onChange={(e) => setTracking('tiktokPixelId', e.target.value)}
              placeholder="C4ABCDEF1234567890"
            />
            <Input autoComplete="off"
              label="Google Analytics 4"
              value={draft.tracking.ga4Id}
              error={errorOf('tracking.ga4Id')}
              onChange={(e) => setTracking('ga4Id', e.target.value)}
              placeholder="G-ABC123XYZ9"
            />
            <Input autoComplete="off"
              label="Google Tag Manager"
              value={draft.tracking.gtmId}
              error={errorOf('tracking.gtmId')}
              onChange={(e) => setTracking('gtmId', e.target.value)}
              placeholder="GTM-ABC1234"
            />
          </div>
        </fieldset>

        <fieldset className={styles.group} disabled={disabled}>
          <legend>Datos por boleto</legend>
          <p className={styles.hint}>
            La compra en línea los pide por cada boleto antes de pagar. En taquilla se guardan si se capturan.
          </p>
          <label className={styles.check}>
            <input type="checkbox" autoComplete="off" checked={draft.holderName} onChange={(e) => set('holderName', e.target.checked)} />
            Nombre del titular en cada boleto
          </label>
          <label className={styles.check}>
            <input type="checkbox" autoComplete="off" checked={draft.holderId} onChange={(e) => set('holderId', e.target.checked)} />
            Identificación del titular (INE o pasaporte)
          </label>
          {draft.questions.map((q, i) => (
            <div key={i} className={styles.question}>
              <Input autoComplete="off"
                label={`Pregunta ${i + 1}`}
                maxLength={SALE_SETTINGS_LIMITS.questionLabel}
                value={q.label}
                error={errorOf(`questions.${i}`)}
                onChange={(e) => setQuestion(i, { label: e.target.value })}
                placeholder={i === 0 ? 'Ej. Talla de playera' : 'Opcional'}
              />
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={q.required}
                  disabled={!q.label.trim()}
                  onChange={(e) => setQuestion(i, { required: e.target.checked })}
                />
                Obligatoria
              </label>
            </div>
          ))}
        </fieldset>

        <fieldset className={styles.group} disabled={disabled}>
          <legend>Términos del evento</legend>
          <label className={styles.textareaField}>
            <span className={styles.hint}>
              Aparecen al pie de la página del evento. Un renglón en blanco separa párrafos.
            </span>
            <textarea
              rows={5}
              maxLength={SALE_SETTINGS_LIMITS.legalText}
              value={draft.legalText}
              onChange={(e) => set('legalText', e.target.value)}
              placeholder="Prohibido el ingreso con alimentos y bebidas. Menores de 12 años acompañados de un adulto."
            />
          </label>
        </fieldset>

        <div className={styles.actions}>
          {dirty && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setDraft(toDraft(saved ?? DEFAULT_SALE_SETTINGS));
                setTried(false);
              }}
            >
              Deshacer cambios
            </Button>
          )}
          <Button type="button" onClick={() => void save()} disabled={!canWrite || busy || !dirty}>
            {busy ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </div>
    </Section>
  );
}
