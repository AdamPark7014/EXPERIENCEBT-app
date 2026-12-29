'use client';

import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';
import { useSession } from '../use-session';

export type AuditEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  userId?: string | null;
  userName?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  metadata?: Record<string, unknown>;
};

export function useAuditLog(organizationId: string | null, limit = 80, entityId?: string) {
  const { can } = useSession();
  const allowed = can('audit:read');
  return useQuery({
    queryKey: queryKeys.audit.log(organizationId ?? '', limit, entityId),
    queryFn: ({ signal }) =>
      http<AuditEntry[]>(`/organization/${organizationId}/audit?limit=${limit}${entityId ? `&entityId=${encodeURIComponent(entityId)}` : ''}`, {
        signal,
      }),
    enabled: Boolean(organizationId) && allowed,
  });
}

export type AuditSearch = {
  actions?: readonly string[];
  skip?: readonly string[];
  from?: string;
  to?: string;
  q?: string;
  /** Acciones cuyo nombre en pantalla coincide con lo escrito. */
  named?: readonly string[];
};

const AUDIT_PAGE = 80;
/** Tope de la API por consulta. */
const AUDIT_MAX = 200;

function auditParams({ actions, skip, from, to, q, named }: AuditSearch) {
  const search = new URLSearchParams();
  if (actions?.length) search.set('actions', actions.join(','));
  if (skip?.length) search.set('skip', skip.join(','));
  if (from) search.set('from', from);
  if (to) search.set('to', to);
  if (q) search.set('q', q);
  if (q && named?.length) search.set('named', named.join(','));
  return search;
}

function auditPage(organizationId: string, filters: AuditSearch, limit: number, cursor: string, signal?: AbortSignal) {
  const search = auditParams(filters);
  search.set('limit', String(limit));
  if (cursor) search.set('cursor', cursor);
  return http<AuditEntry[]>(`/organization/${organizationId}/audit?${search}`, { signal });
}

/** Historial por páginas: filtra y busca el servidor, en todo lo guardado y no solo en lo ya cargado. */
export function useAuditFeed(organizationId: string | null, filters: AuditSearch, limit = AUDIT_PAGE) {
  const { can } = useSession();
  return useInfiniteQuery({
    queryKey: queryKeys.audit.feed(organizationId ?? '', `${limit}|${auditParams(filters)}`),
    initialPageParam: '',
    queryFn: ({ signal, pageParam }) => auditPage(organizationId ?? '', filters, limit, pageParam, signal),
    getNextPageParam: (last) => (last.length === limit ? last[last.length - 1]?.id : undefined),
    placeholderData: keepPreviousData,
    enabled: Boolean(organizationId) && can('audit:read'),
  });
}

/** Todo lo que cumple los filtros, para descargarlo. */
export async function readAudit(organizationId: string, filters: AuditSearch, most: number): Promise<AuditEntry[]> {
  const all: AuditEntry[] = [];
  while (all.length < most) {
    const page = await auditPage(organizationId, filters, AUDIT_MAX, all[all.length - 1]?.id ?? '');
    all.push(...page);
    if (page.length < AUDIT_MAX) break;
  }
  return all;
}
