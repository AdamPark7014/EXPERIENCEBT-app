'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { getJson } from '@/lib/api';
import styles from './ConfirmLanding.module.scss';

type ConfirmResponse = {
  ok?: boolean;
  message?: string;
  alreadyConfirmed?: boolean;
  uuid?: string;
  redirect?: string;
  registration?: {
    nombre?: string;
    apellidoPaterno?: string;
    email?: string;
    kind?: string;
  };
  nombre?: string;
};

type ViewState =
  | { status: 'loading' }
  | { status: 'already'; message: string; nombre?: string; boletoPath: string }
  | { status: 'error'; message: string };

type ConfirmLandingProps = {
  token: string;
};

function isAlreadyConfirmed(data: ConfirmResponse): boolean {
  if (data.alreadyConfirmed === true) return true;
  const msg = (data.message ?? '').toLowerCase();
  return msg.includes('ya había sido confirmada') || msg.includes('ya confirmad');
}

function resolveNombre(data: ConfirmResponse): string | undefined {
  if (data.nombre?.trim()) return data.nombre.trim();
  const reg = data.registration;
  if (!reg) return undefined;
  const joined = [reg.nombre, reg.apellidoPaterno].filter(Boolean).join(' ').trim();
  return joined || undefined;
}

function resolveBoletoPath(data: ConfirmResponse): string | undefined {
  if (data.redirect?.startsWith('/')) return data.redirect;
  if (data.uuid) return `/boleto/${data.uuid}`;
  return undefined;
}

export function ConfirmLanding({ token }: ConfirmLandingProps) {
  const router = useRouter();
  const [view, setView] = useState<ViewState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (!token) {
        setView({
          status: 'error',
          message: 'El enlace de confirmación no es válido.',
        });
        return;
      }

      try {
        const data = await getJson<ConfirmResponse>(
          `/registrations/confirm/${encodeURIComponent(token)}`,
        );

        if (cancelled) return;

        const ok = data.ok !== false;

        if (!ok) {
          setView({
            status: 'error',
            message:
              data.message ||
              'No se pudo confirmar el registro. El enlace puede haber expirado.',
          });
          return;
        }

        const boletoPath = resolveBoletoPath(data);
        const nombre = resolveNombre(data);

        if (isAlreadyConfirmed(data)) {
          if (!boletoPath) {
            setView({
              status: 'error',
              message:
                data.message ||
                'Tu registro ya estaba confirmado, pero no se encontró el boleto.',
            });
            return;
          }
          setView({
            status: 'already',
            message:
              data.message ||
              'Tu cuenta ya había sido confirmada previamente.',
            nombre,
            boletoPath,
          });
          return;
        }

        if (boletoPath) {
          router.replace(boletoPath);
          return;
        }

        setView({
          status: 'error',
          message:
            data.message ||
            'Registro confirmado, pero no se pudo abrir el boleto.',
        });
      } catch (err) {
        if (cancelled) return;
        setView({
          status: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo confirmar el registro.',
        });
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <BrandMark size={36} />
        </div>

        {view.status === 'loading' && (
          <p className={styles.loading} aria-live="polite" aria-busy="true">
            Confirmando tu registro…
          </p>
        )}

        {view.status === 'already' && (
          <>
            <div
              className={`${styles.statusIcon} ${styles.statusIconInfo}`}
              aria-hidden
            >
              ✓
            </div>
            <h1 className={styles.title}>Ya confirmado</h1>
            {view.nombre ? (
              <p className={styles.nombre}>{view.nombre}</p>
            ) : null}
            <p className={styles.message}>{view.message}</p>
            <div className={styles.actions}>
              <Link href={view.boletoPath} className="btn btn-primary">
                Ver mi boleto
              </Link>
              <Link href="/" className="btn btn-ghost">
                Volver al inicio
              </Link>
            </div>
          </>
        )}

        {view.status === 'error' && (
          <>
            <div
              className={`${styles.statusIcon} ${styles.statusIconError}`}
              aria-hidden
            >
              !
            </div>
            <h1 className={styles.title}>No se pudo confirmar</h1>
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
