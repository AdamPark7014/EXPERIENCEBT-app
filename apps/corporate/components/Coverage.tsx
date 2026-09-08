import styles from './Coverage.module.css';

/**
 * Coverage — dónde operamos.
 *
 * Reglas que gobiernan este componente:
 *  · El único punto marcado en el mapa es Puebla, que es donde está el equipo.
 *    No se marcan ciudades donde no hemos operado, ni se dibujan rutas, arcos
 *    o "zonas de cobertura": serían una afirmación falsa en un sitio comercial.
 *  · No hay cifras. Ni eventos atendidos, ni estados alcanzados, ni tiempos de
 *    respuesta. Lo que se describe es la logística real: base en Puebla,
 *    traslado a la sede cuando el montaje lo pide, y operación remota porque
 *    la plataforma es web.
 *
 * La silueta es una referencia estilizada de la República Mexicana, trazada a
 * partir de coordenadas reales con una proyección equirectangular ajustada al
 * paralelo 23 N. No pretende precisión cartográfica y no debe usarse como tal.
 */

const MEXICO_PATH =
  'M46.7 32.2 C39.7 35.7 54.9 42.6 57.9 48.7 C60.9 54.8 62.3 61.1 65 68.8 ' +
  'C67.7 76.5 69.8 85 73.9 94.7 C78 104.5 86.5 118.8 89.5 127.3 C92.5 135.8 ' +
  '88.4 141.3 91.7 145.5 C95 149.7 104 148.3 109.6 152.7 C115.2 157.1 117.8 ' +
  '165.8 125.2 172.1 C132.6 178.3 148.5 181.5 154.1 190.2 C159.7 198.9 153.8 ' +
  '214.2 158.6 224.1 C163.4 234 175.7 243.3 183.1 249.5 C190.5 255.8 198.9 ' +
  '258.9 203.1 261.6 C207.3 264.3 207.4 266.9 208 265.7 C208.6 264.5 208.1 ' +
  '259.5 206.5 254.4 C204.9 249.3 200.6 240.8 198.2 235 C195.8 229.2 195.8 ' +
  '226.8 192 219.3 C188.2 211.8 181.5 200.4 175.3 190.2 C169.1 179.9 161.3 ' +
  '167.5 154.8 157.8 C148.3 148.1 141.1 138.9 136.3 132.2 C131.6 125.5 130.4 ' +
  '124.5 126.3 117.6 C122.2 110.7 116.5 99.2 111.8 91 C107 82.8 100.4 75 97.8 ' +
  '68.5 C95.2 62 92.4 52.9 96.2 51.8 C100 50.7 112.2 55.5 120.7 62 C129.2 ' +
  '68.5 139.2 81.3 147.4 91 C155.6 100.7 163.4 111.2 169.7 120.1 C176 129 179 ' +
  '135 185.3 144.3 C191.6 153.6 200.7 166.4 207.6 175.7 C214.5 185 220.2 ' +
  '193.8 226.5 199.9 C232.8 206 238.2 206.3 245.4 212 C252.6 217.7 263.2 ' +
  '226.1 269.9 233.8 C276.6 241.5 279.9 249.5 285.5 258 C291.1 266.5 299.3 ' +
  '277.8 303.4 284.6 C307.5 291.5 308.7 293.1 310 299.1 C311.3 305.2 309.7 ' +
  '314.4 311.2 320.9 C312.7 327.4 315.5 331.6 319 337.9 C322.5 344.1 326 ' +
  '352.5 332.3 358.4 C338.6 364.3 349 368.6 356.8 373 C364.6 377.4 370.9 ' +
  '380.5 379.1 385.1 C387.3 389.7 397.3 396.4 405.8 400.8 C414.3 405.2 421.4 ' +
  '407.7 430.3 411.7 C439.2 415.7 448.8 421 459.3 425 C469.8 429 483.4 433.4 ' +
  '493.4 435.6 C503.4 437.8 512.5 439.5 519.4 438.3 C526.3 437.1 528.3 430.2 ' +
  '535 428.4 C541.7 426.6 551.3 423.9 559.5 427.4 C567.7 430.9 577.7 443.1 ' +
  '584 449.2 C590.3 455.3 594.5 460.7 597.4 463.7 C600.3 466.7 598.7 468.9 ' +
  '601.2 467.3 L612.3 454 L623.5 439.5 L624.1 430.5 L640.8 430.5 L640.8 402 ' +
  'L669.8 388.4 L669.8 384.1 L675.4 384.1 L688.7 371.7 C693 366.4 697.8 359.3 ' +
  '701 352.4 C704.2 345.5 704.7 335.9 707.7 330.6 C710.7 325.4 716.2 324.8 ' +
  '718.8 320.9 C721.4 317 723.8 311.4 723.3 307.4 C722.8 303.4 721.3 297.9 ' +
  '715.5 296.7 C709.7 295.5 698.2 299.1 688.7 300.4 C679.2 301.7 666.5 302.1 ' +
  '658.7 304.5 C650.9 306.9 645.4 309.1 642 314.9 C638.6 320.7 642.3 331 ' +
  '638.6 339.1 C634.9 347.2 624.5 358.5 619.7 363.3 C614.9 368.1 614.4 366.9 ' +
  '609.7 368.1 C605.1 369.3 598.3 369.7 591.8 370.5 C585.3 371.3 577.2 371.4 ' +
  '570.7 373 C564.2 374.6 560.3 381.2 552.9 380.2 C545.5 379.2 532.5 371.1 ' +
  '526.1 366.9 C519.7 362.7 517.3 359.4 514.3 354.8 C511.3 350.2 513 346.4 ' +
  '508.3 339.1 C503.6 331.8 491.4 320.9 486 311.2 C480.6 301.5 477.1 291.9 ' +
  '476 281 C474.9 270.1 478.9 256.6 479.3 245.9 C479.7 235.2 476.1 226 478.2 ' +
  '216.9 C480.3 207.8 493.6 196.3 491.6 191.5 L466 187.8 L439.2 151.5 L408.1 ' +
  '109.2 L394.7 98.8 L363.5 112.8 L330.1 104.3 L303.4 74.1 L283.3 50.4 L245.2 ' +
  '50.4 L245.2 61.3 L181.5 61.3 L100.2 27.6 L46.7 32.2 Z';

