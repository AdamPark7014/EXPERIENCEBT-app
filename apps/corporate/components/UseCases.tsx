import type React from 'react';
import styles from './UseCases.module.css';

/* ------------------------------------------------------------------ */
/*  Casos de uso por vertical                                          */
/* ------------------------------------------------------------------ */

/**
 * Cuatro operaciones de boletería contadas desde la caja y desde la puerta:
 * qué duele hoy, qué hace la plataforma con eso y qué superficie carga el
 * trabajo en cada caso.
 *
 * Todo lo que se afirma describe capacidades del sistema —inventario único,
 * cortesías con motivo, corte por turno y por vendedor, reingreso por regla,
 * aforo por zona, aforo por turno, reportes exportables, dominio propio por
 * cliente, cobro con Mercado Pago—. Ni un cliente, ni un logo, ni un
 * testimonio, ni una cifra de operación: en un sitio comercial, un número que
 * no se puede sostener frente a quien lo pregunta hace más daño que el hueco.
 *
 * Los escenarios son arquetipos del mercado, no clientes. Van en tercera
 * persona y sin nombres precisamente para que no se lean como casos de éxito.
 */

type Surface = {
  name: 'Tienda' | 'Taquilla' | 'Acceso';
  text: string;
};

type UseCase = {
  id: string;
  vertical: string;
  title: string;
  scene: string;
  today: string;
  platform: string;
  surfaces: readonly Surface[];
};

