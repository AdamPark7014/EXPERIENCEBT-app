'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Input, Section, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { useAssistantOverview, useUpdateAssistantBudget } from '@/lib/queries/assistant';
import styles from './platform.module.scss';

const usd = (n: number) => `US$${n.toFixed(2)}`;
const fecha = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Asistente de la app de boletos: cuánto lleva gastado este mes, su tope y las
 * preguntas que la ficha del evento no supo contestar (para completar la FAQ).
 */
export function AssistantPanel({ orgId }: { orgId: string }) {
  const toast = useToast();
  const query = useAssistantOverview(orgId);
  const update = useUpdateAssistantBudget(orgId);
  const [cap, setCap] = useState<string | null>(null);

  useEffect(() => {
    if (query.data && cap === null) setCap(String(query.data.monthlyUsd));
  }, [query.data, cap]);

  const title = 'Asistente de la app';
  const description = 'Responde a los compradores solo sobre sus eventos. Lo que gasta sale de este tope.';

  if (query.error && !query.data) {
    return (
      <Section title={title} description={description}>
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      </Section>
    );
  }
  if (!query.data || cap === null) {
    return (
      <Section title={title} description={description}>
        <Skeleton height={200} radius={12} />
      </Section>
    );
  }

  const view = query.data;
  const value = Number(cap.replace(',', '.'));
  const capError = !Number.isFinite(value) || value < 0 || value > 500 ? 'Entre 0 y 500' : undefined;
  const share = view.monthlyUsd > 0 ? Math.min(100, Math.round((view.spentUsd / view.monthlyUsd) * 100)) : 100;
  const off = !view.enabled || view.monthlyUsd === 0;

  async function save() {
    if (capError) return;
    try {
      const next = await update.mutateAsync(Math.round(value * 100) / 100);
      setCap(String(next.monthlyUsd));
      toast.success(next.monthlyUsd === 0 ? 'Asistente apagado para este cliente.' : 'Tope guardado.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el tope.');
    }
  }

  return (
    <Section
      title={title}
      description={description}
      actions={
        <Badge tone={off || share >= 90 ? 'warning' : 'success'} variant="soft" dot>
          {off ? 'Apagado' : `${usd(view.spentUsd)} de ${usd(view.monthlyUsd)} este mes`}
        </Badge>
      }
    >
      <div className={styles.stack}>
        {!off ? (
          <div
            role="meter"
            aria-label="Gasto del mes"
            aria-valuemin={0}
            aria-valuemax={view.monthlyUsd}
            aria-valuenow={view.spentUsd}
            className={styles.meter}
          >
            <span style={{ width: `${share}%` }} />
          </div>
        ) : null}
        <p className={styles.lead}>
          {view.enabled
            ? 'Al llegar al tope deja de usar IA y contesta solo con la ficha y la FAQ del evento, sin costo.'
            : 'El asistente está apagado en el servidor. La app contesta con la FAQ del evento.'}
        </p>

        <div className={styles.fields}>
          <Input
            label="Tope mensual"
            inputMode="decimal"
            value={cap}
            leading="US$"
            hint="0 lo apaga solo para este cliente"
            error={capError}
            onChange={(e) => setCap(e.target.value)}
          />
        </div>
        <div className={styles.actions}>
          <Button
            type="button"
            variant="primary"
            disabled={update.isPending || Boolean(capError) || value === view.monthlyUsd}
            onClick={() => void save()}
          >
            {update.isPending ? 'Guardando…' : 'Guardar tope'}
          </Button>
        </div>

        <h3 className={styles.subhead}>Preguntas que la FAQ no responde</h3>
        {view.unanswered.length === 0 ? (
          <p className={styles.lead}>
            Todavía no hay. Cuando un comprador pregunte algo que la ficha no tiene, aparece aquí.
          </p>
        ) : (
          <>
            <p className={styles.lead}>Agrégalas a la FAQ del evento y el asistente las contestará gratis.</p>
            <ul className={styles.accounts}>
              {view.unanswered.slice(0, 50).map((u, i) => (
                <li key={`${u.at}-${i}`} className={styles.question}>
                  <span className={styles.who}>
                    <b>{u.q}</b>
                    <small>
                      {u.evento ?? 'Sin evento'} · {fecha.format(new Date(u.at))}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Section>
  );
}
