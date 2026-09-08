import type { ReactNode } from 'react';
import styles from './CapabilityShowcase.module.css';

/* ------------------------------------------------------------------ */
/*  Cómo se ve en operación                                            */
/* ------------------------------------------------------------------ */

type Block = {
  id: string;
  label: string;
  title: string;
  text: string;
  points: readonly string[];
  image: string;
  alt: string;
};

/**
 * Copy cualitativo a propósito. Cada punto describe algo que la plataforma
 * hace de verdad —inventario único, holds, corte por turno y vendedor,
 * cortesías con motivo, escaneo con estado, aforo por zona—. Nada de cifras,
 * testimonios, clientes ni años de operación: un dato que no se sostiene
 * frente a un cliente no debe estar en el sitio corporativo.
 */
const BLOCKS: readonly Block[] = [
  {
    id: 'venta-en-linea',
    label: 'Venta en línea',
    title: 'Un inventario, muchos puntos de venta',
    text: 'La página del evento, la taquilla y cualquier enlace que compartas leen y escriben sobre el mismo inventario. Cuando un lugar se aparta deja de estar disponible en todos lados al mismo tiempo, así que no hay dos boletos vendidos sobre el mismo asiento.',
    points: [
      'Inventario compartido entre el sitio del evento y la taquilla, sin conciliaciones manuales.',
      'Apartado temporal mientras el comprador paga: el lugar se libera solo si la compra no se concreta.',
      'Entrega del boleto por correo en cuanto el pago queda confirmado.',
      'Cortesías emitidas contra ese mismo inventario, con su motivo registrado en la orden.',
    ],
    image: '/media/sec-boletera.jpg',
    alt: 'Manos sosteniendo dos boletos de entrada.',
  },
  {
    id: 'taquilla',
    label: 'Taquilla presencial',
    title: 'La puerta también vende',
    text: 'Para quien llega sin boleto, la taquilla trabaja contra la misma disponibilidad que el sitio: cobra en efectivo o con terminal y deja registro de cada movimiento para que el corte cuadre al cerrar el turno.',
    points: [
      'Cobro en efectivo o con terminal, con el método registrado en cada venta.',
      'Corte de caja por turno y por vendedor, con el detalle de los movimientos.',
      'Reimpresión de boletos marcada como tal en el comprobante, para no confundirla con una venta nueva.',
      'Cancelaciones y devoluciones documentadas, nunca borradas del historial.',
    ],
    image: '/media/sec-taquilla.jpg',
    alt: 'Mostrador de taquilla de un recinto, con letreros luminosos de taquilla y función.',
  },
  {
    id: 'acceso',
    label: 'Control de acceso',
    title: 'Escanear, dejar pasar y saber cuánta gente hay dentro',
    text: 'En la puerta lo único que importa es la respuesta inmediata: este código sirve o no sirve. Cada escaneo queda en bitácora, de modo que al cerrar sabes por dónde entró la gente, a qué ritmo y cuántos accesos se rechazaron.',
    points: [
      'Escaneo de QR con respuesta inmediata: válido, ya utilizado o fuera de zona.',
      'Reingresos permitidos según la regla del evento, con registro de cada paso.',
      'Aforo por zona, visible mientras el evento está ocurriendo.',
      'Informe del día al cierre: escaneos, rechazos y ritmo de entrada por hora.',
    ],
    image: '/media/sec-acceso.jpg',
    alt: 'Una persona muestra en su teléfono el código QR de su boleto en la entrada.',
  },
];

