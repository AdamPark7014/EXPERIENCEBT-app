package mx.experiencebt.mobile.core.pos

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismo criterio que `staticCodeAllowed` en `apps/api/src/modules/access/access.service.ts`. */
class PosEntregaTest {

    @Test
    fun soloLoCompradoEnLineaYSinRecogerSeEntrega() {
        assertTrue(faltaEntregar("WEB", null))
        assertTrue(faltaEntregar("PHONE", ""))
        assertFalse(faltaEntregar("WEB", "2026-12-28T15:41:00.000Z"))
        assertFalse(faltaEntregar("TAQUILLA", null))
        assertFalse(faltaEntregar("ADMIN", null))
        assertFalse(faltaEntregar(null, null))
    }

    private fun orden(canal: String, estado: String?, pago: String = "CASH") = PosWillCallOrder(
        orderId = "o", publicId = "p", buyerName = null, buyerEmail = null, total = 200.0, eventTitle = null, eventStartsAt = null,
        channel = canal, pickedUpAt = null, tickets = emptyList(), orderStatus = estado, paymentMethod = pago, cardLast4 = "4242", cardAuthCode = "A1",
    )

    @Test
    fun soloSeAnulaUnaVentaPagadaDeLaCaja() {
        assertNotNull(orden("TAQUILLA", "COMPLETED").anulable)
        assertNull(orden("WEB", "COMPLETED").anulable)
        assertNull(orden("TAQUILLA", "REFUNDED").anulable)
        assertNull(orden("TAQUILLA", null).anulable)
        assertFalse("lo devuelto no se entrega", orden("WEB", "REFUNDED").porEntregar)
    }

    @Test
    fun diceComoDevolverElDinero() {
        assertEquals("Entrega ${'$'}200 en efectivo.", orden("TAQUILLA", "COMPLETED").anulable!!.devolucion("${'$'}200"))
        assertEquals(
            "Devuelve ${'$'}200 en la terminal del banco a la tarjeta que termina en 4242 (autorización A1).",
            orden("TAQUILLA", "COMPLETED", "CARD").anulable!!.devolucion("${'$'}200"),
        )
        assertEquals("Fue una cortesía: no hay dinero que devolver.", orden("TAQUILLA", "COMPLETED", "COMP").anulable!!.devolucion("${'$'}200"))
    }

    @Test
    fun elRechazoSeDiceEnEspanol() {
        assertEquals("Solo puedes anular ventas de tu turno actual.", motivoDeNoAnular("Can only void sales from the current shift"))
        assertEquals("PIN de gerente inválido", motivoDeNoAnular("PIN de gerente inválido"))
    }
}
