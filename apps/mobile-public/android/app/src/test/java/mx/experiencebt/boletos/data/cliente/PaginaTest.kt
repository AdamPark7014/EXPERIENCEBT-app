package mx.experiencebt.boletos.data.cliente

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Lectura defensiva de la ficha IA (ronda 9 §4.4 y §7). */
class PaginaTest {
    private val assets = mapOf(
        "cover" to "https://x/c.webp", "photo:0" to "https://x/0.webp", "photo:1" to "https://x/1.webp",
        "photo:2" to "https://x/2.webp", "photo:3" to "https://x/3.webp",
    )

    private fun pagina(secciones: String, version: Int = 1) = JSONObject(
        """{"version":$version,"theme":{"fontPair":"urbana","surface":"oscuro","hero":"foto","motif":"ninguno"},
           "hero":{"kicker":"Edición única","titleLight":"La noche de","titleBold":"los payasos","intro":"Risas.","secondaryLabel":"Ver cartel","secondaryTarget":"cartel","image":{"asset":"cover","alt":"Payasos"}},
           "sections":$secciones,
           "info":{"about":["Un show."],"faq":[{"q":"¿Edad?","a":"Todas."}],"transport":[{"title":"Metro","detail":"Línea 1"}]},
           "seo":{"title":"","description":""},"sources":[],"pending":[]}""",
    )

    @Test fun seccionDesconocidaNoRompe() {
        val p = PaginaTienda.leer(
            pagina("""[{"type":"video","id":"v","url":"x"},{"type":"final","id":"f","title":"Te esperamos"}]"""), assets,
        )!!
        assertEquals(listOf("video"), p.desconocidas)
        assertEquals(1, p.secciones.size)
        assertTrue(p.secciones[0] is Seccion.Cierre)
        assertEquals("La noche de los payasos", p.heroe!!.titulo)
        assertEquals("https://x/c.webp", p.heroe!!.imagen!!.url)
    }

    @Test fun versionNuevaSoloInfo() {
        val p = PaginaTienda.leer(pagina("""[{"type":"final","id":"f","title":"x"}]""", version = 2), assets)!!
        assertTrue(p.versionNueva)
        assertNull(p.heroe)
        assertTrue(p.secciones.isEmpty())
        assertEquals(1, p.info.faq.size)
        assertTrue(p.info.comoLlegar)
    }

    @Test fun imagenInexistenteSeQuitaEIconoDesconocidoEsEstrella() {
        val p = PaginaTienda.leer(
            pagina(
                """[{"type":"feature","id":"f","title":"Show de payasos","accent":"payasos","image":{"asset":"photo:9","alt":"x"},
                     "facts":[{"icon":"unicornio","text":"Dos horas"},{"icon":"clock","text":"20:00"}]}]""",
            ),
            assets,
        )!!
        val t = p.secciones.single() as Seccion.Tema
        assertNull(t.imagen)
        assertEquals("payasos", t.resaltado)
        assertEquals(listOf("star", "clock"), t.datos.map { it.first })
    }

    @Test fun galeriaConFotosLibres() {
        val p = PaginaTienda.leer(
            pagina(
                """[{"type":"band","id":"b","title":"Ríe","lead":"","image":{"asset":"photo:0","alt":""}},
                    {"type":"gallery","id":"g","navLabel":"","title":"Fotos","lead":""},
                    {"type":"marquee","id":"m","words":["uno","dos","tres","cuatro"]}]""",
            ),
            assets,
        )!!
        assertEquals(listOf("Banda", "Galeria", "Cinta"), p.secciones.map { it::class.simpleName })
        // cover y photo:0 ya se usaron: quedan photo:1..3.
        assertEquals(3, (p.secciones[1] as Seccion.Galeria).fotos.size)
    }

    @Test fun galeriaConMenosDeTresNoSePinta() {
        val p = PaginaTienda.leer(pagina("""[{"type":"gallery","id":"g","title":"Fotos","lead":""}]"""), mapOf("cover" to "c", "photo:0" to "a"))!!
        assertTrue(p.secciones.isEmpty())
    }

    @Test fun textosRecortadosALosLimites() {
        val largo = (1..60).joinToString(" ") { "palabra$it" }
        val p = PaginaTienda.leer(
            pagina("""[{"type":"stats","id":"s","items":[{"value":"12345678","label":"$largo"},{"value":"2","label":"b"}],"note":""}]"""), assets,
        )!!
        val c = p.secciones.single() as Seccion.Cifras
        assertEquals("1234567", c.items[0].first)
        assertEquals(3, c.items[0].second.split(' ').size)
    }

    @Test fun cartelYProgramaVacioNoSePintan() {
        val p = PaginaTienda.leer(
            pagina("""[{"type":"lineup","id":"l","title":"Cartel","note":"","entries":[]},{"type":"lineup","id":"l2","title":"Cartel","note":"","entries":[{"date":"2027-04-25","label":"Los Payasos"}]}]"""),
            assets,
        )!!
        val c = p.secciones.single() as Seccion.Programa
        assertTrue(c.cartel)
        assertEquals("dom 25 abr", Fechas.deFicha(c.entradas[0].first))
    }

    @Test fun sinFichaEsNull() {
        assertNull(PaginaTienda.leer(null, assets))
        assertNotNull(PaginaTienda.leer(JSONObject("{}"), assets))
    }
}
