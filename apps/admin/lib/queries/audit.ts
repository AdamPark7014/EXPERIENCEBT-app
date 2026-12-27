'use client';

import { useQuery } from '@tanstack/react-query';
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
