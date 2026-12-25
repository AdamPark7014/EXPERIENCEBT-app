'use client';

import { useId, useRef } from 'react';
import { dibujoDeSimbolo, iconoSvg, SIMBOLOS, tintasDeLogo, type PapelesDeColor, type RecetaLogo } from '@boletera/shared';
import { LETRA_LOGO } from './letras-logo';
import styles from './SelectorLogo.module.scss';

/** Compara dos logotipos por lo que se ve. */
export const mismoLogo = (a: RecetaLogo | null, b: RecetaLogo | null) => JSON.stringify(a && [a.simbolo, a.letra, a.fondo, a.lineas]) === JSON.stringify(b && [b.simbolo, b.letra, b.fondo, b.lineas]);

/**
 * Logotipo del evento: tres armados por la plataforma o el del cliente. El dibujo sale de la biblioteca de `@boletera/shared`
 * (trazos nuestros, sin texto de fuera), por eso se puede poner como SVG directo.
 */
export function SelectorLogo({
  opciones,
  papeles,
  elegida,
  subido,
  ocupado = false,
  onElegir,
  onSubir,
}: {
  opciones: RecetaLogo[];
  papeles: PapelesDeColor;
  elegida: RecetaLogo | null;
  /** Logo del cliente: si hay, es el que se usa. */
  subido: string | null;
  ocupado?: boolean;
  onElegir: (r: RecetaLogo) => void;
  onSubir: (f: File) => void;
}) {
  const nombre = useId();
  const archivo = useRef<HTMLInputElement>(null);
  return (
    <fieldset className={styles.caja} disabled={ocupado} aria-busy={ocupado}>
      <legend>Elige uno o sube el suyo</legend>
      <div className={styles.opciones}>
        {opciones.map((r) => {
          const t = tintasDeLogo(papeles, r.fondo);
          return (
            <label key={`${r.simbolo}-${r.fondo}`} className={styles.opcion}>
              <input type="radio" name={nombre} checked={!subido && mismoLogo(r, elegida)} onChange={() => onElegir(r)} />
              <span className={styles.logo} style={{ background: t.fondo, color: t.letra }}>
                <svg viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: dibujoDeSimbolo(r.simbolo, t) }} />
                <span className={LETRA_LOGO[r.letra]}>
                  {r.lineas.map((l) => (
                    <span key={l}>{l} </span>
                  ))}
                </span>
              </span>
              <span className={styles.pie}>
                <b>{SIMBOLOS[r.simbolo].nombre}</b>
                <span className={styles.chicos} aria-hidden="true">
                  <span dangerouslySetInnerHTML={{ __html: iconoSvg(r, papeles, 24, true) }} />
                  <svg viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: dibujoDeSimbolo(r.simbolo, t, { oscura: '#111111', clara: '#ffffff' }) }} />
                </span>
              </span>
            </label>
          );
        })}
      </div>
      <div className={styles.suyo}>
        {subido ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={subido} alt="Logo del cliente" width={56} height={56} />
        ) : null}
        <p>{subido ? 'Se usa el logo del cliente. Elige uno de arriba para cambiarlo.' : '¿El cliente ya tiene logo? Súbelo y se usa ese.'}</p>
        <button type="button" onClick={() => archivo.current?.click()}>
          {subido ? 'Cambiar logo' : 'Subir logo'}
        </button>
        <input
          ref={archivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) onSubir(f);
          }}
        />
      </div>
    </fieldset>
  );
}
