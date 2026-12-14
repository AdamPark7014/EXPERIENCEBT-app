'use client';

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  EmptyState,
  FilterBar,
  PageHeader,
  type FilterDefinition,
  type FilterSelection,
} from '@boletera/ui';
import { useEventWorkspace } from '@/components/event-workspace/EventWorkspaceContext';
import { ModuleTableSkeleton } from '@/components/event-workspace/modules';
import moduleStyles from '@/components/event-workspace/modules/modules.module.scss';
import { useMobileTeam } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import styles from '@/components/event-workspace/event-workspace.module.scss';
import { formatDateTime } from '../format';
import { EmailText } from '@/components/EmailText';

export default function EventUsersPage() {
  const { eventId, event } = useEventWorkspace();
  const { organizationId, can } = useSession();
  const canList = can('role:write') || can('event:read');

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState<FilterSelection>({});

  const teamQuery = useMobileTeam({
    eventId,
    organizationId,
    enabled: Boolean(eventId) && canList,
  });

  const members = teamQuery.data ?? [];
  const roleFilter = filters.role;
  const scopeFilter = filters.scope;

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return members.filter((member) => {
      if (roleFilter?.length && !roleFilter.includes(member.role)) return false;
      if (scopeFilter?.includes('scoped') && !member.eventScoped) return false;
      if (scopeFilter?.includes('org') && member.eventScoped) return false;
      if (!q) return true;
      const name = `${member.firstName} ${member.lastName}`.toLowerCase();
      return (
        name.includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.roleLabel.toLowerCase().includes(q)
      );
    });
  }, [deferredSearch, members, roleFilter, scopeFilter]);

  const filterDefs: FilterDefinition[] = useMemo(() => {
    const roles = new Map<string, { label: string; count: number }>();
    let scoped = 0;
    let orgWide = 0;
    for (const member of members) {
      const prev = roles.get(member.role);
      roles.set(member.role, {
        label: member.roleLabel,
        count: (prev?.count ?? 0) + 1,
      });
      if (member.eventScoped) scoped += 1;
      else orgWide += 1;
    }
    return [
      {
        id: 'role',
        label: 'Rol',
        multiple: true,
        options: [...roles.entries()].map(([value, meta]) => ({
          value,
          label: meta.label,
          count: meta.count,
        })),
      },
      {
        id: 'scope',
        label: 'Alcance',
        multiple: true,
        options: [
          { value: 'scoped', label: 'Limitado a eventos', count: scoped },
          { value: 'org', label: 'Toda la org', count: orgWide },
        ],
      },
    ];
  }, [members]);

  return (
    <div>
      <PageHeader
        title={event ? `Equipo — ${event.title}` : 'Equipo del evento'}
        description="GET /mobile/team?eventId=… (misma sesión JWT del admin). Lista miembros con alcance a este evento o sin limitación por evento."
        actions={
          <div className={styles.actionsRow}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={teamQuery.isFetching || !canList}
              onClick={() => void teamQuery.refetch()}
            >
              Actualizar
            </Button>
            <Link href="/staff">
              <Button type="button" variant="secondary" size="sm">
                Personal (org)
              </Button>
            </Link>
          </div>
        }
      />

      {!canList ? (
        <EmptyState
          title="Sin permiso para listar el equipo"
          description="Se requiere role:write (o al menos event:read en esta superficie). Usa Personal a nivel organización si tienes acceso allí."
          illustration="error"
          tone="danger"
          action={
            <Link href="/staff">
              <Button type="button" variant="secondary" size="sm">
                Abrir Personal
              </Button>
            </Link>
          }
        />
      ) : teamQuery.isPending ? (
        <ModuleTableSkeleton rows={6} />
      ) : teamQuery.error ? (
        <EmptyState
          title="No se pudo cargar /mobile/team"
          description={
            teamQuery.error instanceof Error
              ? teamQuery.error.message
              : 'El endpoint móvil no respondió con esta sesión. No inventamos miembros: usa Personal (org) o la app nativa.'
          }
          illustration="error"
          tone="danger"
          hints={['GET /mobile/team?eventId=', 'Permisos de rol VENUE_MANAGER+']}
          action={
            <div className={styles.actionsRow}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void teamQuery.refetch()}
              >
                Reintentar
              </Button>
              <Link href="/staff">
                <Button type="button" variant="outline" size="sm">
                  Abrir Personal
                </Button>
              </Link>
            </div>
          }
        />
      ) : members.length === 0 ? (
        <EmptyState
          title="Nadie con alcance a este evento"
          description="La API devolvió lista vacía para este eventId. La asignación se gestiona en la app móvil o en Personal (org)."
          illustration="inbox"
          action={
            <Link href="/staff">
              <Button type="button" variant="secondary" size="sm">
                Abrir Personal (org)
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          <FilterBar
            filters={filterDefs}
            value={filters}
            onChange={setFilters}
            search={{
              value: search,
              onChange: setSearch,
              placeholder: 'Buscar nombre, email, rol…',
            }}
          />
          <p className={moduleStyles.toolbarMeta} style={{ marginTop: '0.75rem' }}>
            {filtered.length} de {members.length} miembros
          </p>
          {filtered.length === 0 ? (
            <EmptyState
              size="sm"
              title="Sin coincidencias"
              description="Prueba otro filtro o búsqueda."
              illustration="inbox"
            />
          ) : (
            <div className={styles.tableWrap}>
              <table className={moduleStyles.tableDense}>
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Email</th>
                    <th>Rol</th>
                    <th>Alcance</th>
                    <th>Asignación aquí</th>
                    <th>Último acceso</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((member) => {
                    const assignment = member.events.find((row) => row.eventId === eventId);
                    return (
                      <tr key={member.id}>
                        <td>
                          {member.firstName} {member.lastName}
                        </td>
                        <td><EmailText value={member.email} /></td>
                        <td>{member.roleLabel}</td>
                        <td>{member.eventScoped ? 'Eventos' : 'Org'}</td>
                        <td>
                          {assignment
                            ? assignment.station || 'Asignado'
                            : member.eventScoped
                              ? '—'
                              : 'Org completa'}
                        </td>
                        <td>{formatDateTime(member.lastLogin)}</td>
                        <td>
                          <Badge
                            tone={member.active ? 'success' : 'neutral'}
                            variant="soft"
                            size="sm"
                          >
                            {member.active ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
