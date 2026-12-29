'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { SugerenciaCorreo } from '@/components/SugerenciaCorreo';
import { SiteHeader } from '@/components/SiteHeader';
import { ApiError, api } from '@/lib/api';
import { getStoredUser } from '@/lib/auth';
import { compradorGuardado } from '@/lib/compra-en-curso';
import styles from '../login/login.module.scss';

type Estado = 'quieto' | 'enviando' | 'enviado';

/**
 * «Recuperar mis boletos»: con el correo de la compra, la API reenvía el enlace «Ver mis boletos» de cada compra
 * (`POST /orders/recover`). Responde igual haya o no compras, para no revelar qué correos compraron.
 */
export function RecoverForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [estado, setEstado] = useState<Estado>('quieto');
  const lock = useRef(false);
  const enviando = estado === 'enviando';

  // Quien compró o entró aquí no vuelve a escribirlo.
  useEffect(() => {
    const suyo = compradorGuardado()?.email || getStoredUser()?.email;
    if (suyo) setEmail((e) => e || suyo);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (lock.current || enviando) return;
    setError('');
    const correo = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      setError('Escribe el correo con el que compraste.');
      return;
    }
    lock.current = true;
    setEstado('enviando');
    try {
      await api<unknown>('/orders/recover', { method: 'POST', body: JSON.stringify({ email: correo }) });
      setEstado('enviado');
    } catch (cause: unknown) {
      setEstado('quieto');
      if (cause instanceof ApiError && cause.status === 429) {
        setError('Ya te enviamos el correo hace poco. Revisa tu bandeja y la carpeta de spam, o inténtalo en unos minutos.');
      } else {
        setError('No pudimos enviar el correo. Revisa tu conexión e inténtalo de nuevo.');
      }
    } finally {
      lock.current = false;
    }
  }

  return (
    <>
      <SiteHeader theme="dark" />
      <main className={styles.page} data-fondo-liso="">
        <div className={styles.right}>
          <div className={styles.card}>
            <header className={styles.cardHead}>
              <h1>Recuperar mis boletos</h1>
              <p>
                Te mandamos de nuevo el enlace «Ver mis boletos» de cada compra hecha con tu correo. No necesitas
                cuenta.
              </p>
            </header>

            {estado === 'enviado' ? (
              <div className={styles.success} role="status" aria-live="polite">
                Si hay compras con {email.trim().toLowerCase()}, el correo llega en unos minutos. Revisa también spam y
                promociones; el remitente es el del evento.
                <button type="button" className={styles.otroCorreo} onClick={() => setEstado('quieto')}>
                  Escribir otro correo
                </button>
              </div>
            ) : (
              <form className={styles.form} onSubmit={onSubmit} noValidate aria-busy={enviando}>
                <div className={styles.field}>
                  <label htmlFor="recover-email">Correo de la compra</label>
                  <div className={styles.inputWrap}>
                    <input
                      id="recover-email"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      maxLength={255}
                      disabled={enviando}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? 'recover-error' : undefined}
                      required
                    />
                  </div>
                  <SugerenciaCorreo correo={email} onCorregir={setEmail} />
                </div>

                <div
                  id="recover-error"
                  className={error ? styles.error : styles.srOnly}
                  role="alert"
                  aria-live="assertive"
                >
                  {error}
                </div>

                <button type="submit" className={styles.submit} disabled={enviando}>
                  {enviando ? (
                    <>
                      <span className={styles.spinner} aria-hidden="true" />
                      Enviando…
                    </>
                  ) : (
                    'Reenviarme mis boletos'
                  )}
                </button>
              </form>
            )}

            <Link className={styles.backLink} href="/ayuda">
              ¿Otra duda? Ver ayuda
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
