'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Button, Input, Section, SegmentedControl, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { isPlatformRole } from '@boletera/shared';
import { useSession } from '@/lib/use-session';
import styles from './GatewayPanel.module.scss';

type FieldSpec = { key: string; label: string; secret: boolean; required: boolean; hint?: string };
type CatalogEntry = {
  id: string;
  name: string;
  status: 'ready' | 'pending';
  summary: string;
  fields: FieldSpec[];
};
type AccountView = {
  id: string;
  provider: string;
  providerName: string;
  credentialHints: Record<string, string>;
  statementDescriptor: string | null;
  testMode: boolean;
  lastVerifiedAt?: string | null;
  lastVerifyError?: string | null;
  webhookUrl: string | null;
};
type GatewayView = {
  vaultReady: boolean;
  providers: CatalogEntry[];
  storefrontOrigin: string | null;
  event: AccountView | null;
  organization: AccountView | null;
  platform: { configured: boolean; providerName: string | null };
  effective: {
    scope: 'event' | 'organization' | 'platform' | 'none';
    providerName: string | null;
    ready: boolean;
    reason: string | null;
  };
};

/** Opciones que no son un proveedor: heredar, la de la plataforma o ninguna. */
const INHERIT = 'inherit';
const PLATFORM = 'platform';

const SCOPE_LABEL: Record<GatewayView['effective']['scope'], string> = {
  event: 'la pasarela de este evento',
  organization: 'la pasarela de la organización',
  platform: 'la predeterminada de la plataforma',
  none: '',
};

export type GatewayPanelProps = {
  /** Con evento: pasarela propia del evento. Sin evento: la de la organización. */
  eventId?: string;
  /** Solo hace falta para operadores de la plataforma que miran a un cliente. */
  organizationId?: string | null;
};

/**
 * Pasarela de pagos de una organización o de un evento.
 *
 * Las llaves se escriben aquí y no vuelven a salir del servidor: al editar,
 * el panel solo enseña los últimos cuatro caracteres de cada una.
 */
