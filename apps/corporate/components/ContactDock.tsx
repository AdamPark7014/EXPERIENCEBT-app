'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import styles from './ContactDock.module.css';
import { CONTACTO } from '@/app/site';

/**
 * Correo institucional. Es la salida de emergencia cuando el POST no llega,
 * así que tiene que existir de verdad: es el mismo que publica TrustBlocks en
 * la home, sobre el dominio real del sitio (SITE_URL = experiencebt.com.mx).
 */

const EVENT_TYPES = [
  'Productora',
  'Recinto',
  'Feria o expo',
  'Experiencia por turno',
  'Otro',
] as const;

const FIELD_ORDER = [
  'nombre',
  'correo',
  'organizacion',
  'telefono',
  'tipoEvento',
  'mensaje',
] as const;

type FieldName = (typeof FIELD_ORDER)[number];
type FormValues = Record<FieldName, string>;
type FieldErrors = Partial<Record<FieldName, string>>;
type Status = 'idle' | 'sending' | 'success' | 'error';

type Feedback = {
  tone: 'info' | 'error';
  text: string;
  /** Muestra el correo directo como alternativa dentro del propio aviso. */
  offerEmail?: boolean;
};

const EMPTY_VALUES: FormValues = {
  nombre: '',
  correo: '',
  organizacion: '',
  telefono: '',
  tipoEvento: '',
  mensaje: '',
};

