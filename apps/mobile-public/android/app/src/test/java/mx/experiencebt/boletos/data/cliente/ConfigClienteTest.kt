package mx.experiencebt.boletos.data.cliente

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Copia empaquetada de la Feria (ronda 9 §1.1): sin red la app debe decir lo mismo que el `Catalogo.feria` de la ronda 8. */
class ConfigClienteTest {
    private fun feria(): ConfigCliente {
        // Las pruebas de Gradle corren en `app/`.
        val f = listOf(File("src/main/assets/clientes/feriapuebla.experiencebt.com.mx.json"), File("app/src/main/assets/clientes/feriapuebla.experiencebt.com.mx.json"))
            .first { it.exists() }
        return ConfigCliente.deSobre(JSONObject(f.readText()), empaquetada = true)
    }

    @Test fun feriaEmpaquetadaIgualQueLaRonda8() {
        val c = feria()
        val v = c.vista
        assertEquals("feriapuebla.experiencebt.com.mx", c.host)
        assertEquals("feria-puebla-2027", c.eventoPrincipal)
        assertEquals("Feria de Puebla", v.nombre)
        assertEquals("2027", v.edicion)
        assertEquals("Feria de Puebla 2027", v.titulo)
        assertEquals("22 abr – 9 may, 2027", v.fechas)
        assertEquals("10:00 a. m. a 2:00 a. m.", v.horario)
        assertEquals("Centro Expositor de Puebla", v.sede)
        assertEquals("Zona histórica de Los Fuertes, Puebla, Pue.", v.direccion)
        assertEquals(10, v.preguntas.size)
        assertEquals("¿Mi entrada sirve para cualquier día?", v.preguntas.first().first)
        assertEquals(listOf("Teatro del Pueblo incluido", "Pabellones, expo y zona gastronómica", "Acceso rápido con QR en torniquete"), v.beneficios)
        assertEquals("res:foto_llegar", v.portada)
        assertEquals("res:foto_llegar", v.fotoLlegar)
        assertEquals("https://feriapuebla.experiencebt.com.mx/api/v1", v.apiBase)
        assertFalse(c.esCartelera)
        assertEquals("feriapuebla", c.slugPagina)
    }

    @Test fun feriaSeccionesEnElOrdenDeHoy() {
        val p = feria().pagina!!
        val tipos = p.secciones.map { it::class.simpleName }
        assertEquals(listOf("Destacados", "Cifras", "Destacados", "Boletos", "Llegar"), tipos)
        val vivir = p.secciones[0] as Seccion.Destacados
        assertTrue(vivir.conFotos)
        assertEquals(listOf("Incluido", "Próximamente", "Mapa"), vivir.items.map { it.etiqueta })
        val feria = p.secciones[2] as Seccion.Destacados
        assertEquals("b", feria.variante)
        assertEquals(listOf("mic", "flame", "ferris", "store", "food", "leaf"), feria.items.map { it.icono })
        assertEquals(4, (p.secciones[1] as Seccion.Cifras).items.size)
        assertTrue(p.desconocidas.isEmpty())
    }

    @Test fun marcaYBanderasDelTema() {
        val tenant = JSONObject(
            """{"id":"o1","name":"Payasos SA","slug":"payasos","coverUrl":"/api/v1/tenant/assets/o1/c.webp",
               "theme":{"primaryColor":"#FFD400","secondaryColor":"#222222","accentColor":null,"displayName":"Noche de Payasos",
                 "subdomain":"pruebapayasos","supportEmail":"hola@payasos.mx","logoUrl":"/api/v1/tenant/assets/o1/l.png",
                 "featureFlags":{"app.inicio":"cartelera","app":{"busqueda":true},"otra":1}}}""",
        )
        val c = ConfigCliente.deSobre(ConfigCliente.sobre("pruebapayasos.experiencebt.com.mx", tenant, null, null, null, 5L))
        assertEquals("Noche de Payasos", c.nombre)
        assertEquals("pruebapayasos", c.slugPagina)
        assertEquals("#FFD400", c.marca!!.primario)
        assertEquals("hola@payasos.mx", c.correoSoporte)
        assertEquals("https://pruebapayasos.experiencebt.com.mx/api/v1/tenant/assets/o1/l.png", c.logoUrl)
        assertEquals("cartelera", c.banderas.inicio)
        assertEquals(true, c.banderas.busqueda)
        assertNull(c.banderas.mapa)
        assertTrue(c.esCartelera)
        assertEquals(5L, c.obtenidaEn)
    }

    @Test fun sinTemaNoHayMarca() {
        val c = ConfigCliente.deSobre(ConfigCliente.sobre("x.experiencebt.com.mx", JSONObject("""{"id":"1","name":"X","slug":"x","theme":null}"""), null, null, null, 1L))
        assertNull(c.marca)
        assertEquals("X", c.nombre)
    }

    @Test fun refrescoParcialConservaLoAnterior() {
        val anterior = ConfigCliente.sobre("x.experiencebt.com.mx", JSONObject("""{"name":"X","slug":"x"}"""), JSONObject("""{"page":null}"""), JSONArray(), null, 1L)
        val nuevo = ConfigCliente.sobre("x.experiencebt.com.mx", null, null, JSONArray("[]"), anterior, 2L)
        assertEquals("X", nuevo.getJSONObject("tenant").getString("name"))
        assertNotNull(nuevo.optJSONObject("pagina"))
    }

    @Test fun hostsPermitidos() {
        assertTrue(Hosts.permitido("feriapuebla.experiencebt.com.mx"))
        assertTrue(Hosts.permitido("PruebaPayasos.experiencebt.com.mx"))
        assertFalse(Hosts.permitido("experiencebt.com.mx"))
        assertFalse(Hosts.permitido("admin.experiencebt.com.mx"))
        assertFalse(Hosts.permitido("evil.com"))
        assertFalse(Hosts.permitido("experiencebt.com.mx.evil.com"))
        assertFalse(Hosts.permitido("a.b.experiencebt.com.mx"))
        assertTrue(Hosts.permitido("feriadepuebla.mx", listOf("feriadepuebla.mx")))
    }
}
