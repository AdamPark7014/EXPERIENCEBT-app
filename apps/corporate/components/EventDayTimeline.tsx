import styles from './EventDayTimeline.module.css';

/**
 * EventDayTimeline — la noche del evento, de la apertura de puertas al corte.
 *
 * Componente de servidor: no hay estado ni manejadores, así que no lleva
 * 'use client'. La línea de tiempo es una lista ordenada real (<ol>): el orden
 * de los momentos es información, no decoración, y así lo anuncia el lector de
 * pantalla aunque el diseño de escritorio los alterne a izquierda y derecha.
 *
 * Todo lo que se afirma aquí describe capacidades de la plataforma —aforo por
 * turno, inventario único entre canales, validación de QR en puerta, roles,
 * cobro con Mercado Pago, corte por turno de caja y reportes—. Sin cifras de
 * asistencia, sin tiempos de escaneo y sin nombres de clientes: en un sitio
 * comercial, un número que no se puede sostener frente al productor es una
 * mentira, no un argumento.
 */

type MomentIcon =
  | 'aforo'
  | 'puerta'
  | 'pico'
  | 'taquilla'
  | 'reingreso'
  | 'corte';

type Moment = {
  id: string;
  phase: string;
  title: string;
  summary: string;
  /** Lo que hace la persona dentro del recinto. */
  operator: readonly string[];
  /** Lo que hace la plataforma en ese mismo momento. */
  system: readonly string[];
  icon: MomentIcon;
};

export const MOMENTS: readonly Moment[] = [
  {
    id: 'antes-de-abrir',
    phase: 'Antes de abrir',
    title: 'Aforo y turnos ya configurados',
    summary:
      'El evento está armado en el sistema desde días antes: turnos, zonas, tipos de boleto y quién puede hacer qué.',
    operator: [
      'Define los turnos con su aforo, sus zonas y sus tipos de boleto.',
      'Da de alta al equipo de taquilla y de puerta, cada quien con su rol.',
      'Prueba un escaneo real en cada dispositivo antes de que llegue la gente.',
    ],
    system: [
      'Cierra la venta de un turno en cuanto llega a su aforo, en línea y en taquilla.',
      'Muestra a cada persona solo las pantallas que le tocan por su rol.',
      'Deja el catálogo del evento disponible en los puntos de acceso.',
    ],
    icon: 'aforo',
  },
  {
    id: 'apertura',
    phase: 'Apertura de puertas',
    title: 'Se abre el acceso',
    summary:
      'Primer boleto escaneado. De aquí en adelante cada código se resuelve en la puerta, no en una lista impresa.',
    operator: [
      'Abre los accesos y asigna a una persona por punto de control.',
      'Escanea el código del asistente desde el dispositivo de puerta.',
    ],
    system: [
      'Valida el boleto y responde una sola cosa: válido, ya usado, cancelado o de otro turno.',
      'Marca el boleto como utilizado en ese instante, para que no sirva dos veces.',
      'Registra cada validación con su puerta, su usuario y su hora.',
    ],
    icon: 'puerta',
  },
  {
    id: 'pico-de-entrada',
    phase: 'Pico de entrada',
    title: 'Todos llegan al mismo tiempo',
    summary:
      'El tramo que decide cómo se recuerda la noche. La fila avanza o la fila se queja, y no hay segunda oportunidad.',
    operator: [
      'Abre más puntos de acceso o mueve personal según cómo crece la fila.',
      'Consulta cuánta gente lleva dentro cada turno sin bajar a preguntar.',
    ],
    system: [
      'Resuelve cada acceso con una lectura y una respuesta, sin buscar nombres a mano.',
      'Suma la asistencia en vivo y la contrasta contra el aforo del turno.',
      'Separa el conteo por puerta, para ver cuál se está saturando.',
    ],
    icon: 'pico',
  },
  {
    id: 'venta-en-puerta',
    phase: 'Venta en puerta',
    title: 'Taquilla con el evento en curso',
    summary:
      'Llega quien no compró en línea. La caja vende sobre el mismo inventario que la tienda, no sobre un apartado aparte.',
    operator: [
      'Cobra en taquilla, en efectivo o con cobro digital por Mercado Pago.',
      'Entrega el boleto con su código y manda al comprador a la puerta.',
    ],
    system: [
      'Descuenta del mismo inventario que la venta en línea: no hay dos existencias que conciliar al cierre.',
      'Emite el boleto con el código listo para validarse en el acceso.',
      'Deja cada cobro asociado al turno de caja y a la persona que lo hizo.',
    ],
    icon: 'taquilla',
  },
  {
    id: 'reingresos',
    phase: 'Reingresos',
    title: 'Salidas y vueltas a entrar',
    summary:
      'Quien sale al estacionamiento, a fumar o a la calle y regresa. Es el punto por donde se cuela quien no pagó.',
    operator: [
      'Marca la salida del asistente en el punto de acceso.',
      'Autoriza el reingreso escaneando otra vez el mismo boleto.',
    ],
    system: [
      'Distingue un reingreso autorizado de un segundo intento con un boleto ya utilizado.',
      'Guarda la traza completa: cada entrada y cada salida con su hora.',
      'Mantiene el conteo de aforo correcto mientras la gente entra y sale.',
    ],
    icon: 'reingreso',
  },
  {
    id: 'cierre-y-corte',
    phase: 'Cierre y corte',
    title: 'Se cierra la caja y el evento',
    summary:
      'Cuando termina la función, el número ya está. No se arma al día siguiente con notas sueltas y capturas de pantalla.',
    operator: [
      'Cierra la venta en puerta y cierra el turno de caja.',
      'Cuenta el efectivo contra lo que declara el sistema.',
    ],
    system: [
      'Cierra el turno con el desglose por método de pago y por cajero.',
      'Consolida la asistencia por turno y por puerta frente a lo vendido.',
      'Deja el reporte del evento disponible para consultarlo y descargarlo.',
    ],
    icon: 'corte',
  },
];

