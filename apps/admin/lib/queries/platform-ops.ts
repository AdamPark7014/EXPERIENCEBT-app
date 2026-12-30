'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';

/** Modalidad de servicio del cliente (ver `apps/api/src/modules/platform/service-plan.ts`). */
export type ServiceMode = 'per_event' | 'permanent';
export type ServicePlanStatus = 'active' | 'paused' | 'ended';

export type ServicePlan = {
  mode: ServiceMode;
  status: ServicePlanStatus;
  commissionRate: number;
  perTicketFee: number;
  monthlyFee: number;
  setupFee: number;
  graceDays: number;
  startsAt: string | null;
  endsAt: string | null;
  notes: string | null;
  updatedAt: string | null;
};

export type ServicePlanView = {
  plan: ServicePlan;
  summary: string;
  domain: { managed: boolean; mode: string | null; expected: string; inSync: boolean };
};

export type ServicePlanRow = {
  organizationId: string;
  mode: ServiceMode;
  status: ServicePlanStatus;
  summary: string;
};

export type PlatformAccount = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  active: boolean;
  lastLogin: string | null;
  createdAt: string;
  /** Falta en la API anterior a los dos pasos. */
  twoFactorEnabled?: boolean;
};

export type NewAccountInput = { email: string; firstName: string; lastName: string; role?: string };

export type NewAccountResult = {
  account: PlatformAccount;
  tempPassword: string;
  resetPath: string;
  expiresAt: string;
};

const keys = {
  plans: ['platform', 'service-plans'] as const,
  plan: (orgId: string) => ['platform', 'service-plan', orgId] as const,
  accounts: (orgId: string | null) => ['platform', 'accounts', orgId ?? 'team'] as const,
};

/** Rutas de cuentas: con cliente, sus cuentas; sin cliente, el equipo de ExperienceBT. */
function accountsPath(orgId: string | null): string {
  return orgId ? `/admin/platform/clients/${orgId}/accounts` : '/admin/platform/team';
}

export function useServicePlans(enabled = true) {
  return useQuery({
    queryKey: keys.plans,
    queryFn: ({ signal }) => http<ServicePlanRow[]>('/admin/platform/service-plans', { signal }),
    enabled,
  });
}

export function useServicePlan(orgId: string) {
  return useQuery({
    queryKey: keys.plan(orgId),
    queryFn: ({ signal }) => http<ServicePlanView>(`/admin/platform/clients/${orgId}/plan`, { signal }),
    enabled: Boolean(orgId),
  });
}

export function useUpdateServicePlan(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<ServicePlan>) =>
      http<ServicePlanView>(`/admin/platform/clients/${orgId}/plan`, { method: 'PUT', body }),
    onSuccess: (view) => {
      client.setQueryData(keys.plan(orgId), view);
      void client.invalidateQueries({ queryKey: keys.plans });
    },
  });
}

export function usePlatformAccounts(orgId: string | null, enabled = true) {
  return useQuery({
    queryKey: keys.accounts(orgId),
    queryFn: ({ signal }) => http<PlatformAccount[]>(accountsPath(orgId), { signal }),
    enabled,
  });
}

export function useCreatePlatformAccount(orgId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewAccountInput) =>
      http<NewAccountResult>(accountsPath(orgId), { method: 'POST', body }),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.accounts(orgId) }),
  });
}

export function useSetPlatformAccountActive(orgId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      http<PlatformAccount>(`${accountsPath(orgId)}/${userId}`, { method: 'PATCH', body: { active } }),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.accounts(orgId) }),
  });
}

export function useResetPlatformPassword(orgId: string | null) {
  return useMutation({
    mutationFn: (userId: string) => http<NewAccountResult>(`${accountsPath(orgId)}/${userId}/password`, { method: 'POST' }),
  });
}