/** Puebla, proyectada con la misma transformación que la silueta. */
const PUEBLA = { x: 468.2, y: 358.7 };

const MODES = [
  {
    n: '01',
    title: 'Puebla, nuestra base',
    body:
      'Aquí está el equipo. En la ciudad y su zona metropolitana llegamos a la sede a probar el flujo completo antes de abrir venta, a capacitar a quien va a estar en taquilla y en puerta, y a acompañar la operación el día del evento.',
  },
  {
    n: '02',
    title: 'Montaje en sitio en el resto del país',
    body:
      'Para eventos fuera de Puebla viajamos con el equipo de taquilla y de control de acceso. El traslado y los viáticos se cotizan aparte, caso por caso, y quedan por escrito antes de cerrar.',
  },
  {
    n: '03',
    title: 'Todo lo demás, en remoto',
    body:
      'La plataforma es web. Dar de alta el evento, abrir la venta en línea, ajustar el aforo por turno y revisar los reportes no exige que estemos físicamente en la sede: se hace desde cualquier punto con conexión.',
  },
] as const;

const GRID_ROWS = [70, 140, 210, 280, 350, 420];
const GRID_COLS = [90, 180, 270, 360, 450, 540, 630, 720];

export function Coverage({ id = 'cobertura' }: { id?: string }) {
  return (
    <section className={styles.section} id={id} aria-labelledby="cobertura-heading">
      <div className={styles.head}>
        <p className={styles.kicker}>Cobertura</p>
        <h2 id="cobertura-heading" className={styles.title}>
          Base en Puebla, operación en México
        </h2>
        <p className={styles.lead}>
          Somos un equipo con sede en Puebla. Desde aquí se configura, se prueba y se
          da seguimiento a cada evento; cuando el montaje lo pide, viajamos a la sede.
        </p>
      </div>

      <div className={styles.body}>
        <figure className={styles.mapFigure}>
          <div className={styles.mapFrame}>
            <svg
              className={styles.map}
              viewBox="0 0 756 492"
              role="img"
              aria-labelledby="cobertura-mapa-titulo"
              xmlns="http://www.w3.org/2000/svg"
            >
              <title id="cobertura-mapa-titulo">
                Silueta estilizada de la República Mexicana con Puebla marcada como
                base del equipo. Ninguna otra ciudad aparece señalada.
              </title>

              <defs>
                {/* Resplandor sin borde definido. Un círculo de relleno plano se
                    leería como un "radio de cobertura" alrededor de Puebla, que
                    es justo lo que no queremos afirmar. */}
                <radialGradient id="ebt-cov-halo" cx="0.5" cy="0.5" r="0.5">
                  <stop
                    offset="0%"
                    stopColor="var(--ebt-silver-bright)"
                    stopOpacity="0.3"
                  />
                  <stop
                    offset="55%"
                    stopColor="var(--ebt-silver-bright)"
                    stopOpacity="0.09"
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--ebt-silver-bright)"
                    stopOpacity="0"
                  />
                </radialGradient>
              </defs>

              {/* Retícula de fondo: sólo textura, sin lectura geográfica. */}
              <g className={styles.grid}>
                {GRID_ROWS.map((y) => (
                  <line key={`h${y}`} x1="0" y1={y} x2="756" y2={y} />
                ))}
                {GRID_COLS.map((x) => (
                  <line key={`v${x}`} x1={x} y1="0" x2={x} y2="492" />
                ))}
              </g>

              <path className={styles.land} d={MEXICO_PATH} />

              {/* Puebla: único punto marcado del mapa. */}
              <g>
                <circle className={styles.halo} cx={PUEBLA.x} cy={PUEBLA.y} r="44" />
                <circle className={styles.pulse} cx={PUEBLA.x} cy={PUEBLA.y} r="13" />
                <circle className={styles.pin} cx={PUEBLA.x} cy={PUEBLA.y} r="5" />
                {/* Guía diagonal hasta el rótulo y filete bajo él: el texto queda
                    apilado por encima del filete, sin cruzarlo en ningún ancho. */}
                <path
                  className={styles.leader}
                  d={`M${PUEBLA.x + 11} ${PUEBLA.y - 11} L${PUEBLA.x + 62} ${PUEBLA.y - 62} L${PUEBLA.x + 204} ${PUEBLA.y - 62}`}
                />
                <text className={styles.pinSub} x={PUEBLA.x + 70} y={PUEBLA.y - 92}>
                  Sede del equipo
                </text>
                <text className={styles.pinLabel} x={PUEBLA.x + 70} y={PUEBLA.y - 70}>
                  Puebla
                </text>
              </g>
            </svg>
          </div>
          <figcaption className={styles.caption}>
            Silueta de referencia, sin precisión cartográfica. El único punto marcado
            es Puebla, donde está el equipo: no representa oficinas ni sedes en otras
            ciudades.
          </figcaption>
        </figure>

        <div className={styles.panel}>
          <ul className={styles.modes} role="list">
            {MODES.map((mode) => (
              <li key={mode.n} className={styles.mode}>
                <span className={styles.modeIndex} aria-hidden="true">
                  {mode.n}
                </span>
                <div className={styles.modeText}>
                  <h3 className={styles.modeTitle}>{mode.title}</h3>
                  <p className={styles.modeBody}>{mode.body}</p>
                </div>
              </li>
            ))}
          </ul>

          <dl className={styles.facts}>
            <div className={styles.fact}>
              <dt className={styles.factKey}>Zona horaria</dt>
              <dd className={styles.factValue}>
                Centro de México, sin horario de verano
              </dd>
            </div>
            <div className={styles.fact}>
              <dt className={styles.factKey}>Idioma</dt>
              <dd className={styles.factValue}>
                Español en la plataforma, en los boletos y en los reportes
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

export default Coverage;