export function CapabilityShowcase({ id = 'operacion' }: { id?: string }) {
  const headingId = `${id}-titulo`;

  return (
    <section className={styles.showcase} id={id} aria-labelledby={headingId}>
      <div className={styles.inner}>
        <header className={styles.head}>
          <p className={styles.eyebrow}>Cómo se ve en operación</p>
          <h2 className={styles.headTitle} id={headingId}>
            Tres momentos del mismo evento
          </h2>
          <p className={styles.headLead}>
            Vender, cobrar en puerta y dejar entrar son tres trabajos distintos
            que suelen resolverse con tres herramientas que no se hablan entre
            sí. Aquí son el mismo sistema visto desde tres lugares.
          </p>
        </header>

        <div className={styles.blocks}>
          {BLOCKS.map((block, index) => (
            <article
              key={block.id}
              className={
                index % 2 === 1
                  ? `${styles.block} ${styles.blockAlt}`
                  : styles.block
              }
            >
              <figure className={styles.figure}>
                <img
                  className={styles.image}
                  src={block.image}
                  alt={block.alt}
                  width={1200}
                  height={800}
                  loading="lazy"
                  decoding="async"
                />
              </figure>

              <div className={styles.body}>
                <p className={styles.blockLabel}>
                  <span className={styles.blockIndex} aria-hidden>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className={styles.blockRule} aria-hidden />
                  {block.label}
                </p>
                <h3 className={styles.blockTitle}>{block.title}</h3>
                <p className={styles.blockText}>{block.text}</p>
                {/* role="list" repone la semantica que Safari/VoiceOver
                    descarta cuando la lista lleva list-style: none. */}
                <ul className={styles.points} role="list">
                  {block.points.map((point) => (
                    <li className={styles.point} key={point}>
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Con qué se conecta                                                 */
/* ------------------------------------------------------------------ */

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.25,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  focusable: 'false',
  'aria-hidden': true,
} as const;

const IconPago = (
  <svg {...iconProps}>
    <rect x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="M2.5 9.75h19" />
    <rect x="15" y="13.25" width="4" height="2.5" rx="0.6" />
    <path d="M5.5 14.5h4" />
  </svg>
);

const IconQr = (
  <svg {...iconProps}>
    <rect x="3" y="3" width="6.5" height="6.5" rx="1" />
    <rect x="14.5" y="3" width="6.5" height="6.5" rx="1" />
    <rect x="3" y="14.5" width="6.5" height="6.5" rx="1" />
    <path d="M14.5 14.5h3v3h-3z" />
    <path d="M20.25 14.5H21M14.5 21H21M21 18.25V21" />
  </svg>
);

const IconCorreo = (
  <svg {...iconProps}>
    <rect x="2.5" y="4.75" width="19" height="14.5" rx="2" />
    <path d="M3.5 6.25 12 12.5l8.5-6.25" />
  </svg>
);

const IconLector = (
  <svg {...iconProps}>
    <rect x="6" y="2.5" width="12" height="19" rx="2.2" />
    <path d="M9.5 6.5v5.5M12 6.5v5.5M14.5 6.5v5.5" />
    <path d="M9.5 16.5h5" />
  </svg>
);

const IconReporte = (
  <svg {...iconProps}>
    <path d="M13.75 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8.25z" />
    <path d="M13.75 2.5v5.75h5.75" />
    <path d="M12 11.25V17" />
    <path d="m9.25 14.25 2.75 2.75 2.75-2.75" />
  </svg>
);

const IconDominio = (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3.4 9.25h17.2M3.4 14.75h17.2" />
    <path d="M12 3a13.5 13.5 0 0 1 0 18 13.5 13.5 0 0 1 0-18z" />
  </svg>
);

type Capability = {
  id: string;
  icon: ReactNode;
  title: string;
  text: string;
};

const CAPABILITIES: readonly Capability[] = [
  {
    id: 'pagos',
    icon: IconPago,
    title: 'Pagos en línea',
    text: 'Cobro con Mercado Pago desde la página del evento. El boleto se emite cuando el pago queda confirmado del lado del procesador, no cuando el navegador dice que salió bien.',
  },
  {
    id: 'qr',
    icon: IconQr,
    title: 'Boleto digital con QR firmado',
    text: 'Cada boleto lleva un código único y firmado que la puerta verifica contra el sistema. Una captura reenviada sirve una sola vez: el primero que entra la consume.',
  },
  {
    id: 'correo',
    icon: IconCorreo,
    title: 'Correo transaccional',
    text: 'Confirmación de compra y entrega del boleto por correo en automático, desde un remitente verificado y con el mismo estado que tiene la orden en el sistema.',
  },
  {
    id: 'lectores',
    icon: IconLector,
    title: 'Lectores y PDA en puerta',
    text: 'La aplicación de acceso corre en teléfono o en PDA con lector. Varias puertas escanean contra el mismo padrón al mismo tiempo sin pisarse entre ellas.',
  },
  {
    id: 'reportes',
    icon: IconReporte,
    title: 'Exportación de reportes',
    text: 'Ventas, cortes de caja y escaneos se descargan en formato de hoja de cálculo para conciliar con contabilidad, con el venue o con quien reparta la taquilla.',
  },
  {
    id: 'dominios',
    icon: IconDominio,
    title: 'Dominios y subdominios por cliente',
    text: 'Cada cliente opera bajo su propio dominio o subdominio y con su marca. La plataforma es multi-tenant: los datos de un organizador no se cruzan con los de otro.',
  },
];

export function IntegrationsGrid({ id = 'conexiones' }: { id?: string }) {
  const headingId = `${id}-titulo`;

  return (
    <section
      className={styles.integrations}
      id={id}
      aria-labelledby={headingId}
    >
      <div className={styles.inner}>
        <header className={styles.head}>
          <p className={styles.eyebrow}>Con qué se conecta</p>
          <h2 className={styles.headTitle} id={headingId}>
            Las piezas que sostienen la operación
          </h2>
          <p className={styles.headLead}>
            Nada de esto es un extra que se contrata aparte. Es lo que la
            plataforma ya hace para que un evento se venda, se cobre y se
            controle de principio a fin.
          </p>
        </header>

        {/* Idem: list-style: none borra el rol de lista en VoiceOver. */}
        <ul className={styles.grid} role="list">
          {CAPABILITIES.map((item) => (
            <li className={styles.card} key={item.id}>
              <span className={styles.cardIcon}>{item.icon}</span>
              <h3 className={styles.cardTitle}>{item.title}</h3>
              <p className={styles.cardText}>{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default CapabilityShowcase;
