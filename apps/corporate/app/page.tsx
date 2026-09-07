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
              <stop offset="0.28" stopColor="#8bb4c9" stopOpacity="0.72" />
              <stop offset="0.52" stopColor="#c5ccd6" stopOpacity="0.9" />
              <stop offset="0.78" stopColor="#6b9bb8" stopOpacity="0.55" />
              <stop offset="1" stopColor="#7a8796" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="accentEdge" x1="36" y1="24" x2="384" y2="496" gradientUnits="userSpaceOnUse">
              <stop stopColor="#8bb4c9" stopOpacity="0.95" />
              <stop offset="0.45" stopColor="#c5ccd6" stopOpacity="0.55" />
              <stop offset="1" stopColor="#6b9bb8" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="fillPlane" x1="70" y1="60" x2="350" y2="460" gradientUnits="userSpaceOnUse">
              <stop stopColor="#171a22" />
              <stop offset="0.4" stopColor="#0b0c0f" />
              <stop offset="1" stopColor="#12141a" />
            </linearGradient>
            <linearGradient id="sheenSweep" x1="0" y1="0" x2="420" y2="0" gradientUnits="userSpaceOnUse">
              <stop stopColor="#8bb4c9" stopOpacity="0" />
              <stop offset="0.45" stopColor="#e8ecf2" stopOpacity="0.1" />
              <stop offset="0.5" stopColor="#8bb4c9" stopOpacity="0.22" />
              <stop offset="0.55" stopColor="#e8ecf2" stopOpacity="0.08" />
              <stop offset="1" stopColor="#8bb4c9" stopOpacity="0" />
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
