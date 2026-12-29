package mx.experiencebt.boletos.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** La pantalla abierta pasa sola de «La venta abre el…» a poder comprar. */
class VigiaVentaTest {
    private val apertura = Instant.parse("2027-01-15T16:00:00Z")
    private val antes = Instant.parse("2027-01-15T15:59:00Z")

    private fun evento(cambio: Instant?, cuenta: Instant? = null, puede: Boolean = false) = Evento(
        id = "e", slug = "feria", titulo = "Feria", descripcion = null, inicia = null, termina = null, ventaInicia = apertura,
        precioMin = null, moneda = "MXN", ofertas = emptyList(), venta = EstadoVenta("ANNOUNCED", puede, cambio), filaVirtual = true,
        extra = DetalleEvento(cuentaRegresiva = cuenta),
    )

    @Test fun esperaElPrimerCambioQueFalta() {
        assertEquals(apertura, VigiaVenta.proximo(evento(apertura), antes))
        assertEquals(antes.plusSeconds(10), VigiaVenta.proximo(evento(apertura, cuenta = antes.plusSeconds(10)), antes))
        assertNull(VigiaVenta.proximo(evento(apertura), apertura))
    }

    @Test fun unaCopiaDeAntesDeLaHoraSePideDeNuevo() {
        assertFalse(VigiaVenta.atrasada(evento(apertura), antes))
        assertTrue(VigiaVenta.atrasada(evento(apertura), apertura))
        // Sin siguiente cambio (solo taquilla, cancelado) no se pregunta sin fin.
        assertFalse(VigiaVenta.atrasada(evento(null), apertura.plusSeconds(60)))
    }

    @Test fun insisteUnosDiezMinutosYPara() {
        val total = generateSequence(0) { it + 1 }.map { VigiaVenta.reintento(it) }.takeWhile { it != null }.sumOf { it!! }
        assertTrue(total in 540_000..660_000)
    }

    @Test fun laHoraEsLaDelServidor() {
        var cronometro = 5_000L
        RelojServidor.cronometro = { cronometro }
        RelojServidor.anotar(apertura.toEpochMilli() - 60_000)
        cronometro += 60_000
        assertEquals(apertura, RelojServidor.ahora())
        // Un apartado de 15 minutos son 15 minutos en este teléfono, aunque traiga la hora dos horas adelantada.
        val telefono = apertura.plusSeconds(7_200)
        assertEquals(telefono.plusSeconds(900), RelojServidor.enTelefono(apertura.plusSeconds(900), telefono))
    }
}