/* ── Marcas de cada momento ──────────────────────────────────────────
   Trazo de 1.4 y sin relleno, como el resto del sitio: sobre negro, una
   silueta sólida pesa de más junto al texto en plata. */

function IconAforo() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M5 23a11.5 11.5 0 1 1 22 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M16 23l6-6.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="16" cy="23" r="1.5" fill="currentColor" />
      <path
        d="M6.5 17.5h2M23.5 17.5h2M16 11.5v-2"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

function IconPuerta() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M18.5 4.5H24A1.5 1.5 0 0 1 25.5 6v20a1.5 1.5 0 0 1-1.5 1.5h-5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M6 16h10.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M12.5 11.5 17 16l-4.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconPico() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M4.5 26.5h23"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M8 26.5v-5M14 26.5v-10M20 26.5v-14.5M26 26.5v-7.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M6.5 12 12 8.5l5 3.5L26 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.6"
      />
    </svg>
  );
}

function IconTaquilla() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M4.5 10.5A1.5 1.5 0 0 1 6 9h20a1.5 1.5 0 0 1 1.5 1.5v3a2.5 2.5 0 0 0 0 5v3a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5v-3a2.5 2.5 0 0 0 0-5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 13v6"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeDasharray="1.5 2.5"
      />
      <path
        d="M17.5 13.5h4M17.5 18.5h4"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

function IconReingreso() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M16 4.5v23"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeDasharray="2 3"
        opacity="0.65"
      />
      <path
        d="M12.5 11H4.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M8 6.5 3.5 11 8 15.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 21h8"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M24 16.5 28.5 21 24 25.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconCorte() {
  return (
    <svg className={styles.icon} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M7.5 4.5h17v21.8l-2.85-1.9-2.85 1.9-2.8-1.9-2.85 1.9-2.85-1.9-2.8 1.9z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 11h9M11.5 15h9M11.5 19h5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.75"
      />
    </svg>
  );
}

export function MomentIconMark({ name }: { name: MomentIcon }) {
  if (name === 'aforo') return <IconAforo />;
  if (name === 'puerta') return <IconPuerta />;
  if (name === 'pico') return <IconPico />;
  if (name === 'taquilla') return <IconTaquilla />;
  if (name === 'reingreso') return <IconReingreso />;
  return <IconCorte />;
}

