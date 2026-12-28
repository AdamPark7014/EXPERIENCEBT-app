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
  canPrint = true,
}: {
  orderId: string;
  buyerEmail?: string | null;
  onEmailChange?: (email: string) => void;
  onToast: (msg: string) => void;
  layout?: 'stack' | 'row';
  /** Una compra en línea sin entregar no se imprime: la puerta rechaza ese papel hasta que se registra la entrega. */
  canPrint?: boolean;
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

  const [needsPin, setNeedsPin] = useState(false);
  const [pin, setPin] = useState('');

  async function resend() {
    setBusy('mail');
    try {
      const result = await resendOrderEmail(orderId);
      onToast(`Boletos enviados a ${result.email}`);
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
        result = await updateBuyerEmail(orderId, next, pin.trim() || undefined);
      } catch (err) {
        // Compras en línea: el cambio de correo lo autoriza el gerente con su PIN.
        if (pin.trim() || !/PIN de gerente requerido/i.test(String(err))) throw err;
        setNeedsPin(true);
        return;
      }
      onEmailChange?.(result.email);
      setDraft(result.email);
      setEditing(false);
      setNeedsPin(false);
      setPin('');
      onToast(
        result.unchanged
          ? 'Ya era ese correo'
          : `Correo guardado: ${result.email}`,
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
        {canPrint && (
          <button
            type="button"
            className={styles.btn}
            disabled={busy !== null}
            onClick={() => void reprint()}
          >
            {busy === 'print' ? 'Imprimiendo…' : 'Reimprimir'}
          </button>
        )}
        {buyerEmail && (
          <button
            type="button"
            className={styles.btn}
            disabled={busy !== null}
            onClick={() => void resend()}
          >
            {busy === 'mail' ? 'Enviando…' : 'Enviar por correo'}
          </button>
        )}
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
            {buyerEmail ? 'Cambiar correo' : 'Agregar correo'}
          </button>
        )}
      </div>

      {(editing || buyerEmail) && (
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
                setNeedsPin(false);
                setPin('');
                setDraft(buyerEmail ?? '');
              }}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <p className={styles.emailMeta}>{buyerEmail}</p>
        )}
        {editing && needsPin && (
          <label className={styles.pinField}>
            <span>Esta compra se hizo en línea: pide el PIN de gerente y vuelve a guardar.</span>
            <input
              className={styles.emailInput}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              aria-label="PIN de gerente"
            />
          </label>
        )}
      </div>
      )}
    </div>
  );
}
