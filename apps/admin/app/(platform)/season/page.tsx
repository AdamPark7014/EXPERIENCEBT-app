'use client';

import Link from 'next/link';
import { EmptyState, PageHeader } from '@boletera/ui';
import { isPlatformRole } from '@boletera/shared';
import { SeasonManager } from '@/components/sales/SeasonManager';
import { useSession } from '@/lib/use-session';
import page from '@/components/gallery/page.module.scss';

export default function SeasonPage() {
  const { organizationId, role, status } = useSession();
  return (
    <div className={page.page}>
      <PageHeader
        bordered={false}
        title="Abonos"
        description="Varias fechas en una sola compra. Quien compra recibe un boleto para cada una."
      />
      {status !== 'authenticated' ? null : organizationId && !isPlatformRole(role) ? (
        <SeasonManager organizationId={organizationId} />
      ) : (
        <EmptyState
          title="Los abonos son de cada cliente"
          description="Entra a su ficha y abre «Abonos y reportes»."
          illustration="inbox"
          action={
            <Link href="/clients" className={page.ghostButton}>
              Ver clientes
            </Link>
          }
        />
      )}
    </div>
  );
}
