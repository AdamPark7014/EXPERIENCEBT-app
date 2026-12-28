'use client';

import { useMemo, useState } from 'react';
import { COMP_LIST_LIMITS, parseCompList } from '@boletera/shared';
import { Button, Input, Section } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { useSession } from '@/lib/use-session';
import styles from './SaleSettingsPanel.module.scss';
import comps from './CompsPanel.module.scss';

type Offer = { id: string; name: string; remainingQuantity?: number | null };
type CompResult = {
  line: number;
  email: string;
  name: string;
  quantity: number;
  ok: boolean;
  publicId?: string;
  error?: string;
};
type SendResult = { sent: number; tickets: number; failed: number; results: CompResult[] };

/**
 * Cortesías por lista. Se pega la lista como venga (Excel, WhatsApp, correo); la vista previa
 * cuenta personas y boletos y marca cada renglón con problema antes de enviar. Enviar pide una
 * segunda confirmación porque los correos no se pueden recoger.
 */
export function CompsPanel({ eventId, offers }: { eventId: string; offers: Offer[] }) {
  const toast = useToast();
  const { can } = useSession();
  const [offerId, setOfferId] = useState(offers[0]?.id ?? '');
  const [reason, setReason] = useState('');
  const [list, setList] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);

  const parsed = useMemo(() => parseCompList(list), [list]);
  const offer = offers.find((o) => o.id === offerId);
  const remaining = offer?.remainingQuantity ?? null;
  const overStock = remaining !== null && parsed.totalTickets > remaining;

  if (!can('event:write') || !can('order:write')) return null;

  const title = 'Cortesías por lista';
  const description =
    'Pega nombres, correos y cantidad, uno por renglón, como vengan de Excel, WhatsApp o un correo. Cada persona recibe sus boletos por correo a $0.';

  if (!offers.length) {
    return (
      <Section title={title} description={description}>
        <p className={styles.hint}>Primero cree una zona con boletos en este evento.</p>
      </Section>
    );
  }

  async function send() {
    setBusy(true);
    try {
      const r = await http<SendResult>(`/events/manage/${encodeURIComponent(eventId)}/comps`, {
        method: 'POST',
        body: { offerId, list, reason: reason.trim() || undefined },
      });
      setResult(r);
      setConfirming(false);
      if (r.failed) {
        toast.error(`Se enviaron ${r.sent}; ${r.failed} no salieron. Abajo dice por qué.`);
        // Deja en la caja solo los renglones que fallaron, listos para corregir y reenviar.
        const failedLines = new Set(r.results.filter((x) => !x.ok).map((x) => x.line));
        setList(
          list
            .split(/\r?\n/)
            .filter((_, i) => failedLines.has(i + 1))
            .join('\n'),
        );
      } else {
        toast.success(`Listo: ${r.tickets} boletos enviados a ${r.sent} personas.`);
        setList('');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudieron enviar');
    } finally {
      setBusy(false);
    }
  }

  const ready = parsed.recipients.length > 0 && !overStock && Boolean(offerId);

  return (
    <Section title={title} description={description}>
      <div className={comps.form}>
        <div className={styles.row}>
          <label className={comps.selectField}>
            <span>Zona</span>
            <select value={offerId} onChange={(e) => setOfferId(e.target.value)} disabled={busy}>
              {offers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.remainingQuantity != null ? ` · quedan ${o.remainingQuantity.toLocaleString('es-MX')}` : ''}
                </option>
              ))}
            </select>
          </label>
          <Input
            label="Motivo"
            autoComplete="off"
            hint="Queda en cada orden: prensa, patrocinador o personal."
            value={reason}
            maxLength={80}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy}
          />
        </div>

        <label className={styles.textareaField}>
          <span className={styles.hint}>
            Ej. «Ana López, ana@correo.com, 2». Solo el correo es obligatorio; sin cantidad es 1 boleto. Máximo{' '}
            {COMP_LIST_LIMITS.recipients} personas y {COMP_LIST_LIMITS.perRecipient} boletos por persona.
          </span>
          <textarea
            rows={7}
            value={list}
            onChange={(e) => {
              setList(e.target.value);
              setConfirming(false);
              setResult(null);
            }}
            disabled={busy}
            placeholder={'Ana López, ana@correo.com, 2\nluis@prensa.com, Luis Aguilar\nMarta\tmarta@radio.mx\t4'}
          />
        </label>

        {list.trim() && (
          <div className={comps.preview} aria-live="polite">
            <p>
              <strong>
                {parsed.recipients.length} persona{parsed.recipients.length === 1 ? '' : 's'} ·{' '}
                {parsed.totalTickets} boleto{parsed.totalTickets === 1 ? '' : 's'}
              </strong>
              {overStock && <span className={comps.bad}> · en esta zona solo quedan {remaining}</span>}
            </p>
            {parsed.errors.length > 0 && (
              <ul className={comps.errors}>
                {parsed.errors.map((e) => (
                  <li key={`${e.line}-${e.message}`}>
                    Renglón {e.line}: {e.message}
                    {e.text ? <span className={comps.muted}> «{e.text.slice(0, 60)}»</span> : null}
                  </li>
                ))}
                <li className={comps.muted}>Esos renglones no se envían; corrígelos o bórralos.</li>
              </ul>
            )}
          </div>
        )}

        {result && result.results.some((r) => !r.ok) && (
          <ul className={comps.errors}>
            {result.results
              .filter((r) => !r.ok)
              .map((r) => (
                <li key={r.email}>
                  {r.email}: {r.error}
                </li>
              ))}
          </ul>
        )}

        <div className={styles.actions}>
          {confirming ? (
            <>
              <span className={styles.hint}>
                Se mandarán {parsed.totalTickets} boletos por correo a {parsed.recipients.length} personas. Los correos
                no se pueden recoger.
              </span>
              <Button type="button" variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
                Volver
              </Button>
              <Button type="button" onClick={() => void send()} disabled={busy}>
                {busy ? 'Enviando…' : 'Sí, enviar'}
              </Button>
            </>
          ) : (
            <Button type="button" onClick={() => setConfirming(true)} disabled={!ready || busy}>
              Enviar {parsed.totalTickets || ''} cortesías
            </Button>
          )}
        </div>
      </div>
    </Section>
  );
}
