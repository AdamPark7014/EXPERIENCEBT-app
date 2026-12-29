'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { accountRoleLabel, isWorkRole } from '@boletera/shared';
import { apiFetch, clearTaquillaSession, saveTaquillaSession, type TaquillaUser } from '@/lib/auth';
import { openShift } from '@/lib/pos';
import { LogoMark, LogoWordmark } from '@/components/brand/EbtLogo';
import styles from './login.module.scss';
import { apiErrorMessage } from '@/lib/api-error';

/** Qué decirle a una cuenta que entró bien, pero cuyo puesto no vende en taquilla. */
function sinPermisoParaVender(role: string): string {
  if (!isWorkRole(role)) return 'Esta cuenta es para comprar boletos. Para vender, pide a tu encargado una cuenta de Taquilla.';
  if (role === 'SUPER_ADMIN') return 'La cuenta de ExperienceBT no abre turnos: entra con una cuenta de Taquilla del cliente.';
  return `Tu cuenta es de ${accountRoleLabel(role)} y no puede vender. Entra con una cuenta de Taquilla o pide el permiso a quien administra tu equipo.`;
}

export default function TaquillaLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [terminalId, setTerminalId] = useState('TAQ-01');
  const [openingCash, setOpeningCash] = useState('500');
  const [error, setError] = useState('');
  /** La contraseña ya pasó: falta el código de la verificación en dos pasos. */
  const [askCode, setAskCode] = useState(false);
  const [code, setCode] = useState('');
  const [relevo, setRelevo] = useState('');
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    // Viene del aviso de sesión vencida: se explica arriba del formulario.
    const q = new URLSearchParams(window.location.search);
    if (q.get('vencida') === '1') {
      setError('Tu sesión venció por seguridad. Vuelve a entrar con tu correo y contraseña.');
    }
    // Viene de «Entregar el turno»: el turno ya está abierto a su nombre, solo falta que entre.
    const correo = q.get('correo');
    if (correo) {
      setEmail(correo);
      setRelevo(q.get('relevo') || correo);
      if (q.get('terminal')) setTerminalId(q.get('terminal') as string);
    }
  }, []);

  useEffect(() => {
    setOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, ...(askCode ? { code: code.trim() } : {}) }),
      });
      const data = await res.json();
      if (data.code === 'TWO_FACTOR_REQUIRED') {
        setAskCode(true);
        return;
      }
      if (data.code === 'TWO_FACTOR_INVALID') setCode('');
      if (!res.ok) throw new Error(data.message ?? 'Credenciales inválidas');

      const user = data.user as TaquillaUser;
      if (!user?.organizationId || !isWorkRole(user.role)) {
        throw new Error(sinPermisoParaVender(user?.role ?? ''));
      }

      saveTaquillaSession(data.accessToken, {
        terminalLabel: terminalId,
        user,
        cashierId: user.id,
      });

      const float = Number(openingCash);
      try {
        await openShift({
          organizationId: user.organizationId,
          cashierId: user.id,
          openingCash: Number.isFinite(float) && float >= 0 ? float : 0,
          forceNew: false,
        });
      } catch (err) {
        if (!(err instanceof Error) || err.message !== 'Forbidden') throw err;
        // La sesión se quita: si se quedara guardada, la cuenta entraría a una caja que no puede usar.
        clearTaquillaSession();
        throw new Error(sinPermisoParaVender(user.role));
      }

      router.replace('/');
    } catch (err) {
      setError(apiErrorMessage(err, 'Error de conexión'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.page} data-brand="experiencebt">
      <aside className={styles.art}>
        <div className={styles.artTop}>
          <span className={styles.lockup}>
            <LogoMark gid="ebt-taq-login-mark" className={styles.lockupMark} />
            <span className={styles.lockupText}>
              <LogoWordmark className={styles.lockupWord} btClassName={styles.lockupBt} />
              <span className={styles.lockupSub}>Taquilla</span>
            </span>
          </span>
          <span className={online ? styles.status : `${styles.status} ${styles.statusOff}`} role="status">
            <span className={styles.dot} aria-hidden="true" />
            {online ? 'En línea' : 'Sin conexión'}
          </span>
        </div>
        <div className={styles.artBottom}>
          <p className={styles.artLine}>Vende en mostrador, para cualquier evento.</p>
        </div>
      </aside>

      <section className={styles.panel}>
        <div className={styles.card}>
          <header className={styles.cardHeader}>
            <h1>{relevo ? 'Recibir turno' : 'Abrir turno'}</h1>
            <p>
              {relevo
                ? `El turno ya está a nombre de ${relevo}. Escribe tu contraseña para empezar a vender.`
                : 'Entra con tu cuenta de cajero.'}
            </p>
          </header>

          <form onSubmit={submit} className={styles.form}>
            <div className={styles.field}>
              <label htmlFor="cajero-email">Correo</label>
              <div className={styles.inputWrap}>
                <input
                  id="cajero-email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setAskCode(false);
                  }}
                  placeholder="tu@correo.com"
                  required
                />
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="cajero-password">Contraseña</label>
              <div className={styles.inputWrap}>
                <input
                  id="cajero-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            {askCode ? (
              <div className={styles.field}>
                <label htmlFor="cajero-codigo">Código de tu app de autenticación</label>
                <div className={styles.inputWrap}>
                  <input
                    id="cajero-codigo"
                    type="text"
                    autoComplete="one-time-code"
                    autoCapitalize="characters"
                    spellCheck={false}
                    autoFocus
                    minLength={6}
                    maxLength={20}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="6 números o código de respaldo"
                    required
                  />
                </div>
              </div>
            ) : null}

            <div className={styles.row}>
              <div className={styles.field}>
                <label htmlFor="terminal">Terminal</label>
                <div className={`${styles.inputWrap} ${styles.mono}`}>
                  <input
                    id="terminal"
                    value={terminalId}
                    onChange={(e) => setTerminalId(e.target.value.toUpperCase())}
                    placeholder="TAQ-01"
                    autoCapitalize="characters"
                    required
                  />
                </div>
              </div>

              {/* Al recibir turno el fondo es lo que se contó al entregar. */}
              {relevo ? null : (
                <div className={styles.field}>
                  <label htmlFor="opening-cash">Fondo de caja</label>
                  <div className={`${styles.inputWrap} ${styles.withPrefix}`}>
                    <span className={styles.prefix} aria-hidden="true">$</span>
                    <input
                      id="opening-cash"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      value={openingCash}
                      onChange={(e) => setOpeningCash(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className={styles.error} role="alert">
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className={styles.submit} disabled={loading}>
              {loading ? 'Entrando…' : relevo ? 'Recibir turno' : 'Abrir turno'}
            </button>
          </form>
        </div>
        <footer className={styles.panelFoot}>
          <span>© {new Date().getFullYear()} ExperienceBT</span>
        </footer>
      </section>
    </main>
  );
}
