package mx.experiencebt.boletos.data

import android.os.SystemClock
import java.time.Instant

/**
 * La hora del servidor, aunque el telefono tenga mal la suya: cada respuesta trae su `Date` y desde ahi se cuenta con
 * el cronometro del sistema, que no cambia si alguien mueve el reloj.
 */
object RelojServidor {
    private class Marca(val servidor: Long, val cronometro: Long)

    @Volatile private var marca: Marca? = null
    internal var cronometro: () -> Long = { SystemClock.elapsedRealtime() }

    fun anotar(fecha: Long) { marca = Marca(fecha, cronometro()) }

    fun ahora(): Instant = marca?.let { Instant.ofEpochMilli(it.servidor + cronometro() - it.cronometro) } ?: Instant.now()

    /** Un vencimiento que dio la API, dicho en la hora de este teléfono: las cuentas regresivas usan su reloj. */
    fun enTelefono(limite: Instant?, telefono: Instant = Instant.now()): Instant? =
        limite?.let { telefono.plus(java.time.Duration.between(ahora(), it)) }
}

/** Cuando volver a preguntar por la venta de un evento, para que la pantalla abierta cambie sola al dar la hora. */
object VigiaVenta {
    /** Segundos entre preguntas si ya dio la hora y la venta sigue cerrada: unos diez minutos en total. */
    private val REINTENTOS = listOf(2L, 3, 5, 8, 10, 15, 20) + List(18) { 30L }

    fun reintento(n: Int): Long? = REINTENTOS.getOrNull(n)?.times(1000)

    /** El siguiente cambio que aun no pasa: la hora que da la API, la cuenta regresiva del promotor o la apertura. */
    fun proximo(e: Evento, ahora: Instant): Instant? =
        listOfNotNull(e.venta.siguienteCambio, e.extra.cuentaRegresiva, e.ventaInicia).filter { it.isAfter(ahora) }.minOrNull()

    /** La copia que se ve es de antes de la hora: hay que preguntar ya. */
    fun atrasada(e: Evento, ahora: Instant): Boolean = e.venta.siguienteCambio?.let { !it.isAfter(ahora) } == true
}