const CASES: readonly UseCase[] = [
  {
    id: 'productora',
    vertical: 'Productora de temporada',
    title: 'Cada fecha, desde cero',
    scene:
      'Varias fechas y aforos al año.',
    today:
      'Cada evento nace con su propia hoja de cálculo, su propio enlace de cobro y un chat donde se autorizan las cortesías. Las zonas se llaman distinto en cada fecha, los precios se capturan otra vez a mano y buena parte de lo que pasó en la puerta vive en la memoria de quien estuvo ahí. Al cerrar la temporada no hay forma honesta de comparar una fecha con otra, porque ninguna se midió igual.',
    platform:
      'Todas las fechas cuelgan del mismo catálogo, bajo el dominio de la productora. Las zonas y los precios se definen dentro del sistema y no en una hoja nueva por evento; las cortesías se emiten contra el mismo inventario, con su motivo registrado en la orden y no en un chat. Dos fechas distintas se leen con la misma estructura porque salieron de la misma base.',
    surfaces: [
      {
        name: 'Tienda',
        text: 'Página propia por evento y la temporada completa en un solo lugar, con cobro en línea por Mercado Pago y entrega del boleto por correo en cuanto el pago queda confirmado.',
      },
      {
        name: 'Taquilla',
        text: 'Los mismos vendedores y los mismos roles fecha tras fecha, con corte por turno y por vendedor en lugar de una suma a mano al final de la noche.',
      },
      {
        name: 'Acceso',
        text: 'Las reglas de reingreso y de zonas viajan con el evento, así que la puerta no se vuelve a explicar en cada montaje.',
      },
    ],
  },
  {
    id: 'recinto',
    vertical: 'Recinto con aforo fijo',
    title: 'Tu aforo, la venta de otro',
    scene:
      'Un productor distinto cada semana.',
    today:
      'El recinto responde por el aforo, por las salidas y por lo que pregunte Protección Civil, pero no ve la venta hasta que alguien le manda un archivo al día siguiente. El reparto de taquilla se concilia contra números que el inmueble no puede auditar, y la puerta se abre confiando en una lista impresa que ya no coincide con lo que se vendió esa misma tarde.',
    platform:
      'El recinto opera su propio inventario y le presta la superficie al productor en turno. El mapa de zonas del inmueble vive en el sistema, no en el archivo que trae cada quien. El aforo por zona se ve mientras la función está ocurriendo —no al día siguiente— y el reparto se exporta con el detalle de cada movimiento, así que la conversación con el productor empieza con la misma hoja para los dos.',
    surfaces: [
      {
        name: 'Tienda',
        text: 'Venta bajo el dominio del recinto, con el mapa de zonas del inmueble ya cargado y el mismo inventario que ve la taquilla.',
      },
      {
        name: 'Taquilla',
        text: 'Corte por turno y por vendedor, con efectivo y terminal registrados por separado y las reimpresiones marcadas como tales en el comprobante.',
      },
      {
        name: 'Acceso',
        text: 'Aforo por zona visible en vivo y bitácora de cada escaneo: el inmueble responde por su capacidad con registros, no con estimaciones.',
      },
    ],
  },
  {
    id: 'feria',
    vertical: 'Feria con acreditación',
    title: 'Varios días, varios perfiles',
    scene:
      'Cada perfil con su propio acceso.',
    today:
      'La acreditación se resuelve a mano: listas que llegan tarde, gafetes impresos de madrugada y personal de puerta decidiendo a ojo quién pasa a la zona de expositores. El pase de un día se usa tres, el de tres se presta entre dos personas y, al cierre, nadie puede decir cuánta gente había dentro en la hora más cargada.',
    platform:
      'Cada perfil es su propio tipo de acceso, con la zona a la que entra y la regla de reingreso que le corresponde; si la feria dura varios días, cada día tiene su propio inventario y su propio pase. Las acreditaciones se emiten como cortesías contra ese mismo inventario, con su motivo registrado, y el código de cada persona es único y firmado: si alguien reenvía su pase, lo consume el primero que llega a la puerta. Varias entradas escanean al mismo tiempo contra el mismo padrón sin pisarse.',
    surfaces: [
      {
        name: 'Acceso',
        text: 'Zona y reingreso según la regla de cada perfil, con respuesta inmediata en el lector: válido, ya utilizado o fuera de zona, y aforo visible mientras la feria está abierta.',
      },
      {
        name: 'Tienda',
        text: 'Registro y venta en línea separados por perfil, con el pase entregado por correo en cuanto el pago o la acreditación quedan confirmados.',
      },
      {
        name: 'Taquilla',
        text: 'Para el visitante que llega sin registrarse: se cobra en puerta contra la misma disponibilidad, sin abrir una lista paralela.',
      },
    ],
  },
  {
    id: 'turnos',
    vertical: 'Experiencia por turnos',
    title: 'Un cupo por salida',
    scene:
      'Grupos por horario, cupo exacto.',
    today:
      'Vendida por día, la experiencia se desborda sola: todos eligen el mismo horario, la fila termina en la banqueta y la primera salida va a medio cupo. El control se lleva en una libreta en la entrada; tarde o temprano alguien vende de más y la salida siempre es la misma, mover a esa gente a la siguiente tanda y perder el lugar dos veces.',
    platform:
      'Cada turno es su propio inventario, con su hora y su cupo. Cuando una salida se llena deja de ofrecerse en línea y en la taquilla al mismo tiempo, y el lugar se aparta mientras el comprador paga: si no concreta, vuelve a estar disponible solo. En la puerta cada boleto vale para la salida que se compró, y los reportes muestran cómo se llenó cada una, que es lo que sirve para mover la programación de la semana siguiente.',
    surfaces: [
      {
        name: 'Tienda',
        text: 'Selección de día y de turno con el cupo real de cada salida, y apartado temporal del lugar mientras se completa el pago.',
      },
      {
        name: 'Taquilla',
        text: 'En puerta solo aparecen las salidas con lugar, contra el mismo inventario que la venta en línea: no hay sobreventa que negociar después.',
      },
      {
        name: 'Acceso',
        text: 'El boleto vale para su salida y cada entrada queda registrada, así que al cierre se revisa el ritmo real y no el que se suponía.',
      },
    ],
  },
];

