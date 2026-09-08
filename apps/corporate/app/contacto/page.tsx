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
  {
    titulo: 'Lo lee una persona',
    texto:
      'Tu mensaje llega al equipo de ExperienceBT tal como lo escribiste. No hay respuesta automática ni un formulario que se pierda en un buzón sin dueño.',
  },
  {
    titulo: 'Te respondemos por correo',
    texto:
      'La respuesta va a la dirección que dejaste, con preguntas concretas si nos falta contexto o con una propuesta de llamada si el caso lo pide.',
  },
  {
    titulo: 'Revisamos tu caso sobre la plataforma',
    texto:
      'Vemos qué parte te sirve —venta en línea, taquilla, acceso o todo junto—, cómo quedaría la configuración y qué haría falta de tu lado.',
  },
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

export default function ContactoPage() {
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <p className={styles.kicker}>Contacto</p>
        <h1 className={styles.title}>Escríbenos y lo revisamos contigo</h1>
        <p className={styles.lead}>
          Boletera en línea, taquilla presencial y control de acceso con QR bajo
          una misma operación. Si estás evaluando cómo vender y validar los
          boletos de tu evento, este formulario es el camino directo: llega al
          equipo y se responde por correo.
        </p>
      </header>

      <div className={styles.layout}>
        <section className={styles.formColumn} aria-label="Formulario de contacto">
          <ContactForm />
        </section>

        <aside className={styles.aside}>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Correo directo</h2>
            <p className={styles.cardText}>
              Si prefieres escribir desde tu propio cliente de correo, o quieres
              adjuntar algo, esta es la misma bandeja:
            </p>
            <a className={styles.email} href={`mailto:${CONTACTO.correo}`}>
              {CONTACTO.correo}
            </a>

            {/* Teléfono y WhatsApp: en México la mayoría de los organizadores
                responde antes por WhatsApp que por correo. Sin horario
                anunciado: no tenemos uno publicado que podamos sostener. */}
            <div className={styles.altChannels}>
              <p className={styles.cardText}>También por teléfono o WhatsApp:</p>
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
            <h2 className={styles.cardTitle}>Dónde estamos</h2>
            <p className={styles.location}>{CONTACTO.ciudad}</p>
            <p className={styles.cardText}>
              Desde aquí opera el equipo. Para acordar una llamada o una visita,
              lo cuadramos por correo después de tu mensaje.
            </p>
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Qué pasa después</h2>
            <ol className={styles.steps} role="list">
              {PASOS.map((paso, indice) => (
                <li key={paso.titulo} className={styles.step}>
                  <span className={styles.stepIndex} aria-hidden>
                    {String(indice + 1).padStart(2, '0')}
                  </span>
                  <span className={styles.stepBody}>
                    <span className={styles.stepTitle}>{paso.titulo}</span>
                    <span className={styles.stepText}>{paso.texto}</span>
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
            alt="Ilustración de un mostrador de taquilla: una impresora emite un boleto junto a una pantalla de venta iluminada."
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
