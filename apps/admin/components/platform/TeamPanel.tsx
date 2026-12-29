'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { accountRoleLabel } from '@boletera/shared';
import { Badge, Button, EmptyState, Input, Modal, SearchInput, Section, Skeleton } from '@boletera/ui';
import { ConfirmActionModal } from '@/app/(platform)/orders/_lib/ConfirmActionModal';
import { EmailText } from '@/components/EmailText';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import { useInviteTeamMember, useTeam, type TeamMember } from '@/lib/queries/organization';
import { useSession } from '@/lib/use-session';
import { lastSeen, TAQUILLA_ORIGIN } from './AccountsPanel';
import styles from './platform.module.scss';

/** Lo que cada tipo de cuenta puede hacer, dicho como se lo explicarías a alguien. */
const ROLES = (
  [
    { value: 'TAQUILLA', help: 'Vende y entrega boletos en taquilla.' },
    { value: 'SCANNER', help: 'Solo escanea boletos en la puerta.' },
    { value: 'VENUE_MANAGER', help: 'Recinto, aforo y puertas. No ve dinero.' },
    {
      value: 'PROMOTER',
      help: 'Consulta eventos, ventas y reportes. No cambia precios.',
    },
    { value: 'ADMIN', help: 'Todo: eventos, precios, equipo y configuración.' },
  ] as const
).map((r) => ({ ...r, label: accountRoleLabel(r.value) }));

/** Con menos gente la lista se lee de un vistazo y el buscador estorba. */
const SEARCH_FROM = 12;

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Sin letras ni números que se confundan al dictarla. */
function temporaryPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

type Created = {
  firstName: string;
  email: string;
  role: string;
  password: string;
  isNew: boolean;
};

