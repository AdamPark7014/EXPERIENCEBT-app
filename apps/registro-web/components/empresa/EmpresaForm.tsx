'use client';

import { useState, type FormEvent } from 'react';
import {
  AREA_RESPONSABILIDAD,
  POSICION_EMPRESA,
  PRODUCTOS_INTERES,
} from '@registro/shared';
import type { EmpresaFormData } from './types';

type EmpresaFormProps = {
  initial: EmpresaFormData;
  onSubmit: (data: EmpresaFormData) => void;
};

type FieldErrors = Partial<Record<keyof EmpresaFormData, string>>;

const UPPERCASE_FIELDS: (keyof EmpresaFormData)[] = [
  'nombre',
  'apellidoPaterno',
  'empresa',
  'ciudad',
  'estado',
];

function errorId(field: string) {
  return `empresa-${field}-error`;
}

export function EmpresaForm({ initial, onSubmit }: EmpresaFormProps) {
  const [form, setForm] = useState<EmpresaFormData>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});

  function setField<K extends keyof EmpresaFormData>(key: K, value: EmpresaFormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleBlur(key: keyof EmpresaFormData) {
    if (!UPPERCASE_FIELDS.includes(key)) return;
    const value = form[key];
    if (typeof value !== 'string' || !value.trim()) return;
    setForm((prev) => ({ ...prev, [key]: value.trim().toUpperCase() }));
  }

  function toggleProducto(value: string) {
    setForm((prev) => {
      const has = prev.productosInteres.includes(value);
      return {
        ...prev,
        productosInteres: has
          ? prev.productosInteres.filter((p) => p !== value)
          : [...prev.productosInteres, value],
      };
    });
    setErrors((prev) => {
      if (!prev.productosInteres) return prev;
      const next = { ...prev };
      delete next.productosInteres;
      return next;
    });
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {};

    if (!form.email.trim()) next.email = 'Requerido';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Email inválido';
    }

    if (!form.emailConfirm.trim()) next.emailConfirm = 'Requerido';
    else if (form.email.trim().toLowerCase() !== form.emailConfirm.trim().toLowerCase()) {
      next.emailConfirm = 'Los emails no coinciden';
    }

    if (!form.nombre.trim()) next.nombre = 'Requerido';
    if (!form.apellidoPaterno.trim()) next.apellidoPaterno = 'Requerido';
    if (!form.empresa.trim()) next.empresa = 'Requerido';
    if (!form.telefono.trim()) next.telefono = 'Requerido';
    if (!form.ciudad.trim()) next.ciudad = 'Requerido';
    if (!form.estado.trim()) next.estado = 'Requerido';
    if (!form.posicionEmpresa) next.posicionEmpresa = 'Requerido';
    if (form.posicionEmpresa === 'Otro' && !form.posicionOtro.trim()) {
      next.posicionOtro = 'Especifica tu posición';
    }
    if (!form.areaResponsabilidad) next.areaResponsabilidad = 'Requerido';
    if (form.productosInteres.length === 0) {
      next.productosInteres = 'Selecciona al menos un área';
    }

    return next;
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const cleaned: EmpresaFormData = {
      ...form,
      email: form.email.trim(),
      emailConfirm: form.emailConfirm.trim(),
      nombre: form.nombre.trim(),
      apellidoPaterno: form.apellidoPaterno.trim(),
      empresa: form.empresa.trim(),
      telefono: form.telefono.trim(),
      ciudad: form.ciudad.trim(),
      estado: form.estado.trim(),
      posicionOtro: form.posicionOtro.trim(),
    };
    onSubmit(cleaned);
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <p className="notice">Los campos marcados con * son obligatorios</p>

      <h2 className="section-title">Datos de contacto</h2>

      <div className="grid-2">
        <div className={`field${errors.email ? ' has-error' : ''}`}>
          <label htmlFor="empresa-email">Email *</label>
          <input
            id="empresa-email"
            name="email"
            type="email"
            autoComplete="email"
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

        <div className={`field${errors.emailConfirm ? ' has-error' : ''}`}>
          <label htmlFor="empresa-emailConfirm">Confirmar email *</label>
          <input
            id="empresa-emailConfirm"
            name="emailConfirm"
            type="email"
            autoComplete="email"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.emailConfirm)}
            aria-describedby={
              errors.emailConfirm ? errorId('emailConfirm') : undefined
            }
            value={form.emailConfirm}
            onChange={(e) => setField('emailConfirm', e.target.value)}
          />
          {errors.emailConfirm ? (
            <span
              id={errorId('emailConfirm')}
              className="field-error"
              role="alert"
            >
              {errors.emailConfirm}
            </span>
          ) : null}
        </div>
      </div>

      <h2 className="section-title">Datos personales</h2>

      <div className="grid-2">
        <div className={`field${errors.nombre ? ' has-error' : ''}`}>
          <label htmlFor="empresa-nombre">Nombre *</label>
          <input
            id="empresa-nombre"
            name="nombre"
            type="text"
            autoComplete="given-name"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.nombre)}
            aria-describedby={errors.nombre ? errorId('nombre') : undefined}
            value={form.nombre}
            onChange={(e) => setField('nombre', e.target.value)}
            onBlur={() => handleBlur('nombre')}
          />
          {errors.nombre ? (
            <span id={errorId('nombre')} className="field-error" role="alert">
              {errors.nombre}
            </span>
          ) : null}
        </div>

        <div className={`field${errors.apellidoPaterno ? ' has-error' : ''}`}>
          <label htmlFor="empresa-apellidoPaterno">Apellido paterno *</label>
          <input
            id="empresa-apellidoPaterno"
            name="apellidoPaterno"
            type="text"
            autoComplete="family-name"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.apellidoPaterno)}
            aria-describedby={
              errors.apellidoPaterno ? errorId('apellidoPaterno') : undefined
            }
            value={form.apellidoPaterno}
            onChange={(e) => setField('apellidoPaterno', e.target.value)}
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

      <div className={`field${errors.empresa ? ' has-error' : ''}`}>
        <label htmlFor="empresa-empresa">Empresa *</label>
        <input
          id="empresa-empresa"
          name="empresa"
          type="text"
          autoComplete="organization"
          required
          aria-required="true"
          aria-invalid={Boolean(errors.empresa)}
          aria-describedby={errors.empresa ? errorId('empresa') : undefined}
          value={form.empresa}
          onChange={(e) => setField('empresa', e.target.value)}
          onBlur={() => handleBlur('empresa')}
        />
        {errors.empresa ? (
          <span id={errorId('empresa')} className="field-error" role="alert">
            {errors.empresa}
          </span>
        ) : null}
      </div>

      <div className="grid-2">
        <div className={`field${errors.telefono ? ' has-error' : ''}`}>
          <label htmlFor="empresa-telefono">Teléfono *</label>
          <input
            id="empresa-telefono"
            name="telefono"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.telefono)}
            aria-describedby={errors.telefono ? errorId('telefono') : undefined}
            value={form.telefono}
            onChange={(e) => setField('telefono', e.target.value)}
          />
          {errors.telefono ? (
            <span id={errorId('telefono')} className="field-error" role="alert">
              {errors.telefono}
            </span>
          ) : null}
        </div>

        <div className={`field${errors.ciudad ? ' has-error' : ''}`}>
          <label htmlFor="empresa-ciudad">Ciudad *</label>
          <input
            id="empresa-ciudad"
            name="ciudad"
            type="text"
            autoComplete="address-level2"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.ciudad)}
            aria-describedby={errors.ciudad ? errorId('ciudad') : undefined}
            value={form.ciudad}
            onChange={(e) => setField('ciudad', e.target.value)}
            onBlur={() => handleBlur('ciudad')}
          />
          {errors.ciudad ? (
            <span id={errorId('ciudad')} className="field-error" role="alert">
              {errors.ciudad}
            </span>
          ) : null}
        </div>
      </div>

      <div className={`field${errors.estado ? ' has-error' : ''}`}>
        <label htmlFor="empresa-estado">Estado *</label>
        <input
          id="empresa-estado"
          name="estado"
          type="text"
          autoComplete="address-level1"
          required
          aria-required="true"
          aria-invalid={Boolean(errors.estado)}
          aria-describedby={errors.estado ? errorId('estado') : undefined}
          value={form.estado}
          onChange={(e) => setField('estado', e.target.value)}
          onBlur={() => handleBlur('estado')}
        />
        {errors.estado ? (
          <span id={errorId('estado')} className="field-error" role="alert">
            {errors.estado}
          </span>
        ) : null}
      </div>

      <h2 className="section-title">Perfil profesional</h2>

      <div className={`field${errors.posicionEmpresa ? ' has-error' : ''}`}>
        <label htmlFor="empresa-posicionEmpresa">Posición en la empresa *</label>
        <select
          id="empresa-posicionEmpresa"
          name="posicionEmpresa"
          required
          aria-required="true"
          aria-invalid={Boolean(errors.posicionEmpresa)}
          aria-describedby={
            errors.posicionEmpresa ? errorId('posicionEmpresa') : undefined
          }
          value={form.posicionEmpresa}
          onChange={(e) => setField('posicionEmpresa', e.target.value)}
        >
          <option value="" disabled>
            Seleccione una opción
          </option>
          {POSICION_EMPRESA.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {errors.posicionEmpresa ? (
          <span
            id={errorId('posicionEmpresa')}
            className="field-error"
            role="alert"
          >
            {errors.posicionEmpresa}
          </span>
        ) : null}
      </div>

      {form.posicionEmpresa === 'Otro' ? (
        <div className={`field${errors.posicionOtro ? ' has-error' : ''}`}>
          <label htmlFor="empresa-posicionOtro">Especifica tu posición *</label>
          <input
            id="empresa-posicionOtro"
            name="posicionOtro"
            type="text"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.posicionOtro)}
            aria-describedby={
              errors.posicionOtro ? errorId('posicionOtro') : undefined
            }
            value={form.posicionOtro}
            onChange={(e) => setField('posicionOtro', e.target.value)}
          />
          {errors.posicionOtro ? (
            <span
              id={errorId('posicionOtro')}
              className="field-error"
              role="alert"
            >
              {errors.posicionOtro}
            </span>
          ) : null}
        </div>
      ) : null}

      <fieldset
        className={`choice-group${errors.areaResponsabilidad ? ' has-error' : ''}`}
        aria-required="true"
        aria-invalid={Boolean(errors.areaResponsabilidad)}
        aria-describedby={
          errors.areaResponsabilidad
            ? errorId('areaResponsabilidad')
            : undefined
        }
      >
        <legend>Área de responsabilidad *</legend>
        <div className="choice-grid" role="radiogroup" aria-label="Área de responsabilidad">
          {AREA_RESPONSABILIDAD.map((opt) => (
            <label key={opt} className="choice-item">
              <input
                type="radio"
                name="areaResponsabilidad"
                value={opt}
                checked={form.areaResponsabilidad === opt}
                onChange={() => setField('areaResponsabilidad', opt)}
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
        {errors.areaResponsabilidad ? (
          <span
            id={errorId('areaResponsabilidad')}
            className="field-error"
            role="alert"
          >
            {errors.areaResponsabilidad}
          </span>
        ) : null}
      </fieldset>

      <figure className="form-ad-photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/form-foto-1.jpg"
          alt=""
          loading="lazy"
          decoding="async"
        />
      </figure>

      <fieldset
        className={`choice-group${errors.productosInteres ? ' has-error' : ''}`}
        aria-required="true"
        aria-invalid={Boolean(errors.productosInteres)}
        aria-describedby={
          errors.productosInteres ? errorId('productosInteres') : undefined
        }
      >
        <legend>Áreas de interés *</legend>
        <div className="choice-grid" role="group" aria-label="Áreas de interés">
          {PRODUCTOS_INTERES.map((opt) => (
            <label key={opt} className="choice-item">
              <input
                type="checkbox"
                value={opt}
                checked={form.productosInteres.includes(opt)}
                onChange={() => toggleProducto(opt)}
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
        {errors.productosInteres ? (
          <span
            id={errorId('productosInteres')}
            className="field-error"
            role="alert"
          >
            {errors.productosInteres}
          </span>
        ) : null}
      </fieldset>

      <figure className="form-ad-photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/form-foto-2.png"
          alt=""
          loading="lazy"
          decoding="async"
        />
      </figure>

      <div className="actions">
        <button type="submit" className="btn btn-primary btn-empresa">
          Continuar
        </button>
      </div>
    </form>
  );
}
