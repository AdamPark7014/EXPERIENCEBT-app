package mx.experiencebt.boletos.data.cliente

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** Cartelera por host (ronda 9 §1.3): lectura, paginación por cursor, decisión evento único / cartelera, pastillas. */
class CarteleraTest {
    private val host = "pruebanoche.experiencebt.com.mx"
    private val muestra = JSONArray(
        """[{"id":"e1","slug":"noche-1","title":"Noche 1","description":null,"image":"/api/v1/tenant/assets/o/p.webp","bannerImage":null,
             "posterAspect":"2:3","startsAt":"2027-04-25T02:30:00.000Z","endsAt":null,"status":"SCHEDULED",
             "sale":{"state":"ON_SALE","canPurchase":true,"message":null},"category":"MUSIC","currency":"MXN","minPrice":"450","maxPrice":"900",
             "venue":{"name":"Auditorio Metropolitano","city":"Puebla","slug":"am"},"organization":{"name":"Noche","slug":"noche"},
             "offerCount":2,"offers":[{"id":"o1","name":"General","zone":"G","basePrice":"450","remainingQuantity":8,"isAvailable":true}]},
            {"id":"e2","slug":"noche-2","title":"Noche 2","startsAt":"2027-05-01T02:00:00.000Z","sale":{"state":"PRESALE","canPurchase":true,"message":"Solo con código"}},
            {"roto":true}]""",
    )

    @Test fun leeEventosYSaltaLosRotos() {
        val e = Cartelera.leerEventos(muestra, host)
        assertEquals(2, e.size)
        val a = e[0]
        assertEquals("https://$host/api/v1/tenant/assets/o/p.webp", a.imagen)
        assertEquals(2f / 3f, a.proporcion, 0.001f)
        assertEquals(450.0, a.precioMin!!, 0.0)
        assertEquals(8, a.restantes)
        assertEquals("sáb 24 abr · Auditorio Metropolitano", a.renglon)
        assertEquals("Conciertos", Cartelera.categoria(a.categoria))
        assertEquals(PastillaVenta("Últimos boletos", TonoVenta.Acento), Cartelera.pastilla(a.venta, a.restantes))
        assertEquals("Solo con código", Cartelera.pastilla(e[1].venta, null)!!.texto)
    }

    @Test fun pastillas() {
        fun v(estado: String, puede: Boolean = false) = VentaResumen(estado, puede, null, null, null, false)
        assertEquals("A la venta", Cartelera.pastilla(v("ON_SALE", true), 500)!!.texto)
        assertEquals("Muy pronto", Cartelera.pastilla(v("ANNOUNCED"), null)!!.texto)
        assertEquals(TonoVenta.Error, Cartelera.pastilla(v("CANCELLED"), null)!!.tono)
        assertNull(Cartelera.pastilla(v("PAST"), null))
        assertEquals("Agotado", Cartelera.pastilla(v("ON_SALE", true), 0)!!.texto)
    }

    @Test fun cursorSoloConPaginaLlena() {
        val e = Cartelera.leerEventos(muestra, host)
        assertEquals("e2", Cartelera.cursorSiguiente(e, 2))
        assertNull(Cartelera.cursorSiguiente(e, 40))
    }

    @Test fun eventoUnicoOCartelera() {
        val e = Cartelera.leerEventos(muestra, host)
        assertFalse(Cartelera.esCartelera(null, null))
        assertFalse(Cartelera.esCartelera(null, e.take(1)))
        assertTrue(Cartelera.esCartelera(null, e))
        assertTrue(Cartelera.esCartelera("cartelera", e.take(1)))
        assertFalse(Cartelera.esCartelera("evento", e))
    }

    @Test fun facetasSoloConEventos() {
        val f = Cartelera.leerFacetas(
            org.json.JSONObject("""{"cities":[{"name":"Puebla","count":3},{"name":"","count":1}],"categories":[{"key":"MUSIC","count":2},{"key":"THEATER","count":0},{"key":"RARO","count":4}]}"""),
        )
        assertEquals(listOf("Puebla" to 3), f.ciudades)
        assertEquals(listOf("MUSIC" to 2), f.categorias)
    }

    @Test fun urlsAbsolutas() {
        assertEquals("https://h/x.png", Cartelera.absoluta("/x.png", "h"))
        assertEquals("https://cdn/x.png", Cartelera.absoluta("http://cdn/x.png", "h"))
        assertEquals("res:foto", Cartelera.absoluta("res:foto", "h"))
        assertNull(Cartelera.absoluta("  ", "h"))
    }

    @Test fun rangosDeFechas() {
        fun i(s: String) = Instant.parse(s)
        // La Feria cierra el 10 may a las 2:00: su último día es el 9.
        assertEquals("22 abr – 9 may, 2027", Fechas.rango(i("2027-04-22T16:00:00Z"), i("2027-05-10T08:00:00Z")))
        assertEquals("25 abr, 2027", Fechas.rango(i("2027-04-26T02:30:00Z"), null))
        assertEquals("28 dic, 2026 – 2 ene, 2027", Fechas.rango(i("2026-12-28T20:00:00Z"), i("2027-01-02T20:00:00Z")))
        assertEquals("", Fechas.rango(null, null))
        assertEquals("sáb 24 abr 2027 · 20:30", Fechas.diaYHora(i("2027-04-25T02:30:00Z")))
    }
}
