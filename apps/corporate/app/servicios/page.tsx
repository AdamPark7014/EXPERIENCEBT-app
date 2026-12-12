import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Servicios',
  description:
    'Boletera en línea, taquilla presencial y control de acceso con QR. Qué incluye cada servicio, para quién es, qué hace falta para arrancar y dónde están sus límites.',
};

type Service = {
  id: string;
  label: string;
  name: string;
  lede: string;
  image: string;
  alt: string;
  includes: readonly string[];
  audience: readonly string[];
  requirements: readonly string[];
  limits: readonly string[];
};

/**
 * Copy cualitativo a propósito, igual que en la home: describe capacidades que
 * la plataforma ya opera (inventario único, apartado temporal, corte por turno
 * y vendedor, escaneo con estado, aforo por zona, Mercado Pago) y no incluye
 * cifras, clientes, testimonios ni disponibilidad prometida.
 *
 * `limits` es deliberado: decir qué NO entra evita la conversación incómoda a
 * mitad de un evento y sostiene mejor la venta que prometer todo.
 */
const SERVICES: readonly Service[] = [
  {
    id: 'boletera-en-linea',
    label: 'Boletera en línea',
    name: 'Boletera en línea',
    lede: 'Tu evento se vende desde su propia página, con tu marca y en tu dominio.',
    image: '/media/sec-boletera.jpg',
    alt: 'Mano con un teléfono que muestra un boleto con código QR frente a la entrada de un recinto',
    includes: [
      'Página del evento en tu dominio',
      'Boletos, precios y turnos a tu medida',
      'Cobro con Mercado Pago',
      'Boleto con QR firmado por correo',
      'Reportes exportables',
    ],
    audience: ['Productoras con temporada o gira', 'Recintos con aforo fijo', 'Experiencias con cupo por horario'],
    requirements: ['Aforo, boletos y precios', 'Cuenta de Mercado Pago a tu nombre', 'Logotipo, imágenes y dominio'],
    limits: ['No es marketplace: el público lo llevas tú', 'No incluye pauta ni diseño de campaña', 'No revendemos tus boletos en otras boleteras'],
  },
  {
    id: 'taquilla-presencial',
    label: 'Taquilla presencial',
    name: 'Taquilla presencial',
    lede: 'La caja en puerta vende del mismo inventario que la tienda y el corte cuadra al cierre.',
    image: '/media/sec-taquilla.jpg',
    alt: 'Cajera cobrando con terminal en una taquilla de acero y vidrio',
    includes: [
      'Venta en puerta sobre el mismo inventario',
      'Efectivo o terminal',
      'Corte por turno y por vendedor',
      'Cancelaciones con historial',
      'Usuarios por rol',
    ],
    audience: ['Público que compra el mismo día', 'Recintos con varios vendedores', 'Quien hoy usa libreta u hoja de cálculo'],
    requirements: ['Puntos de cobro y quién los opera', 'Reglas de la casa: devoluciones y cortesías', 'Equipo con conexión en la caja'],
    limits: ['Terminal e impresora corren por tu cuenta', 'El efectivo lo resguarda tu equipo', 'La caja la opera tu gente'],
  },
  {
    id: 'control-de-acceso',
    label: 'Control de acceso',
    name: 'Control de acceso',
    lede: 'Cada código se valida al momento y cada escaneo queda registrado.',
    image: '/media/sec-acceso.jpg',
    alt: 'Personal de puerta escaneando el código QR del teléfono de una asistente',
    includes: [
      'Válido, usado o fuera de zona al instante',
      'Varias puertas sobre el mismo padrón',
      'Reingresos con regla',
      'Aforo por zona en vivo',
      'Informe de accesos al cierre',
    ],
    audience: ['Eventos con cupo autorizado', 'Ferias y expos con zonas', 'Recorridos por horario'],
    requirements: ['Puertas, accesos y zonas', 'Regla de reingreso', 'Teléfono o PDA con conexión por puerta'],
    limits: ['No entregamos lectores ni PDA', 'Sin reconocimiento facial', 'No sustituye a la seguridad del recinto'],
  },
];

