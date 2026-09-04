'use client';

import Link from 'next/link';
import styles from '../dashboard.module.scss';

/**
 * Clarifies that this manager host is the Nest ops surface — not Flask
 * panel.experiencebt (“Interno admin” registros) nor platform SUPER_ADMIN.
 */
export function OpsSurfaceStrip() {
  return (
    <aside className={styles.opsSurfaceStrip} aria-label="Mapa de este panel">
      <p className={styles.opsSurfaceLead}>
        Este es el <strong>panel Nest del organizador</strong> (accesos, órdenes,
        staff). No es <code>panel.experiencebt…</code> (stats Flask FICTI) ni el
        admin de plataforma (aún sin URL pública).
      </p>
      <ul className={styles.opsSurfaceLinks}>
        <li>
          <Link href="/scanner">Escáner ENTRY/EXIT</Link>
        </li>
        <li>
          <Link href="/scanner/mobile">Escáner móvil / PDA</Link>
        </li>
        <li>
          <Link href="/access-zones">Zonas y aforo</Link>
        </li>
        <li>
          <Link href="/access/reports">Informes de acceso</Link>
        </li>
        <li>
          <Link href="/orders">Órdenes · reenviar email</Link>
        </li>
        <li>
          <a href="https://taquilla.terror.experiencebt.com.mx" rel="noreferrer">
            Taquilla · imprimir 5×8
          </a>
        </li>
      </ul>
    </aside>
  );
}
