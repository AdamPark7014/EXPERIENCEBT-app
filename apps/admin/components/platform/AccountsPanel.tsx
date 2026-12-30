'use client';

import { useState, type FormEvent } from 'react';
import { accountRoleLabel } from '@boletera/shared';
import { Badge, Button, EmptyState, Input, Modal, Section, SegmentedControl, Skeleton } from '@boletera/ui';
import { EmailText } from '@/components/EmailText';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useCreatePlatformAccount,
  useResetPlatformPassword,
  usePlatformAccounts,
  useSetPlatformAccountActive,
  type NewAccountResult,
} from '@/lib/queries/platform-ops';
import { useSession } from '@/lib/use-session';
import { ConfirmActionModal } from '@/app/(platform)/orders/_lib/ConfirmActionModal';
import styles from './platform.module.scss';

/** Tipos de cuenta que el equipo de ExperienceBT da dentro de un cliente. */
const CLIENT_ROLES = (
  [
    { value: 'PROMOTER', help: 'Consulta sus eventos, ventas, pagos y reportes. No cambia precios ni recinto.' },
    { value: 'VENUE_MANAGER', help: 'Recinto, aforo y puertas el día del evento.' },
    { value: 'TAQUILLA', help: 'Vende y entrega boletos en taquilla.' },
    { value: 'SCANNER', help: 'Solo escanea boletos en la puerta.' },
  ] as const
).map((r) => ({ ...r, label: accountRoleLabel(r.value) }));

export const PANEL_ORIGIN = 'https://admin.experiencebt.com.mx';
export const TAQUILLA_ORIGIN = 'https://taquilla.experiencebt.com.mx';

export function lastSeen(iso: string | null): string {
  if (!iso) return 'Aún no entra';
  return `Último acceso ${new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`;
}

type Props = {
  /** Con cliente: sus cuentas. Sin cliente (`null`): el equipo interno de ExperienceBT. */
  orgId: string | null;
  clientName?: string;
};