const BASE = [
  { title: 'Un solo inventario', body: 'Sin sobreventa entre canales.' },
  { title: 'Tu marca, tus datos', body: 'Cada cliente opera aparte.' },
  { title: 'Aforo por turno', body: 'Igual en línea que en la puerta.' },
  { title: 'Reportes exportables', body: 'Ventas, cortes y escaneos.' },
] as const;

/** Panel de especificación. `variant` sólo cambia el tratamiento visual. */
function Spec({
  title,
  items,
  variant,
}: {
  title: string;
  items: readonly string[];
  variant?: 'limits';
}) {
  return (
    <section
      className={
        variant === 'limits' ? `${styles.spec} ${styles.specLimits}` : styles.spec
      }
    >
      <h3 className={styles.specTitle}>{title}</h3>
      {/* role="list" repone la semántica que Safari/VoiceOver descarta
          cuando la lista lleva list-style: none. */}
      <ul className={styles.specList} role="list">
        {items.map((item) => (
          <li className={styles.specItem} key={item}>
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ServiciosPage() {
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <p className={styles.kicker}>Servicios</p>
        <h1 className={styles.title}>Tres servicios para el día del evento</h1>
        <p className={styles.lead}>
          Vender, cobrar en puerta y dejar entrar, sobre un solo inventario.
        </p>


        <nav className={styles.jump} aria-label="Servicios en esta página">
          <ul className={styles.jumpList} role="list">
            {SERVICES.map((service, index) => (
              <li key={service.id}>
                <a className={styles.jumpLink} href={`#${service.id}`}>
                  <span className={styles.jumpIndex} aria-hidden>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {service.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {SERVICES.map((service, index) => (
        <section
          className={styles.service}
          id={service.id}
          key={service.id}
          aria-labelledby={`${service.id}-titulo`}
        >
          <div
            className={
              index % 2 === 1 ? `${styles.top} ${styles.topAlt}` : styles.top
            }
          >
            <figure className={styles.figure}>
              <img
                className={styles.image}
                src={service.image}
                alt={service.alt}
                width={1200}
                height={800}
                /* La primera imagen puede quedar dentro del primer viewport en
                   escritorio; las otras dos nunca. */
                loading={index === 0 ? 'eager' : 'lazy'}
                decoding="async"
              />
            </figure>

            <div className={styles.lede}>
              <p className={styles.serviceLabel}>
                <span className={styles.serviceIndex} aria-hidden>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className={styles.serviceRule} aria-hidden />
                Servicio
              </p>
              <h2 className={styles.serviceName} id={`${service.id}-titulo`}>
                {service.name}
              </h2>
              <p className={styles.serviceLede}>{service.lede}</p>
            </div>
          </div>

          <div className={styles.specs}>
            <Spec title="Qué incluye" items={service.includes} />
            <Spec title="Para quién es" items={service.audience} />
            <Spec title="Para arrancar" items={service.requirements} />
            <Spec title="No incluye" items={service.limits} variant="limits" />
          </div>
        </section>
      ))}

      <section className={styles.base} aria-labelledby="base-titulo">
        <div className={styles.baseHead}>
          <p className={styles.kicker}>Base común</p>
          <h2 className={styles.baseTitle} id="base-titulo">
            Lo que comparten los tres
          </h2>
          <p className={styles.baseLead}>
            Contrátalos juntos o por etapas, sobre la misma plataforma.
          </p>
        </div>
        <ul className={styles.baseList} role="list">
          {BASE.map((item) => (
            <li className={styles.baseItem} key={item.title}>
              <h3 className={styles.baseItemTitle}>{item.title}</h3>
              <p className={styles.baseItemBody}>{item.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.cta} aria-labelledby="cta-titulo">
        <div className={styles.ctaCopy}>
          <h2 className={styles.ctaTitle} id="cta-titulo">
            Siguiente paso
          </h2>
          <p className={styles.ctaBody}>
            Cuéntanos tu evento y te decimos qué servicio aplica.
          </p>
        </div>
        <Link className={styles.ctaLink} href="/contacto">
          Ir a contacto
        </Link>
      </section>
    </div>
  );
}
