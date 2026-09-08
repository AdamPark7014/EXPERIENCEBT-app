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
    lede: 'Tu evento se vende desde su propia página, con tu marca y en tu dominio. El inventario es uno solo: lo que se aparta o se vende en línea deja de estar disponible en la taquilla en el mismo momento, así que no hay dos boletos sobre el mismo lugar.',
    image: '/media/sec-boletera.jpg',
    alt: 'Pantalla de venta en línea con la disponibilidad y los tipos de boleto de un evento',
    includes: [
      'Página de evento con tu identidad, en tu dominio o subdominio.',
      'Tipos de boleto, precios, fechas y turnos configurables por evento.',
      'Apartado temporal del lugar mientras el comprador termina de pagar: se libera solo si la compra no se concreta.',
      'Cobro en línea con Mercado Pago. El boleto se emite cuando el pago queda confirmado del lado del procesador.',
      'Entrega por correo con un QR único y firmado por boleto.',
      'Cortesías emitidas contra ese mismo inventario, con su motivo registrado en la orden.',
      'Reportes de venta por evento, tipo de boleto y canal, exportables a hoja de cálculo.',
    ],
    audience: [
      'Productoras que venden funciones, giras o temporadas bajo su propia marca.',
      'Recintos con aforo fijo que quieren vender directo, sin ceder la relación con su público.',
      'Experiencias con cupo por horario, donde sobrevender un turno arruina la visita.',
    ],
    requirements: [
      'El aforo o el cupo por turno, los tipos de boleto y sus precios.',
      'Una cuenta de Mercado Pago a nombre de tu organización para recibir los pagos en línea.',
      'Logotipo, imágenes del evento y los textos que van en la página.',
      'El dominio o subdominio donde quieres que viva la tienda.',
    ],
    limits: [
      'No es un marketplace: no promovemos tu evento ni te llevamos público. La audiencia sigue siendo tuya.',
      'No incluye pauta, diseño gráfico ni producción de contenido para la campaña.',
      'El cobro en línea se procesa con Mercado Pago; cualquier otro procesador se evalúa aparte y no viene resuelto.',
      'No revendemos ni distribuimos tus boletos en otras boleteras.',
    ],
  },
  {
    id: 'taquilla-presencial',
    label: 'Taquilla presencial',
    name: 'Taquilla presencial',
    lede: 'Para quien llega sin boleto. La caja en puerta trabaja contra la misma disponibilidad que el sitio, cobra en efectivo o con terminal y deja registro de cada movimiento para que el corte cuadre al cerrar el turno.',
    image: '/media/sec-taquilla.jpg',
    alt: 'Punto de taquilla presencial durante el cobro en la entrada de un recinto',
    includes: [
      'Punto de venta en puerta sobre el mismo inventario que la venta en línea.',
      'Cobro en efectivo o con terminal, con el método registrado en cada venta.',
      'Corte de caja por turno y por vendedor, con el detalle de los movimientos.',
      'Reimpresión marcada como tal en el comprobante, para no confundirla con una venta nueva.',
      'Cancelaciones y devoluciones documentadas: quedan en el historial, no se borran.',
      'Usuarios por rol: quién puede vender, quién puede cancelar y quién cierra el turno.',
    ],
    audience: [
      'Eventos donde una parte del público compra en la puerta el mismo día.',
      'Recintos con taquilla propia y varios vendedores por función.',
      'Operaciones que hoy llevan la venta en puerta en libreta o en hoja de cálculo.',
    ],
    requirements: [
      'Cuántos puntos de cobro habrá y quién opera cada uno.',
      'El personal de taquilla, para darlo de alta con su rol y su usuario.',
      'Las reglas de la casa: si hay devoluciones, cortesías o precio en puerta distinto al de línea.',
      'Equipo en el punto de venta —computadora, tableta o teléfono— con conexión.',
    ],
    limits: [
      'No entregamos el hardware: terminal bancaria, impresora de boletos y equipo de caja corren por tu cuenta.',
      'No contratamos ni operamos la terminal bancaria; ese contrato es tuyo con tu banco.',
      'No custodiamos el efectivo. El sistema registra el movimiento; el dinero lo resguarda tu equipo.',
      'No ponemos personal de taquilla: la caja la opera tu gente.',
    ],
  },
  {
    id: 'control-de-acceso',
    label: 'Control de acceso',
    name: 'Control de acceso',
    lede: 'En la puerta importa una sola respuesta: este código sirve o no sirve. Cada escaneo queda en bitácora, así que al cerrar sabes por dónde entró la gente, a qué ritmo y cuántos accesos se rechazaron.',
    image: '/media/sec-acceso.jpg',
    alt: 'Personal de puerta escaneando el código QR de un boleto para dar acceso al evento',
    includes: [
      'Escaneo de QR con respuesta inmediata: válido, ya utilizado o fuera de zona.',
      'Varias puertas escaneando contra el mismo padrón al mismo tiempo, sin pisarse entre ellas.',
      'Reingresos según la regla del evento, con registro de cada paso.',
      'Aforo por zona y por turno, visible mientras el evento está ocurriendo.',
      'Informe al cierre: escaneos, rechazos y ritmo de entrada por hora.',
      'Acceso por rol, con cada movimiento asociado a quién lo hizo.',
    ],
    audience: [
      'Eventos con aforo que deben respetar el cupo autorizado.',
      'Ferias y expos que acreditan asistentes y separan zonas.',
      'Recorridos y experiencias con entrada por horario.',
    ],
    requirements: [
      'Cuántas puertas y accesos habrá, y si el recinto tiene zonas separadas.',
      'La regla de reingreso: si se permite y bajo qué condición.',
      'Teléfonos o PDA con cámara o lector en cada punto de escaneo.',
      'Conexión a internet en la puerta.',
    ],
    limits: [
      'No entregamos lectores ni PDA; la aplicación corre en el equipo que ya tengas o consigas.',
      'No hacemos reconocimiento facial ni identificación biométrica: se valida el boleto, no a la persona.',
      'No sustituye al personal de puerta ni a la seguridad del recinto.',
      'No opera torniquetes ni plumas de estacionamiento.',
    ],
  },
];