export function AccountsPanel({ orgId, clientName }: Props) {
  const toast = useToast();
  const { user } = useSession();
  const internal = orgId === null;
  const query = usePlatformAccounts(orgId);
  const create = useCreatePlatformAccount(orgId);
  const setActive = useSetPlatformAccountActive(orgId);
  const resetPassword = useResetPlatformPassword(orgId);
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<(NewAccountResult & { isNew: boolean }) | null>(null);
  const [forgot, setForgot] = useState<{ id: string; name: string } | null>(null);

  const title = internal ? 'Equipo ExperienceBT' : 'Equipo del cliente';
  const description = internal
    ? 'Quién administra la plataforma completa desde este panel.'
    : `Las cuentas de ${clientName ?? 'este cliente'}. Entran a ${PANEL_ORIGIN.replace('https://', '')} y ven solo lo suyo.`;

  const [leaving, setLeaving] = useState<{ id: string; name: string } | null>(null);

  async function toggle(userId: string, active: boolean) {
    try {
      await setActive.mutateAsync({ userId, active });
      setLeaving(null);
      toast.success(active ? 'Cuenta reactivada.' : 'Cuenta desactivada. Puedes reactivarla cuando quieras.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la cuenta.');
    }
  }

  async function newPassword(userId: string) {
    try {
      const result = await resetPassword.mutateAsync(userId);
      setForgot(null);
      setCreated({ ...result, isNew: false });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    }
  }

  return (
    <Section
      title={title}
      description={description}
      actions={
        <Button type="button" variant="primary" onClick={() => setOpen(true)}>
          {internal ? 'Agregar al equipo' : 'Nueva cuenta'}
        </Button>
      }
    >
      {query.error && !query.data ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Skeleton height={160} radius={12} />
      ) : query.data.length === 0 ? (
        <EmptyState
          title="Sin cuentas todavía"
          description={
            internal
              ? 'Agrega a la primera persona del equipo.'
              : 'Crea al administrador del cliente para que entre a su panel.'
          }
          illustration="inbox"
        />
      ) : (
        <ul className={styles.accounts}>
          {query.data.map((account) => {
            const self = account.id === user?.id;
            return (
              <li key={account.id} className={account.active ? undefined : styles.inactive}>
                <span className={styles.who}>
                  <b>
                    {account.firstName} {account.lastName}
                    {self ? <small> (tú)</small> : null}
                  </b>
                  <EmailText value={account.email} />
                  <small>{account.active ? lastSeen(account.lastLogin) : 'Desactivada'}
                    {account.twoFactorEnabled ? ' · Con verificación en dos pasos' : ''}</small>
                </span>
                <Badge tone={account.active ? 'neutral' : 'warning'} variant="soft">
                  {accountRoleLabel(account.role)}
                </Badge>
                {self ? null : (
                  <span className={styles.rowActions}>
                    {account.active ? (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() =>
                          setForgot({ id: account.id, name: `${account.firstName} ${account.lastName}`.trim() })
                        }
                      >
                        Contraseña nueva
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={setActive.isPending}
                      onClick={() =>
                        account.active
                          ? setLeaving({ id: account.id, name: `${account.firstName} ${account.lastName}`.trim() })
                          : void toggle(account.id, true)
                      }
                    >
                      {account.active ? 'Desactivar' : 'Reactivar'}
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <NewAccountModal
        open={open}
        internal={internal}
        busy={create.isPending}
        onClose={() => setOpen(false)}
        onSubmit={async (input) => {
          const result = await create.mutateAsync(input);
          setOpen(false);
          setCreated({ ...result, isNew: true });
        }}
      />
      <ConfirmActionModal
        open={leaving !== null}
        title={`¿Desactivar a ${leaving?.name ?? ''}?`}
        description="Sale de inmediato y ya no puede entrar. Lo que hizo se conserva y puedes reactivar la cuenta."
        confirmLabel="Desactivar"
        tone="danger"
        busy={setActive.isPending}
        onClose={() => setLeaving(null)}
        onConfirm={() => leaving && void toggle(leaving.id, false)}
      />
      <ConfirmActionModal
        open={forgot !== null}
        title={`¿Dar contraseña nueva a ${forgot?.name ?? ''}?`}
        description="La actual deja de servir y se cierran sus sesiones. También se apaga su verificación en dos pasos, si la tenía. Te damos un mensaje con la liga para que elija otra."
        confirmLabel="Dar contraseña nueva"
        busy={resetPassword.isPending}
        onClose={() => setForgot(null)}
        onConfirm={() => forgot && void newPassword(forgot.id)}
      />
      <CredentialsModal result={created} clientName={clientName} onClose={() => setCreated(null)} />
    </Section>
  );
}

function NewAccountModal({
  open,
  internal,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  internal: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: { email: string; firstName: string; lastName: string; role?: string }) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<string>('PROMOTER');
  const [error, setError] = useState<string | null>(null);

  function close() {
    if (busy) return;
    setEmail('');
    setFirstName('');
    setLastName('');
    setRole('PROMOTER');
    setError(null);
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await onSubmit({ email, firstName, lastName, ...(internal ? {} : { role }) });
      setEmail('');
      setFirstName('');
      setLastName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.');
    }
  }

  const roleHelp = CLIENT_ROLES.find((r) => r.value === role)?.help;

  return (
    <Modal
      open={open}
      onClose={close}
      title={internal ? 'Agregar al equipo de ExperienceBT' : 'Nueva cuenta del cliente'}
      description={
        internal
          ? 'Tendrá acceso a todos los clientes y eventos. Se crea con contraseña temporal y una liga para elegir la suya.'
          : 'Se crea con contraseña temporal y una liga de 7 días para elegir la suya. No se manda correo.'
      }
      size="md"
      dismissible={!busy}
      footer={
        <div className={styles.actions}>
          <Button type="button" variant="ghost" disabled={busy} onClick={close}>
            Cancelar
          </Button>
          <Button type="submit" form="new-account" variant="primary" disabled={busy}>
            {busy ? 'Creando…' : 'Crear cuenta'}
          </Button>
        </div>
      }
    >
      <form id="new-account" className={styles.stack} onSubmit={(e) => void submit(e)}>
        <div className={styles.pair}>
          <Input
            label="Nombre"
            value={firstName}
            required
            autoComplete="off"
            onChange={(e) => setFirstName(e.target.value)}
          />
          <Input
            label="Apellido"
            value={lastName}
            required
            autoComplete="off"
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>
        <Input
          label="Correo"
          type="email"
          value={email}
          required
          autoComplete="off"
          onChange={(e) => setEmail(e.target.value)}
        />
        {internal ? null : (
          <>
            <SegmentedControl
              label="Qué puede hacer"
              options={CLIENT_ROLES.map(({ value, label }) => ({ value, label }))}
              value={role}
              onValueChange={setRole}
              fullWidth
            />
            {roleHelp ? <p className={styles.lead}>{roleHelp}</p> : null}
          </>
        )}
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

function CredentialsModal({
  result,
  clientName,
  onClose,
}: {
  result: (NewAccountResult & { isNew: boolean }) | null;
  clientName?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  if (!result) return null;
  const link = `${PANEL_ORIGIN}${result.resetPath}`;
  const expires = new Date(result.expiresAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' });
  const message = [
    !result.isNew
      ? `Hola ${result.account.firstName}, te preparamos una contraseña nueva de ExperienceBT.`
      : `Hola ${result.account.firstName}, ya tienes acceso${clientName ? ` al panel de ${clientName}` : ''} en ExperienceBT.`,
    `Elige tu contraseña aquí (vence el ${expires}): ${link}`,
    `Después entra en ${result.account.role === 'TAQUILLA' ? TAQUILLA_ORIGIN : PANEL_ORIGIN}/login con ${result.account.email}.`,
  ].join('\n\n');

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      toast.success('Mensaje copiado');
    } catch {
      toast.error('No se pudo copiar');
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={result.isNew ? 'Cuenta creada' : 'Contraseña nueva'}
      description="Esto se muestra una sola vez. Mándale el mensaje por WhatsApp o correo."
      size="md"
      footer={
        <div className={styles.actions}>
          <Button type="button" variant="ghost" onClick={onClose}>
            Listo
          </Button>
          <Button type="button" variant="primary" onClick={() => void copy()}>
            Copiar mensaje
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        <pre className={styles.message}>{message}</pre>
        <Input
          label="Contraseña temporal (por si la liga falla)"
          value={result.tempPassword}
          readOnly
          spellCheck={false}
        />
      </div>
    </Modal>
  );
}
