import styles from './SecurityDetail.module.css';

/**
 * Seguridad y manejo de datos.
 *
 * Reglas de copy que se respetan aquí:
 *  - Nada de certificaciones. No tenemos ISO, SOC 2 ni PCI, así que no se
 *    nombran ni se insinúan con sinónimos ("estándares internacionales",
 *    "grado bancario"). El cierre lo dice de frente.
 *  - Nada de cifras: sin porcentajes de disponibilidad, sin ventanas de
 *    retención, sin número de clientes ni de boletos. Un dato que no se puede
 *    sostener frente a un cliente no debe estar en el sitio.
 *  - Cada punto describe un mecanismo que existe en la plataforma y termina
 *    con la razón por la que importa, dicha en una frase y en términos de lo
 *    que pasa en un evento real.
 *
 * A diferencia de <OperatingPrinciples /> (TrustBlocks), que enuncia los
 * compromisos, esta sección explica cómo están implementados.
 */

type Measure = {
  id: string;
  title: string;
  /** Qué hace el sistema, en concreto. */
  body: string;
  /** Una sola frase: qué se evita en un evento real. */
  why: string;
};

const MEASURES: readonly Measure[] = [
  {
    id: 'aislamiento',
    title: 'Aislamiento de datos entre organizaciones',
    body: 'La plataforma es multi-tenant: cada organización trabaja sobre su propio espacio de datos y el filtro por organización se aplica en la capa de acceso, no en la pantalla. Una consulta que llega sin organización no devuelve filas incompletas: no devuelve nada.',
    why: 'Dos productoras pueden estar peleando el mismo fin de semana y la misma plaza; ninguna tiene por qué ver los precios, la venta ni los compradores de la otra.',
  },
  {
    id: 'roles',
    title: 'Acceso por rol con bitácora de auditoría',
    body: 'Cada persona entra con un rol acotado —taquilla, puerta, reportes, administración— y ve solo lo que ese rol necesita. Las acciones sensibles, como cancelar una orden, emitir una cortesía, cambiar un precio o reimprimir un boleto, quedan registradas con usuario, fecha y hora. La bitácora se escribe siempre y no se edita desde el panel.',
    why: 'Cuando el corte no cuadra, la diferencia entre una sospecha incómoda y un hecho verificable es tener el registro de quién hizo qué y a qué hora.',
  },
  {
    id: 'qr-firmado',
    title: 'Boleto con QR firmado',
    body: 'El código QR no es el número del boleto. Lleva una firma criptográfica generada con una llave que solo vive en el servidor, y en la puerta se valida la firma junto con el estado del boleto. Alterar un dígito rompe la firma; copiar un boleto legítimo tampoco multiplica el acceso, porque el primero que entra lo marca como utilizado.',
    why: 'Si el boleto valiera por su número, bastaría con entender cómo se numeran para fabricar boletos en casa y presentarlos en la entrada.',
  },
  {
    id: 'cookies-por-host',
    title: 'Sesiones separadas por host',
    body: 'La taquilla, el panel de administración y la tienda pública se sirven desde hosts distintos, y la cookie de sesión se emite acotada a su host. Una sesión abierta en la taquilla no autentica en administración: son credenciales distintas para superficies distintas.',
    why: 'La tablet de la taquilla pasa la noche en la puerta, prestada y desatendida; esa sesión no puede ser la llave del panel donde se cambian precios y se consultan datos de compradores.',
  },
  {
    id: 'tls',
    title: 'TLS en todos los subdominios',
    body: 'Cada tienda de evento, cada panel y cada punto de control de acceso se sirve por HTTPS con certificado vigente y renovación automática. No hay subdominios en claro para pruebas ni para operaciones internas.',
    why: 'En el wifi de un venue, cualquier cosa que viaje sin cifrar —la contraseña de la taquilla, el correo de un comprador— la puede leer quien esté conectado a la misma red.',
  },
  {
    id: 'respaldo',
    title: 'Respaldo de la base antes de cada despliegue',
    body: 'El respaldo forma parte del despliegue: se toma antes de aplicar cualquier cambio de esquema, no como una tarea aparte que alguien puede olvidar. Si una actualización se comporta distinto a lo esperado, la vuelta atrás es hacia un estado conocido.',
    why: 'Las actualizaciones caen con la venta abierta, y ninguna puede poner en riesgo el padrón de boletos que ya se pagaron.',
  },
];

export function SecurityDetail({ id = 'seguridad' }: { id?: string }) {
  const headingId = `${id}-titulo`;

  return (
    <section className={styles.security} id={id} aria-labelledby={headingId}>
      <div className={styles.inner}>
        <header className={styles.head}>
          <p className={styles.eyebrow}>Seguridad y manejo de datos</p>
          <h2 className={styles.title} id={headingId}>
            Cómo se protegen la operación y los datos de tu evento
          </h2>
          <p className={styles.lead}>
            Seis mecanismos, descritos tal como funcionan. Cada uno responde a
            algo que puede salir mal en un evento real: una venta que se filtra
            al competidor, un corte que no cuadra, un boleto fabricado en la
            entrada.
          </p>
        </header>

        {/* role="list" explícito: con list-style: none, Safari/VoiceOver deja
            de anunciar la lista y se pierde la cuenta de elementos. */}
        <ul className={styles.list} role="list">
          {MEASURES.map((measure, index) => (
            <li className={styles.item} key={measure.id}>
              <div className={styles.itemHead}>
                <span className={styles.index} aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className={styles.itemTitle}>{measure.title}</h3>
              </div>

              <div className={styles.itemBody}>
                <p className={styles.text}>{measure.body}</p>
                <p className={styles.why}>
                  <span className={styles.whyLabel}>Por qué importa</span>
                  <span className={styles.whyText}>{measure.why}</span>
                </p>
              </div>
            </li>
          ))}
        </ul>

        <p className={styles.note}>
          No presumimos certificaciones ni sellos que no tengamos. Lo que está
          descrito aquí se puede revisar contigo dentro del sistema durante la
          implementación, con la cuenta a la vista.
        </p>
      </div>
    </section>
  );
}

export default SecurityDetail;
