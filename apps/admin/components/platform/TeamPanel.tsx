'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { accountRoleLabel } from '@boletera/shared';
import { Badge, Button, EmptyState, Input, Modal, Section, Skeleton } from '@boletera/ui';
import { ConfirmActionModal } from '@/app/(platform)/orders/_lib/ConfirmActionModal';
import { EmailText } from '@/components/EmailText';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import { useInviteTeamMember, useTeam, type TeamMember } from '@/lib/queries/organization';
import { useSession } from '@/lib/use-session';
import { lastSeen } from './AccountsPanel';
import styles from './platform.module.scss';

/** Lo que cada tipo de cuenta puede hacer, dicho como se lo explicarías a alguien. */
const ROLES = (
  [
    { value: 'TAQUILLA', help: 'Vende y entrega boletos en taquilla.' },
    { value: 'SCANNER', help: 'Solo escanea boletos en la puerta.' },
    { value: 'VENUE_MANAGER', help: 'Recinto, aforo y puertas. No ve dinero.' },
    { value: 'PROMOTER', help: 'Consulta eventos, ventas y reportes. No cambia precios.' },
    { value: 'ADMIN', help: 'Todo: eventos, precios, equipo y configuración.' },
  ] as const
).map((r) => ({ ...r, label: accountRoleLabel(r.value) }));

/** Sin letras ni números que se confundan al dictarla. */
function temporaryPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

type Created = { firstName: string; email: string; role: string; password: string };

/** El equipo de la organización con la que se entró. El de un cliente visto por ExperienceBT es `AccountsPanel`. */
export function TeamPanel() {
  const toast = useToast();
  const { user, organizationId } = useSession();
  const client = useQueryClient();
  const query = useTeam(organizationId);
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [leaving, setLeaving] = useState<TeamMember | null>(null);

  const setActive = useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      http<TeamMember>(`/organization/${organizationId}/team/${userId}`, { method: 'PATCH', body: { active } }),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.organization.team(organizationId ?? '') }),
  });

  async function toggle(member: TeamMember, active: boolean) {
    try {
      await setActive.mutateAsync({ userId: member.id, active });
      setLeaving(null);
      toast.success(active ? 'Cuenta reactivada.' : 'Cuenta desactivada. Puedes reactivarla cuando quieras.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la cuenta.');
    }
  }

  if (!organizationId) {
    return (
      <EmptyState
        title="Tu cuenta no está ligada a una organización"
        description="Pide a tu administrador que la agregue a su equipo."
        illustration="error"
      />
    );
  }

  return (
    <Section
      title="Personas con acceso"
      actions={
        <Button type="button" variant="primary" onClick={() => setOpen(true)}>
          Agregar persona
        </Button>
      }
    >
      {query.error ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Skeleton height={160} radius={12} />
      ) : (
        <ul className={styles.accounts}>
          {query.data.map((member) => {
            const self = member.id === user?.id;
            return (
              <li key={member.id} className={member.active ? undefined : styles.inactive}>
                <span className={styles.who}>
                  <b>
                    {member.firstName} {member.lastName}
                    {self ? <small> (tú)</small> : null}
                  </b>
                  <EmailText value={member.email} />
                  <small>{member.active ? lastSeen(member.lastLogin) : 'Desactivada'}</small>
                </span>
                <Badge tone={member.active ? 'neutral' : 'warning'} variant="soft">
                  {accountRoleLabel(member.role)}
                </Badge>
                {self ? null : (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={setActive.isPending}
                    onClick={() => (member.active ? setLeaving(member) : void toggle(member, true))}
                  >
                    {member.active ? 'Desactivar' : 'Reactivar'}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {open ? (
        <NewMemberModal
          organizationId={organizationId}
          onClose={() => setOpen(false)}
          onCreated={(result) => {
            setOpen(false);
            setCreated(result);
          }}
        />
      ) : null}
      <ConfirmActionModal
        open={leaving !== null}
        title={`¿Desactivar a ${leaving ? `${leaving.firstName} ${leaving.lastName}`.trim() : ''}?`}
        description="Sale de inmediato y ya no puede entrar. Lo que hizo se conserva y puedes reactivar la cuenta."
        confirmLabel="Desactivar"
        tone="danger"
        busy={setActive.isPending}
        onClose={() => setLeaving(null)}
        onConfirm={() => leaving && void toggle(leaving, false)}
      />
      <CreatedModal created={created} onClose={() => setCreated(null)} />
    </Section>
  );
}

function NewMemberModal({
  organizationId,
  onClose,
  onCreated,
}: {
  organizationId: string;
  onClose: () => void;
  onCreated: (result: Created) => void;
}) {
  const invite = useInviteTeamMember(organizationId);
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<string>('TAQUILLA');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const password = temporaryPassword();
    try {
      const member = await invite.mutateAsync({
        email: email.trim().toLowerCase(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role,
        password,
      });
      onCreated({ firstName: member.firstName, email: member.email, role: member.role, password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.');
    }
  }

  return (
    <Modal
      open
      onClose={invite.isPending ? () => undefined : onClose}
      title="Agregar persona"
      description="Creamos la cuenta con una contraseña temporal para que se la mandes."
      size="md"
      dismissible={!invite.isPending}
      footer={
        <div className={styles.actions}>
          <Button type="button" variant="ghost" disabled={invite.isPending} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="new-member" variant="primary" loading={invite.isPending} loadingLabel="Creando…">
            Crear cuenta
          </Button>
        </div>
      }
    >
      <form id="new-member" className={styles.stack} onSubmit={(e) => void submit(e)}>
        <div className={styles.pair}>
          <Input label="Nombre" value={firstName} required autoFocus autoComplete="off" onChange={(e) => setFirstName(e.target.value)} />
          <Input label="Apellido" value={lastName} required autoComplete="off" onChange={(e) => setLastName(e.target.value)} />
        </div>
        <Input label="Correo" type="email" value={email} required autoComplete="off" onChange={(e) => setEmail(e.target.value)} />
        <fieldset className={styles.roles}>
          <legend>Qué puede hacer</legend>
          {ROLES.map((option) => (
            <label key={option.value}>
              <input
                type="radio"
                name="role"
                value={option.value}
                checked={role === option.value}
                onChange={() => setRole(option.value)}
              />
              <span>
                <b>{option.label}</b>
                <small>{option.help}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

function CreatedModal({ created, onClose }: { created: Created | null; onClose: () => void }) {
  const toast = useToast();
  if (!created) return null;
  // Quien vende entra a la taquilla, no a este panel.
  const where = created.role === 'TAQUILLA' ? 'la taquilla' : `${window.location.origin}/login`;
  const message = [
    `Hola ${created.firstName}, ya tienes acceso en ExperienceBT.`,
    `Entra en ${where} con ${created.email} y la contraseña temporal ${created.password}`,
    'Cámbiala después con «¿Olvidaste tu contraseña?».',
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
      title="Cuenta creada"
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
      <pre className={styles.message}>{message}</pre>
    </Modal>
  );
}
