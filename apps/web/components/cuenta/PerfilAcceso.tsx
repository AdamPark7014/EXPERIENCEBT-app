'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { Button, Input } from '@boletera/ui';
import { ApiError, api, errorMessage } from '@/lib/api';
import { authHeaders } from '@/lib/auth';
import styles from './PerfilAcceso.module.scss';

type Yo = { hasPassword?: boolean; role?: string; organizationId?: string | null };

/** Contraseña y baja de la cuenta. Con Google no hay contraseña que cambiar, y la baja no la pide. */
export function PerfilAcceso({ alEliminar, avisar }: { alEliminar: () => void; avisar: (texto: string) => void }) {
  const [yo, setYo] = useState<Yo | null>(null);
  const [abierto, setAbierto] = useState<'clave' | 'baja' | null>(null);
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    api<Yo>('/auth/me', { headers: authHeaders(), cache: 'no-store' })
      .then((r) => vivo && setYo(r))
      .catch(() => {
        // Sin señal no se ofrece nada de esto: todo necesita al servidor.
      });
    return () => {
      vivo = false;
    };
  }, []);

  if (!yo) return null;

  function abrir(cual: 'clave' | 'baja' | null) {
    setAbierto(cual);
    setActual('');
    setNueva('');
    setError('');
  }

  async function enviar(e: FormEvent, tarea: () => Promise<unknown>, listo: () => void, falla: string) {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      await tarea();
      listo();
    } catch (causa) {
      setError(causa instanceof ApiError && causa.status === 401 ? 'La contraseña no es correcta.' : errorMessage(causa, falla));
    } finally {
      setOcupado(false);
    }
  }

  const deCliente = yo.role === 'CUSTOMER' && !yo.organizationId;

  return (
    <div className={styles.acceso}>
      {abierto === null ? (
        <div className={styles.opciones}>
          {yo.hasPassword ? (
            <button type="button" onClick={() => abrir('clave')}>
              Cambiar contraseña
            </button>
          ) : null}
          {deCliente ? (
            <button type="button" onClick={() => abrir('baja')}>
              Eliminar mi cuenta
            </button>
          ) : null}
        </div>
      ) : null}

      {abierto === 'clave' ? (
        <form
          onSubmit={(e) => {
            if (nueva.length < 8) {
              e.preventDefault();
              setError('La contraseña nueva debe tener al menos 8 caracteres.');
              return;
            }
            void enviar(
              e,
              () =>
                api('/auth/change-password', {
                  method: 'POST',
                  headers: authHeaders(),
                  body: JSON.stringify({ current: actual, password: nueva }),
                }),
              () => {
                abrir(null);
                avisar('Contraseña cambiada. Se cerró tu sesión en los demás equipos.');
              },
              'No pudimos cambiar tu contraseña. Inténtalo de nuevo.',
            );
          }}
          noValidate
        >
          <h3>Cambiar contraseña</h3>
          <Input
            label="Contraseña actual"
            type="password"
            autoComplete="current-password"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
            required
          />
          <Input
            label="Contraseña nueva (al menos 8 caracteres)"
            type="password"
            autoComplete="new-password"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            maxLength={128}
            required
          />
          <p role="alert" className={error ? styles.error : styles.vacio}>
            {error}
          </p>
          <div className={styles.botones}>
            <Button type="submit" size="md" disabled={ocupado || !actual || !nueva}>
              {ocupado ? 'Guardando…' : 'Guardar contraseña'}
            </Button>
            <Button type="button" variant="secondary" size="md" onClick={() => abrir(null)} disabled={ocupado}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : null}

      {abierto === 'baja' ? (
        <form
          onSubmit={(e) =>
            void enviar(
              e,
              () =>
                api('/auth/me', {
                  method: 'DELETE',
                  headers: authHeaders(),
                  body: JSON.stringify(yo.hasPassword ? { password: actual } : {}),
                }),
              alEliminar,
              'No pudimos eliminar tu cuenta. Inténtalo de nuevo.',
            )
          }
          noValidate
        >
          <h3>¿Eliminar tu cuenta?</h3>
          <p>
            Se borran tus datos y no se puede deshacer. Los boletos que compraste siguen sirviendo: se abren con el enlace de tu
            correo de compra. Los que te pasó otra persona ya no los podrás abrir.
          </p>
          {yo.hasPassword ? (
            <Input
              label="Tu contraseña"
              type="password"
              autoComplete="current-password"
              value={actual}
              onChange={(e) => setActual(e.target.value)}
              required
            />
          ) : null}
          <p role="alert" className={error ? styles.error : styles.vacio}>
            {error}
          </p>
          <div className={styles.botones}>
            <Button type="submit" size="md" variant="danger" disabled={ocupado || (yo.hasPassword && !actual)}>
              {ocupado ? 'Eliminando…' : 'Eliminar mi cuenta'}
            </Button>
            <Button type="button" variant="secondary" size="md" onClick={() => abrir(null)} disabled={ocupado}>
              Conservarla
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
