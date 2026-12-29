'use client';

import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { SugerenciaCorreo } from '@/components/SugerenciaCorreo';
import { SiteHeader } from '@/components/SiteHeader';
import { foto } from '@/components/auto/photo';
import { ApiError, api, API_BASE, errorMessage } from '@/lib/api';
import { codigoDeEnvio } from '@/lib/cuenta';
import { enNavegadorDeOtraApp } from '@/lib/navegador';
import { AuthUser, safeNextPath, saveSession } from '@/lib/auth';
import styles from './login.module.scss';

type AuthResponse = {
  accessToken: string;
  user: AuthUser;
};

type AuthMode = 'login' | 'register';
export type OauthProvider = 'google' | 'microsoft';

function loginHref(nextPath: string | null): string {
  return nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';
}

/** Por qué volvió sin sesión, en palabras de quien compra. */
const OAUTH_ERRORS: Record<string, string> = {
  no_disponible: 'Este acceso no está disponible ahora. Entra con tu correo.',
  cancelado: 'No se completó el acceso. Puedes intentarlo otra vez o entrar con tu correo.',
  fallo: 'No pudimos confirmar tu cuenta. Inténtalo otra vez o entra con tu correo.',
};

/** Lo que se ve junto al formulario en pantallas grandes: el evento de esta tienda. */
export type LoginEvent = {
  name: string;
  tagline: string;
  schedule: string;
  photo: string | null;
};

type FieldId = 'first-name' | 'last-name' | 'email' | 'password' | 'code';

