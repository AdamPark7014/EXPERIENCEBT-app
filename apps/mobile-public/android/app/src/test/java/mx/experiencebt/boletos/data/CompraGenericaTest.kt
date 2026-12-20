package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Compra genérica (ronda 9 §1.4/§1.6/§1.8): detalle del evento, campos por boleto, tope y cartera de varios hosts. */
class CompraGenericaTest {
    @Test fun detalleGenericoDelEvento() {
        val e = Api.parseEvento(
            JSONObject(
                """{"id":"ev","slug":"noche","title":"Noche","status":"RESCHEDULED","image":"/api/v1/tenant/assets/o/p.webp",
                   "doorsAt":"2027-04-25T01:00:00.000Z","startsAt":"2027-04-25T02:30:00.000Z","currency":"MXN",
                   "venue":{"name":"Auditorio","city":"Puebla","address":"Av. 1","latitude":"19.04","longitude":-98.2},
                   "organization":{"name":"Noche SA","verified":true},"refundable":false,"transferAllowed":false,
                   "maxTicketsPerOrder":8,"storefront":{"maxPerOrder":6,"legalText":"Sin reembolsos."},
                   "offers":[{"id":"a","name":"VIP","basePrice":"900","remainingQuantity":0,"isAvailable":false},
                             {"id":"b","name":"General","basePrice":"450","remainingQuantity":90,"isAvailable":true}],
                   "sale":{"state":"ON_SALE","canPurchase":true,"message":"Últimos días","requiresCode":true}}""",
            ),
            "pruebanoche.experiencebt.com.mx",
        )
        assertEquals("RESCHEDULED", e.extra.estado)
        assertEquals("https://pruebanoche.experiencebt.com.mx/api/v1/tenant/assets/o/p.webp", e.extra.imagen)
        assertEquals("Auditorio", e.extra.sede!!.nombre)
        assertEquals("19.04,-98.2(Auditorio)", e.extra.sede!!.consultaMapa)
        assertTrue(e.extra.verificado)
        assertEquals(false, e.extra.reembolsable)
        assertEquals(6, e.maxPorOrden)
        assertEquals("Últimos días", e.extra.mensajeVenta)
        assertTrue(e.extra.requiereCodigo)
        assertEquals(2, e.ofertas.size)
    }

    @Test fun topePorOmision() {
        val e = Api.parseEvento(JSONObject("""{"id":"x","slug":"x","title":"x","offers":[],"sale":{}}"""))
        assertEquals(10, e.maxPorOrden)
        assertNull(e.extra.sede)
    }

    @Test fun camposPorBoleto() {
        val c = CamposCompra.deApi(
            JSONObject("""{"holderName":true,"holderId":false,"questions":[{"label":"Talla","required":true},{"label":"Alergias","required":false},{"label":"x","required":true}],"maxPerOrder":4}"""),
        )
        assertTrue(c.pideAsistentes)
        assertEquals(2, c.preguntas.size)
        assertEquals(4, c.maxPorOrden)
        val a = Asistente(nombre = "Ana López", respuestas = listOf("M", ""))
        assertTrue(a.completo(c))
        assertFalse(Asistente(nombre = "Ana", respuestas = listOf("", "x")).completo(c))
        val j = a.aJson(c)
        assertEquals("Ana López", j.getString("name"))
        assertFalse(j.has("idNumber"))
        assertEquals(2, j.getJSONArray("answers").length())
        assertFalse(CamposCompra.deApi(JSONObject("""{"holderName":false,"holderId":false,"questions":[],"maxPerOrder":null}""")).pideAsistentes)
    }

    @Test fun carteraViejaPasaALaFeria() {
        val raw = """[{"publicId":"EBT-1","token":"t","titulo":"Feria de Puebla 2027","estado":"COMPLETED","codigos":[],"guardadaEn":1},
                      {"host":"pruebanoche.experiencebt.com.mx","publicId":"EBT-2","token":"t","titulo":"Noche","estado":"PENDING","codigos":[],"guardadaEn":2,
                       "eventoSlug":"noche","inicia":1800000000000,"marca":{"primario":"#FFD400","secundario":"#222222","acento":null}}]"""
        val l = Cartera.leerLista(raw)
        assertEquals(Catalogo.HOST_FERIA, l[0].host)
        assertNull(l[0].eventoSlug)
        assertEquals("pruebanoche.experiencebt.com.mx", l[1].host)
        assertEquals("noche", l[1].eventoSlug)
        assertEquals("#FFD400", l[1].marca!!.primario)
        assertTrue(l[1].pasada(1800000000000 + 2 * 86_400_000L))
        assertFalse(l[1].pasada(1800000000000))
        assertFalse(l[0].pasada(Long.MAX_VALUE))
    }
}
