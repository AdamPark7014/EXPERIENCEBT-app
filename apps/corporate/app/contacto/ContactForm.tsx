'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import styles from './ContactForm.module.css';
import { CONTACTO } from '../site';

/**
 * Formulario de la página /contacto — la versión amplia. El dock flotante
 * (components/ContactDock.tsx) cubre el mismo endpoint en una columna
 * estrecha; aquí hay sitio para ayudas por campo, resumen de errores y
 * confirmación con acuse, así que no se comparte componente a la fuerza.
 *
 * Destino: app/api/contacto/route.ts → { ok: true } | { ok: false, error }.
 * Ese handler exige nombre, correo y mensaje, y recorta cada campo a un
 * máximo; los `maxLength` de abajo son los mismos números para que nadie
 * escriba texto que el servidor va a cortar sin avisar.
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

/** Espejo de LIMITES en app/api/contacto/route.ts. */
const MAX_LENGTH: Record<FieldName, number> = {
  nombre: 120,
  correo: 160,
  organizacion: 160,
  telefono: 40,
  tipoEvento: 60,
  mensaje: 4000,
};

const LABELS: Record<FieldName, string> = {
  nombre: 'Nombre',
  correo: 'Correo',
  organizacion: 'Organización',
  telefono: 'Teléfono',
  tipoEvento: 'Tipo de evento',
  mensaje: 'Mensaje',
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
 * Formato laxo a propósito: descarta lo evidentemente inválido sin rechazar
 * direcciones legítimas raras. La validación que manda es la del servidor.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};

  if (!values.nombre.trim()) {
    errors.nombre = 'Escribe tu nombre.';
  }

  const correo = values.correo.trim();
  if (!correo) {
    errors.correo = 'Escribe tu correo: es por donde te respondemos.';
  } else if (!EMAIL_PATTERN.test(correo)) {
    errors.correo = 'Revisa el formato. Ejemplo: nombre@dominio.com';
  }

  if (!values.organizacion.trim()) {
    errors.organizacion =
      'Escribe la productora, el recinto o el proyecto desde el que escribes.';
  }

  // Opcional, pero si lo escriben tiene que parecer un teléfono.
  if (values.telefono.trim() && values.telefono.replace(/\D/g, '').length < 8) {
    errors.telefono = 'El teléfono debe tener al menos 8 dígitos.';
  }

  if (!values.tipoEvento) {
    errors.tipoEvento = 'Elige la opción que más se parezca a tu operación.';
  }

  const mensaje = values.mensaje.trim();
  if (!mensaje) {
    errors.mensaje = 'Cuéntanos qué necesitas.';
  } else if (mensaje.length < 10) {
    errors.mensaje = 'El mensaje es muy corto: escribe al menos 10 caracteres.';
  }

  return errors;
}

/**
 * Salida de emergencia cuando el POST no llega: el correo se abre con todo lo
 * tecleado ya dentro, para que nadie tenga que reescribirlo.
 */
function buildMailto(values: FormValues): string {
  const asunto = values.tipoEvento
    ? `Contacto ExperienceBT · ${values.tipoEvento}`
    : 'Contacto ExperienceBT';

  const cuerpo = [
    `Nombre: ${values.nombre}`,
    `Organización: ${values.organizacion}`,
    values.telefono.trim() ? `Teléfono: ${values.telefono}` : null,
    `Tipo de evento: ${values.tipoEvento}`,
    '',
    values.mensaje,
  ]
    .filter((linea): linea is string => linea !== null)
    .join('\n');

  return `mailto:${CONTACTO.correo}?subject=${encodeURIComponent(
    asunto,
  )}&body=${encodeURIComponent(cuerpo)}`;
}

