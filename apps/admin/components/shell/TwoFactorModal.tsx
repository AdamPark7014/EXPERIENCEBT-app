'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Button, Input, Modal } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import page from '@/components/gallery/page.module.scss';
import form from '@/components/platform/platform.module.scss';
import styles from './TwoFactorModal.module.scss';

type Status = { available: boolean; enabled: boolean; backupLeft: number };
type Step = 'loading' | 'unavailable' | 'password' | 'scan' | 'codes' | 'off';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'No se pudo completar. Intenta de nuevo.');

/** Un segundo paso al entrar: aunque alguien sepa la contraseña, no entra sin el teléfono. Cada quien lo activa para sí. */
export function TwoFactorModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [step, setStep] = useState<Step>('loading');
  const [status, setStatus] = useState<Status | null>(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [key, setKey] = useState<{ secret: string; url: string; qr: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    http<Status>('/auth/two-factor')
      .then((s) => {
        if (!alive) return;
        setStatus(s);
        setStep(s.enabled ? 'off' : s.available ? 'password' : 'unavailable');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(messageOf(e));
        setStep('unavailable');
      });
    return () => {
      alive = false;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (step === 'password') {
        const next = await http<{ secret: string; url: string }>('/auth/two-factor/begin', { method: 'POST', body: { password } });
        setKey({ ...next, qr: await QRCode.toDataURL(next.url, { width: 480, margin: 2 }) });
        setPassword('');
        setStep('scan');
      } else if (step === 'scan') {
        const result = await http<{ backupCodes: string[] }>('/auth/two-factor/enable', { method: 'POST', body: { code: code.trim() } });
        setCodes(result.backupCodes);
        setKey(null);
        setStep('codes');
      } else if (step === 'off') {
        await http('/auth/two-factor/disable', { method: 'POST', body: { password, code: code.trim() } });
        toast.success('Verificación en dos pasos apagada.');
        onClose();
      }
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const list = codes.join('\n');

  async function copy() {
    try {
      await navigator.clipboard.writeText(list);
      setSaved(true);
      toast.success('Códigos copiados. Guárdalos fuera de este equipo.');
    } catch {
      toast.error('No se pudo copiar. Descárgalos o anótalos.');
    }
  }

  // Con los códigos a la vista, un clic afuera los perdería para siempre.
  const locked = busy || step === 'codes';
  const submitLabel = step === 'password' ? 'Continuar' : step === 'scan' ? 'Activar' : 'Apagar';
  const hasForm = step === 'password' || step === 'scan' || step === 'off';

  return createPortal(
    <Modal
      open
      onClose={locked ? () => undefined : onClose}
      dismissible={!locked}
      size="sm"
      title={step === 'codes' ? 'Guarda tus códigos de respaldo' : 'Verificación en dos pasos'}
      description={
        step === 'codes'
          ? 'Ya quedó activa. Si pierdes tu teléfono, cada código te deja entrar una vez. No los volveremos a mostrar.'
          : step === 'off'
            ? 'Está activa: al entrar pedimos un código de tu teléfono.'
            : 'Al entrar pediremos, además de tu contraseña, un código de tu teléfono. Si usas la app del equipo, actualízala antes a la versión 1.8.6: las anteriores no te dejarán entrar.'
      }
      footer={
        <div className={form.actions}>
          {step === 'codes' ? (
            <>
              <Button type="button" variant="secondary" onClick={() => void copy()}>
                Copiar
              </Button>
              <a
                className={page.ghostButton}
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(`Códigos de respaldo de ExperienceBT\n\n${list}\n`)}`}
                download="codigos-de-respaldo-experiencebt.txt"
                onClick={() => setSaved(true)}
              >
                Descargar
              </a>
              <Button type="button" variant="primary" disabled={!saved} onClick={onClose}>
                Listo
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
                {hasForm ? 'Cancelar' : 'Cerrar'}
              </Button>
              {hasForm ? (
                <Button
                  type="submit"
                  form="two-factor"
                  variant={step === 'off' ? 'danger' : 'primary'}
                  loading={busy}
                  loadingLabel="Un momento…"
                >
                  {submitLabel}
                </Button>
              ) : null}
            </>
          )}
        </div>
      }
    >
      {step === 'codes' ? (
        <ul className={styles.codes}>
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      ) : hasForm ? (
        <form id="two-factor" className={form.stack} onSubmit={(e) => void submit(e)}>
          {step === 'scan' && key ? (
            <div className={styles.qr}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={key.qr} alt="Código QR para tu app de autenticación" width={148} height={148} />
              <div>
                <p>Léelo con Google Authenticator, Microsoft Authenticator o la app Contraseñas del iPhone.</p>
                <p>
                  <a href={key.url}>Abrir en este teléfono</a> o escribe la clave:
                </p>
                <code>{key.secret.match(/.{1,4}/g)?.join(' ')}</code>
              </div>
            </div>
          ) : null}
          {step === 'password' || step === 'off' ? (
            <Input
              label="Tu contraseña"
              type="password"
              autoComplete="current-password"
              value={password}
              required
              autoFocus
              onChange={(e) => setPassword(e.target.value)}
            />
          ) : null}
          {step === 'scan' || step === 'off' ? (
            <Input
              label="Código de tu app"
              hint={
                step === 'off' && status
                  ? `También sirve un código de respaldo. ${status.backupLeft === 1 ? 'Te queda 1.' : `Te quedan ${status.backupLeft}.`}`
                  : 'Los 6 números que cambian cada 30 segundos.'
              }
              inputMode={step === 'scan' ? 'numeric' : undefined}
              autoComplete="one-time-code"
              minLength={6}
              maxLength={20}
              value={code}
              required
              onChange={(e) => setCode(e.target.value)}
            />
          ) : null}
          {error ? (
            <p className={form.error} role="alert">
              {error}
            </p>
          ) : null}
        </form>
      ) : (
        <p className={styles.text} role="status">
          {step === 'loading' ? 'Revisando tu cuenta…' : (error ?? 'No está disponible para tu cuenta por ahora.')}
        </p>
      )}
    </Modal>,
    document.body,
  );
}
