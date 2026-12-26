package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ButacasTest {
    private val ofertas = listOf(Oferta("o1", "VIP", "VIP", 900.0, 3, 6, true), Oferta("o2", "General", "G", 450.0, 9, 6, true))
    private val mapa = JSONObject(
        """{"sections":[{"slug":"VIP","name":"VIP","seats":[
             {"id":"m1","label":"A-1","row":"A","x":0,"y":0},{"id":"m2","label":"A-2","row":"A","x":20,"y":0},{"id":"m3","label":"A-3","row":"A","x":40,"y":0}]},
             {"slug":"G","name":"General","seats":[{"id":"g1","label":"B-1","row":"B","x":0,"y":90}]}]}""",
    )

    @Test fun `liga por id del dibujo y por fila y numero`() {
        val l = LectorButacas.leer(mapa, ofertas, "o1", listOf(
            BoletoLugar("o1", "m1", "A", "1", true), BoletoLugar("o1", "inv-2", "a", "2", false), BoletoLugar("o2", "g1", "B", "1", true),
        ))
        assertEquals(listOf("m1", "inv-2", "m3"), l.map { it.id })
        assertEquals("m2", l[1].mapaId)
        // Ocupada, y sin boleto: ninguna se puede elegir.
        assertEquals(listOf(true, false, false), l.map { it.libre })
        assertEquals("A 1", l[0].corto)
    }

    @Test fun `una zona sin boletos numerados no ofrece elegir`() {
        assertTrue(LectorButacas.leer(mapa, ofertas, "o1", listOf(BoletoLugar("o1", null, null, null, true))).isEmpty())
        assertTrue(LectorButacas.leer(mapa, ofertas, "o1", listOf(BoletoLugar("o1", "otro", "Z", "99", true))).isEmpty())
    }

    @Test fun `lee la disponibilidad de la API`() {
        val b = LectorButacas.boletos(JSONObject("""{"tickets":[{"offerId":"o1","seatId":"m1","row":"A","seatNumber":"1","status":"HELD"},{"offerId":"o1","seatId":null,"status":"AVAILABLE"}]}"""))
        assertEquals(listOf(false, true), b.map { it.libre })
        assertNull(b[1].asientoId)
    }

    @Test fun `el dedo toma la butaca mas cercana o ninguna`() {
        val l = LectorButacas.leer(mapa, ofertas, "o1", listOf(BoletoLugar("o1", "m1", "A", "1", true)))
        assertEquals("m2", LectorButacas.cercana(l, Punto(18.0, 3.0), 10.0)?.mapaId)
        assertNull(LectorButacas.cercana(l, Punto(18.0, 40.0), 10.0))
        assertEquals(20.0, LectorButacas.separacion(l), 0.001)
    }

    /** Dos filas de seis con el escenario arriba; en la A está ocupado el 4. */
    private val sala = listOf("A" to 0.0, "B" to 40.0).flatMap { (fila, y) ->
        (1..6).map { Butaca("$fila$it", "$fila$it", fila, "$it", Punto(it * 20.0, y), libre = !(fila == "A" && it == 4)) }
    }
    private val foco = Punto(70.0, -120.0)

    @Test fun `los mejores juntos son los del frente y al centro sin ocupados en medio`() {
        assertEquals(listOf("A2", "A3"), LectorButacas.mejores(sala, 2, foco).map { it.id }.sorted())
        assertEquals(listOf("B2", "B3", "B4", "B5"), LectorButacas.mejores(sala, 4, foco).map { it.id }.sorted())
        assertTrue(LectorButacas.mejores(sala, 0, foco).isEmpty())
    }

    @Test fun `tocar otro lugar mueve ahi al grupo`() {
        val g = LectorButacas.mejoresCon(sala, sala.first { it.id == "B1" }, 2, foco).map { it.id }.sorted()
        assertEquals(listOf("B1", "B2"), g)
        // Junto a un ocupado y a la orilla no caben tres: los más cercanos.
        assertTrue(LectorButacas.mejoresCon(sala, sala.first { it.id == "A5" }, 3, foco).map { it.id }.contains("A5"))
    }

    @Test fun `la frase dice la fila una vez si es la misma`() {
        assertEquals("fila B, 1 y 2", LectorButacas.frase(sala.filter { it.id in setOf("B1", "B2") }))
        assertEquals("fila B, 1, 2 y 3", LectorButacas.frase(sala.filter { it.id in setOf("B3", "B1", "B2") }))
        assertEquals("A 1 y B 2", LectorButacas.frase(sala.filter { it.id in setOf("A1", "B2") }))
    }
}
