'use client';

import { useId, useRef, useState, type DragEvent } from 'react';
import { ACEPTA_ARTE, MAX_ARTE, type ArteIa, type TipoArte } from './use-arte-ia';
import styles from './ArteConIa.module.scss';

const TIPOS: { value: TipoArte; label: string }[] = [
  { value: 'cartel', label: 'Cartel' },
  { value: 'foto', label: 'Foto' },
  { value: 'logo', label: 'Logotipo' },
];

/**
 * Adjuntar carteles, fotos, logos o PDF y que la IA llene el formulario (Adam, 25-12-2026). Va al principio del alta,
 * a la vista también en teléfono. Lo que llenó se dice aquí mismo y se puede deshacer.
 */
export function ArteConIa({
  arte,
  titulo,
  ayuda,
  llenado,
  onDeshacer,
  conIa = true,
  avisosDelEvento = true,
  disabled = false,
}: {
  arte: ArteIa;
  titulo: string;
  ayuda: string;
  /** Nombres de los datos que la IA puso en el formulario. */
  llenado: string[];
  onDeshacer?: () => void;
  conIa?: boolean;
  /** Los avisos de fecha solo sirven donde hay fecha que revisar. */
  avisosDelEvento?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const archivo = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const { artes, abriendo, leyendo, resultado, error } = arte;
  const ocupado = abriendo || leyendo;
  const lleno = artes.length >= MAX_ARTE;
  const avisos = [...(resultado?.aviso ? [resultado.aviso] : []), ...(avisosDelEvento ? (resultado?.lectura?.avisos ?? []) : [])];
  const reintentar = artes.length > 0 && !ocupado && (Boolean(error && !resultado) || Boolean(resultado?.aviso && conIa));

  function soltar(e: DragEvent) {
    e.preventDefault();
    setEncima(false);
    if (!disabled && !lleno) void arte.agregar([...e.dataTransfer.files]);
  }

  return (
    <section
      className={styles.caja}
      aria-labelledby={`${id}-t`}
      aria-busy={ocupado}
      data-leyendo={ocupado || undefined}
      data-encima={encima || undefined}
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        setEncima(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEncima(false);
      }}
      onDrop={soltar}
    >
      <div className={styles.cabeza}>
        <span className={styles.icono} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7L4.5 10.9 10.1 9 12 3.5Z" />
            <path d="M19 16.5v4M17 18.5h4" />
          </svg>
        </span>
        <div>
          <h3 id={`${id}-t`}>{titulo}</h3>
          <p>{ayuda}</p>
        </div>
      </div>

      <div className={styles.estado} role="status">
        {ocupado ? (
          <p className={styles.leyendo}>{abriendo ? 'Abriendo los archivos…' : conIa ? 'La IA está leyendo tu arte…' : 'Midiendo los colores…'}</p>
        ) : llenado.length ? (
          <div className={styles.llenado}>
            <p>
              <b>{conIa ? 'La IA llenó:' : 'Se llenó:'}</b> {llenado.join(', ')}. Revísalo antes de seguir.
            </p>
            {onDeshacer ? (
              <button type="button" onClick={onDeshacer}>
                Deshacer
              </button>
            ) : null}
          </div>
        ) : null}
        {!ocupado
          ? avisos.map((a) => (
              <p key={a} className={styles.aviso}>
                {a}
              </p>
            ))
          : null}
      </div>
      {error && !ocupado ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {reintentar ? (
        <button type="button" className={styles.reintentar} onClick={() => void arte.leer()}>
          Volver a leer
        </button>
      ) : null}

      {artes.length ? (
        <ul className={styles.lista}>
          {artes.map((a) => (
            <li key={a.id}>
              <span className={styles.mini} data-logo={a.tipo === 'logo' || undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.tipo === 'logo' ? a.logoUrl : a.dataUrl} alt={a.nombre} />
              </span>
              <span className={styles.datos}>
                <span className={styles.nombre} title={a.nombre}>
                  {a.nombre}
                </span>
                <select
                  aria-label={`Qué es ${a.nombre}`}
                  value={a.tipo}
                  disabled={disabled || ocupado}
                  onChange={(e) => arte.cambiarTipo(a.id, e.target.value as TipoArte)}
                >
                  {TIPOS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </span>
              <button type="button" className={styles.quitar} disabled={disabled} onClick={() => arte.quitar(a.id)} aria-label={`Quitar ${a.nombre}`}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="m4 4 8 8M12 4l-8 8" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {!lleno ? (
        <button
          type="button"
          className={styles.adjuntar}
          data-chico={artes.length > 0 || undefined}
          disabled={disabled || ocupado}
          onClick={() => archivo.current?.click()}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 16v2.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V16" />
          </svg>
          <span>
            <b>{artes.length ? 'Agregar otro archivo' : 'Adjuntar archivos'}</b>
            {artes.length ? null : <small>Imágenes o PDF, hasta {MAX_ARTE}</small>}
          </span>
        </button>
      ) : null}
      <input
        ref={archivo}
        type="file"
        accept={ACEPTA_ARTE}
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          void arte.agregar(files);
        }}
      />
    </section>
  );
}