/** Palomita: lo que hace la persona. */
function BulletOperator() {
  return (
    <svg className={styles.bullet} viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Diana: lo que hace la plataforma. */
function BulletSystem() {
  return (
    <svg className={styles.bullet} viewBox="0 0 16 16" aria-hidden="true">
      <circle
        cx="8"
        cy="8"
        r="4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <circle cx="8" cy="8" r="1.5" fill="currentColor" />
    </svg>
  );
}

function Lane({
  kind,
  labelId,
  label,
  items,
}: {
  kind: 'operator' | 'system';
  labelId: string;
  label: string;
  items: readonly string[];
}) {
  const isOperator = kind === 'operator';

  return (
    <div className={isOperator ? styles.laneOperator : styles.laneSystem}>
      {/* El rótulo va como <p> y no como encabezado: son doce rótulos en la
          sección y meterlos al esquema de títulos llenaría de ruido la
          navegación por encabezados. El aria-labelledby conserva la relación
          entre el rótulo y su lista. */}
      <p className={styles.laneLabel} id={labelId}>
        {label}
      </p>
      {/* role="list" explícito: con list-style: none, VoiceOver deja de
          anunciar la lista y se pierde la cuenta de elementos. */}
      <ul className={styles.laneList} role="list" aria-labelledby={labelId}>
        {items.map((item) => (
          <li key={item} className={styles.laneItem}>
            <span className={styles.bulletWrap} aria-hidden="true">
              {isOperator ? <BulletOperator /> : <BulletSystem />}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EventDayTimeline({ id = 'noche-del-evento' }: { id?: string }) {
  return (
    <section
      id={id}
      className={styles.section}
      aria-labelledby="noche-del-evento-heading"
    >
      <div className={styles.inner}>
        <div className={styles.head}>
          <div className={styles.headText}>
            <p className={styles.eyebrow}>La noche del evento</p>
            <h2 id="noche-del-evento-heading" className={styles.headTitle}>
              De la apertura de puertas al corte de caja
            </h2>
            <p className={styles.headLead}>
              Seis momentos de una función y, en cada uno, dos cosas ocurriendo
              a la vez: lo que hace tu equipo en el recinto y lo que hace la
              plataforma por debajo. Así se ve una noche operada con inventario
              único y control de acceso propio.
            </p>
          </div>

          <figure className={styles.headFigure}>
            <img
              className={styles.headImage}
              src="/media/sec-acceso.jpg"
              alt="Boleto digital con código QR atravesado por la línea de luz de un lector de acceso."
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
            />
          </figure>
        </div>

        {/* <ol> y no <ul>: la secuencia es el contenido de esta sección. */}
        <ol className={styles.timeline}>
          {MOMENTS.map((moment, index) => (
            <li key={moment.id} className={styles.moment}>
              <span className={styles.marker} aria-hidden="true">
                <span className={styles.markerDot}>
                  <MomentIconMark name={moment.icon} />
                </span>
              </span>

              <p className={styles.phase}>
                <span className={styles.phaseIndex} aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className={styles.phaseName}>{moment.phase}</span>
              </p>

              <div className={styles.card}>
                <h3 className={styles.cardTitle}>{moment.title}</h3>
                <p className={styles.cardSummary}>{moment.summary}</p>

                <details className={styles.more}>
                  <summary className={styles.moreSummary}>Qué hace el operador y qué hace el sistema</summary>
                <div className={styles.lanes}>
                  <Lane
                    kind="operator"
                    labelId={'lane-operador-' + moment.id}
                    label="El operador"
                    items={moment.operator}
                  />
                  <Lane
                    kind="system"
                    labelId={'lane-sistema-' + moment.id}
                    label="El sistema"
                    items={moment.system}
                  />
                </div>
                </details>
              </div>
            </li>
          ))}
        </ol>

        <p className={styles.footnote}>
          Si tu operación tiene un momento que aquí no aparece —cortesías de
          última hora, acreditaciones, accesos separados por zona— lo revisamos
          contigo, con el sistema a la vista, antes de que abras la venta.
        </p>
      </div>
    </section>
  );
}

export default EventDayTimeline;
