'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, EmptyState, Input, PageHeader, Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { queryKeys } from '@/lib/query-keys';
import { useOrganization } from '@/lib/queries/organization';
import { useSession } from '@/lib/use-session';
import {
  isOrganizationProfile,
  profileFromOrg,
  type OrganizationProfile,
  type ProfileForm,
} from './_lib/types';
import styles from '../settings.module.scss';

/** Los datos de contacto de la empresa. Equipo, marca, cobros y auditoría tienen su propia sección. */
export default function OrganizationPage() {
  const { organizationId } = useSession();
  const toast = useToast();
  const queryClient = useQueryClient();
  const orgQuery = useOrganization(organizationId);
  const org = isOrganizationProfile(orgQuery.data) ? orgQuery.data : null;
  const saved = useMemo(() => (org ? profileFromOrg(org) : null), [org]);
  const [profile, setProfile] = useState<ProfileForm | null>(null);

  useEffect(() => {
    if (saved) setProfile(saved);
  }, [saved]);

  const updateOrg = useMutation({
    mutationFn: (body: Partial<Record<keyof ProfileForm, string | null>>) =>
      http<OrganizationProfile>(`/organization/${organizationId}`, { method: 'PATCH', body }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.organization.detail(organizationId ?? ''), data);
    },
  });

  const changed =
    profile && saved ? (Object.keys(saved) as (keyof ProfileForm)[]).some((key) => profile[key] !== saved[key]) : false;

  function field(key: keyof ProfileForm) {
    return {
      value: profile?.[key] ?? '',
      onChange: (event: { target: { value: string } }) => {
        const value = event.target.value;
        setProfile((prev) => (prev ? { ...prev, [key]: value } : prev));
      },
    };
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    if (!profile || !organizationId) return;
    try {
      await updateOrg.mutateAsync({
        name: profile.name.trim(),
        description: profile.description.trim() || null,
        website: profile.website.trim() || null,
        email: profile.email.trim() || null,
        phone: profile.phone.trim() || null,
      });
      toast.success('Datos guardados');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar');
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader bordered={false} title="Organización" description="Los datos de contacto de tu empresa." />
      {!organizationId ? (
        <EmptyState
          title="Tu cuenta no está ligada a una organización"
          description="Pide a tu administrador que la agregue a su equipo."
          illustration="error"
        />
      ) : orgQuery.error ? (
        <QueryError error={orgQuery.error} onRetry={() => void orgQuery.refetch()} />
      ) : !profile ? (
        <Skeleton height={320} radius={16} />
      ) : (
        <form className={styles.card} onSubmit={(event) => void onSave(event)}>
          <Input autoComplete="off" label="Nombre" requiredMark required minLength={2} {...field('name')} />
          <Input autoComplete="off" label="Descripción" {...field('description')} />
          <div className={styles.pair}>
            <Input autoComplete="off" label="Correo de contacto" type="email" inputMode="email" {...field('email')} />
            <Input autoComplete="off" label="Teléfono" type="tel" inputMode="tel" {...field('phone')} />
          </div>
          <Input autoComplete="off" label="Sitio web" type="url" placeholder="https://" {...field('website')} />
          <div className={styles.actions}>
            <Button type="submit" disabled={!changed} loading={updateOrg.isPending} loadingLabel="Guardando…">
              Guardar
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
