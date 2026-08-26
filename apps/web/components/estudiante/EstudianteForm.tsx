'use client';

import { useState, type FormEvent } from 'react';
import { EMPTY_ESTUDIANTE_FORM, type EstudianteFormData } from './types';

type EstudianteFormProps = {
  initial?: Partial<EstudianteFormData>;
  onSubmit: (data: EstudianteFormData) => void;
};

type FieldErrors = Partial<Record<keyof EstudianteFormData, string>>;

const UPPERCASE_FIELDS: (keyof EstudianteFormData)[] = [
  'nombre',
  'apellidoPaterno',
  'institucionEducativa',
  'grado',
];

function errorId(field: string) {
  return `est-${field}-error`;
}

export function EstudianteForm({ initial, onSubmit }: EstudianteFormProps) {
  const [form, setForm] = useState<EstudianteFormData>({
    ...EMPTY_ESTUDIANTE_FORM,
    ...initial,
  });
  const [errors, setErrors] = useState<FieldErrors>({});

  function setField<K extends keyof EstudianteFormData>(
    key: K,
    value: EstudianteFormData[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleBlur(key: keyof EstudianteFormData) {
    if (!UPPERCASE_FIELDS.includes(key)) return;
    const value = form[key];
    if (typeof value !== 'string' || !value.trim()) return;
    setForm((prev) => ({ ...prev, [key]: value.trim().toUpperCase() }));
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    const email = form.email.trim();
    const telefono = form.telefono.replace(/\D/g, '');

    if (!email) next.email = 'Requerido';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = 'Email inválido';
    }

    if (!form.nombre.trim()) next.nombre = 'Requerido';
    if (!form.apellidoPaterno.trim()) next.apellidoPaterno = 'Requerido';

    if (!telefono) next.telefono = 'Requerido';
    else if (!/^\d{10}$/.test(telefono)) {
      next.telefono = 'Teléfono a 10 dígitos';
    }

    if (!form.institucionEducativa.trim()) {
      next.institucionEducativa = 'Requerido';
    }
    if (!form.grado.trim()) next.grado = 'Requerido';

    return next;
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSubmit({
      email: form.email.trim().toLowerCase(),
      nombre: form.nombre.trim().toUpperCase(),
      apellidoPaterno: form.apellidoPaterno.trim().toUpperCase(),
      telefono: form.telefono.replace(/\D/g, ''),
      institucionEducativa: form.institucionEducativa.trim().toUpperCase(),
      grado: form.grado.trim().toUpperCase(),
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <p className="notice">Los campos marcados con * son obligatorios</p>

      <h2 className="section-title">Datos de contacto</h2>

      <div className={`field${errors.email ? ' has-error' : ''}`}>
        <label htmlFor="est-email">Email *</label>
        <input
          id="est-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="ejemplo@correo.com"
          required
          aria-required="true"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? errorId('email') : undefined}
          value={form.email}
          onChange={(e) => setField('email', e.target.value)}
        />
        {errors.email ? (
          <span id={errorId('email')} className="field-error" role="alert">
            {errors.email}
          </span>
        ) : null}
      </div>

      <div className="grid-2">
        <div className={`field${errors.nombre ? ' has-error' : ''}`}>
          <label htmlFor="est-nombre">Nombre *</label>
          <input
            id="est-nombre"
            name="nombre"
            type="text"
            autoComplete="given-name"
            placeholder="Ej. Juan"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.nombre)}
            aria-describedby={errors.nombre ? errorId('nombre') : undefined}
            value={form.nombre}
            onChange={(e) => setField('nombre', e.target.value.toUpperCase())}
            onBlur={() => handleBlur('nombre')}
          />
          {errors.nombre ? (
            <span id={errorId('nombre')} className="field-error" role="alert">
              {errors.nombre}
            </span>
          ) : null}
        </div>

        <div className={`field${errors.apellidoPaterno ? ' has-error' : ''}`}>
          <label htmlFor="est-apellido">Apellido paterno *</label>
          <input
            id="est-apellido"
            name="apellidoPaterno"
            type="text"
            autoComplete="family-name"
            placeholder="Ej. Pérez"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.apellidoPaterno)}
            aria-describedby={
              errors.apellidoPaterno ? errorId('apellidoPaterno') : undefined
            }
            value={form.apellidoPaterno}
            onChange={(e) =>
              setField('apellidoPaterno', e.target.value.toUpperCase())
            }
            onBlur={() => handleBlur('apellidoPaterno')}
          />
          {errors.apellidoPaterno ? (
            <span
              id={errorId('apellidoPaterno')}
              className="field-error"
              role="alert"
            >
              {errors.apellidoPaterno}
            </span>
          ) : null}
        </div>
      </div>

      <div className={`field${errors.telefono ? ' has-error' : ''}`}>
        <label htmlFor="est-telefono">Teléfono *</label>
        <input
          id="est-telefono"
          name="telefono"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="Ej. 2221234567"
          required
          aria-required="true"
          aria-invalid={Boolean(errors.telefono)}
          aria-describedby={errors.telefono ? errorId('telefono') : undefined}
          maxLength={10}
          pattern="[0-9]{10}"
          value={form.telefono}
          onChange={(e) =>
            setField(
              'telefono',
              e.target.value.replace(/\D/g, '').slice(0, 10),
            )
          }
        />
        {errors.telefono ? (
          <span id={errorId('telefono')} className="field-error" role="alert">
            {errors.telefono}
          </span>
        ) : null}
      </div>

      <h2 className="section-title">Datos académicos</h2>

      <div className={`field${errors.institucionEducativa ? ' has-error' : ''}`}>
        <label htmlFor="est-institucion">Institución educativa *</label>
        <input
          id="est-institucion"
          name="institucionEducativa"
          type="text"
          autoComplete="organization"
          placeholder="Ej. Universidad Nacional"
          required
          aria-required="true"
          aria-invalid={Boolean(errors.institucionEducativa)}
          aria-describedby={
            errors.institucionEducativa
              ? errorId('institucionEducativa')
              : undefined
          }
          value={form.institucionEducativa}
          onChange={(e) =>
            setField('institucionEducativa', e.target.value.toUpperCase())
          }
          onBlur={() => handleBlur('institucionEducativa')}
        />
        {errors.institucionEducativa ? (
          <span
            id={errorId('institucionEducativa')}
            className="field-error"
            role="alert"
          >
            {errors.institucionEducativa}
          </span>
        ) : null}
      </div>

      <div className={`field${errors.grado ? ' has-error' : ''}`}>
        <label htmlFor="est-grado">Grado *</label>
        <input
          id="est-grado"
          name="grado"
          type="text"
          placeholder="Ej. 5º semestre / Licenciatura"
          required
          aria-required="true"
          aria-invalid={Boolean(errors.grado)}
          aria-describedby={errors.grado ? errorId('grado') : undefined}
          value={form.grado}
          onChange={(e) => setField('grado', e.target.value.toUpperCase())}
          onBlur={() => handleBlur('grado')}
        />
        {errors.grado ? (
          <span id={errorId('grado')} className="field-error" role="alert">
            {errors.grado}
          </span>
        ) : null}
      </div>

      <div className="actions">
        <button type="submit" className="btn btn-primary btn-estudiante">
          Continuar
        </button>
      </div>
    </form>
  );
}
