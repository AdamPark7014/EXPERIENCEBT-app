package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** Contratos de `POST /pricing/calculate-cart` y de la fila virtual (`/queue/:eventId/join|status`). */
class PreciosYFilaTest {
    @Test fun leeElDesgloseDelCarrito() {
        val o = JSONObject(
            """{"subtotal":"100.00","fees":"12.00","taxes":"1.92","total":"113.92","discount":"0.00",
               "lines":[{"offerId":"of1","quantity":2,"total":"113.92"}]}""",
        )
        val d = Desglose.deApi(o, cantidad = 2)
        assertEquals(2, d.cantidad)
        assertEquals(100.0, d.subtotal, 0.0)
        assertEquals(12.0, d.cargos, 0.0)
        assertEquals(1.92, d.iva, 0.0)
        assertEquals(113.92, d.total, 0.0)
        assertTrue(d.conExtras)
        // Tolerancia de un centavo contra el `totalAmount` de la orden creada.
        assertFalse(d.difiereDe(113.925))
        assertTrue(d.difiereDe(120.0))
    }

    @Test fun sinCargosNoHayResumen() {
        val d = Desglose.deApi(JSONObject("""{"subtotal":"50","fees":"0","taxes":"0","total":"50","discount":"0","lines":[]}"""), 1)
        assertFalse(d.conExtras)
        assertEquals(50.0, d.total, 0.0)
        // Montos como número o ausentes también se leen.
        val n = Desglose.deApi(JSONObject("""{"subtotal":50,"total":50.5}"""), 1)
        assertEquals(50.5, n.total, 0.0)
        assertEquals(0.0, n.cargos, 0.0)
    }

    @Test fun losCuatroEstadosDeLaFila() {
        assertEquals(EstadoFila.Abierta, EstadoFila.deApi(JSONObject("""{"state":"open"}""")))

        val e = EstadoFila.deApi(
            JSONObject("""{"state":"waiting","ticket":"t1","turn":1520,"ahead":1284,"etaSeconds":245,"admitPerMinute":300}"""),
        ) as EstadoFila.Esperando
        assertEquals("t1", e.ticket)
        assertEquals(1520L, e.turno)
        assertEquals(1284L, e.delante)
        assertEquals(245L, e.etaSegundos)
        assertEquals(300, e.porMinuto)
        assertEquals((1520f - 1284f) / 1520f, e.avance, 0.0001f)

        val a = EstadoFila.deApi(
            JSONObject("""{"state":"admitted","ticket":"t1","turn":1520,"pass":"p.firma","passExpiresAt":"2027-01-15T16:10:00.000Z"}"""),
        ) as EstadoFila.Admitida
        assertEquals("p.firma", a.pase)
        assertEquals(Instant.parse("2027-01-15T16:10:00Z"), a.expira)
        assertTrue(a.vigente(Instant.parse("2027-01-15T16:09:59Z")))
        assertFalse(a.vigente(Instant.parse("2027-01-15T16:10:00Z")))

        assertEquals(EstadoFila.Vencida(1520), EstadoFila.deApi(JSONObject("""{"state":"expired","turn":1520}""")))
        // Un estado que esta versión no conoce: se intenta apartar (la API pedirá la fila si hace falta).
        assertEquals(EstadoFila.Abierta, EstadoFila.deApi(JSONObject("""{"state":"paused"}""")))
    }

    @Test fun textosDeEsperaYReloj() {
        assertEquals("menos de un minuto", EstadoFila.textoEspera(59))
        assertEquals("~1 min", EstadoFila.textoEspera(60))
        assertEquals("~4 min", EstadoFila.textoEspera(245))
        assertEquals("~5 min", EstadoFila.textoEspera(270))
        assertEquals("9:41", EstadoFila.reloj(581))
        assertEquals("0:05", EstadoFila.reloj(5))
        assertEquals("0:00", EstadoFila.reloj(-3))
    }

    @Test fun elLugarEnLaFilaSobreviveAGuardarse() {
        val l = LugarFila("t1", "p.firma", Instant.parse("2027-01-15T16:10:00Z"))
        assertEquals(l, LugarFila.deJson(JSONObject(l.aJson().toString())))
        val sinPase = LugarFila("t2", null, null)
        assertEquals(sinPase, LugarFila.deJson(JSONObject(sinPase.aJson().toString())))
        assertNull(LugarFila.deJson(JSONObject("{}")))
    }
}
