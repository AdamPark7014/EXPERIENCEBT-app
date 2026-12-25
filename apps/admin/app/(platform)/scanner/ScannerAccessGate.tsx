'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Button, Card, CardHeader } from '@boletera/ui';
import { useSession } from '@/lib/use-session';
import { canOperateScanner } from './can-operate-scanner';
import styles from './scanner.module.scss';

type Props = {
  children: ReactNode;
};

/** Blocks PROMOTER (and other non-ops) from the gate UI. */
export function ScannerAccessGate({ children }: Props) {
  const { status, role, can } = useSession();

  if (status === 'loading') {
    return (
      <p className={styles.gateMessage} role="status">
        Comprobando acceso…
      </p>
    );
  }

  if (!canOperateScanner(role, can)) {
    return (
      <Card className={styles.gateCard} padding="lg">
        <CardHeader as="h2"
          title="Escáner solo para operación interna"
          description="Tu rol (promotor / organizador) puede ver reportes, no admitir ni denegar en puerta."
        />
        <p className={styles.gateMessage}>
          Pedí a un operador con rol Escáner, Taquilla o Admin que use esta estación.
        </p>
        <div className={styles.gateActions}>
          <Link href="/reports" className={styles.gateLink}>
            <Button type="button" variant="secondary" size="lg" fullWidth>
              Ir a reportes
            </Button>
          </Link>
          <Link href="/dashboard" className={styles.gateLink}>
            <Button type="button" variant="outline" size="lg" fullWidth>
              Volver al inicio
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  return children;
}