/** El equipo de la organización con la que se entró. El de un cliente visto por ExperienceBT es `AccountsPanel`. */
export function TeamPanel() {
  const toast = useToast();
  const { user, organizationId } = useSession();
  const client = useQueryClient();
  const query = useTeam(organizationId);
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [leaving, setLeaving] = useState<TeamMember | null>(null);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [search, setSearch] = useState('');

  const team = query.data ?? [];
  const needle = plain(search);
  const shown = needle
    ? team.filter((m) => plain(`${m.firstName} ${m.lastName} ${m.email} ${accountRoleLabel(m.role)}`).includes(needle))
    : team;

  const setActive = useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      http<TeamMember>(`/organization/${organizationId}/team/${userId}`, {
        method: 'PATCH',
        body: { active },
      }),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: queryKeys.organization.team(organizationId ?? ''),
      }),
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
      {query.error && !query.data ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Skeleton height={160} radius={12} />
      ) : (
        <>
          {team.length > SEARCH_FROM ? (
            <div className={styles.teamSearch}>
              <SearchInput
                value={search}
                onValueChange={setSearch}
                placeholder="Nombre, correo o tipo de cuenta"
                aria-label="Buscar en el equipo"
              />
              <span role="status">
                {needle ? `${shown.length} de ${team.length} personas` : `${team.length} personas`}
              </span>
            </div>
          ) : null}
          {needle && shown.length === 0 ? <p>Nadie del equipo coincide con «{search.trim()}».</p> : null}
          <ul className={styles.accounts}>
            {shown.map((member) => {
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
                      onClick={() => (member.active ? setEditing(member) : void toggle(member, true))}
                    >
                      {member.active ? 'Editar' : 'Reactivar'}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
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
      {editing ? (
        <EditMemberModal
          member={editing}
          organizationId={organizationId}
          onClose={() => setEditing(null)}
          onLeave={() => {
            setLeaving(editing);
            setEditing(null);
          }}
          onPassword={(password) => {
            setCreated({
              firstName: editing.firstName,
              email: editing.email,
              role: editing.role,
              password,
              isNew: false,
            });
            setEditing(null);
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
      onCreated({
        firstName: member.firstName,
        email: member.email,
        role: member.role,
        password,
        isNew: true,
      });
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
          <Input
            label="Nombre"
            value={firstName}
            required
            autoFocus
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
        <RolePicker value={role} onChange={setRole} />
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

function RolePicker({ value, onChange }: { value: string; onChange: (role: string) => void }) {
  return (
    <fieldset className={styles.roles}>
      <legend>Qué puede hacer</legend>
      {ROLES.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name="role"
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <span>
            <b>{option.label}</b>
            <small>{option.help}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Lo que se hace con alguien que ya está: cambiar qué puede hacer, darle contraseña nueva o quitarle el acceso. */
function EditMemberModal({
  member,
  organizationId,
  onClose,
  onLeave,
  onPassword,
}: {
  member: TeamMember;
  organizationId: string;
  onClose: () => void;
  onLeave: () => void;
  onPassword: (password: string) => void;
}) {
  const toast = useToast();
  const { role: myRole } = useSession();
  const client = useQueryClient();
  const [role, setRole] = useState<string>(member.role);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const save = useMutation({
    mutationFn: (body: { role?: string; password?: string }) =>
      http<TeamMember>(`/organization/${organizationId}/team/${member.id}`, {
        method: 'PATCH',
        body,
      }),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: queryKeys.organization.team(organizationId),
      }),
  });
  // Entre administradores cada quien recupera la suya: poner la contraseña es poder entrar como esa persona.
  const canReset = member.role !== myRole;

  async function run(body: { role?: string; password?: string }, done: () => void) {
    setError(null);
    try {
      await save.mutateAsync(body);
      done();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  }

  return (
    <Modal
      open
      onClose={save.isPending ? () => undefined : onClose}
      title={`${member.firstName} ${member.lastName}`.trim()}
      description={member.email}
      size="md"
      dismissible={!save.isPending}
      footer={
        <div className={styles.actions}>
          <Button type="button" variant="ghost" disabled={save.isPending} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={role === member.role || save.isPending}
            onClick={() =>
              void run({ role }, () => {
                toast.success(`${member.firstName} ahora es ${accountRoleLabel(role)}.`);
                onClose();
              })
            }
          >
            Guardar cambio
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        <RolePicker value={role} onChange={setRole} />
        <div className={styles.memberActions}>
          <div>
            <span>
              <b>Contraseña</b>
              <small>
                {canReset
                  ? asking
                    ? 'La actual deja de servir y se cierran sus sesiones.'
                    : 'Si la olvidó, dale una temporal para que entre.'
                  : 'Tiene tus mismos permisos: la recupera con «¿Olvidaste tu contraseña?».'}
              </small>
            </span>
            {canReset ? (
              <Button
                type="button"
                variant={asking ? 'primary' : 'secondary'}
                disabled={save.isPending}
                onClick={() => {
                  if (!asking) return setAsking(true);
                  const password = temporaryPassword();
                  void run({ password }, () => onPassword(password));
                }}
              >
                {asking ? 'Sí, cambiarla' : 'Dar una nueva'}
              </Button>
            ) : null}
          </div>
          <div>
            <span>
              <b>Acceso</b>
              <small>Sale de inmediato y ya no puede entrar. Se puede reactivar.</small>
            </span>
            <Button type="button" variant="secondary" disabled={save.isPending} onClick={onLeave}>
              Desactivar
            </Button>
          </div>
        </div>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function CreatedModal({ created, onClose }: { created: Created | null; onClose: () => void }) {
  const toast = useToast();
  if (!created) return null;
  // Quien vende entra a la taquilla, no a este panel.
  const where = created.role === 'TAQUILLA' ? `${TAQUILLA_ORIGIN}/login` : `${window.location.origin}/login`;
  const message = [
    created.isNew
      ? `Hola ${created.firstName}, ya tienes acceso en ExperienceBT.`
      : `Hola ${created.firstName}, esta es tu contraseña nueva de ExperienceBT.`,
    `Entra en ${where} con ${created.email} y la contraseña temporal ${created.password}`,
    created.role === 'TAQUILLA'
      ? 'Cámbiala después en Ajustes → Tu contraseña.'
      : 'Cámbiala después en el menú de tu cuenta → Cambiar contraseña.',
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
      title={created.isNew ? 'Cuenta creada' : 'Contraseña nueva'}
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