/**
 * Formato de correo deliberadamente laxo: descarta lo evidentemente inválido
 * sin rechazar direcciones legítimas raras. La verificación de verdad es del
 * servidor, no de esta expresión.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const LABELS: Record<FieldName, string> = {
  nombre: 'nombre',
  correo: 'correo',
  organizacion: 'organización',
  telefono: 'teléfono',
  tipoEvento: 'tipo de evento',
  mensaje: 'mensaje',
};

function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};

  if (!values.nombre.trim()) {
    errors.nombre = 'Escribe tu nombre.';
  }

  const correo = values.correo.trim();
  if (!correo) {
    errors.correo = 'Escribe tu correo.';
  } else if (!EMAIL_PATTERN.test(correo)) {
    errors.correo = 'El correo no tiene un formato válido. Ejemplo: nombre@dominio.com';
  }

  if (!values.organizacion.trim()) {
    errors.organizacion = 'Escribe el nombre de tu organización.';
  }

  // El teléfono es opcional, pero si lo escriben debe parecer un teléfono.
  const digitos = values.telefono.replace(/\D/g, '');
  if (values.telefono.trim() && digitos.length < 8) {
    errors.telefono = 'El teléfono debe tener al menos 8 dígitos.';
  }

  if (!values.tipoEvento) {
    errors.tipoEvento = 'Elige el tipo de evento.';
  }

  const mensaje = values.mensaje.trim();
  if (!mensaje) {
    errors.mensaje = 'Cuéntanos brevemente qué necesitas.';
  } else if (mensaje.length < 10) {
    errors.mensaje = 'El mensaje es muy corto: escribe al menos 10 caracteres.';
  }

  return errors;
}

/** Enlace de respaldo con el contexto ya escrito, para no perder lo tecleado. */
function buildMailto(values: FormValues): string {
  const asunto = values.tipoEvento
    ? `Contacto ExperienceBT · ${values.tipoEvento}`
    : 'Contacto ExperienceBT';

  const cuerpo = [
    `Nombre: ${values.nombre}`,
    `Organización: ${values.organizacion}`,
    values.telefono ? `Teléfono: ${values.telefono}` : null,
    `Tipo de evento: ${values.tipoEvento}`,
    '',
    values.mensaje,
  ]
    .filter((linea) => linea !== null)
    .join('\n');

  return `mailto:${CONTACTO.correo}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
}

export function ContactDock() {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>('idle');
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLParagraphElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const baseId = useId();
  const idFor = useCallback((suffix: string) => `${baseId}-${suffix}`, [baseId]);

  // El layout cuelga <ContactDock /> directamente del <body>, fuera de
  // `.shell` (que lleva `isolation` y `overflow-x: clip`), así que el
  // `position: fixed` no depende de cómo recorte ningún ancestro.
  // Este pase a "montado" solo evita pintar el dock antes de la hidratación:
  // sin JS el panel no abriría, y un botón muerto es peor que ninguno.
  useEffect(() => {
    setMounted(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const openPanel = useCallback(() => {
    setOpen(true);
    // Reabrir después de un envío correcto arranca en limpio.
    setStatus((previous) => (previous === 'success' ? 'idle' : previous));
    setValues((previous) => (status === 'success' ? EMPTY_VALUES : previous));
    if (status === 'success') {
      setErrors({});
      setFeedback(null);
    }
  }, [status]);

  // Escape en cualquier punto y clic fuera del panel lo cierran.
  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    }

    function onPointerDown(event: Event) {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      // El disparador alterna por su cuenta: no lo tratamos como "fuera".
      if (launcherRef.current?.contains(target)) return;
      close();
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, close]);

  // Al abrir, el foco entra al panel; al cerrar, vuelve al botón flotante.
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      const first = panelRef.current?.querySelector<HTMLElement>(
        'input, select, textarea',
      );
      (first ?? panelRef.current)?.focus();
      return;
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      launcherRef.current?.focus();
    }
  }, [open]);

  // El acuse de éxito recibe el foco para que un lector de pantalla lo lea.
  useEffect(() => {
    if (status === 'success') {
      successRef.current?.focus();
    }
  }, [status]);

  // Mientras se envía, los campos pasan a `disabled` y el navegador manda el
  // foco al <body>. Ahí el onKeyDown del panel ya no corre: el Tab se escapa
  // a la página de detrás, que `aria-modal` mantiene oculta para el lector de
  // pantalla. Recogemos el foco en el panel durante el envío y lo devolvemos
  // al botón cuando el intento falla, para no perder el sitio.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    if (status === 'sending') {
      if (!panel.contains(document.activeElement)) {
        panel.focus();
      }
      return;
    }

    if (status === 'error' && document.activeElement === panel) {
      submitRef.current?.focus();
    }
  }, [status]);

  function handleChange(field: FieldName, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    // El error de un campo se retira en cuanto la persona lo corrige.
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function handlePanelKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;

    const focusables = Array.from(
      panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((element) => element.getClientRects().length > 0);

    if (focusables.length === 0) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    // `panel.contains(panel)` es true, así que el contenedor hay que nombrarlo
    // aparte: mientras se envía el foco descansa en él, y sin este caso un
    // Shift+Tab se escapaba hacia atrás, a la página que `aria-modal` oculta.
    const atStart = active === first || active === panel || !panel.contains(active);

    if (event.shiftKey && atStart) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  function focusField(field: FieldName) {
    const element = formRef.current?.elements.namedItem(field);
    if (element instanceof HTMLElement) {
      element.focus();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'sending') return;

    const nextErrors = validate(values);
    setErrors(nextErrors);

    const invalid = FIELD_ORDER.filter((field) => nextErrors[field]);
    if (invalid.length > 0) {
      setStatus('idle');
      const listado = invalid.map((field) => LABELS[field]).join(', ');
      setFeedback({
        tone: 'error',
        text:
          invalid.length === 1
            ? `Falta revisar un campo: ${listado}.`
            : `Faltan ${invalid.length} campos por revisar: ${listado}.`,
      });
      focusField(invalid[0]);
      return;
    }

    setStatus('sending');
    setFeedback({ tone: 'info', text: 'Enviando tu mensaje…' });

    // El destino es app/api/contacto/route.ts, que valida los mismos campos
    // que `validate` y responde 200 con { ok: true }. Ojo: hoy ese handler
    // solo deja el mensaje en el log del contenedor (y lo reenvía si hay
    // CONTACT_WEBHOOK_URL), así que un 2xx significa "recibido", no
    // "entregado por correo". Cualquier fallo cae al estado de error, que
    // ofrece el correo directo como alternativa.
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);

    try {
      const response = await fetch('/api/contacto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: values.nombre.trim(),
          correo: values.correo.trim(),
          organizacion: values.organizacion.trim(),
          telefono: values.telefono.trim(),
          tipoEvento: values.tipoEvento,
          mensaje: values.mensaje.trim(),
          origen: 'contact-dock',
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Respuesta ${response.status}`);
      }

      setStatus('success');
      setFeedback(null);
    } catch {
      setStatus('error');
      setFeedback({
        tone: 'error',
        text: 'No pudimos enviar el mensaje. Escríbenos directo y lo atendemos igual:',
        offerEmail: true,
      });
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function resetForm() {
    setValues(EMPTY_VALUES);
    setErrors({});
    setStatus('idle');
    setFeedback(null);
    window.setTimeout(() => focusField('nombre'), 0);
  }

  if (!mounted) return null;

  const sending = status === 'sending';

  const describedBy = (field: FieldName, hintId?: string) => {
    const parts = [hintId, errors[field] ? idFor(`${field}-error`) : undefined];
    const value = parts.filter(Boolean).join(' ');
    return value === '' ? undefined : value;
  };

  return (
    <>
      <div
        className={open ? `${styles.scrim} ${styles.scrimOpen}` : styles.scrim}
        aria-hidden
      />

      <div className={styles.dock}>
        {open ? (
          <div
            ref={panelRef}
            className={styles.panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={idFor('titulo')}
            tabIndex={-1}
            onKeyDown={handlePanelKeyDown}
          >
            <div className={styles.panelHead}>
              <div className={styles.panelHeadText}>
                <p className={styles.kicker}>Contacto</p>
                <h2 id={idFor('titulo')} className={styles.panelTitle}>
                  Cuéntanos de tu operación
                </h2>
              </div>
              <button
                type="button"
                className={styles.closeButton}
                onClick={close}
                aria-label="Cerrar el panel de contacto"
              >
                <svg viewBox="0 0 24 24" aria-hidden focusable="false">
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className={styles.panelBody}>
              {status === 'success' ? (
                <div className={styles.success}>
                  <span className={styles.successMark} aria-hidden>
                    <svg viewBox="0 0 24 24" focusable="false">
                      <path
                        d="M4 12.5l5 5L20 6.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <p
                    ref={successRef}
                    className={styles.successTitle}
                    tabIndex={-1}
                  >
                    Mensaje enviado
                  </p>
                  <p className={styles.successText}>
                    Lo revisamos y te respondemos al correo que dejaste. Si es
                    urgente, escríbenos a{' '}
                    <a className={styles.inlineLink} href={`mailto:${CONTACTO.correo}`}>
                      {CONTACTO.correo}
                    </a>
                    .
                  </p>
                  <button
                    type="button"
                    className={styles.ghostButton}
                    onClick={resetForm}
                  >
                    Enviar otro mensaje
                  </button>
                </div>
              ) : (
                <form
                  ref={formRef}
                  className={styles.form}
                  onSubmit={handleSubmit}
                  noValidate
                >
                  <p className={styles.intro}>
                    Boletera en línea, taquilla presencial y control de acceso.
                    Dinos qué necesitas y desde dónde operas.
                  </p>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor={idFor('nombre')}>
                      Nombre
                    </label>
                    <input
                      id={idFor('nombre')}
                      name="nombre"
                      type="text"
                      className={styles.control}
                      value={values.nombre}
                      onChange={(event) => handleChange('nombre', event.target.value)}
                      autoComplete="name"
                      required
                      aria-invalid={errors.nombre ? true : undefined}
                      aria-describedby={describedBy('nombre')}
                      disabled={sending}
                    />
                    {errors.nombre ? (
                      <p id={idFor('nombre-error')} className={styles.fieldError}>
                        {errors.nombre}
                      </p>
                    ) : null}
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor={idFor('correo')}>
                      Correo
                    </label>
                    <input
                      id={idFor('correo')}
                      name="correo"
                      type="email"
                      inputMode="email"
                      className={styles.control}
                      value={values.correo}
                      onChange={(event) => handleChange('correo', event.target.value)}
                      autoComplete="email"
                      required
                      aria-invalid={errors.correo ? true : undefined}
                      aria-describedby={describedBy('correo')}
                      disabled={sending}
                    />
                    {errors.correo ? (
                      <p id={idFor('correo-error')} className={styles.fieldError}>
                        {errors.correo}
                      </p>
                    ) : null}
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor={idFor('organizacion')}>
                      Organización
                    </label>
                    <input
                      id={idFor('organizacion')}
                      name="organizacion"
                      type="text"
                      className={styles.control}
                      value={values.organizacion}
                      onChange={(event) =>
                        handleChange('organizacion', event.target.value)
                      }
                      autoComplete="organization"
                      required
                      aria-invalid={errors.organizacion ? true : undefined}
                      aria-describedby={describedBy('organizacion')}
                      disabled={sending}
                    />
                    {errors.organizacion ? (
                      <p id={idFor('organizacion-error')} className={styles.fieldError}>
                        {errors.organizacion}
                      </p>
                    ) : null}
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor={idFor('telefono')}>
                      Teléfono <span className={styles.optional}>(opcional)</span>
                    </label>
                    <input
                      id={idFor('telefono')}
                      name="telefono"
                      type="tel"
                      inputMode="tel"
                      className={styles.control}
                      value={values.telefono}
                      onChange={(event) => handleChange('telefono', event.target.value)}
                      autoComplete="tel"
                      aria-invalid={errors.telefono ? true : undefined}
                      aria-describedby={describedBy('telefono')}
                      disabled={sending}
                    />
                    {errors.telefono ? (
                      <p id={idFor('telefono-error')} className={styles.fieldError}>
                        {errors.telefono}
                      </p>
                    ) : null}
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor={idFor('tipoEvento')}>
                      Tipo de evento
                    </label>
                    <div className={styles.selectWrap}>
                      <select
                        id={idFor('tipoEvento')}
                        name="tipoEvento"
                        className={`${styles.control} ${styles.select}`}
                        value={values.tipoEvento}
                        onChange={(event) =>
                          handleChange('tipoEvento', event.target.value)
                        }
                        required
                        aria-invalid={errors.tipoEvento ? true : undefined}
                        aria-describedby={describedBy('tipoEvento')}
                        disabled={sending}
                      >
                        <option value="">Elige una opción</option>
                        {EVENT_TYPES.map((tipo) => (
                          <option key={tipo} value={tipo}>
                            {tipo}
                          </option>
                        ))}
                      </select>
                      <svg
                        className={styles.selectArrow}
                        viewBox="0 0 24 24"
                        aria-hidden
                        focusable="false"
                      >
                        <path
                          d="M6 9.5l6 6 6-6"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    {errors.tipoEvento ? (
                      <p id={idFor('tipoEvento-error')} className={styles.fieldError}>
                        {errors.tipoEvento}
                      </p>
                    ) : null}
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor={idFor('mensaje')}>
                      Mensaje
                    </label>
                    <textarea
                      id={idFor('mensaje')}
                      name="mensaje"
                      className={`${styles.control} ${styles.textarea}`}
                      value={values.mensaje}
                      onChange={(event) => handleChange('mensaje', event.target.value)}
                      rows={4}
                      required
                      aria-invalid={errors.mensaje ? true : undefined}
                      aria-describedby={describedBy('mensaje', idFor('mensaje-hint'))}
                      disabled={sending}
                    />
                    <p id={idFor('mensaje-hint')} className={styles.hint}>
                      Ciudad, aforo aproximado y si vendes en línea, en puerta o
                      ambos.
                    </p>
                    {errors.mensaje ? (
                      <p id={idFor('mensaje-error')} className={styles.fieldError}>
                        {errors.mensaje}
                      </p>
                    ) : null}
                  </div>

                  <button
                    ref={submitRef}
                    type="submit"
                    className={styles.submit}
                    disabled={sending}
                  >
                    {sending ? 'Enviando…' : 'Enviar mensaje'}
                  </button>
                </form>
              )}

              {/* Un único punto de anuncio: evita que un lector de pantalla
                  repita el mismo estado dos veces. */}
              <div
                className={styles.feedbackRegion}
                role="status"
                aria-live="polite"
              >
                {feedback ? (
                  <p
                    className={
                      feedback.tone === 'error'
                        ? `${styles.feedback} ${styles.feedbackError}`
                        : `${styles.feedback} ${styles.feedbackInfo}`
                    }
                  >
                    <span>{feedback.text}</span>
                    {feedback.offerEmail ? (
                      <a className={styles.inlineLink} href={buildMailto(values)}>
                        {CONTACTO.correo}
                      </a>
                    ) : null}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <button
          ref={launcherRef}
          type="button"
          className={open ? `${styles.launcher} ${styles.launcherOpen}` : styles.launcher}
          onClick={() => (open ? close() : openPanel())}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={open ? 'Cerrar el panel de contacto' : 'Abrir el panel de contacto'}
        >
          <span className={styles.launcherIcon} aria-hidden>
            {open ? (
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v7a2.5 2.5 0 01-2.5 2.5H10l-4.6 3.6a.5.5 0 01-.8-.4V16H4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M8.5 8.75h7M8.5 11.75h4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </span>
          <span className={styles.launcherLabel}>{open ? 'Cerrar' : 'Contacto'}</span>
        </button>
      </div>
    </>
  );
}

export default ContactDock;
