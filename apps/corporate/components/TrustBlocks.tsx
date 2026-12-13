import Link from 'next/link';
import styles from './TrustBlocks.module.css';

const CONTACT_EMAIL = 'contacto@experiencebt.com.mx';

/**
 * Compromisos de operación. Todo lo que se afirma aquí describe cómo está
 * construida la plataforma —aislamiento por organización, permisos por rol,
 * inventario único, respaldo previo al despliegue, TLS— y nada más. Sin
 * porcentajes de disponibilidad, ventanas de retención ni cifras de clientes:
 * un número que no se puede sostener frente a un cliente no debe estar en el
 * sitio corporativo.
 */
const PRINCIPLES = [
  {
    icon: 'isolation',
    title: 'Aislamiento entre organizaciones',
    body:
      'Cada cliente opera sobre su propio espacio de datos. El filtro por organización vive en la capa de acceso, no en la interfaz: eventos, inventario y compradores de una productora no aparecen —ni por error de consulta— en la sesión de otra.',
  },
  {
    icon: 'roles',
    title: 'Acceso por rol y bitácora de auditoría',
    body:
      'Nadie recibe permisos totales por comodidad. Cada persona entra con un rol acotado —taquilla, puerta, reportes, administración— y las acciones sensibles quedan registradas con usuario, fecha y hora, para poder revisarlas después de la noche del evento.',
  },
  {
    icon: 'inventory',
    title: 'Inventario único como fuente de verdad',
    body:
      'Venta en línea, caja en puerta y cortesías descuentan del mismo inventario. No mantenemos stock paralelo por canal ni conciliamos hojas al cierre: cuando un lugar se vende, deja de estar disponible en todas las superficies al mismo tiempo.',
  },
  {
    icon: 'backup',
    title: 'Respaldo de la base antes de cada despliegue',
    body:
      'Ninguna actualización sale a producción sin respaldo previo de la base. Si un cambio se comporta distinto a lo esperado, la vuelta atrás es hacia un estado conocido y verificable, no una reconstrucción improvisada con la venta abierta.',
  },
  {
    icon: 'tls',
    title: 'TLS vigente en todos los subdominios',
    body:
      'Cada tienda de evento, panel de taquilla y punto de control de acceso se sirve por HTTPS con certificado vigente y renovación automática. Ninguna superficie que pida datos del comprador viaja sin cifrar.',
  },
] as const;

type PrincipleIcon = (typeof PRINCIPLES)[number]['icon'];

function IconIsolation() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <rect
        x="3.5"
        y="7"
        width="9.5"
        height="18"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <rect
        x="19"
        y="7"
        width="9.5"
        height="18"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M16 3.5v25"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeDasharray="2 3"
      />
      <path
        d="M6.5 12h3.5M6.5 16h3.5M22 12h3.5M22 16h3.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="square"
        opacity="0.7"
      />
    </svg>
  );
}

function IconRoles() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="12" cy="10.5" r="4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M4.5 25.5c0-4.1 3.4-7 7.5-7 1 0 2 .2 2.9.55"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <rect
        x="18.5"
        y="18"
        width="9.5"
        height="8"
        rx="1.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M21 18v-2.3a2.6 2.6 0 0 1 5.2 0V18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <circle cx="23.25" cy="22" r="1" fill="currentColor" />
    </svg>
  );
}

function IconInventory() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <ellipse
        cx="16"
        cy="8"
        rx="10"
        ry="3.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M6 8v15.6c0 2 4.5 3.6 10 3.6s10-1.6 10-3.6V8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M6 15.8c0 2 4.5 3.6 10 3.6s10-1.6 10-3.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity="0.75"
      />
    </svg>
  );
}

function IconBackup() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M27 16a11 11 0 1 1-3.6-8.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M27 4.5V10h-5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="11.5"
        y="13.5"
        width="9"
        height="7.5"
        rx="1.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M14 16.5h4M14 18.5h2.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="square"
        opacity="0.75"
      />
    </svg>
  );
}

function IconTls() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <rect
        x="6.5"
        y="14"
        width="19"
        height="13"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M11 14v-3.6a5 5 0 0 1 10 0V14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M16 19v3.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PrincipleIconMark({ name }: { name: PrincipleIcon }) {
  if (name === 'isolation') return <IconIsolation />;
  if (name === 'roles') return <IconRoles />;
  if (name === 'inventory') return <IconInventory />;
  if (name === 'backup') return <IconBackup />;
  return <IconTls />;
}

export function OperatingPrinciples() {
  return (
    <section
      className={styles.principles}
      aria-labelledby="garantias-operacion-heading"
    >
      <div className={styles.head}>
        <p className={styles.kicker}>Compromisos de operación</p>
        <h2 id="garantias-operacion-heading" className={styles.title}>
          Qué garantizamos en operación
        </h2>
        <p className={styles.lead}>
          Cinco criterios que se pueden verificar dentro del sistema, no
          adjetivos de folleto. Es lo que sostiene la plataforma cuando el
          evento ya está vendido y la puerta está por abrir.
        </p>
      </div>

      {/* role="list" explícito: con list-style: none, Safari/VoiceOver deja de
          anunciar la lista y se pierde el "5 elementos" al entrar. */}
      <ul className={styles.grid} role="list">
        {PRINCIPLES.map((item, index) => (
          <li key={item.title} className={styles.card}>
            <div className={styles.cardHead}>
              <span className={styles.iconWrap} aria-hidden="true">
                <PrincipleIconMark name={item.icon} />
              </span>
              <span className={styles.index} aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
            </div>
            <h3 className={styles.cardTitle}>{item.title}</h3>
            <p className={styles.cardBody}>{item.body}</p>
          </li>
        ))}
      </ul>

      <p className={styles.footnote}>
        Cualquiera de estos puntos se revisa contigo durante la implementación,
        con el sistema a la vista.
      </p>
    </section>
  );
}

export function ContactBand() {
  return (
    <section className={`${styles.band} ebt-dark`} aria-labelledby="cierre-contacto-heading">
      <div className={styles.bandInner}>
        <div className={styles.bandCopy}>
        <p className={styles.bandKicker}>Siguiente paso</p>
        <h2 id="cierre-contacto-heading" className={styles.bandTitle}>
          Hablemos antes de que abras la venta.
        </h2>
        <p className={styles.bandLead}>
          Si no somos la opción para tu evento, te lo decimos en la primera llamada.
        </p>
        <div className={styles.bandActions}>
          <Link className={styles.primary} href="/contacto">
            Hablar con nosotros
          </Link>
          <a
            className={styles.mailLink}
            href={'mailto:' + CONTACT_EMAIL}
          >
            {CONTACT_EMAIL}
          </a>
        </div>
        </div>
        <figure className={styles.bandArt}>
          <img data-blanco-negro src="/media/arte-boletos-cromo-720.webp" srcSet="/media/arte-boletos-cromo-720.webp 720w, /media/arte-boletos-cromo-1080.webp 1080w, /media/arte-boletos-cromo-1440.webp 1440w" sizes="(min-width: 62rem) 28rem, 100vw" alt="Boletos de metal cromado en abanico sobre fondo negro" width={720} height={405} loading="lazy" decoding="async" />
        </figure>
      </div>
    </section>
  );
}
