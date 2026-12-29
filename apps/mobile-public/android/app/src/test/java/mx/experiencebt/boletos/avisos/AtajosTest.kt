package mx.experiencebt.boletos.avisos

import mx.experiencebt.boletos.data.AvisosEvento
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Pase
import mx.experiencebt.boletos.data.PasesOrden
import mx.experiencebt.boletos.widget.CaraWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** Atajos del ícono y avisos de los eventos con boleto. */
class AtajosTest {
    private val gala = Instant.parse("2027-04-25T02:30:00Z") // sáb 24 abr, 20:30 en México
    private val ahora = Instant.parse("2027-04-01T00:00:00Z")

    private fun orden(id: String, titulo: String, inicia: Instant?, evento: String? = null, conQr: Boolean = true) = OrdenGuardada(
        "h", id, "", titulo, "COMPLETED", emptyList(), 0L, inicia = inicia?.toEpochMilli(), eventoEstado = evento,
        pases = if (conQr) PasesOrden(id, titulo, null, 15, "qr-v2", listOf(Pase("t", "e", "k", "SOLD")), 0, 0) else null,
    )

    @Test fun elPrimeroEsElBoletoDelEventoMasProximo() {
        val a = Atajos.de(listOf(orden("2", "Teatro", gala.plusSeconds(9 * 86_400)), orden("1", "Gala", gala)), true, ahora.toEpochMilli())
        assertEquals(listOf("boleto", "cartera", "buscar"), a.map { it.id })
        assertEquals("1", a[0].orden)
        assertEquals("Gala · Sáb 24 abr, 20:30", a[0].largo)
    }

    @Test fun sinUnQrQueSirvaNoHayAtajoDeBoleto() {
        val sin = listOf(
            orden("1", "Gala", gala, evento = "CANCELLED"),
            orden("2", "Ayer", ahora.minusSeconds(5 * 86_400)),
            orden("3", "Sin bajar", gala, conQr = false),
        )
        assertEquals(listOf("cartera", "comprar"), Atajos.de(sin, false, ahora.toEpochMilli()).map { it.id })
    }

    @Test fun unEventoCanceladoNoAvisa() {
        assertEquals(2, AvisosEvento.de(listOf(orden("1", "Gala", gala, evento = "RESCHEDULED")), ahora).size)
        assertTrue(AvisosEvento.de(listOf(orden("1", "Gala", gala, evento = "CANCELLED")), ahora).isEmpty())
    }

    @Test fun elWidgetDiceCuantoFaltaYSuLugar() {
        val o = orden("1", "Gala", gala).copy(pases = PasesOrden("1", "Gala", null, 15, "qr-v2", listOf(Pase("t", "e", "k", "SOLD", "VIP", "3", "12")), 0, 0))
        assertEquals(CaraWidget("1", "Faltan 24 días", "Gala", "Sáb 24 abr, 20:30", "VIP · Fila 3 · Asiento 12"), CaraWidget.de(o, ahora))
        assertEquals("Es hoy", CaraWidget.de(o, gala.minusSeconds(3600)).cuenta)
        assertEquals("1 boleto", CaraWidget.de(orden("1", "Gala", gala), ahora).lugar)
    }
}
