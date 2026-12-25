'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, Section } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { useSession } from '@/lib/use-session';
import { eventWorkspaceHref } from './event-nav';
import styles from './SaleSettingsPanel.module.scss';

type DuplicateResult = { event: { id: string; title: string }; notes: string[] };

function localInput(iso: string, addDays: number): string {
  const d = new Date(new Date(iso).getTime() + addDays * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * «Igual que este, pero en otra fecha». Copia precios, zonas, fases, página y ajustes de venta,
 * recorre todas las fechas lo mismo y deja el nuevo evento en borrador. Nada de ventas se copia.
 */
export function DuplicateEventPanel({
  eventId,
  title,
  startsAt,
}: {
  eventId: string;
  title: string;
  startsAt: string;
}) {
  const toast = useToast();
  const router = useRouter();
  const { can } = useSession();
  const [newTitle, setNewTitle] = useState(title);
  const [when, setWhen] = useState(() => localInput(startsAt, 7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  if (!can('event:write')) return null;

  async function duplicate() {
    const date = new Date(when);
    if (!when || Number.isNaN(date.getTime())) {
      setError('Elige fecha y hora de inicio.');
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      const r = await http<DuplicateResult>(
        `/events/manage/${encodeURIComponent(eventId)}/duplicate`,
        { method: 'POST', body: { startDate: date.toISOString(), title: newTitle.trim() || undefined } },
      );
      toast.success(`Listo: «${r.event.title}» quedó en borrador.`);
      for (const note of r.notes) toast.info(note);
      router.push(eventWorkspaceHref(r.event.id, 'settings'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo duplicar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Duplicar en otra fecha"
      description="Crea un evento igual a este (zonas, precios, fases, página y ajustes de venta) con todas sus fechas recorridas. Queda en borrador y sin ventas."
    >
      <div className={styles.panel}>
        <div className={styles.row}>
          <Input
            label="Nombre del nuevo evento"
            autoComplete="off"
            value={newTitle}
            maxLength={200}
            onChange={(e) => setNewTitle(e.target.value)}
            disabled={busy}
          />
          <Input
            type="datetime-local"
            label="Inicia"
            autoComplete="off"
            value={when}
            error={error}
            onChange={(e) => setWhen(e.target.value)}
            disabled={busy}
          />
        </div>
        <div className={styles.actions}>
          <Button type="button" onClick={() => void duplicate()} disabled={busy}>
            {busy ? 'Duplicando…' : 'Duplicar evento'}
          </Button>
        </div>
      </div>
    </Section>
  );
}