export function ContactForm() {
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>('idle');
  const [errorText, setErrorText] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  const baseId = useId();
  const idFor = (suffix: string) => `${baseId}-${suffix}`;

  const sending = status === 'sending';
  const invalidFields = FIELD_ORDER.filter((field) => errors[field]);

  // El acuse sustituye al formulario: sin mover el foco, un lector de
  // pantalla se queda anclado en un botón que ya no existe.
  useEffect(() => {
    if (status === 'success') {
      successRef.current?.focus();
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

  function focusField(field: FieldName) {
    const element = formRef.current?.elements.namedItem(field);
    if (!(element instanceof HTMLElement)) return;
    element.focus();
    // `focus()` ya lleva el campo a la vista; esto solo lo centra. El salto
    // suave se apaga si el sistema pide menos movimiento.
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollIntoView({
      block: 'center',
      behavior: quieto ? 'auto' : 'smooth',
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;

    const nextErrors = validate(values);
    setErrors(nextErrors);

    if (FIELD_ORDER.some((field) => nextErrors[field])) {
      setStatus('idle');
      setErrorText(null);
      // El resumen recibe el foco: enumera lo que falta y sus enlaces, en vez
      // de dejar a la persona buscando el campo roto a ciegas.
      window.setTimeout(() => summaryRef.current?.focus(), 0);
      return;
    }

    setStatus('sending');
    setErrorText(null);

    // Sin tope, una red caída deja el botón en «Enviando…» para siempre.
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
          origen: 'pagina-contacto',
        }),
        signal: controller.signal,
      });

      // El endpoint responde JSON en los dos caminos, pero un proxy o una
      // página de error del borde pueden devolver HTML: si no parsea, se
      // trata como fallo en vez de reventar.
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;

      if (!response.ok || !data?.ok) {
        throw new Error(
          typeof data?.error === 'string' && data.error
            ? data.error
            : `El servidor respondió ${response.status}.`,
        );
      }

      setStatus('success');
    } catch (error) {
      setStatus('error');
      setErrorText(
        error instanceof DOMException && error.name === 'AbortError'
          ? 'La conexión tardó demasiado y cancelamos el envío.'
          : error instanceof Error && error.message
            ? error.message
            : 'No pudimos enviar tu mensaje.',
      );
      // El foco vuelve al botón: es desde donde se reintenta.
      window.setTimeout(() => submitRef.current?.focus(), 0);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function resetForm() {
    setValues(EMPTY_VALUES);
    setErrors({});
    setStatus('idle');
    setErrorText(null);
    window.setTimeout(() => focusField('nombre'), 0);
  }

  const describedBy = (field: FieldName, ...extra: (string | undefined)[]) => {
    const parts = [
      ...extra,
      errors[field] ? idFor(`${field}-error`) : undefined,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(' ') : undefined;
  };

  if (status === 'success') {
    return (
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
        <h2 ref={successRef} className={styles.successTitle} tabIndex={-1}>
          Recibimos tu mensaje
        </h2>
        <p className={styles.successText}>
          Queda registrado a nombre de{' '}
          <strong className={styles.successStrong}>
            {values.nombre.trim()}
          </strong>
          . Te respondemos al correo que dejaste,{' '}
          <strong className={styles.successStrong}>
            {values.correo.trim()}
          </strong>
          .
        </p>
        <p className={styles.successText}>
          Si te equivocaste en algún dato o quieres agregar algo, escríbenos
          directo a{' '}
          <a className={styles.inlineLink} href={`mailto:${CONTACTO.correo}`}>
            {CONTACTO.correo}
          </a>
          .
        </p>
        <button type="button" className={styles.ghost} onClick={resetForm}>
          Enviar otro mensaje
        </button>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      className={styles.form}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={idFor('titulo')}
    >
      <div className={styles.formHead}>
        <h2 id={idFor('titulo')} className={styles.formTitle}>
          Cuéntanos de tu operación
        </h2>
        <p className={styles.formIntro}>
          Entre más contexto nos des —ciudad, aforo aproximado, si vendes en
          línea, en puerta o ambos— más concreta sale la respuesta. Los campos
          marcados con{' '}
          <span className={styles.requiredMark} aria-hidden>
            *
          </span>{' '}
          son obligatorios.
        </p>
      </div>

      {invalidFields.length > 0 ? (
        <div
          ref={summaryRef}
          className={styles.summary}
          tabIndex={-1}
          role="alert"
        >
          <h3 className={styles.summaryTitle}>
            {invalidFields.length === 1
              ? 'Falta revisar un campo'
              : `Faltan ${invalidFields.length} campos por revisar`}
          </h3>
          <ul className={styles.summaryList}>
            {invalidFields.map((field) => (
              <li key={field}>
                <button
                  type="button"
                  className={styles.summaryLink}
                  onClick={() => focusField(field)}
                >
                  {LABELS[field]}: {errors[field]}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={styles.grid}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor={idFor('nombre')}>
            Nombre{' '}
            <span className={styles.requiredMark} aria-hidden>
              *
            </span>
          </label>
          <input
            id={idFor('nombre')}
            name="nombre"
            type="text"
            className={styles.control}
            value={values.nombre}
            onChange={(event) => handleChange('nombre', event.target.value)}
            maxLength={MAX_LENGTH.nombre}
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
            Correo{' '}
            <span className={styles.requiredMark} aria-hidden>
              *
            </span>
          </label>
          <input
            id={idFor('correo')}
            name="correo"
            type="email"
            inputMode="email"
            className={styles.control}
            value={values.correo}
            onChange={(event) => handleChange('correo', event.target.value)}
            maxLength={MAX_LENGTH.correo}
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
            Organización{' '}
            <span className={styles.requiredMark} aria-hidden>
              *
            </span>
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
            maxLength={MAX_LENGTH.organizacion}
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
            maxLength={MAX_LENGTH.telefono}
            autoComplete="tel"
            aria-invalid={errors.telefono ? true : undefined}
            aria-describedby={describedBy(
              'telefono',
              idFor('telefono-ayuda'),
            )}
            disabled={sending}
          />
          <p id={idFor('telefono-ayuda')} className={styles.hint}>
            Con WhatsApp es más rápido coordinar una llamada.
          </p>
          {errors.telefono ? (
            <p id={idFor('telefono-error')} className={styles.fieldError}>
              {errors.telefono}
            </p>
          ) : null}
        </div>

        <div className={`${styles.field} ${styles.fieldWide}`}>
          <label className={styles.label} htmlFor={idFor('tipoEvento')}>
            Tipo de evento{' '}
            <span className={styles.requiredMark} aria-hidden>
              *
            </span>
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

        <div className={`${styles.field} ${styles.fieldWide}`}>
          <label className={styles.label} htmlFor={idFor('mensaje')}>
            Mensaje{' '}
            <span className={styles.requiredMark} aria-hidden>
              *
            </span>
          </label>
          <textarea
            id={idFor('mensaje')}
            name="mensaje"
            className={`${styles.control} ${styles.textarea}`}
            value={values.mensaje}
            onChange={(event) => handleChange('mensaje', event.target.value)}
            maxLength={MAX_LENGTH.mensaje}
            rows={7}
            required
            aria-invalid={errors.mensaje ? true : undefined}
            aria-describedby={describedBy('mensaje', idFor('mensaje-ayuda'))}
            disabled={sending}
          />
          <p id={idFor('mensaje-ayuda')} className={styles.hint}>
            Qué vendes, dónde, cada cuánto, y qué parte te está costando hoy:
            la venta en línea, la taquilla en puerta, el control de acceso o
            los reportes.
          </p>
          {errors.mensaje ? (
            <p id={idFor('mensaje-error')} className={styles.fieldError}>
              {errors.mensaje}
            </p>
          ) : null}
        </div>
      </div>

      <div className={styles.actions}>
        <button
          ref={submitRef}
          type="submit"
          className={styles.submit}
          disabled={sending}
        >
          {sending ? 'Enviando…' : 'Enviar mensaje'}
        </button>
        <p className={styles.actionsNote}>
          Usamos tus datos únicamente para responderte sobre esta solicitud.
        </p>
      </div>

      {/* Punto único de anuncio: el resumen de validación se comunica por
          foco, así que aquí solo viaja el estado del envío. */}
      <div className={styles.statusRegion} role="status" aria-live="polite">
        {sending ? (
          <p className={`${styles.statusBox} ${styles.statusSending}`}>
            <span className={styles.spinner} aria-hidden />
            Enviando tu mensaje…
          </p>
        ) : null}
        {status === 'error' ? (
          <p className={`${styles.statusBox} ${styles.statusError}`}>
            <span>
              {errorText} No se perdió nada de lo que escribiste: puedes
              reintentar o mandárnoslo por correo.
            </span>
            <a className={styles.inlineLink} href={buildMailto(values)}>
              Escribir a {CONTACTO.correo}
            </a>
          </p>
        ) : null}
      </div>
    </form>
  );
}

export default ContactForm;
