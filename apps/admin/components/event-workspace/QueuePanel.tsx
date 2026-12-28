'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Input, Section, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { useSession } from '@/lib/use-session';
import styles from './SaleSettingsPanel.module.scss';

type Queue = { enabled: boolean; admitPerMinute: number; passMinutes: number };

const MIN = 10;
const MAX = 10_000;

/** Ventas → Fila virtual: encenderla o apagarla en plena venta, sin depender de nadie técnico. */
export function QueuePanel({ eventId }: { eventId: string }) {
  const toast = useToast();
  const { can } = useSession();
  const canWrite = can('event:write');
  const path = `/events/manage/${encodeURIComponent(eventId)}/queue`;

  const [saved, setSaved] = useState<Queue | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [rate, setRate] = useState('');
  const [loadError, setLoadError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const show = useCallback((q: Queue) => {
    setSaved(q);
    setEnabled(q.enabled);
    setRate(String(q.admitPerMinute));
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      show(await http<Queue>(path));
    } catch (error) {
      setLoadError(error);
    }
  }, [path, show]);

  useEffect(() => {
    void load();
  }, [load]);

  const title = 'Fila virtual';
  const description =
    'Cuando llega mucha gente a la vez, cada persona ve su lugar y entra a comprar por turnos. Así la compra no se hace lenta.';

  if (loadError) {
    return (
      <Section title={title} description={description}>
        <QueryError error={loadError} onRetry={() => void load()} />
      </Section>
    );
  }
  if (!saved) {
    return (
      <Section title={title} description={description}>
        <Skeleton height={220} radius={12} />
      </Section>
    );
  }

  const n = Number(rate);
  const rateError =
    enabled && !(Number.isInteger(n) && n >= MIN && n <= MAX)
      ? `Escribe un número entre ${MIN} y ${MAX.toLocaleString('es-MX')}.`
      : undefined;
  const dirty = enabled !== saved.enabled || (enabled && n !== saved.admitPerMinute);

  async function save() {
    if (rateError) return;
    setBusy(true);
    try {
      const next = await http<Queue>(path, {
        method: 'PUT',
        body: enabled ? { enabled, admitPerMinute: n } : { enabled },
      });
      show(next);
      toast.success(next.enabled ? 'Fila encendida. Aplica en unos segundos.' : 'Fila apagada. Aplica en unos segundos.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={title} description={description}>
      <div className={styles.panel}>
        <fieldset className={styles.group} disabled={!canWrite || busy}>
          <legend>{saved.enabled ? 'Encendida' : 'Apagada'}</legend>
          <p className={styles.hint}>Solo para la compra en línea. Taquilla nunca hace fila.</p>
          <label className={styles.check}>
            <input type="checkbox" autoComplete="off" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            Usar fila virtual en este evento
          </label>
          {enabled && (
            <div className={styles.row}>
              <Input
                autoComplete="off"
                type="number"
                inputMode="numeric"
                min={MIN}
                max={MAX}
                label="Personas que entran por minuto"
                hint={`Cada quien tiene ${saved.passMinutes} minutos para apartar sus boletos.`}
                value={rate}
                error={rateError}
                onChange={(e) => setRate(e.target.value)}
              />
            </div>
          )}
        </fieldset>
        {canWrite && (
          <div className={styles.actions}>
            <Button type="button" onClick={() => void save()} disabled={busy || !dirty || Boolean(rateError)}>
              {busy ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        )}
      </div>
    </Section>
  );
}
