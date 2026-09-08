import styles from './Comparison.module.css';

/**
 * Comparativa: marketplace de boletos frente a infraestructura propia.
 *
 * Criterio editorial: la comparación tiene que sostenerse frente a alguien que
 * ya vende en un marketplace y lo conoce mejor que nosotros. Por eso dos de las
 * ocho filas le dan la razón al marketplace —alcance y puesta en marcha— y en
 * ninguna se afirma un dato que no podamos sostener: sin porcentajes de
 * comisión, sin nombres de plataformas, sin cifras de venta. Lo que se compara
 * son capacidades verificables del producto (venta en línea, taquilla sobre el
 * mismo inventario, control de acceso por QR, aforo por turno, reportes, cobro
 * por Mercado Pago) contra el modelo de negocio de un marketplace, que es
 * público y no necesita adjetivos.
 */

type Edge = 'marketplace' | 'depends';

type Row = {
  criterion: string;
  marketplace: string;
  own: string;
  /** Solo se marca cuando la ventaja NO es nuestra: ese es el punto de la tabla. */
  edge?: Edge;
};

const ROWS: readonly Row[] = [
  {
    criterion: 'De quién es la audiencia',
    marketplace:
      'Del marketplace. El comprador llega a un catálogo, no a ti, y la siguiente vez que entre verá recomendaciones de otros eventos, incluidos los que compiten con el tuyo la misma noche.',
    own: 'Tuya. La tienda vive en tu dominio y quien entra a comprar no encuentra otro cartel en el camino a la caja.',
  },
  {
    criterion: 'Alcance y descubrimiento',
    marketplace:
      'Aquí el marketplace lleva ventaja y no tiene caso negarlo: ya tiene tráfico propio y posicionamiento en buscadores. Un evento sin público construido puede vender ahí sin gastar en difusión.',
    own: 'No trae público de regalo. Vendes a quien tú llevas: redes, base de correo, taquilla, prensa, comunidad del recinto. Si esa audiencia todavía no existe, hay que construirla.',
    edge: 'marketplace',
  },
  {
    criterion: 'Bajo qué marca se vende',
    marketplace:
      'Bajo la del marketplace. Tu evento es una ficha dentro de su catálogo y el correo de confirmación llega con el nombre de la plataforma.',
    own: 'Bajo la tuya. Dominio, identidad y nombre del recinto o de la productora en toda la compra. Cada organización opera su propio espacio, aunque la plataforma sea la misma.',
  },
  {
    criterion: 'Quién posee los datos del comprador',
    marketplace:
      'La plataforma. Lo habitual es recibir reportes agregados de la venta; el correo y el teléfono de quien compró pertenecen al marketplace, no a quien organiza.',
    own: 'Tú. Los datos de compra quedan en tu base y los reportes salen por evento, canal y fecha. Con la propiedad viene la obligación: el aviso de privacidad y el trato de esos datos corren por tu cuenta.',
  },
  {
    criterion: 'Quién controla el precio y los cargos',
    marketplace:
      'Tú fijas el precio base; el cargo por servicio lo define la plataforma y el comprador lo ve pegado a tu precio. Cambios, reembolsos y plazos de dispersión siguen la política del marketplace.',
    own: 'Tú defines precio, cargos, cortesías y descuentos. El cobro entra por Mercado Pago a la cuenta de quien organiza, y las reglas de cambio o devolución las pone quien organiza.',
  },
  {
    criterion: 'Qué pasa con la taquilla presencial',
    marketplace:
      'Queda fuera. La venta en puerta se resuelve por separado —efectivo, una terminal suelta, boletos impresos— y al cierre hay que conciliar a mano dos inventarios que nunca se hablaron.',
    own: 'Es el mismo sistema. La caja descuenta del mismo inventario que la venta en línea: un lugar vendido en taquilla deja de estar disponible en el sitio en ese momento, sin conciliación posterior.',
  },
  {
    criterion: 'Qué pasa el día del evento, en la puerta',
    marketplace:
      'Depende de lo que preste la plataforma. Cuando el control es una lista impresa o un PDF, la validación queda a criterio del portero y los boletos repetidos se descubren cuando ya entraron.',
    own: 'Lectura de QR contra ese mismo inventario: el boleto se marca usado en el primer escaneo y el segundo intento se rechaza en la puerta. Aforo por turno para escalonar entradas y conteo de accesos en vivo.',
  },
  {
    criterion: 'Qué cuesta ponerlo en marcha',
    marketplace:
      'Publicar es llenar un formulario. Para una fecha única y pequeña ese es el camino corto, y decir lo contrario sería vender humo.',
    own: 'Hay una configuración inicial real: recinto, zonas, precios, roles del equipo y una prueba de acceso antes de abrir. Rinde cuando hay recurrencia —temporada, varias fechas, varios recintos— no en un evento aislado.',
    edge: 'depends',
  },
];