function LoginForm({ event, providers }: { event: LoginEvent; providers: OauthProvider[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = useMemo(() => safeNextPath(params.get('next')), [params]);
  const guestHref = nextPath?.startsWith('/checkout') ? nextPath : '/boletos';
  // Llega del correo «Te mandaron un boleto»: casi siempre es su primera vez aquí.
  const regalo = Boolean(codigoDeEnvio(nextPath));
  const [mode, setMode] = useState<AuthMode>(regalo ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  /** Solo cuentas del equipo con verificación en dos pasos: `null` mientras el servidor no lo pida. */
  const [code, setCode] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [badField, setBadField] = useState<FieldId | null>(null);
  const [loading, setLoading] = useState(false);
  const submitLock = useRef(false);
  // Google rechaza entrar desde el navegador de Instagram o Facebook, y de ahí llega mucha gente.
  const [dentroDeApp, setDentroDeApp] = useState(false);
  useEffect(() => setDentroDeApp(enNavegadorDeOtraApp(navigator.userAgent)), []);

  // Regreso de Google o Microsoft: un boleto de un solo uso, o el motivo por el que no se pudo.
  const usedTicket = useRef<string | null>(null);
  useEffect(() => {
    const reason = params.get('error');
    const ticket = params.get('ticket');
    if (reason) {
      setError(OAUTH_ERRORS[reason] ?? OAUTH_ERRORS.fallo!);
      setLoading(false);
      return;
    }
    if (!ticket || usedTicket.current === ticket) return;
    usedTicket.current = ticket;
    setLoading(true);
    setError('');
    void api<AuthResponse>('/auth/oauth/exchange', {
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({ ticket }),
    })
      .then((data) => {
        saveSession(data.accessToken, data.user);
        router.replace(nextPath ?? '/cuenta');
      })
      .catch((cause: unknown) => {
        setError(errorMessage(cause, OAUTH_ERRORS.fallo!));
        setLoading(false);
        // El boleto ya se gastó: recargar la página no debe repetir el error.
        window.history.replaceState(null, '', loginHref(nextPath));
      });
  }, [nextPath, params, router]);

  // «Atrás» desde la página de Google devuelve esta pantalla congelada con los botones apagados.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLoading(false);
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  function changeMode(nextMode: AuthMode) {
    if (loading) return;
    setMode(nextMode);
    setCode(null);
    setError('');
    setBadField(null);
  }

  function validate(): { field: FieldId; message: string } | null {
    if (mode === 'register' && !firstName.trim()) return { field: 'first-name', message: 'Escribe tu nombre.' };
    if (mode === 'register' && !lastName.trim()) return { field: 'last-name', message: 'Escribe tu apellido.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return { field: 'email', message: 'Escribe un correo electrónico válido.' };
    }
    if (password.length < 8) {
      return { field: 'password', message: 'La contraseña debe tener al menos 8 caracteres.' };
    }
    if (code !== null && !code.trim()) return { field: 'code', message: 'Escribe el código de tu app de verificación.' };
    return null;
  }

  function invalid(field: FieldId) {
    return badField === field
      ? { 'aria-invalid': true as const, 'aria-describedby': 'auth-error' }
      : {};
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitLock.current || loading) return;
    setError('');
    setBadField(null);
    const problem = validate();
    if (problem) {
      setError(problem.message);
      setBadField(problem.field);
      document.getElementById(problem.field)?.focus();
      return;
    }

    submitLock.current = true;
    setLoading(true);
    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register';
      const body =
        mode === 'login'
          ? { email: email.trim(), password, ...(code ? { code: code.trim() } : {}) }
          : {
              email: email.trim(),
              password,
              firstName: firstName.trim(),
              lastName: lastName.trim(),
            };
      const data = await api<AuthResponse>(path, {
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify(body),
      });
      saveSession(data.accessToken, data.user);
      router.replace(nextPath ?? '/cuenta');
    } catch (cause: unknown) {
      const motivo = cause instanceof ApiError ? (cause.body as { code?: unknown } | null)?.code : null;
      if (motivo === 'TWO_FACTOR_REQUIRED' || motivo === 'TWO_FACTOR_INVALID') {
        setCode('');
        setError(motivo === 'TWO_FACTOR_INVALID' ? errorMessage(cause) : '');
        submitLock.current = false;
        setLoading(false);
        requestAnimationFrame(() => document.getElementById('code')?.focus());
        return;
      }
      if (mode === 'register' && cause instanceof ApiError && cause.status === 409) {
        // Ya la tenía: se queda su correo y solo falta la contraseña.
        setMode('login');
        setPassword('');
        setError('Ya tienes una cuenta con ese correo. Escribe tu contraseña para entrar.');
        submitLock.current = false;
        setLoading(false);
        requestAnimationFrame(() => document.getElementById('password')?.focus());
        return;
      }
      setError(
        errorMessage(
          cause,
          mode === 'login'
            ? 'No pudimos iniciar sesión. Revisa tus datos.'
            : 'No pudimos crear tu cuenta.',
        ),
      );
      submitLock.current = false;
      setLoading(false);
    }
  }

  function startOauth(provider: OauthProvider) {
    if (loading) return;
    setLoading(true);
    setError('');
    const returnTo = `${window.location.origin}${loginHref(nextPath)}`;
    window.location.assign(
      `${API_BASE}/auth/oauth/${provider}/start?return_to=${encodeURIComponent(returnTo)}`,
    );
  }

  const forgotHref = nextPath
    ? `/login/forgot?next=${encodeURIComponent(nextPath)}`
    : '/login/forgot';

  const register = mode === 'register';

  return (
    <>
      <SiteHeader theme="dark" />
      <main className={styles.page} data-fondo-liso="">

        <div className={event.photo ? styles.split : styles.right}>
          {event.photo ? (
            <aside className={styles.event} aria-label="El evento">
              {/* `lazy`: en el teléfono la foto va oculta y así no se descarga. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" {...foto(event.photo)} sizes="1000px" alt="" width={1440} height={810} />
              <div className={styles.eventText}>
                <p className={styles.eventName}>{event.name}</p>
                <p>{event.tagline}</p>
                <p className={styles.eventDate}>{event.schedule}</p>
              </div>
            </aside>
          ) : null}

          <section className={styles.card} aria-labelledby="titulo-acceso">
            <header className={styles.cardHead}>
              <h1 id="titulo-acceso">{regalo ? 'Te mandaron un boleto' : register ? 'Crea tu cuenta' : 'Entra a tu cuenta'}</h1>
              <p>
                {regalo
                  ? register
                    ? 'Crea tu cuenta con el correo donde te llegó el aviso y acéptalo.'
                    : 'Entra con el correo donde te llegó el aviso y acéptalo.'
                  : register
                  ? 'Guarda tus boletos y ábrelos en cualquier teléfono.'
                  : 'Aquí están tus boletos y tus compras.'}
              </p>
            </header>

            <form onSubmit={submit} className={styles.form} noValidate aria-busy={loading}>
              {register && (
                <div className={styles.row}>
                  <div className={styles.field}>
                    <label htmlFor="first-name">Nombre</label>
                    <div className={styles.inputWrap}>
                      <input
                        id="first-name"
                        autoComplete="given-name"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        maxLength={100}
                        disabled={loading}
                        required
                        {...invalid('first-name')}
                      />
                    </div>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="last-name">Apellido</label>
                    <div className={styles.inputWrap}>
                      <input
                        id="last-name"
                        autoComplete="family-name"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        maxLength={100}
                        disabled={loading}
                        required
                        {...invalid('last-name')}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className={styles.field}>
                <label htmlFor="email">Correo electrónico</label>
                <div className={styles.inputWrap}>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setCode(null);
                    }}
                    placeholder="tu@correo.com"
                    maxLength={255}
                    disabled={loading}
                    required
                    {...invalid('email')}
                  />
                </div>
                {register ? <SugerenciaCorreo correo={email} onCorregir={setEmail} /> : null}
              </div>

              <div className={styles.field}>
                <div className={styles.labelRow}>
                  <label htmlFor="password">Contraseña</label>
                  <button
                    type="button"
                    className={styles.eyeBtn}
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    aria-pressed={showPass}
                    disabled={loading}
                  >
                    {showPass ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                <div className={styles.inputWrap}>
                  <input
                    id="password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete={register ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    maxLength={128}
                    disabled={loading}
                    aria-describedby={register ? 'password-help' : undefined}
                    required
                    {...invalid('password')}
                  />
                </div>
                {register ? (
                  <span id="password-help" className={styles.fieldHint}>
                    Usa al menos 8 caracteres.
                  </span>
                ) : (
                  <Link className={styles.forgot} href={forgotHref}>
                    ¿Olvidaste tu contraseña?
                  </Link>
                )}
              </div>

              {code !== null && !register ? (
                <div className={styles.field}>
                  <label htmlFor="code">Código de verificación</label>
                  <div className={styles.inputWrap}>
                    <input
                      id="code"
                      autoComplete="one-time-code"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      maxLength={32}
                      disabled={loading}
                      required
                      {...invalid('code')}
                    />
                  </div>
                  <span className={styles.fieldHint}>Está en tu app de autenticación. También sirve uno de respaldo.</span>
                </div>
              ) : null}

              <div
                id="auth-error"
                className={error ? styles.error : styles.srOnly}
                role="alert"
                aria-live="assertive"
              >
                {error}
              </div>

              <button type="submit" className={styles.submit} disabled={loading}>
                {loading ? (
                  <>
                    <span className={styles.spinner} aria-hidden="true" />
                    Un momento…
                  </>
                ) : register ? (
                  'Crear mi cuenta'
                ) : (
                  'Entrar'
                )}
              </button>
            </form>

            {providers.length > 0 && dentroDeApp && (
              <p className={styles.otraApp}>
                Para entrar con Google, abre esta página en Safari o Chrome. Aquí puedes usar tu correo.
              </p>
            )}
            {providers.length > 0 && !dentroDeApp && (
              <div className={styles.socials}>
                {providers.map((provider) => (
                  <button
                    key={provider}
                    type="button"
                    className={styles.socialBtn}
                    onClick={() => startOauth(provider)}
                    disabled={loading}
                  >
                    {provider === 'google' ? <GoogleMark /> : <MicrosoftMark />}
                    {provider === 'google' ? 'Continuar con Google' : 'Continuar con Microsoft'}
                  </button>
                ))}
              </div>
            )}

            <div className={styles.others}>
              <button
                type="button"
                className={styles.other}
                onClick={() => changeMode(register ? 'login' : 'register')}
                disabled={loading}
              >
                {register ? 'Ya tengo cuenta' : 'Crear cuenta'}
              </button>
              {regalo ? null : (
                <Link className={styles.other} href={guestHref}>
                  {guestHref.startsWith('/checkout') ? 'Pagar sin cuenta' : 'Comprar sin cuenta'}
                </Link>
              )}
            </div>

            {register && (
              <p className={styles.terms}>
                Al crear tu cuenta aceptas los <Link href="/terminos">Términos</Link> y la{' '}
                <Link href="/privacidad">Política de privacidad</Link>.
              </p>
            )}
          </section>
        </div>
      </main>
    </>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22 12.2c0-.8-.1-1.4-.2-2H12v3.8h5.7c-.2 1.3-1 2.4-2.1 3.1v2.5h3.4c2-1.8 3-4.5 3-7.4Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 5-.9 6.7-2.4l-3.4-2.5c-.9.6-2 1-3.3 1-2.6 0-4.7-1.7-5.5-4H3v2.5C4.8 19.8 8.1 22 12 22Z"
      />
      <path
        fill="#FBBC04"
        d="M6.5 14.1A6 6 0 0 1 6.2 12c0-.7.1-1.4.3-2.1V7.4H3a10 10 0 0 0 0 9.1l3.5-2.4Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9C16.9 2.9 14.7 2 12 2 8.1 2 4.8 4.2 3 7.4l3.5 2.5C7.3 7.6 9.4 5.9 12 5.9Z"
      />
    </svg>
  );
}

function MicrosoftMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#f35325" d="M2 2h9.5v9.5H2z" />
      <path fill="#81bc06" d="M12.5 2H22v9.5h-9.5z" />
      <path fill="#05a6f0" d="M2 12.5h9.5V22H2z" />
      <path fill="#ffba08" d="M12.5 12.5H22V22h-9.5z" />
    </svg>
  );
}

function AuthFallback() {
  return (
    <>
      <SiteHeader theme="dark" />
      <main className={styles.page} data-fondo-liso="">
        <div className={styles.loadingCard} role="status">
          <span className={styles.spinnerDark} aria-hidden="true" />
          Preparando acceso…
        </div>
      </main>
    </>
  );
}

export function LoginScreen({
  event,
  providers,
}: {
  event: LoginEvent;
  /** Accesos con sus llaves puestas en el servidor. Sin llaves no se dibujan. */
  providers: OauthProvider[];
}) {
  return (
    <Suspense fallback={<AuthFallback />}>
      <LoginForm event={event} providers={providers} />
    </Suspense>
  );
}
