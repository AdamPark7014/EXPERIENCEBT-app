import type { Metadata } from 'next';
import Link from 'next/link';

import { ContactForm } from './ContactForm';
import styles from './page.module.css';
import { CONTACTO } from '../site';

export const metadata: Metadata = {
  title: 'Contacto',
  description:
    'Escríbenos para revisar boletera en línea, taquilla presencial y control de acceso con QR para tu evento. Equipo en Puebla, México.',
  alternates: { canonical: '/contacto' },
  openGraph: {
    type: 'website',
    locale: 'es_MX',
    url: '/contacto',
    title: 'Contacto · ExperienceBT',
    description:
      'Cuéntanos de tu operación: venta en línea, taquilla, acceso, aforo por turno y reportes. Respondemos al correo que dejes.',
  },
};

/** Lo que pasa después de enviar el formulario. Proceso, no promesas de plazo. */
const PASOS = [
  { titulo: 'Lo lee una persona', texto: 'Sin respuestas automáticas.' },
  { titulo: 'Te respondemos por correo', texto: 'Con preguntas concretas o una llamada.' },
  { titulo: 'Revisamos tu caso', texto: 'Qué servicio aplica y qué hace falta.' },
];

/** Capacidades reales de la plataforma. Nada aquí es aspiracional. */
const TEMAS = [
  'Venta de boletos en línea',
  'Taquilla presencial',
  'Control de acceso con QR',
  'Operación multi-tenant',
  'Aforo por turno',
  'Reportes de venta y acceso',
  'Cobros con Mercado Pago',
];

const asideIcon = {
  viewBox: '0 0 32 32',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.25,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

const IconCorreo = (
  <svg {...asideIcon}>
    <rect x="4" y="7" width="24" height="18" rx="3" />
    <path d="M4.5 9.5 16 18l11.5-8.5" />
  </svg>
);
const IconLugar = (
  <svg {...asideIcon}>
    <path d="M16 28s9-8.2 9-15a9 9 0 0 0-18 0c0 6.8 9 15 9 15z" />
    <circle cx="16" cy="13" r="3.2" />
  </svg>
);
const IconPasos = (
  <svg {...asideIcon}>
    <path d="M6 7h20a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H15l-6 5v-5H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" />
    <path d="M11.5 14.8l3 3 6-6.3" />
  </svg>
);

export default function ContactoPage() {
  return (
    <div className={styles.page}>
      <div className={styles.introRow}>
      <header className={styles.intro}>
          <p className={styles.kicker}>Contacto</p>
          <h1 className={styles.title}>Escríbenos y lo revisamos contigo</h1>
          <p className={styles.lead}>
            Llega directo al equipo y te respondemos por correo.
          </p>
        </header>
        <figure className={styles.introArt}>
          <img data-blanco-negro src="/media/arte-boletos-cromo-720.webp" srcSet="/media/arte-boletos-cromo-720.webp 720w, /media/arte-boletos-cromo-1080.webp 1080w, /media/arte-boletos-cromo-1440.webp 1440w" sizes="(min-width: 62rem) 26rem, 18rem" alt="Boletos de metal cromado en abanico sobre fondo negro" width={720} height={405} loading="lazy" decoding="async" />
        </figure>
      </div>

      <div className={styles.layout}>
        <section className={styles.formColumn} aria-label="Formulario de contacto">
          <ContactForm />
        </section>

        <aside className={styles.aside}>
          <section className={styles.card}>
            <span className={styles.cardIcon}>{IconCorreo}</span>
            <h2 className={styles.cardTitle}>Correo directo</h2>
            <a className={styles.email} href={`mailto:${CONTACTO.correo}`}>
              {CONTACTO.correo}
            </a>

            {/* Teléfono y WhatsApp: en México la mayoría de los organizadores
                responde antes por WhatsApp que por correo. Sin horario
                anunciado: no tenemos uno publicado que podamos sostener. */}
            <div className={styles.altChannels}>
              <p className={styles.cardText}>O por teléfono y WhatsApp:</p>
              <a
                className={styles.channel}
                href={`tel:${CONTACTO.telefonoE164}`}
              >
                {CONTACTO.telefono}
              </a>
              <a
                className={styles.channel}
                href={CONTACTO.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
              >
                Escribir por WhatsApp
                <span className={styles.channelNote}>
                  {' '}
                  (se abre en otra pestaña)
                </span>
              </a>
            </div>
          </section>

          <section className={styles.card}>
            <span className={styles.cardIcon}>{IconLugar}</span>
            <h2 className={styles.cardTitle}>Dónde estamos</h2>
            <p className={styles.location}>{CONTACTO.ciudad}</p>
          </section>

          <section className={styles.card}>
            <span className={styles.cardIcon}>{IconPasos}</span>
            <h2 className={styles.cardTitle}>Qué pasa después</h2>
            <ol className={styles.steps} role="list">
              {PASOS.map((paso, indice) => (
                <li key={paso.titulo} className={styles.step}>
                  <span className={styles.stepIndex} aria-hidden>
                    {String(indice + 1).padStart(2, '0')}
                  </span>
                  <span className={styles.stepBody}>
                    <span className={styles.stepTitle}>{paso.titulo}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      <section className={styles.closing} aria-labelledby="temas-titulo">
        <figure className={styles.figure}>
          <img
            className={styles.image}
            src="/media/sec-taquilla.jpg"
            alt="Cajera cobrando con terminal en una taquilla"
            width={1200}
            height={800}
            loading="lazy"
            decoding="async"
          />
        </figure>

        <div className={styles.closingCopy}>
          <h2 id="temas-titulo" className={styles.closingTitle}>
            Sobre qué podemos hablar
          </h2>
          <p className={styles.closingText}>
            Estas son las piezas que ya operan hoy en la plataforma. Menciona en
            tu mensaje las que te interesen y respondemos sobre eso, sin rodeos.
          </p>
          <ul className={styles.temas} role="list">
            {TEMAS.map((tema) => (
              <li key={tema} className={styles.tema}>
                {tema}
              </li>
            ))}
          </ul>
          <p className={styles.closingText}>
            ¿Prefieres ver primero cómo se separan las capas?{' '}
            <Link className={styles.closingLink} href="/servicios">
              Revisa los servicios
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
