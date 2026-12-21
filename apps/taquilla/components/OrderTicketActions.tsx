'use client';

import { useState } from 'react';
import { getTaquillaUser } from '@/lib/auth';
import {
  fetchReceipt,
  getTerminalId,
  printReceipt,
  resendOrderEmail,
  updateBuyerEmail,
} from '@/lib/pos';
import styles from './OrderTicketActions.module.scss';
import { apiErrorMessage } from '@/lib/api-error';

const EDIT_EMAIL_ROLES = new Set([
  'TAQUILLA',
  'VENUE_MANAGER',
  'PROMOTER',
  'ADMIN',
  'SUPER_ADMIN',
]);

function canEditBuyerEmail(): boolean {
  const role = getTaquillaUser()?.role;
  return Boolean(role && EDIT_EMAIL_ROLES.has(role));
}

function parseApiError(err: unknown): string {
  return apiErrorMessage(err, 'No se pudo completar. Intenta de nuevo.');
}

export function OrderTicketActions({
  orderId,
  buyerEmail,
  onEmailChange,
  onToast,
  layout = 'stack',
}: {
  orderId: string;
  buyerEmail?: string | null;
  onEmailChange?: (email: string) => void;
  onToast: (msg: string) => void;
  layout?: 'stack' | 'row';
}) {
  const [busy, setBusy] = useState<'print' | 'mail' | 'email' | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(buyerEmail ?? '');
  const allowEdit = canEditBuyerEmail();

  async function reprint() {
    setBusy('print');
    try {
      const rec = await fetchReceipt(orderId, getTerminalId() || 'terminal');
      const print = await printReceipt(rec, { reprint: true });
      onToast(print.ok ? 'Reimprimiendo…' : print.error ?? 'No se pudo reimprimir');
    } catch (err) {
      onToast(parseApiError(err) || 'No se pudo reimprimir');
    } finally {
      setBusy(null);
    }
  }

  async function resend() {
    setBusy('mail');
    try {
      const result = await resendOrderEmail(orderId);
      onToast(`Correo en cola → ${result.email}`);
    } catch (err) {
      onToast(parseApiError(err));
    } finally {
      setBusy(null);
    }
  }

  async function saveEmail() {
    const next = draft.trim();
    if (!next) {
      onToast('Escribe un correo');
      return;
    }
    setBusy('email');
    try {
      let result;
      try {
        result = await updateBuyerEmail(orderId, next);
      } catch (err) {
        // Compras en línea: el cambio de correo lo autoriza el gerente con su PIN.
        if (!/PIN de gerente requerido/i.test(String(err))) throw err;
        const pin = window.prompt('Esta compra se hizo en línea. PIN de gerente para cambiar el correo:');
        if (!pin) return;
        result = await updateBuyerEmail(orderId, next, pin.trim());
      }
      onEmailChange?.(result.email);
      setDraft(result.email);
      setEditing(false);
      onToast(
        result.unchanged
          ? 'Correo sin cambios'
          : `Correo actualizado → ${result.email}`,
      );
    } catch (err) {
      onToast(parseApiError(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={layout === 'row' ? styles.row : styles.wrap}>
        <button
          type="button"
          className={styles.btn}
          disabled={busy !== null}
          onClick={() => void reprint()}
        >
          {busy === 'print' ? 'Imprimiendo…' : 'Reimprimir'}
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={busy !== null || !buyerEmail}
          title={buyerEmail ? undefined : 'Agrega un correo para enviarlo'}
          onClick={() => void resend()}
        >
          {busy === 'mail' ? 'Enviando…' : 'Reenviar por correo'}
        </button>
        {allowEdit && !editing && (
          <button
            type="button"
            className={styles.ghost}
            disabled={busy !== null}
            onClick={() => {
              setDraft(buyerEmail ?? '');
              setEditing(true);
            }}
          >
            {buyerEmail ? 'Editar correo' : 'Agregar correo'}
          </button>
        )}
      </div>


      <div className={styles.emailBox}>
        <span className={styles.emailLabel}>Correo del comprador</span>
        {editing ? (
          <div className={styles.emailRow}>
            <input
              className={styles.emailInput}
              type="email"
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="cliente@correo.com"
              disabled={busy === 'email'}
            />
            <button
              type="button"
              className={styles.primary}
              disabled={busy !== null}
              onClick={() => void saveEmail()}
            >
              {busy === 'email' ? '…' : 'Guardar'}
            </button>
            <button
              type="button"
              className={styles.btn}
              disabled={busy !== null}
              onClick={() => {
                setEditing(false);
                setDraft(buyerEmail ?? '');
              }}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <p className={styles.emailMeta}>{buyerEmail || 'Sin correo'}</p>
        )}
      </div>
    </div>
  );
}
