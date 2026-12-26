'use client';

import { PageHeader } from '@boletera/ui';
import { GatewayPanel } from '@/components/payments/GatewayPanel';
import { useSession } from '@/lib/use-session';
import styles from '../settings.module.scss';

/** Con qué cuenta se cobra en línea. El detalle técnico de la conexión no es del cliente. */
export default function PaymentsSettingsPage() {
  const { organizationId } = useSession();
  return (
    <div className={styles.page}>
      <PageHeader bordered={false} title="Cobros" description="Un evento puede usar otra cuenta: se elige en su Configuración." />
      <GatewayPanel organizationId={organizationId} />
    </div>
  );
}
