package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** «Pregúntale a {evento}» (ola 3): cuerpo de `POST /assistant/ask`, lectura de la respuesta y FAQ local. */
class AsistenteIaTest {
    private val faq = listOf(
        "¿A qué hora abren las puertas?" to "Las puertas abren a las 7:00 p.m.",
        "¿Hay estacionamiento?" to "Sí, el estacionamiento cuesta $80 por auto.",
        "¿Puedo entrar con niños?" to "Menores de 12 años entran gratis con un adulto.",
    )

    @Test
    fun cuerpoSoloLlevaLoQueLaApiAcepta() {
        val historial = listOf(
            AsistenteIa.Turno(true, "hola"),
            AsistenteIa.Turno(false, "de la faq", local = true),
            AsistenteIa.Turno(false, "de la ia"),
        )
        val o = AsistenteIa.cuerpo(
            "  ¿Dónde estaciono?  ", "noche-1", historial,
            listOf("ABC123" to "t".repeat(20), "mal id!" to "t".repeat(20), "XYZ999" to "corto"),
        )
        assertEquals("¿Dónde estaciono?", o.getString("question"))
        assertEquals("noche-1", o.getString("eventSlug"))
        assertEquals(2, o.getJSONArray("history").length())
        assertEquals("assistant", o.getJSONArray("history").getJSONObject(1).getString("role"))
        assertEquals(1, o.getJSONArray("orders").length())
        assertFalse(AsistenteIa.cuerpo("hola", "Con Mayúsculas", emptyList(), emptyList()).has("eventSlug"))
    }

    @Test
    fun leeAccionesConocidasYDescartaLasDemas() {
        val r = AsistenteIa.leer(
            JSONObject(
                """{"answer":"Tu boleto está en Mis boletos.","confidence":"alta","sources":[],
                   "actions":[{"type":"abrir_boleto","publicId":"ABC123"},{"type":"volar","publicId":""},{"type":"comprar","publicId":"x"}]}""",
            ),
        )
        assertEquals("Tu boleto está en Mis boletos.", r.texto)
        assertEquals(listOf(AsistenteIa.Accion.AbrirBoleto, AsistenteIa.Accion.Comprar), r.botones.map { it.accion })
        assertEquals("ABC123", r.botones[0].publicId)
        assertNull(r.botones[1].publicId)
        assertTrue(r.segura)
    }

    @Test
    fun faqLocalEncuentraPorPalabrasSinAcentos() {
        assertEquals(faq[0], AsistenteIa.buscarEnFaq("a que hora abren", faq))
        assertEquals(faq[1], AsistenteIa.buscarEnFaq("¿dónde dejo el carro? ¿estacionamientos?", faq))
        assertNull(AsistenteIa.buscarEnFaq("¿que es esto?", faq))
        val sin = AsistenteIa.respuestaLocal("¿venden comida vegana?", faq)
        assertTrue(sin.local)
        assertEquals(AsistenteIa.Accion.Contacto, sin.botones.single().accion)
    }

    @Test
    fun sugerenciasSinRepetir() {
        val s = AsistenteIa.sugerencias(faq, conBoletos = true)
        assertEquals(4, s.size)
        assertEquals(s.size, s.map { AsistenteIa.normalizar(it) }.toSet().size)
        assertEquals("¿Dónde está mi boleto?", AsistenteIa.sugerencias(emptyList(), conBoletos = true).first())
    }
}
