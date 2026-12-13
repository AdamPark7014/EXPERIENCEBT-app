import type { ReactNode } from 'react';
import { MOMENTS, MomentIconMark } from './EventDayTimeline';
import styles from './PlatformVisual.module.css';

/**
 * /plataforma en formato visual (12-12-2026, pedido de Adam: menos texto,
 * proporciones horizontales, «calidad antes que cantidad»).
 */

const SHORT: Record<string, { title: string; line: string }> = {
  'antes-de-abrir': { title: 'Todo listo', line: 'Zonas, precios y turnos configurados.' },
  apertura: { title: 'Se abre la puerta', line: 'Cada código se valida al momento.' },
  'pico-de-entrada': { title: 'Pico de entrada', line: 'Varias puertas, un solo padrón.' },
  'venta-en-puerta': { title: 'Venta en puerta', line: 'Mismo inventario que la tienda.' },
  reingresos: { title: 'Reingresos', line: 'Salidas y regresos con regla. Sin colados.' },
  'cierre-y-corte': { title: 'Corte al cierre', line: 'Caja y accesos cuadrados.' },
};

export function NightFlow() {
  return (
    <section className={styles.section} aria-labelledby="noche-titulo">
      <div className={styles.inner}>
        <div className={styles.headRow}>
          <div className={styles.head}>
            <p className={styles.eyebrow}>La noche del evento</p>
            <h2 id="noche-titulo" className={styles.title}>
              De la apertura de puertas al corte de caja
            </h2>
          </div>
          <figure className={styles.figure}>
            <img src="/media/sec-acceso-720.webp" srcSet="/media/sec-acceso-720.webp 720w, /media/sec-acceso-1080.webp 1080w, /media/sec-acceso-1440.webp 1440w" sizes="(min-width: 52rem) 26rem, 100vw" alt="Personal de acceso escaneando el boleto de una asistente" width={720} height={480} loading="lazy" decoding="async" />
          </figure>
        </div>

        <ol className={styles.flow}>
          {MOMENTS.map((m, i) => {
            const short = SHORT[m.id];
            return (
              <li key={m.id} className={styles.step}>
                <div className={styles.stepTop}>
                  <span className={styles.coin}>
                    <MomentIconMark name={m.icon} />
                  </span>
                  <span className={styles.index}>{String(i + 1).padStart(2, '0')}</span>
                </div>
                <h3 className={styles.stepTitle}>{short?.title ?? m.title}</h3>
                <p className={styles.stepLine}>{short?.line ?? m.summary}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

const SECURITY = [
  { title: 'Datos separados por cliente', line: 'Ningún organizador ve ventas ni compradores de otro.', icon: svg(<><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></>) },
  { title: 'Acceso por rol', line: 'Cada persona ve solo lo suyo, y todo queda en bitácora.', icon: svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5" /><path d="M17 8h4M19 6v4" /></>) },
  { title: 'Boleto con QR firmado', line: 'Un boleto alterado o copiado no pasa la puerta.', icon: svg(<><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" /></>) },
  { title: 'Sesiones separadas', line: 'La tablet de taquilla no abre el panel de administración.', icon: svg(<><rect x="3" y="5" width="8" height="14" rx="1.5" /><rect x="13" y="5" width="8" height="14" rx="1.5" /></>) },
  { title: 'Todo viaja cifrado', line: 'Tienda, panel y puerta con HTTPS vigente.', icon: svg(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>) },
  { title: 'Respaldo antes de cada cambio', line: 'Cada actualización tiene vuelta atrás.', icon: svg(<><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></>) },
] as const;

export function SecurityGrid() {
  return (
    <section className={styles.section} aria-labelledby="seguridad-titulo">
      <div className={styles.inner}>
        <div className={styles.head}>
          <p className={styles.eyebrow}>Seguridad</p>
          <h2 id="seguridad-titulo" className={styles.title}>
            Tu operación y tus datos, protegidos
          </h2>
        </div>
        <ul className={styles.secGrid} role="list">
          {SECURITY.map((item) => (
            <li key={item.title} className={styles.secItem}>
              <span className={styles.secIcon}>{item.icon}</span>
              <div>
                <h3 className={styles.secTitle}>{item.title}</h3>
                <p className={styles.secLine}>{item.line}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