export function GatewayPanel({ eventId, organizationId }: GatewayPanelProps) {
  const toast = useToast();
  const { role } = useSession();
  const canWrite = isPlatformRole(role);

  const [view, setView] = useState<GatewayView | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [choice, setChoice] = useState<string>(INHERIT);
  const [values, setValues] = useState<Record<string, string>>({});
  const [statement, setStatement] = useState('');
  const [mode, setMode] = useState<'live' | 'test'>('live');
  const [busy, setBusy] = useState(false);

  const query = useMemo(() => {
    const qs = new URLSearchParams();
    if (organizationId) qs.set('organizationId', organizationId);
    if (eventId) qs.set('eventId', eventId);
    const text = qs.toString();
    return text ? `?${text}` : '';
  }, [organizationId, eventId]);

  const own = view ? (eventId ? view.event : view.organization) : null;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const next = await http<GatewayView>(`/payments/gateway${query}`);
      const saved = eventId ? next.event : next.organization;
      setView(next);
      setChoice(saved?.provider ?? INHERIT);
      setStatement(saved?.statementDescriptor ?? '');
      setMode(saved?.testMode ? 'test' : 'live');
      setValues({});
    } catch (error) {
      setLoadError(error);
    }
  }, [query, eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const title = eventId ? 'Cobros de este evento' : 'Cobros en línea';
  const description = eventId
    ? 'Con qué cuenta cobra este evento. Si no eliges una, usa la de la organización.'
    : 'Con qué cuenta cobra la venta en línea de esta organización.';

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
        <div className={styles.skeleton} aria-busy="true">
          <Skeleton height={240} radius={12} />
        </div>
      </Section>
    );
  }

  const entry = view.providers.find((p) => p.id === choice) ?? null;
  const options = [
    { value: INHERIT, label: eventId ? 'Organización' : 'Sin pasarela' },
    ...(eventId ? [] : [{ value: PLATFORM, label: 'Predeterminada' }]),
    ...view.providers.map((p) => ({ value: p.id, label: p.name })),
  ];
  const sameProvider = own?.provider === choice;

  async function save() {
    setBusy(true);
    try {
      const scope = {
        ...(organizationId ? { organizationId } : {}),
        ...(eventId ? { eventId } : {}),
      };
      if (choice === INHERIT) {
        await http(`/payments/gateway${query}`, { method: 'DELETE' });
        toast.success(eventId ? 'El evento usa la pasarela de la organización' : 'Pasarela quitada');
      } else {
        await http('/payments/gateway', {
          method: 'PUT',
          body: {
            ...scope,
            provider: choice,
            ...(entry
              ? { credentials: values, statementDescriptor: statement, testMode: mode === 'test' }
              : {}),
          },
        });
        toast.success('Pasarela guardada');
      }
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar la pasarela');
    } finally {
      setBusy(false);
    }
  }

  async function copyWebhook(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Dirección copiada');
    } catch {
      toast.error('No se pudo copiar');
    }
  }

  const { effective } = view;

  return (
    <Section
      title={title}
      description={description}
      actions={
        <Badge tone={effective.ready ? 'success' : 'warning'} variant="soft" dot>
          {effective.ready ? 'Venta en línea abierta' : 'Venta en línea cerrada'}
        </Badge>
      }
    >
      <div className={styles.panel}>
        <p className={styles.lead}>
          {effective.ready
            ? `Hoy se cobra con ${effective.providerName}, ${SCOPE_LABEL[effective.scope]}.`
            : effective.reason}
        </p>

        {!canWrite ? (
          <>
            <p className={styles.lead}>
              La cuenta de cobro la administra ExperienceBT. Para cambiarla, escríbenos en los Mensajes de tu evento.
            </p>
            <div>
              <Link href={eventId ? `/events/${eventId}/conversation` : '/events'} style={{ display: 'inline-flex', textDecoration: 'none' }}>
                <Button type="button" variant="outline">{eventId ? 'Ir a Mensajes' : 'Ver mis eventos'}</Button>
              </Link>
            </div>
          </>
        ) : (
          <>
        <SegmentedControl
          label="Proveedor de pagos"
          options={options}
          value={choice}
          onValueChange={(next) => {
            setChoice(next);
            setValues({});
          }}
          fullWidth
        />

        {choice === PLATFORM ? (
          <p className={styles.lead}>
            {view.platform.configured
              ? `Cobra con la cuenta de la plataforma (${view.platform.providerName}).`
              : 'La plataforma todavía no tiene una cuenta predeterminada: la venta queda cerrada hasta que exista.'}
          </p>
        ) : null}

        {entry ? (
          <>
            <p className={styles.lead}>
              {entry.summary}
              {entry.status === 'pending'
                ? ' Puedes guardar las llaves desde ahora; el cobro se activa al terminar la homologación.'
                : ''}
            </p>
            <SegmentedControl
              label="Modo de la cuenta"
              options={[
                { value: 'test', label: 'Pruebas (sandbox)' },
                { value: 'live', label: 'Cobro real' },
              ]}
              value={mode}
              onValueChange={(next) => setMode(next === 'test' ? 'test' : 'live')}
              fullWidth
            />
            <p className={styles.lead}>
              {mode === 'test'
                ? `Usa las llaves de pruebas de ${entry.name}: nadie paga de verdad.`
                : `Usa las llaves reales de ${entry.name}: cada compra cobra a la tarjeta del comprador.`}
            </p>
            <div className={styles.fields}>
              {entry.fields.map((field) => {
                const savedHint = sameProvider ? own?.credentialHints[field.key] : undefined;
                return (
                  <Input
                    key={field.key}
                    label={field.label}
                    type={field.secret ? 'password' : 'text'}
                    autoComplete="off"
                    spellCheck={false}
                    value={values[field.key] ?? ''}
                    placeholder={savedHint ? `Guardada ${savedHint}` : ''}
                    hint={savedHint ? 'Déjala vacía para conservar la guardada.' : field.hint}
                    requiredMark={field.required && !savedHint}
                    disabled={busy}
                    onChange={(e) => setValues((v) => ({ ...v, [field.key]: e.target.value }))}
                  />
                );
              })}
              <Input
                label="Nombre en el estado de cuenta"
                value={statement}
                maxLength={22}
                hint="Lo que el comprador ve en su banco. Hasta 22 caracteres."
                disabled={busy}
                onChange={(e) => setStatement(e.target.value)}
              />
            </div>
            {sameProvider && own?.lastVerifyError ? (
              <p className={styles.lead} role="alert">
                {entry.name} rechazó la comprobación de las llaves: {own.lastVerifyError}
              </p>
            ) : sameProvider && own?.lastVerifiedAt ? (
              <p className={styles.lead}>
                {entry.name} aceptó las llaves y ya tiene registrada la dirección para avisos de pago.
              </p>
            ) : null}
            {sameProvider && own?.webhookUrl ? (
              <div className={styles.webhook}>
                <Input
                  label="Dirección para avisos de pago"
                  value={own.webhookUrl}
                  readOnly
                  hint={`Regístrala en ${entry.name} para que confirme cada pago.`}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void copyWebhook(own.webhookUrl ?? '')}
                >
                  Copiar
                </Button>
              </div>
            ) : null}
            {!view.vaultReady ? (
              <p className={styles.lead}>
                El servidor aún no tiene la llave maestra para guardar llaves de pasarela. Avísale a
                soporte antes de guardar.
              </p>
            ) : null}
          </>
        ) : null}

          <div className={styles.actions}>
            <Button type="button" variant="primary" disabled={busy} onClick={() => void save()}>
              {busy ? 'Guardando…' : 'Guardar pasarela'}
            </Button>
          </div>
          </>
        )}
      </div>
    </Section>
  );
}
