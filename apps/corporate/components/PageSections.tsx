import styles from '@/app/page.module.css';

/**
 * Secciones de contenido que antes vivían dentro de `app/page.tsx`.
 *
 * Se extraen porque la portada llegó a 17 secciones —demasiado para una sola
 * página— y ahora se reparten entre /, /plataforma, /nosotros y /casos. Como
 * cada una se compone desde una página distinta, el JSX no puede seguir
 * incrustado en la home.
 *
 * Comparten `page.module.css` a propósito: los estilos ya existían y duplicarlos
 * por página sería la vía rápida a que se desincronicen.
 */

const PILLARS = [
  {
    title: 'Boletera',
    body: 'Venta en línea con inventario compartido, holds y entrega de boletos — una sola fuente de verdad por evento.',
    icon: 'ticket',
  },
  {
    title: 'Taquilla',
    body: 'Caja en puerta o venue alineada al canal digital. Mismo stock, mismos reportes, sin hojas paralelas.',
    icon: 'counter',
  },
  {
    title: 'Acceso',
    body: 'Validación en puerta con trazabilidad: escaneos, capacidad y operación del día bajo control del organizador.',
    icon: 'gate',
  },
] as const;

const OPS = [
  {
    claim: 'Infraestructura propia',
    detail: 'Superficies y datos bajo control ExperienceBT — sin depender de un marketplace genérico.',
  },
  {
    claim: 'Multi-tenant',
    detail: 'Cada productora y venue opera su identidad; el stock y los reportes no se mezclan entre clientes.',
  },
  {
    claim: 'Acceso en puerta',
    detail: 'Escaneo y aforo el día del evento, con la misma verdad que la boletera y la taquilla.',
  },
] as const;

/**
 * Contenido institucional. Es copy cualitativo a propósito: describe lo que la
 * plataforma hace de verdad (boletera, taquilla, acceso, multi-tenant) y evita
 * cifras —clientes atendidos, boletos vendidos, años de operación— que no
 * están verificadas. Un dato inventado en la home es el que después no se
 * puede sostener frente a un cliente.
 */

const PROPOSITO = [
  {
    tag: 'Misión',
    title: 'Que el evento no dependa de la suerte',
    body: 'Vender, cobrar y dejar entrar sobre una sola verdad.',
  },
  {
    tag: 'Visión',
    title: 'Control, no alcance',
    body: 'Cada productora con su marca, sus datos y su público.',
  },
] as const;

const VALORES = [
  { name: 'Una sola verdad', body: 'Todo sale del mismo inventario.' },
  { name: 'Tu marca primero', body: 'Tu dominio, tu identidad, tu público.' },
  { name: 'Prometer lo que opera', body: 'Solo ofrecemos lo que ya corre.' },
  { name: 'La puerta manda', body: 'Diseñado para el peor momento de la noche.' },
] as const;

const PROCESO = [
  { step: 'Alta', body: 'Tu marca y tus dominios.' },
  { step: 'Inventario', body: 'Aforo, turnos, boletos y precios.' },
  { step: 'Venta', body: 'En línea y en taquilla, mismo stock.' },
  { step: 'Puerta', body: 'Escaneo, aforo y corte al cierre.' },
] as const;

const PUBLICO = [
  {
    who: 'Productoras',
    body: 'Eventos de temporada, giras y funciones recurrentes que necesitan vender con su propia marca.',
  },
  {
    who: 'Venues y recintos',
    body: 'Espacios con aforo fijo que quieren controlar puerta y taquilla sin depender del promotor en turno.',
  },
  {
    who: 'Ferias y expos',
    body: 'Acreditación de asistentes, gafete digital y control de acceso por zonas.',
  },
  {
    who: 'Experiencias por turno',
    body: 'Recorridos con cupo por horario, donde sobrevender una franja arruina la experiencia.',
  },
] as const;

const FAQ = [
  {
    q: '¿El evento se vende bajo mi marca o bajo la de ustedes?',
    a: 'Bajo la tuya. Cada evento recibe su propio subdominio, su identidad y su tienda. ExperienceBT es la infraestructura, no la marca de cara al comprador.',
  },
  {
    q: '¿Qué pasa si se cae el internet en la puerta?',
    a: 'El escaneo está pensado para operar con latencia mínima y la taquilla cobra en efectivo sin depender de la pasarela. La prioridad es que la fila no se detenga.',
  },
  {
    q: '¿Puedo vender en línea y en puerta al mismo tiempo?',
    a: 'Sí, y es el punto: los dos canales descuentan del mismo inventario. No hay forma de sobrevender por descuadre entre una hoja y el sitio.',
  },
  {
    q: '¿Quién ve los datos de mis asistentes?',
    a: 'Tu organización. El acceso es por rol y cada cliente está aislado del resto; los reportes no se cruzan entre organizaciones.',
  },
  {
    q: '¿Cómo cobro?',
    a: 'Venta en línea con pasarela y caja en puerta para efectivo o terminal. El corte sale del mismo sistema.',
  },
] as const;

