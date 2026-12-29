'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { decodeSessionToken } from '@/lib/session';
import { http, HttpError } from '@/lib/http';
import { useSession } from '@/lib/use-session';
import { AuthShell, StatusBanner } from './_components/AuthShell';
import { authErrorMessage, isValidEmail } from './_lib/errors';
import { IconEye } from './_lib/icons';
import { useAdminSurface } from '@/lib/use-admin-surface';
import { resolveLoginLanding } from './_lib/post-login';
import styles from './login.module.scss';

type LoginResponse = {
  accessToken?: string;
};

/** Safe same-origin relative path for post-login redirect (embed hub, etc.). */
function safeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  if (raw.startsWith('/login')) return null;
  return raw;
}

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { homeHref, hostSurface } = useAdminSurface();
  const { status, refresh, setToken, role } = useSession();
  const errorId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const nextPath = safeNextPath(searchParams.get('next'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  /** La contraseña ya pasó: falta el código de la verificación en dos pasos. */
  const [askCode, setAskCode] = useState(false);
  const [code, setCode] = useState('');

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (nextPath) {
      router.replace(nextPath);
      return;
    }
    let cancelled = false;
    void resolveLoginLanding({ role, hostSurface, hostHomeHref: homeHref }).then(
      (href) => {
        if (!cancelled) router.replace(href);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [homeHref, hostSurface, nextPath, router, status, role]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  function validate(): boolean {
    let ok = true;
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError('Ingresa tu email corporativo.');
      ok = false;
    } else if (!isValidEmail(trimmed)) {
      setEmailError('El email no tiene un formato válido.');
      ok = false;
    } else {
      setEmailError('');
    }

    if (!password) {
      setPasswordError('Ingresa tu contraseña.');
      ok = false;
    } else {
      setPasswordError('');
    }
    return ok;
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    if (!validate()) {
      emailRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const { accessToken } = await http<LoginResponse>('/auth/login', {
        method: 'POST',
        auth: false,
        body: { email: email.trim(), password, ...(askCode ? { code: code.trim() } : {}) },
      });
      if (accessToken) setToken(accessToken);
      await refresh();
      const decoded = decodeSessionToken(accessToken ?? '');
      const href =
        nextPath ??
        (await resolveLoginLanding({
          role: decoded?.user.role,
          hostSurface,
          hostHomeHref: homeHref,
        }));
      router.push(href);
    } catch (err) {
      const reason = err instanceof HttpError ? (err.details as { code?: string } | null)?.code : undefined;
      if (reason === 'TWO_FACTOR_REQUIRED') {
        setCode('');
        setAskCode(true);
        return;
      }
      if (reason === 'TWO_FACTOR_INVALID') setCode('');
      setError(
        authErrorMessage(err, 'Correo o contraseña incorrectos.'),
      );
    } finally {
      setLoading(false);
    }
  }

  const busy = loading;

  if (status === 'authenticated' || status === 'loading') {
    return (
      <AuthShell compact>
        <div className={styles.centerState} role="status" aria-live="polite">
          <span className={styles.spinnerDark} aria-hidden="true" />
          <h1>Preparando tu sesión…</h1>
          <p>Un momento mientras verificamos el acceso al panel.</p>
        </div>
      </AuthShell>
    );
  }

  if (askCode) {
    return (
      <AuthShell>
        <header className={styles.cardHeader}>
          <h1>Escribe tu código</h1>
          <p>Abre tu app de autenticación y escribe los 6 números de ExperienceBT.</p>
        </header>
        <form onSubmit={submit} className={styles.form} noValidate aria-busy={busy}>
          <div className={styles.field}>
            <label htmlFor="admin-code">Código</label>
            <div className={styles.inputWrap}>
              <input
                id="admin-code"
                name="code"
                type="text"
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                autoFocus
                maxLength={20}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError('');
                }}
                disabled={busy}
                aria-describedby="admin-code-help"
              />
            </div>
            <p id="admin-code-help" className={styles.fieldHint}>
              ¿Sin tu teléfono? Escribe aquí uno de tus códigos de respaldo.
            </p>
          </div>
          {error ? (
            <div ref={errorRef} tabIndex={-1}>
              <StatusBanner id={errorId} tone="error">
                {error}
              </StatusBanner>
            </div>
          ) : null}
          <button type="submit" className={styles.submit} disabled={busy || code.trim().length < 6}>
            {loading ? (
              <>
                <span className={styles.spinner} aria-hidden="true" />
                Entrando…
              </>
            ) : (
              'Entrar'
            )}
          </button>
          <button
            type="button"
            className={styles.backLink}
            disabled={busy}
            onClick={() => {
              setAskCode(false);
              setCode('');
              setPassword('');
              setError('');
            }}
          >
            Entrar con otra cuenta
          </button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <header className={styles.cardHeader}>
        <h1>Iniciar sesión</h1>
        <p>Entra con tu correo de trabajo.</p>
      </header>

      <form
        onSubmit={submit}
        className={styles.form}
        noValidate
        aria-busy={busy}
        aria-describedby={error ? errorId : undefined}
      >
        <div className={styles.field}>
          <label htmlFor="admin-email">Correo</label>
          <div className={styles.inputWrap}>
            <input
              ref={emailRef}
              id="admin-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError('');
                if (error) setError('');
              }}
              placeholder="tu@correo.com"
              required
              disabled={busy}
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? emailErrorId : undefined}
            />
          </div>
          {emailError ? (
            <p id={emailErrorId} className={styles.fieldError}>
              {emailError}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label htmlFor="admin-password">Contraseña</label>
            <Link className={styles.forgot} href="/login/forgot">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <div className={styles.inputWrap}>
            <input
              id="admin-password"
              name="password"
              type={showPass ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError('');
                if (error) setError('');
              }}
              placeholder="••••••••"
              required
              disabled={busy}
              aria-invalid={passwordError ? true : undefined}
              aria-describedby={passwordError ? passwordErrorId : undefined}
            />
            <button
              type="button"
              className={styles.eyeBtn}
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              aria-pressed={showPass}
              disabled={busy}
            >
              <IconEye open={showPass} />
            </button>
          </div>
          {passwordError ? (
            <p id={passwordErrorId} className={styles.fieldError}>
              {passwordError}
            </p>
          ) : null}
        </div>

        <label className={styles.remember}>
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            disabled={busy}
          />
          <span>Recordarme en este equipo</span>
        </label>

        {error ? (
          <div ref={errorRef} tabIndex={-1}>
            <StatusBanner id={errorId} tone="error">
              {error}
            </StatusBanner>
          </div>
        ) : null}

        <button type="submit" className={styles.submit} disabled={busy}>
          {loading ? (
            <>
              <span className={styles.spinner} aria-hidden="true" />
              Entrando…
            </>
          ) : (
            'Entrar'
          )}
        </button>
      </form>

    </AuthShell>
  );
}
