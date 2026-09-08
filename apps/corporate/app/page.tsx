import Link from 'next/link';
import styles from './page.module.css';

const EVENTS_URL = 'https://terror.experiencebt.com.mx';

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
    title: 'Que el día del evento no dependa de la suerte',
    body:
      'Damos a productores y venues la infraestructura para vender, cobrar en puerta y controlar el acceso sobre una sola verdad: mismo inventario, mismos reportes, sin hojas de cálculo paralelas.',
  },
  {
    tag: 'Visión',
    title: 'La boletera que los organizadores eligen por control, no por alcance',
    body:
      'Ser la plataforma donde cada productora opera con su propia marca y sus propios datos, sin ceder su audiencia ni su relación con el comprador a un marketplace.',
  },
] as const;

const VALORES = [
  {
    name: 'La verdad vive en un solo lugar',
    body:
      'Si la taquilla y la venta en línea pueden contradecirse, el evento ya tiene un problema. Todo el stock sale del mismo inventario.',
  },
  {
    name: 'El cliente es dueño de su marca',
    body:
      'Cada evento se vende bajo su propia identidad y su propio dominio. No convertimos su audiencia en tráfico nuestro.',
  },
  {
    name: 'Lo que se promete, se opera',
    body:
      'No vendemos funciones que no estén corriendo. Lo que aparece en este sitio es lo que ya opera en producción.',
  },
  {
    name: 'La puerta es el momento de la verdad',
    body:
      'Una fila detenida cuesta más que cualquier función bonita. El escaneo y el aforo se diseñan para el peor momento de la noche.',
  },
  {
    name: 'Datos que sirven al organizador',
    body:
      'Los reportes son del cliente: qué se vendió, por qué canal, quién entró y a qué hora. Sin métricas de vanidad.',
  },
  {
    name: 'Discreción operativa',
    body:
      'Manejamos ventas, asistentes y dinero de terceros. El acceso se da por rol y queda registrado.',
  },
] as const;

