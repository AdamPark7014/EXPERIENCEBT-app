package mx.experiencebt.boletos.data

import mx.experiencebt.boletos.data.cliente.Momento
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

class TuDiaTest {
    private val inicia = Instant.parse("2027-04-25T02:30:00Z") // sáb 24 abr, 20:30 en México
    private val termina = Instant.parse("2027-04-25T07:00:00Z") // 01:00 del 25: sigue siendo la noche del 24
    private val puertas = Instant.parse("2027-04-25T01:30:00Z")
    private val feria = Instant.parse("2027-05-10T08:00:00Z")

    @Test fun cuentaRegresivaConElDiaDeMexico() {
        assertEquals("Faltan 2 días", TuDia.cuenta(inicia, termina, Instant.parse("2027-04-23T05:30:00Z")))
        assertEquals("Es mañana", TuDia.cuenta(inicia, termina, Instant.parse("2027-04-24T05:30:00Z")))
        assertEquals("Es hoy", TuDia.cuenta(inicia, termina, Instant.parse("2027-04-24T20:00:00Z")))
        assertNull(TuDia.cuenta(inicia, termina, Instant.parse("2027-04-25T20:00:00Z")))
        assertNull(TuDia.cuenta(null, null, inicia))
        assertEquals("En curso", TuDia.cuenta(inicia, feria, Instant.parse("2027-05-01T20:00:00Z")))
    }

    @Test fun momentosDeLaBaseSinInventar() {
        val m = TuDia.momentos(emptyList(), puertas, inicia, termina, "Auditorio", "Fila C")
        assertEquals(listOf("19:30", "20:30", "01:00"), m.map { it.hora })
        assertEquals("Tu lugar: Fila C", m[0].detalle)
        assertEquals("", TuDia.momentos(emptyList(), puertas, inicia, null, "Auditorio", null)[0].detalle)
        assertEquals(1, TuDia.momentos(emptyList(), null, inicia, null, "Auditorio", null).size)
        assertTrue(TuDia.momentos(emptyList(), null, inicia, feria, "", null).isEmpty())
        val ficha = listOf(Momento("18:00", "Desfile", ""), Momento("", "Sorpresa", ""))
        assertEquals(listOf("Desfile"), TuDia.momentos(ficha, puertas, inicia, termina, "", null).map { it.titulo })
    }

    @Test fun marcaElMomentoQueCorre() {
        val m = TuDia.momentos(emptyList(), puertas, inicia, null, "Auditorio", null)
        assertEquals(0, TuDia.actual(m, inicia, Instant.parse("2027-04-01T20:00:00Z")))
        assertEquals(1, TuDia.actual(m, inicia, Instant.parse("2027-04-25T03:00:00Z")))
    }

    @Test fun separaLosTemasPorSuTitulo() {
        val t = TuDia.temas(
            listOf("Estacionamiento" to "Junto a la carpa", "Taxi" to "Baja frente a la zona de comida"),
            listOf("Zona de comida" to "", "Baños" to ""),
        )
        assertEquals(setOf(TuDia.Tema.Estacionar, TuDia.Tema.Comer), t.keys)
        assertEquals(1, t.getValue(TuDia.Tema.Comer).size)
        assertEquals(listOf("Baños"), TuDia.sinTema(listOf("Zona de comida" to "", "Baños" to "")).map { it.first })
    }

    @Test fun avisosSoloDeBoletosPagadosYUnaVezPorEvento() {
        fun orden(id: String, estado: String) = OrdenGuardada("h", id, "", "Gala", estado, emptyList(), 0L, inicia = inicia.toEpochMilli())
        val pagado = listOf("PAID", "COMPLETED", "CONFIRMED").first { orden("x", it).pagada }
        val ahora = Instant.parse("2027-04-01T00:00:00Z")
        val a = AvisosEvento.de(listOf(orden("1", pagado), orden("2", pagado), orden("3", "FAILED")), ahora)
        assertEquals(listOf(inicia.minusSeconds(86_400), inicia.minusSeconds(7_200)), a.map { it.cuando })
        assertEquals(2, a.map { it.id }.distinct().size)
        assertTrue(a[0].texto.contains("20:30"))
        assertEquals(1, AvisosEvento.de(listOf(orden("1", pagado)), inicia.minusSeconds(80_000)).size)
        assertTrue(AvisosEvento.de(listOf(orden("3", "REFUNDED")), ahora).isEmpty())
    }
}
