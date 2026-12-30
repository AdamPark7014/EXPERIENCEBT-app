package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Contrato de `/discovery/events/:slug` tal como lo sirve producción (dic-2026). */
class ApiParseTest {
    private val muestra = """
        {"id":"ev1","slug":"feria-puebla-2027","title":"Feria de Puebla 2027","description":null,
         "startsAt":"2027-04-22T16:00:00.000Z","endsAt":"2027-05-10T08:00:00.000Z",
         "salesStartAt":"2027-01-15T16:00:00.000Z","minPrice":"50","currency":"MXN",
         "offers":[{"id":"of1","name":"Entrada General","zone":"General","basePrice":"50",
           "remainingQuantity":20000,"maxPerOrder":10,"isAvailable":true}],
         "sale":{"state":"ANNOUNCED","canPurchase":false,"nextChangeAt":"2027-01-15T16:00:00.000Z"},
         "queueEnabled":false}
    """.trimIndent()

    @Test fun losAvisosDeLaAperturaSeLeenEnEspanol() {
        assertTrue(Api.traducir("Not enough tickets available")!!.startsWith("Ya no quedan"))
        assertTrue(Api.traducir("Invalid or expired holds")!!.contains("se liberaron"))
        assertEquals(null, Api.traducir("Request failed"))
        assertTrue(ApiError(400, "", ApiError.APARTADO_VENCIDO).sinApartado)
    }

    @Test fun elAvisoDelTurnoLlegaAntesDeLoEstimado() {
        assertEquals(450L, mx.experiencebt.boletos.avisos.AvisosApertura.esperaTurno(600))
        assertEquals(15L, mx.experiencebt.boletos.avisos.AvisosApertura.esperaTurno(5))
    }

    @Test fun leeEventoYOferta() {
        val e = Api.parseEvento(JSONObject(muestra))
        assertEquals("Feria de Puebla 2027", e.titulo)
        assertEquals(50.0, e.ofertas.single().precio, 0.0)
        assertEquals(10, e.ofertas.single().maxPorOrden)
        assertFalse(e.venta.puedeComprar)
        assertEquals("2027-01-15T16:00:00Z", e.ventaInicia.toString())
        assertEquals(null, e.descripcion)
    }

    @Test fun ventaEnLineaSigueALaApiPorTienda() {
        // CentumPay (13-12): la API dice si esta tienda cobra; la app no exige Mercado Pago.
        assertTrue(ConfigPago("CENTUMPAY", lista = false, ventaApi = true).ventaEnLinea)
        assertFalse(ConfigPago("CENTUMPAY", lista = true, ventaApi = false).ventaEnLinea)
        assertFalse(ConfigPago("MERCADOPAGO", lista = true, ventaApi = false).ventaEnLinea)
    }

    @Test fun ventaEnLineaSoloConMercadoPagoListo() {
        assertFalse(ConfigPago("MERCADOPAGO", lista = false).ventaEnLinea)
        assertFalse(ConfigPago("BANORTE", lista = true).ventaEnLinea)
        assertTrue(ConfigPago("MERCADOPAGO", lista = true).ventaEnLinea)
    }
}
