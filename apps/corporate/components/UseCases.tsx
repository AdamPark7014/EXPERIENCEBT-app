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
    title: 'Cada fecha vuelve a empezar de cero',
    scene:
      'Una productora que arma temporada: varias fechas al año, elencos y aforos distintos, y el mismo equipo montando y desmontando cada vez.',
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
    title: 'El aforo es tuyo; la venta la controla un tercero',
    scene:
      'Un teatro, foro o auditorio que renta la sala: cada semana entra un productor distinto, con su propia boletera y su propia manera de contar.',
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
    vertical: 'Feria o expo con acreditación',
    title: 'Varios días, varios perfiles y una lista que llega la noche anterior',
    scene:
      'Una feria o expo de varios días donde no todos entran igual: visitante general, expositor, prensa e invitado de negocios, cada uno con su propio derecho de paso.',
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
    title: 'El cupo no es del día: es de cada salida',
    scene:
      'Recorridos, experiencias inmersivas, catas y visitas guiadas: gente que entra en grupos, cada cierto tiempo, con un cupo que la sala no perdona.',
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

export function UseCases({ id = 'casos' }: { id?: string }) {
  const headingId = `${id}-titulo`;

  return (
    <section className={styles.section} id={id} aria-labelledby={headingId}>
      <div className={styles.inner}>
        <header className={styles.head}>
          <p className={styles.eyebrow}>Casos de uso</p>
          <h2 className={styles.headTitle} id={headingId}>
            Cuatro operaciones distintas sobre el mismo sistema
          </h2>
          <p className={styles.headLead}>
            Nadie vende igual que su vecino. Una temporada de teatro, una sala
            que se renta, una feria con acreditación y un recorrido por turnos
            tienen problemas distintos en la caja y en la puerta. Esto es lo que
            cambia en cada uno.
          </p>
        </header>

        {/* role="list" explícito: con list-style: none, Safari/VoiceOver deja
            de anunciar la lista y se pierde el "4 elementos" al entrar. */}
        <ol className={styles.list} role="list">
          {CASES.map((item, index) => (
            <li className={styles.case} key={item.id}>
              <div className={styles.rail}>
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
                    Hoy y con la plataforma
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

        <p className={styles.footnote}>
          Si tu operación no es exactamente ninguna de estas cuatro, el punto de
          partida no cambia: un solo inventario y tres superficies —tienda,
          taquilla y puerta— trabajando encima de él.
        </p>
      </div>
    </section>
  );
}

export default UseCases;
