'use client';

import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Button, Input, Modal } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import styles from '@/components/platform/platform.module.scss';

/** Cambiar la propia contraseña sin salir del panel ni depender del correo. */
export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) return setError('La contraseña nueva debe tener al menos 8 caracteres.');
    if (password !== again) return setError('Las dos contraseñas nuevas no son iguales.');
    setError(null);
    setBusy(true);
    try {
      await http('/auth/change-password', { method: 'POST', body: { current, password } });
      toast.success('Contraseña cambiada. Cerramos tus otras sesiones.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  }

  // Se abre desde la barra lateral, que tiene su propia capa: va directo al cuerpo de la página.
  return createPortal(
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title="Cambiar contraseña"
      description="Aquí sigues con tu sesión; en los demás equipos se cierra."
      size="sm"
      dismissible={!busy}
      footer={
        <div className={styles.actions}>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="change-password" variant="primary" loading={busy} loadingLabel="Guardando…">
            Cambiar contraseña
          </Button>
        </div>
      }
    >
      <form id="change-password" className={styles.stack} onSubmit={(e) => void submit(e)}>
        <Input label="Contraseña actual" type="password" autoComplete="current-password" value={current} required autoFocus onChange={(e) => setCurrent(e.target.value)} />
        <Input label="Contraseña nueva" type="password" autoComplete="new-password" hint="Al menos 8 caracteres." value={password} required onChange={(e) => setPassword(e.target.value)} />
        <Input label="Repite la nueva" type="password" autoComplete="new-password" value={again} required onChange={(e) => setAgain(e.target.value)} />
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>,
    document.body,
  );
}