const PROCESO = [
  {
    step: 'Alta',
    body: 'Damos de alta la organización, su marca y sus dominios: tienda, taquilla y control de acceso.',
  },
  {
    step: 'Inventario',
    body: 'Configuramos aforo, horarios o turnos, tipos de boleto y precios. El cupo se respeta en los tres canales.',
  },
  {
    step: 'Venta',
    body: 'Se abre la venta en línea y la caja en puerta. Ambas descuentan del mismo stock, en tiempo real.',
  },
  {
    step: 'Puerta',
    body: 'El día del evento: escaneo de QR, reingresos, aforo por zona y corte al cierre.',
  },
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

function HeroGraphic() {
  return (
    <div className={styles.heroVisual} aria-hidden>
      <div className={styles.heroStage}>
        <svg
          className={styles.heroSvg}
          viewBox="0 0 420 520"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="metal" x1="40" y1="20" x2="380" y2="500" gradientUnits="userSpaceOnUse">
              <stop stopColor="#e8ecf2" stopOpacity="0.98" />
              <stop offset="0.28" stopColor="#c9ccd1" stopOpacity="0.72" />
              <stop offset="0.52" stopColor="#c5ccd6" stopOpacity="0.9" />
              <stop offset="0.78" stopColor="#8f959f" stopOpacity="0.55" />
              <stop offset="1" stopColor="#7a8796" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="accentEdge" x1="36" y1="24" x2="384" y2="496" gradientUnits="userSpaceOnUse">
              <stop stopColor="#c9ccd1" stopOpacity="0.95" />
              <stop offset="0.45" stopColor="#c5ccd6" stopOpacity="0.55" />
              <stop offset="1" stopColor="#8f959f" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="fillPlane" x1="70" y1="60" x2="350" y2="460" gradientUnits="userSpaceOnUse">
              <stop stopColor="#171a22" />
              <stop offset="0.4" stopColor="#0b0c0f" />
              <stop offset="1" stopColor="#12141a" />
            </linearGradient>
            <linearGradient id="sheenSweep" x1="0" y1="0" x2="420" y2="0" gradientUnits="userSpaceOnUse">
              <stop stopColor="#c9ccd1" stopOpacity="0" />
              <stop offset="0.45" stopColor="#e8ecf2" stopOpacity="0.1" />
              <stop offset="0.5" stopColor="#c9ccd1" stopOpacity="0.22" />
              <stop offset="0.55" stopColor="#e8ecf2" stopOpacity="0.08" />
              <stop offset="1" stopColor="#c9ccd1" stopOpacity="0" />
            </linearGradient>
            <clipPath id="stageClip">
              <path d="M48 36h324v448H48z" />
            </clipPath>
          </defs>

          {/* Outer portal frame — accent catch light */}
          <path
            d="M36 24h348v472H36z"
            stroke="url(#accentEdge)"
            strokeWidth="1.5"
            opacity="0.95"
          />
          <path
            d="M52 40h316v440H52z"
            fill="url(#fillPlane)"
            stroke="rgba(139,180,201,0.35)"
            strokeWidth="1"
          />

          {/* Perspective venue lines */}
          <g clipPath="url(#stageClip)" opacity="0.6">
            <path d="M210 40v440" stroke="rgba(165,180,200,0.28)" strokeWidth="1" />
            <path d="M52 180h316" stroke="rgba(165,180,200,0.2)" strokeWidth="1" />
            <path d="M52 320h316" stroke="rgba(165,180,200,0.16)" strokeWidth="1" />
            <path
              d="M52 40L210 180L368 40"
              stroke="rgba(139,180,201,0.28)"
              strokeWidth="1"
            />
            <path
              d="M52 480L210 320L368 480"
              stroke="rgba(139,180,201,0.2)"
              strokeWidth="1"
            />
            {/* Seat / row suggestion */}
            <path
              d="M90 380c40-28 80-42 120-42s80 14 120 42"
              stroke="rgba(165,180,200,0.32)"
              strokeWidth="1.25"
            />
            <path
              d="M110 410c34-22 66-32 100-32s66 10 100 32"
              stroke="rgba(165,180,200,0.22)"
              strokeWidth="1"
            />
            <path
              d="M130 438c28-16 52-24 80-24s52 8 80 24"
              stroke="rgba(165,180,200,0.18)"
              strokeWidth="1"
            />
          </g>

          {/* Ticket perforation strip */}
          <g opacity="0.75">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <circle
                key={i}
                cx={78}
                cy={90 + i * 38}
                r="3"
                fill="none"
                stroke="rgba(139,180,201,0.5)"
                strokeWidth="1"
              />
            ))}
          </g>

          {/* Architectural BT monogram */}
          <text
            x="210"
            y="278"
            textAnchor="middle"
            className={styles.heroMonoText}
            fill="url(#metal)"
          >
            BT
          </text>

          {/* Ambient sheen overlay */}
          <rect
            className={styles.heroSheen}
            x="52"
            y="40"
            width="316"
            height="440"
            fill="url(#sheenSweep)"
          />

          {/* Corner marks */}
          <path d="M52 56h18M52 56v18" stroke="url(#accentEdge)" strokeWidth="1.75" />
          <path d="M368 56h-18M368 56v18" stroke="url(#accentEdge)" strokeWidth="1.75" />
          <path d="M52 464h18M52 464v-18" stroke="url(#accentEdge)" strokeWidth="1.75" />
          <path d="M368 464h-18M368 464v-18" stroke="url(#accentEdge)" strokeWidth="1.75" />
        </svg>
        <div className={styles.heroGlow} />
      </div>
      <p className={styles.heroCaption}>Infraestructura de operación · MX</p>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-label="EXPERIENCEBT">
        <div className={styles.heroCopy}>
          <p className={styles.brand}>
            <span className={styles.brandLead}>EXPERIENCE</span>
            <span className={styles.brandTail}>BT</span>
          </p>
          <h1 className={styles.headline}>Operación de eventos bajo control.</h1>
          <p className={styles.lead}>
            Boletera, taquilla y acceso en una infraestructura soberbia —
            pensada para productores y venues, no para vitrina de marketplace.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/contacto">
              Hablar con nosotros
            </Link>
            <Link className={styles.secondary} href="/servicios">
              Ver servicios
            </Link>
          </div>
        </div>
        <HeroGraphic />
      </section>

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

      <section className={styles.nosotros} aria-labelledby="nosotros-heading">
        <div className={styles.nosotrosText}>
          <p className={styles.sectionKicker}>Quiénes somos</p>
          <h2 id="nosotros-heading" className={styles.sectionTitle}>
            Una boletera hecha desde la puerta hacia adentro
          </h2>
          <p className={styles.nosotrosBody}>
            ExperienceBT nace de operar eventos, no de vender software. La
            plataforma resuelve lo que rompe una noche real: el stock que no
            cuadra entre la venta en línea y la caja, la fila que se detiene
            porque el escáner tarda, el reporte que llega al día siguiente
            cuando ya no sirve para decidir nada.
          </p>
          <p className={styles.nosotrosBody}>
            Somos infraestructura, no escaparate. Cada productora vende bajo su
            propia marca, en su propio dominio, con su audiencia y sus datos.
            Nosotros ponemos la boletera, la taquilla y el control de acceso
            debajo — y nos quedamos fuera de la relación con el comprador.
          </p>
          <p className={styles.nosotrosBody}>
            Operamos desde Puebla, para productoras, recintos y ferias en
            México.
          </p>
        </div>
        <div className={styles.nosotrosArt} aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/ebt-lockup.png" alt="" className={styles.nosotrosLockup} />
          <p className={styles.nosotrosArtNote}>
            Infraestructura de boletería, taquilla y acceso · México
          </p>
        </div>
      </section>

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
              <span className={styles.propositoTag}>{item.tag}</span>
              <h3 className={styles.propositoTitle}>{item.title}</h3>
              <p className={styles.propositoBody}>{item.body}</p>
            </article>
          ))}
        </div>

        <h3 className={styles.valoresHeading}>Valores</h3>
        <ul className={styles.valoresList}>
          {VALORES.map((item, i) => (
            <li key={item.name} className={styles.valor}>
              <span className={styles.valorIndex} aria-hidden>
                {String(i + 1).padStart(2, '0')}
              </span>
              <h4 className={styles.valorName}>{item.name}</h4>
              <p className={styles.valorBody}>{item.body}</p>
            </li>
          ))}
        </ul>
      </section>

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
              <span className={styles.procesoNum} aria-hidden>
                {String(i + 1).padStart(2, '0')}
              </span>
              <div>
                <h3 className={styles.procesoStep}>{item.step}</h3>
                <p className={styles.procesoBody}>{item.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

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

      <section className={styles.strip} aria-labelledby="platform-heading">
        <div className={styles.stripInner}>
          <h2 id="platform-heading" className={styles.stripTitle}>
            Casa institucional
          </h2>
          <p className={styles.stripBody}>
            El storefront de cada evento lleva su identidad. Este sitio es la
            cara corporativa: criterios claros, marca industrial y contacto
            directo con la operación ExperienceBT.
          </p>
          <div className={styles.stripActions}>
            <a className={styles.secondary} href={EVENTS_URL}>
              Cartelera activa
            </a>
            <Link className={styles.textLink} href="/contacto">
              Contacto institucional →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
