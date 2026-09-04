'use client';

import { useEffect, useId, useState } from 'react';
import { Button, Modal } from '@boletera/ui';
import styles from '../orders.module.scss';

type EditBuyerEmailModalProps = {
  open: boolean;
  currentEmail: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (payload: { email: string; resend: boolean }) => void;
};

export function EditBuyerEmailModal({
  open,
  currentEmail,
  busy = false,
  onClose,
  onConfirm,
}: EditBuyerEmailModalProps) {
  const formId = useId();
  const [email, setEmail] = useState(currentEmail);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [resend, setResend] = useState(true);

  useEffect(() => {
    if (!open) return;
    setEmail(currentEmail);
    setConfirmEmail('');
    setResend(true);
  }, [open, currentEmail]);

  const normalized = email.trim().toLowerCase();
  const confirmNormalized = confirmEmail.trim().toLowerCase();
  const mismatch = confirmNormalized.length > 0 && normalized !== confirmNormalized;
  const unchanged = normalized === currentEmail.trim().toLowerCase();
  const canSubmit =
    normalized.includes('@') &&
    normalized.length >= 5 &&
    !mismatch &&
    !unchanged &&
    normalized === confirmNormalized;

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title="Editar correo del comprador"
      description={`Actual: ${currentEmail}. El cambio queda auditado.`}
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            form={formId}
            type="submit"
            disabled={!canSubmit}
          >
            Guardar correo
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className={styles.editEmailForm}
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit || busy) return;
          onConfirm({ email: normalized, resend });
        }}
      >
        <label className={styles.field}>
          <span>Nuevo correo</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={busy}
          />
        </label>
        <label className={styles.field}>
          <span>Confirmar correo</span>
          <input
            type="email"
            autoComplete="off"
            value={confirmEmail}
            onChange={(e) => setConfirmEmail(e.target.value)}
            required
            disabled={busy}
          />
        </label>
        {mismatch && (
          <p className={styles.fieldHintDanger} role="alert">
            Los correos no coinciden.
          </p>
        )}
        <label className={styles.checkField}>
          <input
            type="checkbox"
            checked={resend}
            onChange={(e) => setResend(e.target.checked)}
            disabled={busy}
          />
          <span>Reenviar boletos al nuevo correo (si mail está configurado)</span>
        </label>
      </form>
    </Modal>
  );
}