function IconTicket() {
  return (
    <svg className={styles.pillarIcon} viewBox="0 0 48 48" aria-hidden>
      <rect
        x="6"
        y="14"
        width="36"
        height="20"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="6" cy="24" r="3.5" fill="var(--ebt-bg)" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="42" cy="24" r="3.5" fill="var(--ebt-bg)" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M18 14v20M28 20h8M28 28h6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
    </svg>
  );
}

function IconCounter() {
  return (
    <svg className={styles.pillarIcon} viewBox="0 0 48 48" aria-hidden>
      <path
        d="M8 34h32M10 34V18l14-8 14 8v16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      <rect
        x="18"
        y="22"
        width="12"
        height="12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M22 28h4" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function IconGate() {
  return (
    <svg className={styles.pillarIcon} viewBox="0 0 48 48" aria-hidden>
      <path
        d="M10 38V14l14-6 14 6v24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      <path
        d="M16 38V18h16v20M24 18v12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="28" cy="28" r="1.5" fill="currentColor" />
    </svg>
  );
}

function PillarIcon({ name }: { name: (typeof PILLARS)[number]['icon'] }) {
  if (name === 'ticket') return <IconTicket />;
  if (name === 'counter') return <IconCounter />;
  return <IconGate />;
}

export function Pillars() {
  return (
    <section className={styles.pillars} aria-labelledby="pillars-heading">
      <div className={styles.sectionHead}>
        <p className={styles.sectionKicker}>Plataforma</p>
        <h2 id="pillars-heading" className={styles.sectionTitle}>
          Tres capas del día del evento
        </h2>
        <p className={styles.sectionLead}>
          Misma operación, superficies distintas. Inventario y reportes sin
          duplicar la verdad.
        </p>
      </div>
      <ul className={styles.pillarList}>
        {PILLARS.map((item, index) => (
          <li key={item.title} className={styles.pillar}>
            <div className={styles.pillarTop}>
              <PillarIcon name={item.icon} />
              <span className={styles.pillarIndex} aria-hidden>
                {String(index + 1).padStart(2, '0')}
              </span>
            </div>
            <h3 className={styles.pillarTitle}>{item.title}</h3>
            <p className={styles.pillarBody}>{item.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OpsCriteria() {
  return (
    <section className={styles.ops} aria-labelledby="ops-heading">
      <div className={styles.opsIntro}>
        <p className={styles.sectionKicker}>Cómo operamos</p>
        <h2 id="ops-heading" className={styles.sectionTitle}>
          Criterios concretos, no promesas vacías
        </h2>
      </div>
      <ul className={styles.opsList}>
        {OPS.map((item) => (
          <li key={item.claim} className={styles.opsItem}>
            <h3 className={styles.opsClaim}>{item.claim}</h3>
            <p className={styles.opsDetail}>{item.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AboutUs() {
  return (
    <section className={styles.nosotros} aria-labelledby="nosotros-heading">
      <div className={styles.nosotrosText}>
        <p className={styles.sectionKicker}>Quiénes somos</p>
        <h2 id="nosotros-heading" className={styles.sectionTitle}>
          Una boletera hecha desde la puerta hacia adentro
        </h2>
        <p className={styles.nosotrosBody}>
          Nacimos operando eventos. Por eso la plataforma resuelve lo que se
          rompe en una noche real: el stock que no cuadra, la fila que se
          detiene y el reporte que llega tarde.
        </p>
      </div>
      <figure className={styles.nosotrosPhoto}>
        <img src="/media/nosotros-operacion-720.webp" srcSet="/media/nosotros-operacion-720.webp 720w, /media/nosotros-operacion-1080.webp 1080w, /media/nosotros-operacion-1440.webp 1440w" sizes="(min-width: 56.25rem) 32rem, 100vw" alt="Mesa de operación tras bambalinas con laptop y tablet mostrando gráficas" width={720} height={480} loading="lazy" decoding="async" />
      </figure>
    </section>
  );
}

export function Purpose() {
  return (
    <section className={styles.proposito} aria-labelledby="proposito-heading">
      <div className={styles.sectionHead}>
        <p className={styles.sectionKicker}>Propósito</p>
        <h2 id="proposito-heading" className={styles.sectionTitle}>
          Para qué existimos
        </h2>
      </div>
      <div className={styles.propositoGrid}>
        {PROPOSITO.map((item) => (
          <article key={item.tag} className={styles.propositoCard}>
            <span className={styles.propositoIcon}>
              {item.tag === 'Misión' ? (
                <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="16" cy="16" r="11.5" />
                  <circle cx="16" cy="16" r="6.5" />
                  <circle cx="16" cy="16" r="1.6" />
                  <path d="M16 2v4M16 26v4M2 16h4M26 16h4" />
                </svg>
              ) : (
                <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M2.5 16S7.5 7 16 7s13.5 9 13.5 9-5 9-13.5 9S2.5 16 2.5 16z" />
                  <circle cx="16" cy="16" r="4" />
                </svg>
              )}
            </span>
            <span className={styles.propositoTag}>{item.tag}</span>
            <h3 className={styles.propositoTitle}>{item.title}</h3>
            <p className={styles.propositoBody}>{item.body}</p>
          </article>
        ))}
      </div>

      <ul className={styles.valoresChips} aria-label="Valores">
        {VALORES.map((item) => (
          <li key={item.name} className={styles.valorChip}>
            {item.name}
          </li>
        ))}
      </ul>
    </section>
  );
}

const procesoIcon = {
  viewBox: '0 0 32 32',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.25,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/* Alta, Inventario, Venta, Puerta. */
const PROCESO_ICONS = [
  <svg key="alta" {...procesoIcon}>
    <rect x="4" y="6" width="24" height="20" rx="3" />
    <circle cx="12" cy="14" r="3" />
    <path d="M7.5 21.5c.8-2.4 2.5-3.5 4.5-3.500s3.7 1.1 4.5 3.500M20 13h5M20 18h5" />
  </svg>,
  <svg key="inventario" {...procesoIcon}>
    <rect x="4" y="4" width="10" height="10" rx="2" />
    <rect x="18" y="4" width="10" height="10" rx="2" />
    <rect x="4" y="18" width="10" height="10" rx="2" />
    <rect x="18" y="18" width="10" height="10" rx="2" />
  </svg>,
  <svg key="venta" {...procesoIcon}>
    <path d="M5 8h22a2 2 0 0 1 2 2v3a3 3 0 0 0 0 6v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a3 3 0 0 0 0-6v-3a2 2 0 0 1 2-2z" />
    <path d="M20 8.500v2M20 14v4M20 21.500v2" />
  </svg>,
  <svg key="puerta" {...procesoIcon}>
    <path d="M8 28V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v22M4 28h24" />
    <path d="M19.5 16.500v.01" strokeWidth="2.2" />
  </svg>,
];

export function Process() {
  return (
    <section className={styles.proceso} aria-labelledby="proceso-heading">
      <div className={styles.sectionHead}>
        <p className={styles.sectionKicker}>Cómo trabajamos</p>
        <h2 id="proceso-heading" className={styles.sectionTitle}>
          De la primera llamada a la puerta abierta
        </h2>
      </div>
      <ol className={styles.procesoList}>
        {PROCESO.map((item, i) => (
          <li key={item.step} className={styles.procesoItem}>
            <span className={styles.procesoIcon} aria-hidden>
              {PROCESO_ICONS[i]}
            </span>
            <div>
              <h3 className={styles.procesoStep}>{item.step}</h3>
              <p className={styles.procesoBody}>{item.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Audience() {
  return (
    <section className={styles.publico} aria-labelledby="publico-heading">
      <div className={styles.sectionHead}>
        <p className={styles.sectionKicker}>Para quién</p>
        <h2 id="publico-heading" className={styles.sectionTitle}>
          Con quién trabajamos
        </h2>
      </div>
      <ul className={styles.publicoList}>
        {PUBLICO.map((item) => (
          <li key={item.who} className={styles.publicoItem}>
            <h3 className={styles.publicoWho}>{item.who}</h3>
            <p className={styles.publicoBody}>{item.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Faq() {
  return (
    <section className={styles.faq} aria-labelledby="faq-heading">
      <div className={styles.sectionHead}>
        <p className={styles.sectionKicker}>Preguntas frecuentes</p>
        <h2 id="faq-heading" className={styles.sectionTitle}>
          Lo que preguntan antes de firmar
        </h2>
      </div>
      <div className={styles.faqList}>
        {FAQ.map((item) => (
          <details key={item.q} className={styles.faqItem}>
            <summary className={styles.faqQ}>{item.q}</summary>
            <p className={styles.faqA}>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

