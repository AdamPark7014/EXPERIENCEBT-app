package mx.experiencebt.boletos.data

import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.ConfigCliente
import mx.experiencebt.boletos.data.cliente.Hosts
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlataformaTest {
    private val filas = JSONArray(
        """[{"id":"e1","slug":"noche","title":"Noche","image":"/a.jpg","category":"MUSIC","startsAt":"2027-02-21T02:00:00.000Z","status":"SCHEDULED",
            "sale":{"state":"ON_SALE","canPurchase":true},"venue":{"name":"Arena","city":"Monterrey"},
            "tenant":{"host":"rock.experiencebt.com.mx","slug":"rock","name":"Rock","logoUrl":null,"brand":{"primary":"#112233","secondary":"#445566","accent":"#D9480F"}}},
           {"id":"e2","slug":"otra","title":"Otra","category":"MUSIC","status":"SCHEDULED","sale":{},"tenant":{"host":"b.experiencebt.com.mx","slug":"b","name":"B","brand":null}}]""",
    )

    @Test fun cadaEventoEsDeSuCliente() {
        val e = Cartelera.leerEventos(filas, "admin.experiencebt.com.mx")
        assertEquals(listOf("rock.experiencebt.com.mx", "b.experiencebt.com.mx"), e.map { it.host })
        assertEquals("https://rock.experiencebt.com.mx/a.jpg", e[0].imagen)
        assertEquals("#D9480F", e[0].cliente?.marca?.acento)
        assertNull(e[1].cliente?.marca)
        assertEquals(listOf("MUSIC" to 2), Cartelera.facetasDe(e).categorias)
    }

    @Test fun laPlataformaNoLlevaColorDeUnCliente() {
        val c = ConfigCliente.plataforma(JSONObject().put("host", "admin.experiencebt.com.mx").put("eventos", filas))
        assertEquals("ExperienceBT", c.nombre)
        assertNull(c.marca)
        assertTrue(c.esCartelera)
        assertEquals("https://experiencebt.com.mx", Hosts.web(c.host))
    }

    @Test fun cadaPuestoVeLoSuyo() {
        assertEquals(Puesto.Comprador, Puesto.de("CUSTOMER"))
        assertEquals(Puesto.Comprador, Puesto.de("ALGO_NUEVO"))
        assertEquals(listOf(Puesto.Comprador, Puesto.Artista), Puesto.entries.filterNot { it.trabaja })
        assertEquals(Puesto.Taquilla, Puesto.de("taquilla"))
    }

    @Test fun elTrabajoTraeSusEventosVigentes() {
        val t = Trabajo.leer(
            JSONObject("""{"organization":{"name":"Rock"},"events":[{"title":"Noche","status":"SCHEDULED","station":"Puerta 2"},{"title":"X","status":"CANCELLED"}]}"""),
        )
        assertEquals("Rock", t.cliente)
        assertEquals(listOf("Noche"), t.eventos.map { it.titulo })
        assertEquals("Puerta 2", t.eventos[0].estacion)
    }
}
