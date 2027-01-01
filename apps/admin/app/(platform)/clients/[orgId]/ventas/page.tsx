'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PageHeader } from '@boletera/ui';
import { EmailReports } from '@/components/sales/EmailReports';
import { SeasonManager } from '@/components/sales/SeasonManager';
import { usePlatformClient } from '@/lib/queries/platform-clients';
import { useSeasonDates, useSeasonPasses } from '@/lib/queries/season';
import page from '@/components/gallery/page.module.scss';

/** Abonos y reportes por correo de un cliente, desde la consola de ExperienceBT. */
export default function ClientSalesPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const client = usePlatformClient(orgId);
  // Los reportes van debajo: esperan a que los abonos midan lo suyo para no brincar.
  const loading = [useSeasonPasses(orgId).isPending, useSeasonDates(orgId, true).isPending].some(Boolean);
  const name = client.data?.organization.name;
  return (
    <div className={page.page}>
      <PageHeader
        bordered={false}
        title="Abonos y reportes"
        description={name ? `De ${name}.` : 'Cargando cliente…'}
        actions={
          <Link href={`/clients/${orgId}`} className={page.ghostButton}>
            Ver ficha
          </Link>
        }
      />
      <SeasonManager organizationId={orgId} />
      {loading ? null : <EmailReports organizationId={orgId} />}
    </div>
  );
}
