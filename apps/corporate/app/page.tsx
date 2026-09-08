import { HeroCarousel } from '@/components/HeroCarousel';
import { CapabilityShowcase, IntegrationsGrid } from '@/components/CapabilityShowcase';
import { OperatingPrinciples, ContactBand } from '@/components/TrustBlocks';
import { UseCases } from '@/components/UseCases';
import { Comparison } from '@/components/Comparison';
import { EventDayTimeline } from '@/components/EventDayTimeline';
import { SecurityDetail } from '@/components/SecurityDetail';
import { Coverage } from '@/components/Coverage';
import styles from './page.module.css';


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

export default function HomePage() {
  return (
    <div className={styles.page}>
      {/* El hero fijo pasó a carrusel: tres mensajes en vez de uno. */}
      <HeroCarousel />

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

      <CapabilityShowcase />

      <EventDayTimeline />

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

      <Comparison />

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

      <IntegrationsGrid />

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

      <UseCases />

      <OperatingPrinciples />

      <SecurityDetail />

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

      <Coverage />

      <ContactBand />
    </div>
  );
}
