'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BadgePreview, type BadgeKind } from '@/components/BadgePreview';
import { BrandMark } from '@/components/BrandMark';
import { getJson } from '@/lib/api';
import { CANJE_LEYENDA_BOCETO } from '@/lib/canje';
import styles from './boleto.module.scss';

type RegistrationPayload = {
  uuid: string;
  kind: string;
  nombre: string;
  apellidoPaterno?: string | null;
  empresa?: string | null;
  cargo?: string | null;
  email?: string;
  confirmado: boolean;
};

type BadgePayload = {
  kind: string;
  nombre: string;
  empresa?: string;
  cargo?: string;
  qrDataUrl: string;
};

type ViewState =
  | { status: 'loading' }
  | { status: 'pending'; email?: string }
  | {
      status: 'ready';
      badge: BadgePayload;
      badgeKind: BadgeKind;
    }
  | { status: 'error'; message: string };

function toBadgeKind(kind: string): BadgeKind {
  return kind === 'estudiante' ? 'estudiante' : 'empresa';
}

export default function BoletoPage() {
  const params = useParams();
  const uuid = typeof params?.uuid === 'string' ? params.uuid : '';
  const [view, setView] = useState<ViewState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (!uuid) {
        setView({
          status: 'error',
          message: 'No se encontró el boleto solicitado.',
        });
        return;
      }

      try {
        const registration = await getJson<RegistrationPayload>(
          `/registrations/${encodeURIComponent(uuid)}`,
        );

        if (cancelled) return;

        if (!registration.confirmado) {
          setView({
            status: 'pending',
            email: registration.email,
          });
          return;
        }

        const badge = await getJson<BadgePayload>(
          `/registrations/${encodeURIComponent(uuid)}/badge`,
        );

        if (cancelled) return;

        setView({
          status: 'ready',
          badge,
          badgeKind: toBadgeKind(badge.kind || registration.kind),
        });
      } catch (err) {
        if (cancelled) return;
        setView({
          status: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el boleto.',
        });
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [uuid]);

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <BrandMark size={36} />
        </div>

        {view.status === 'loading' && (
          <p className={styles.loading}>Cargando tu boleto…</p>
        )}

        {view.status === 'pending' && (
          <>
            <h1 className={styles.title}>Confirma tu correo</h1>
            <p className={styles.message}>
              Tu registro aún no está confirmado. Revisa tu correo
              {view.email ? (
                <>
                  {' '}
                  (<strong>{view.email}</strong>)
                </>
              ) : null}{' '}
              y abre el enlace de confirmación para ver tu boleto digital.
            </p>
            <div className={styles.actions}>
              <Link href="/" className="btn btn-ghost">
                Volver al inicio
              </Link>
            </div>
          </>
        )}

        {view.status === 'ready' && (
          <>
            <h1 className={styles.title}>Tu boleto digital</h1>
            <div className={styles.badge}>
              <BadgePreview
                kind={view.badgeKind}
                nombre={view.badge.nombre}
                empresa={view.badge.empresa}
                cargo={view.badge.cargo}
                qrDataUrl={view.badge.qrDataUrl}
              />
            </div>
            <aside className={styles.canje}>
              <strong>Canje en taquilla</strong>
              {CANJE_LEYENDA_BOCETO}
            </aside>
            <div className={styles.actions}>
              <Link href="/" className="btn btn-primary">
                Ir al inicio
              </Link>
            </div>
          </>
        )}

        {view.status === 'error' && (
          <>
            <h1 className={styles.title}>Boleto no disponible</h1>
            <p className={styles.message}>{view.message}</p>
            <div className={styles.actions}>
              <Link href="/" className="btn btn-ghost">
                Volver al inicio
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
