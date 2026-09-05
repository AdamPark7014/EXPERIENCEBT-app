'use client';

import Link from 'next/link';
import { parseExperienceHost, resolveSurfaceBrandFromHost } from '@boletera/shared';
import styles from '../dashboard.module.scss';

/**
 * Clarifies that this manager host is the Nest ops surface — not Flask
 * panel.experiencebt (“Interno admin” registros) nor platform SUPER_ADMIN.
 * FICTI: panel Flask embebe este motor vía same-origin /embed/access (no DNS cutover).
 */
export function OpsSurfaceStrip() {
  const host =
    typeof window !== 'undefined' ? window.location.host : '';
  const parsed = parseExperienceHost(host);
  const brand = resolveSurfaceBrandFromHost(host);
  const isFicti =
    parsed.tenantSlug === 'demo' ||
    parsed.surface === 'legacy_panel' ||
    parsed.surface === 'legacy_demo';

  return (
    <aside className={styles.opsSurfaceStrip} aria-label="Mapa de este panel">
      <p className={styles.opsSurfaceLead}>
        Este es el <strong>panel Nest del organizador</strong> ({brand.name}
        — accesos, órdenes, staff). No es el admin de plataforma.
        {isFicti ? (
          <>
            {' '}
            Entrada UX FICTI:{' '}
            <a href="https://panel.experiencebt.com.mx" rel="noreferrer">
              panel.experiencebt.com.mx
            </a>{' '}
            → nav <strong>Accesos</strong> (iframe a este host). Registros/Excel
            siguen en el Flask del panel.
          </>
        ) : (
          <>
            {' '}
            No es <code>panel.experiencebt…</code> (stats Flask FICTI /
            registros).
          </>
        )}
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
        {isFicti ? (
          <li>
            <a href="https://panel.experiencebt.com.mx" rel="noreferrer">
              Flask FICTI · panel (registros + Accesos embebidos)
            </a>
          </li>
        ) : (
          <li>
            <a href="https://taquilla.terror.experiencebt.com.mx" rel="noreferrer">
              Taquilla · imprimir 5×8
            </a>
          </li>
        )}
      </ul>
    </aside>
  );
}