const EDGE_LABEL: Record<Edge, string> = {
  marketplace: 'Aquí gana el marketplace',
  depends: 'Depende del caso',
};

export function Comparison() {
  return (
    <section className={styles.section} aria-labelledby="comparativa-titulo">
      <div className={styles.inner}>
        {/* <div> y no <header>: un <header> aquí puede exponerse como landmark
            "banner" y competir con el encabezado real del sitio. */}
        <div className={styles.head}>
          <p className={styles.kicker}>Cómo comparar</p>
          <h2 id="comparativa-titulo" className={styles.title}>
            Marketplace de boletos frente a infraestructura propia
          </h2>
          <p className={styles.lead}>
            Son dos modelos distintos, no uno bueno y uno malo. El marketplace te
            renta su audiencia; la infraestructura propia te deja construir la
            tuya. Abajo está dónde cae cada diferencia, incluidas las dos en las
            que el marketplace es la mejor opción.
          </p>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table} role="table">
            <caption className={styles.caption}>
              Comparación criterio por criterio entre vender a través de un
              marketplace de boletos y operar sobre infraestructura propia con
              ExperienceBT.
            </caption>

            <thead className={styles.thead} role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col" className={styles.colCriterion}>
                  Criterio
                </th>
                <th role="columnheader" scope="col" className={styles.colMarket}>
                  Marketplace de boletos
                </th>
                <th role="columnheader" scope="col" className={styles.colOwn}>
                  Infraestructura propia
                  <span className={styles.colOwnBrand}>ExperienceBT</span>
                </th>
              </tr>
            </thead>

            <tbody className={styles.tbody} role="rowgroup">
              {ROWS.map((row) => (
                <tr key={row.criterion} className={styles.row} role="row">
                  <th role="rowheader" scope="row" className={styles.criterion}>
                    <span className={styles.criterionText}>{row.criterion}</span>
                    {row.edge ? (
                      <span className={styles.edge} data-edge={row.edge}>
                        {EDGE_LABEL[row.edge]}
                      </span>
                    ) : null}
                  </th>

                  <td role="cell" className={styles.cellMarket}>
                    {/* El rótulo solo se muestra en móvil, donde el encabezado
                        de columna está oculto; en escritorio lo aporta el thead. */}
                    <span className={styles.cellLabel}>Marketplace de boletos</span>
                    <p className={styles.cellText}>{row.marketplace}</p>
                  </td>

                  <td role="cell" className={styles.cellOwn}>
                    <span className={styles.cellLabel}>
                      Infraestructura propia · ExperienceBT
                    </span>
                    <p className={styles.cellText}>{row.own}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className={styles.note}>
          Los dos modelos no se excluyen. Un marketplace puede seguir sirviendo
          como difusión para llenar una fecha mientras la venta principal, la
          taquilla y el control en la puerta corren sobre tu propia
          infraestructura. Lo que cambia es de quién es la relación con el
          comprador cuando el evento termina.
        </p>
      </div>
    </section>
  );
}

export default Comparison;