/* Un ícono de línea por caso (capataz: algo visual de 48 px o más por tarjeta). */
const caseIconProps = {
  viewBox: '0 0 32 32',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.25,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

const CASE_ICONS: Record<string, React.ReactNode> = {
  productora: (
    <svg {...caseIconProps}>
      <path d="M4 6h12v7a6 6 0 0 1-12 0z" />
      <path d="M7 10.5h2M11 10.5h2M7.5 15a3 3 0 0 0 5 0" />
      <path d="M16 12h12v7a6 6 0 0 1-12 0" />
      <path d="M19 16.5h2M23 16.5h2M19.5 22a3 3 0 0 1 5 0" />
    </svg>
  ),
  recinto: (
    <svg {...caseIconProps}>
      <path d="M4 27V13a12 12 0 0 1 24 0v14" />
      <path d="M2.5 27h27M9 27v-9a7 7 0 0 1 14 0v9" />
      <path d="M13 27v-5h6v5M16 6.5v3" />
    </svg>
  ),
  feria: (
    <svg {...caseIconProps}>
      <circle cx="16" cy="13" r="9" />
      <circle cx="16" cy="13" r="1.6" />
      <path d="M16 4v18M7 13h18M9.6 6.6l12.8 12.8M22.4 6.6 9.6 19.4" />
      <path d="M11 29l5-8 5 8M8.5 29h15" />
    </svg>
  ),
  turnos: (
    <svg {...caseIconProps}>
      <circle cx="16" cy="17" r="10.5" />
      <path d="M16 10.5V17l4.2 2.8M12.5 3.5h7M16 3.5v3" />
    </svg>
  ),
};
const CASE_ICON_ORDER = ['productora', 'recinto', 'feria', 'turnos'] as const;

export function UseCases({ id = 'casos' }: { id?: string }) {
  const headingId = `${id}-titulo`;

  return (
    <section className={styles.section} id={id} aria-labelledby={headingId}>
      <div className={styles.inner}>
        <div className={styles.headRow}>
          <header className={styles.head}>
            <p className={styles.eyebrow}>Por tipo de operación</p>
            <h2 className={styles.headTitle} id={headingId}>
              Cuatro operaciones, un sistema
            </h2>
          </header>
          <figure className={styles.headFigure}>
            <img src="/media/casos-arena-720.webp" srcSet="/media/casos-arena-720.webp 720w, /media/casos-arena-1080.webp 1080w, /media/casos-arena-1440.webp 1440w" sizes="(min-width: 52rem) 26rem, 100vw" alt="Arena llena de noche con haces de luz blanca sobre el escenario" width={720} height={480} loading="lazy" decoding="async" />
          </figure>
        </div>

        {/* role="list" explícito: con list-style: none, Safari/VoiceOver deja
            de anunciar la lista y se pierde el "4 elementos" al entrar. */}
        <ol className={styles.list} role="list">
          {CASES.map((item, index) => (
            <li className={styles.case} key={item.id}>
              <div className={styles.rail}>
                <span className={styles.caseIcon}>
                  {CASE_ICONS[CASE_ICON_ORDER[index] ?? 'productora']}
                </span>
                <p className={styles.meta}>
                  <span className={styles.index} aria-hidden>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className={styles.rule} aria-hidden />
                  <span className={styles.vertical}>{item.vertical}</span>
                </p>
              </div>

              <div className={styles.body}>
                <h3 className={styles.caseTitle}>{item.title}</h3>
                <p className={styles.scene}>{item.scene}</p>

                {/* Plegado: en telefono la tarjeta media casi dos pantallas
                    (capataz 12-12-2026). El detalle sigue a un toque. */}
                <details className={styles.more}>
                  <summary className={styles.moreSummary}>
                    Ver detalle
                  </summary>
                {/* Lista de definición y no dos párrafos sueltos: "Hoy" y
                    "Con la plataforma" son términos y su texto la descripción,
                    de modo que el lector de pantalla anuncia el par completo. */}
                <dl className={styles.compare}>
                  <div className={`${styles.pane} ${styles.paneNow}`}>
                    <dt className={styles.paneTerm}>Hoy</dt>
                    <dd className={styles.paneText}>{item.today}</dd>
                  </div>
                  <div className={`${styles.pane} ${styles.paneNext}`}>
                    <dt className={styles.paneTerm}>Con la plataforma</dt>
                    <dd className={styles.paneText}>{item.platform}</dd>
                  </div>
                </dl>

                <dl className={styles.surfaces}>
                  {item.surfaces.map((surface) => (
                    <div className={styles.surfaceRow} key={surface.name}>
                      <dt className={styles.surfaceTerm}>{surface.name}</dt>
                      <dd className={styles.surfaceText}>{surface.text}</dd>
                    </div>
                  ))}
                </dl>
                </details>
              </div>
            </li>
          ))}
        </ol>

      </div>
    </section>
  );
}

export default UseCases;