const BASE = [
  {
    title: 'Un solo inventario',
    body: 'Los tres servicios leen y escriben sobre la misma disponibilidad. No hay forma de sobrevender por descuadre entre una hoja y el sitio.',
  },
  {
    title: 'Multi-tenant',
    body: 'Cada organización opera con su marca y sus datos aislados. Los reportes de un cliente no se cruzan con los de otro.',
  },
  {
    title: 'Aforo por turno',
    body: 'El cupo se define por horario o franja y se respeta igual en la venta en línea que en la puerta.',
  },
  {
    title: 'Reportes exportables',
    body: 'Ventas, cortes de caja y escaneos se descargan en hoja de cálculo para conciliar con contabilidad o con el recinto.',
  },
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
          Vender, cobrar en puerta y dejar entrar son tres trabajos distintos
          que suelen resolverse con tres herramientas que no se hablan entre sí.
          Aquí son el mismo sistema visto desde tres lugares, sobre un
          inventario único.
        </p>
        <p className={styles.leadNote}>
          De cada uno decimos lo mismo: qué incluye, para quién es, qué
          necesitamos de tu lado para arrancar y qué queda fuera.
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
            <Spec title="Qué necesitamos para arrancar" items={service.requirements} />
            <Spec title="Qué no incluye" items={service.limits} variant="limits" />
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
            Los tres servicios corren sobre la misma plataforma, así que se
            pueden contratar juntos o por etapas sin cambiar de sistema a medio
            camino.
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
            Cuéntanos qué tipo de evento operas, el aforo con el que trabajas y
            por dónde vendes hoy. Con eso te decimos qué servicio aplica y qué
            haría falta para arrancar.
          </p>
        </div>
        <Link className={styles.ctaLink} href="/contacto">
          Ir a contacto
        </Link>
      </section>
    </div>
  );
}
