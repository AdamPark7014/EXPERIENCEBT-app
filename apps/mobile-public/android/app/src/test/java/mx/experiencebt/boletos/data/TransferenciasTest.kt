package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TransferenciasTest {
    @Test fun codigoSueltoOEnElEnlace() {
        assertEquals("TRF-0123456789ABCDEF", Transferencias.codigo(" trf-0123456789abcdef "))
        assertEquals("TRF-0123456789ABCDEF", Transferencias.codigo("https://feriapuebla.experiencebt.com.mx/cuenta?transfer=TRF-0123456789ABCDEF"))
        assertNull(Transferencias.codigo("EBT-7Q2K9M"))
    }

    @Test fun recibidosEntranComoOrdenConSuQr() {
        val o = JSONObject(
            """{"rotationSeconds":15,"serverTime":1005000,"algorithm":"qr-v2","tickets":[
              {"transferId":"t1","acceptedAt":"2026-12-20T10:00:00.000Z","host":"feriapuebla.experiencebt.com.mx",
               "event":{"id":"e1","title":"Feria","slug":"feria","startsAt":"2027-04-22T16:00:00.000Z","endsAt":"2027-05-10T05:00:00.000Z"},
               "pass":{"ticketId":"b1","eventId":"e1","key":"k","status":"SOLD","section":"A","row":"3","seatNumber":"12"}},
              {"transferId":"t2","host":"otro.sitio.mx","event":{"title":"X"},"pass":{"ticketId":"b2","eventId":"e2","key":"k","status":"SOLD"}}]}""",
        )
        val r = Transferencias.recibidos(o, 1_000_000L) { it.endsWith("experiencebt.com.mx") }
        assertEquals(listOf("TR-t1"), r.map { it.publicId })
        val b = r.single()
        assertTrue(b.recibida && b.pagada && b.qrListo && !b.vista)
        assertEquals("", b.token)
        assertEquals("A · Fila 3 · Asiento 12", b.pases!!.pases.single().lugar)
        assertEquals(5_000L, b.pases!!.offsetMs)
        // La copia guardada en el teléfono conserva el QR.
        assertEquals("feria", b.eventoSlug)
    }

    @Test fun soloEsperaRespuestaLaVigente() {
        val t = Transferencia("1", "b", "a@b.mx", "TRF-X", "PENDING", "Feria", null, 2_000L)
        assertTrue(t.pendiente(1_000L))
        assertFalse(t.pendiente(3_000L))
        assertFalse(t.copy(estado = "ACCEPTED").pendiente(1_000L))
    }
}
