'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Input, Section, SegmentedControl, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useServicePlan,
  useUpdateServicePlan,
  type ServiceMode,
  type ServicePlan,
  type ServicePlanStatus,
} from '@/lib/queries/platform-ops';
import styles from './platform.module.scss';

type Form = {
  mode: ServiceMode;
  status: ServicePlanStatus;
  commission: string;
  perTicketFee: string;
  monthlyFee: string;
  setupFee: string;
  graceDays: string;
  startsAt: string;
  endsAt: string;
  notes: string;
};

const MODE_OPTIONS = [
  { value: 'per_event' as const, label: 'Por evento' },
  { value: 'permanent' as const, label: 'Permanente' },
];

const STATUS_OPTIONS = [
  { value: 'active' as const, label: 'Activo' },
  { value: 'paused' as const, label: 'En pausa' },
  { value: 'ended' as const, label: 'Terminado' },
];

const MODE_HELP: Record<ServiceMode, string> = {
  per_event:
    'Se contrata evento por evento. Su página de boletos se da de baja sola unos días después del último evento; el panel y los datos se quedan.',
  permanent:
    'El cliente se queda en ExperienceBT. Su dominio no vence mientras el contrato siga vigente y puede pagar mensualidad además de comisión.',
};

function toForm(plan: ServicePlan): Form {
  return {
    mode: plan.mode,
    status: plan.status,
    commission: String(+(plan.commissionRate * 100).toFixed(2)),
    perTicketFee: String(plan.perTicketFee),
    monthlyFee: String(plan.monthlyFee),
    setupFee: String(plan.setupFee),
    graceDays: String(plan.graceDays),
    startsAt: plan.startsAt ?? '',
    endsAt: plan.endsAt ?? '',
    notes: plan.notes ?? '',
  };
}

function num(value: string): number {
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Modalidad de servicio del cliente: por evento (paulatino) o permanente,
 * con lo que cobra ExperienceBT. Solo la ve el equipo de ExperienceBT.
 */
export function ServicePlanPanel({ orgId }: { orgId: string }) {
  const toast = useToast();
  const query = useServicePlan(orgId);
  const update = useUpdateServicePlan(orgId);
  const [form, setForm] = useState<Form | null>(null);

  useEffect(() => {
    if (query.data && !form) setForm(toForm(query.data.plan));
  }, [query.data, form]);

  const title = 'Modalidad de servicio';
  const description = 'Cómo contrató y qué nos paga. Solo lo ve el equipo de ExperienceBT.';

  if (query.error && !query.data) {
    return (
      <Section title={title} description={description}>
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      </Section>
    );
  }
  if (!query.data || !form) {
    return (
      <Section title={title} description={description}>
        <Skeleton height={260} radius={12} />
      </Section>
    );
  }

  const view = query.data;
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm({ ...form, [key]: value });
  const commission = num(form.commission);
  const commissionError =
    Number.isNaN(commission) || commission < 0 || commission > 50 ? 'Entre 0 y 50 %' : undefined;
  const dateError =
    form.startsAt && form.endsAt && form.endsAt < form.startsAt ? 'Debe ser después del inicio' : undefined;

  async function save() {
    if (!form || commissionError || dateError) return;
    try {
      const next = await update.mutateAsync({
        mode: form.mode,
        status: form.status,
        commissionRate: Math.round(commission * 100) / 10_000,
        perTicketFee: num(form.perTicketFee) || 0,
        monthlyFee: form.mode === 'permanent' ? num(form.monthlyFee) || 0 : 0,
        setupFee: num(form.setupFee) || 0,
        graceDays: Math.round(num(form.graceDays) || 0),
        startsAt: form.startsAt || null,
        endsAt: form.endsAt || null,
        notes: form.notes.trim() || null,
      });
      setForm(toForm(next.plan));
      toast.success(
        next.domain.managed
          ? 'Modalidad guardada. La vigencia de su dominio ya la sigue.'
          : 'Modalidad guardada.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la modalidad.');
    }
  }

  const permanent = form.mode === 'permanent';

  return (
    <Section
      title={title}
      description={description}
      actions={
        <Badge tone={view.plan.status === 'active' ? 'success' : 'warning'} variant="soft" dot>
          {view.summary}
        </Badge>
      }
    >
      <div className={styles.stack}>
        <div className={styles.pair}>
          <SegmentedControl
            label="Modalidad"
            options={MODE_OPTIONS}
            value={form.mode}
            onValueChange={(v) => set('mode', v)}
            fullWidth
          />
          <SegmentedControl
            label="Estado del contrato"
            options={STATUS_OPTIONS}
            value={form.status}
            onValueChange={(v) => set('status', v)}
            fullWidth
          />
        </div>
        <p className={styles.lead}>{MODE_HELP[form.mode]}</p>

        <div className={styles.fields}>
          <Input
            label="Comisión sobre la venta"
            inputMode="decimal"
            value={form.commission}
            trailing="%"
            error={commissionError}
            onChange={(e) => set('commission', e.target.value)}
          />
          <Input
            label="Cargo fijo por boleto"
            inputMode="decimal"
            value={form.perTicketFee}
            leading="$"
            hint="Solo venta en línea"
            onChange={(e) => set('perTicketFee', e.target.value)}
          />
          {permanent ? (
            <Input
              label="Mensualidad"
              inputMode="decimal"
              value={form.monthlyFee}
              leading="$"
              hint="0 si solo paga comisión"
              onChange={(e) => set('monthlyFee', e.target.value)}
            />
          ) : (
            <Input
              label="Días en línea después del evento"
              inputMode="numeric"
              value={form.graceDays}
              hint="Luego la página de boletos se da de baja sola"
              onChange={(e) => set('graceDays', e.target.value)}
            />
          )}
          <Input
            label={permanent ? 'Cuota de arranque' : 'Cuota por evento'}
            inputMode="decimal"
            value={form.setupFee}
            leading="$"
            onChange={(e) => set('setupFee', e.target.value)}
          />
          <Input
            label="Inicio del contrato"
            type="date"
            value={form.startsAt}
            onChange={(e) => set('startsAt', e.target.value)}
          />
          <Input
            label="Fin del contrato"
            type="date"
            value={form.endsAt}
            error={dateError}
            hint={permanent ? 'Vacío: se renueva y el dominio no vence' : 'Opcional'}
            onChange={(e) => set('endsAt', e.target.value)}
          />
        </div>

        <Input
          label="Notas internas"
          value={form.notes}
          maxLength={1000}
          hint="Condiciones acordadas, quién lo cerró. El cliente no las ve."
          onChange={(e) => set('notes', e.target.value)}
        />

        {view.domain.managed && !view.domain.inSync ? (
          <p className={styles.lead}>
            La vigencia de su dominio no coincide con la modalidad. Al guardar se ajusta.
          </p>
        ) : null}

        <div className={styles.actions}>
          <Button
            type="button"
            variant="primary"
            disabled={update.isPending || Boolean(commissionError || dateError)}
            onClick={() => void save()}
          >
            {update.isPending ? 'Guardando…' : 'Guardar modalidad'}
          </Button>
        </div>
      </div>
    </Section>
  );
}
