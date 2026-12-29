package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** `OrderStatus` → lo que enseña la cartera, detalle de la compra y renovación de la llave (ronda 8 §4.3–4.5). */
class OrdenesTest {
    private val creada = Instant.parse("2027-01-15T16:03:00Z").toEpochMilli()
    private val min = 60_000L

    @Test fun estadosDeLaApi() {
        assertEquals(EstadoPago.PENDIENTE, EstadoPago.deApi("PENDING"))
        assertEquals(EstadoPago.PAGADA, EstadoPago.deApi("COMPLETED"))
        assertEquals(EstadoPago.FALLIDA, EstadoPago.deApi("FAILED"))
        assertEquals(EstadoPago.CANCELADA, EstadoPago.deApi("CANCELLED"))
        assertEquals(EstadoPago.REEMBOLSADA, EstadoPago.deApi("REFUNDED"))
        assertEquals(EstadoPago.REEMBOLSO_PARCIAL, EstadoPago.deApi("PARTIALLY_REFUNDED"))
        // Lo que guardaban versiones anteriores de la app.
        assertEquals(EstadoPago.PENDIENTE, EstadoPago.deApi("PENDING_PAYMENT"))
        assertEquals(EstadoPago.CANCELADA, EstadoPago.deApi("EXPIRED"))
        assertEquals(EstadoPago.PENDIENTE, EstadoPago.deApi(""))
        assertTrue(EstadoPago.REEMBOLSO_PARCIAL.conAccesos)
        assertFalse(EstadoPago.REEMBOLSADA.conAccesos)
        assertTrue(EstadoOrden("PARTIALLY_REFUNDED", 0.0).pagada)
        assertTrue(EstadoOrden("FAILED", 0.0).cancelada)
        assertTrue(EstadoOrden("CANCELLED", 0.0).cancelada)
        assertFalse(EstadoOrden("REFUNDED", 0.0).cancelada)
    }

    @Test fun pastillaDeCadaEstado() {
        assertEquals(Situacion.CONFIRMANDO, Situacion.de("PENDING", creada, creada + 29 * min, false))
        assertEquals(Situacion.PAGO_PENDIENTE, Situacion.de("PENDING", creada, creada + 31 * min, false))
        assertEquals(Situacion.CONFIRMANDO, Situacion.de("PENDING", null, creada, false))
        assertEquals(Situacion.NO_COMPLETADA, Situacion.de("FAILED", creada, creada, false))
        assertEquals(Situacion.NO_COMPLETADA, Situacion.de("CANCELLED", creada, creada, false))
        assertEquals(Situacion.REQUIERE_ATENCION, Situacion.de("FAILED", creada, creada, true))
        assertEquals(Situacion.REEMBOLSADA, Situacion.de("REFUNDED", creada, creada, false))
        assertEquals(Situacion.REEMBOLSO_PARCIAL, Situacion.de("PARTIALLY_REFUNDED", creada, creada, false))
        assertEquals(Situacion.PAGADA, Situacion.de("COMPLETED", creada, creada, false))
        assertEquals("Pago no completado", Situacion.NO_COMPLETADA.pastilla)
    }

    @Test fun eventoCanceladoOMovido() {
        fun con(evento: String?, total: String = "113.92", devuelto: String = "0", canal: String = "WEB") = orden("COMPLETED").conDetalle(
            DetalleOrden.deApi(JSONObject(detalleApi).put("totalAmount", total).put("refundedAmount", devuelto).put("channel", canal)
                .apply { evento?.let { getJSONObject("event").put("status", it) } }), creada,
        )
        val dinero = { v: Double -> "$%.2f".format(java.util.Locale.US, v) }
        val cancelado = con("CANCELLED")
        assertEquals(Situacion.EVENTO_CANCELADO, cancelado.situacion(creada))
        assertFalse(cancelado.pagada)
        assertTrue(cancelado.textoCancelado(dinero).startsWith("Te devolvemos $113.92, con el cargo por servicio incluido"))
        assertTrue(con("CANCELLED", canal = "TAQUILLA", devuelto = "13.92").textoCancelado(dinero).startsWith("Te devolvemos $100.00 en la taquilla"))
        assertEquals("Ya te devolvimos todo lo que pagaste.", con("CANCELLED", devuelto = "113.92").textoCancelado(dinero))
        assertTrue(con("CANCELLED", total = "0").textoCancelado(dinero).contains("no hay nada que devolver"))
        // Ya reembolsada: manda el reembolso, no la cancelación.
        assertEquals(Situacion.REEMBOLSADA, cancelado.copy(estado = "REFUNDED").situacion(creada))
        val movido = con("RESCHEDULED")
        assertTrue(movido.pagada && movido.cambioDeFecha)
        // Una API anterior no manda el estado del evento: todo sigue igual.
        assertEquals(Situacion.PAGADA, con(null).situacion(creada))
    }

    @Test fun continuarPagoSoloMientrasViveElApartado() {
        val o = orden(estado = "PENDING", urlPago = "https://pago.example/x")
        assertTrue(o.puedeContinuarPago(creada + 10 * min))
        assertFalse(o.puedeContinuarPago(creada + 31 * min))
        assertFalse(o.copy(estado = "FAILED").puedeContinuarPago(creada + 10 * min))
        assertFalse(o.copy(urlPago = null).puedeContinuarPago(creada + 10 * min))
    }

    private val detalleApi = """
        {"publicId":"EBT-7Q2K9M","status":"COMPLETED","createdAt":"2027-01-15T16:03:00.000Z",
         "completedAt":"2027-01-15T16:04:12.000Z","buyerName":"Ana López","buyerEmail":"ana@ejemplo.com",
         "subtotal":"100","fees":"12","discountAmount":"0","taxAmount":"1.92","totalAmount":"113.92","currency":"MXN",
         "paymentMethod":"CARD","channel":"WEB",
         "items":[{"quantity":2,"unitPrice":"50","unitFees":"6","subtotal":"100",
                   "offer":{"id":"of1","name":"Entrada General","zone":"General","basePrice":"50"},
                   "tickets":[{"id":"t1","code":"CODIGO-FIJO-1","status":"SOLD"}]}],
         "event":{"id":"ev1","title":"Feria de Puebla 2027","startsAt":"2027-04-22T16:00:00.000Z",
                  "venue":{"name":"Centro Expositor","city":"Puebla","address":"Los Fuertes"}},
         "payment":{"status":"COMPLETED","method":"CARD","gateway":"CENTUMPAY"},
         "posOps":{"paidUnfulfilled":false},
         "capabilityToken":"llave-nueva-45-dias"}
    """.trimIndent()

    @Test fun leeElDetalleDeLaCompra() {
        val d = DetalleOrden.deApi(JSONObject(detalleApi))
        assertEquals("EBT-7Q2K9M", d.publicId)
        assertEquals(Instant.parse("2027-01-15T16:03:00Z"), d.creadaEn)
        assertEquals("Ana López", d.nombre)
        assertEquals(113.92, d.total, 0.0)
        assertEquals(12.0, d.cargos, 0.0)
        assertEquals(1.92, d.iva, 0.0)
        assertEquals("Tarjeta", d.metodoTexto)
        assertEquals(1, d.lineas.size)
        assertEquals(2, d.lineas[0].cantidad)
        assertEquals("Entrada General", d.lineas[0].nombre)
        assertEquals("Centro Expositor", d.sede)
        assertFalse(d.pagoSinLugar)
        assertEquals("llave-nueva-45-dias", d.token)
        assertTrue(DetalleOrden.deApi(JSONObject("""{"status":"FAILED","posOps":{"paidUnfulfilled":true}}""")).pagoSinLugar)
    }

    @Test fun laCopiaGuardadaNoLlevaLlaveNiCodigosFijos() {
        val d = DetalleOrden.deApi(JSONObject(detalleApi)).copy(token = null)
        val guardado = d.aJson().toString()
        assertFalse(guardado.contains("CODIGO-FIJO-1"))
        assertFalse(guardado.contains("llave-nueva-45-dias"))
        assertEquals(d, DetalleOrden.deApi(JSONObject(guardado)))
    }

    @Test fun laLlaveNuevaSeGuardaSinPerderLosPases() {
        val pases = PasesOrden("EBT-7Q2K9M", "Feria", null, 15, "qr-v2", listOf(Pase("t1", "ev1", "k1", "SOLD")), 0L, 1L)
        val vieja = orden(estado = "COMPLETED", token = "llave-vieja", pases = pases).copy(enlaceVencido = true)
        val d = DetalleOrden.deApi(JSONObject(detalleApi))
        val nueva = vieja.conDetalle(d, ahoraMs = 42L)
        assertEquals("llave-nueva-45-dias", nueva.token)
        assertEquals(pases, nueva.pases)
        assertFalse(nueva.enlaceVencido)
        assertEquals(42L, nueva.detalleEn)
        assertNull(nueva.detalle?.token)
        assertEquals(creada, nueva.creadaEn)

        // Sin llave nueva en la respuesta, se conserva la que había.
        val sinLlave = vieja.conDetalle(d.copy(token = null), 42L)
        assertEquals("llave-vieja", sinLlave.token)
    }

    @Test fun unEventoDeVariosDiasSigueVigenteHastaSuUltimoDia() {
        val d = DetalleOrden.deApi(
            JSONObject("""{"publicId":"EBT-7Q2K9M","status":"COMPLETED","event":{"title":"Feria","startsAt":"2027-04-22T16:00:00Z","endsAt":"2027-05-10T08:00:00Z"}}"""),
        )
        val o = orden(estado = "COMPLETED").conDetalle(d, 1L)
        assertTrue(o.variosDias)
        assertFalse(o.pasada(Instant.parse("2027-04-30T18:00:00Z").toEpochMilli()))
        assertTrue(o.pasada(Instant.parse("2027-05-12T18:00:00Z").toEpochMilli()))
    }

    @Test fun elDetalleActualizaElEstadoYQuitaElCobro() {
        val pendiente = orden(estado = "PENDING", urlPago = "https://pago.example/x")
        val fallida = pendiente.conDetalle(DetalleOrden.deApi(JSONObject("""{"publicId":"EBT-7Q2K9M","status":"FAILED","posOps":{"paidUnfulfilled":true}}""")), 1L)
        assertEquals("FAILED", fallida.estado)
        assertNull(fallida.urlPago)
        assertTrue(fallida.pagoSinLugar)
        assertEquals(Situacion.REQUIERE_ATENCION, fallida.situacion(creada))
    }

    private fun orden(estado: String, token: String = "llave", urlPago: String? = null, pases: PasesOrden? = null) = OrdenGuardada(
        host = "feriapuebla.experiencebt.com.mx", publicId = "EBT-7Q2K9M", token = token, titulo = "Feria",
        estado = estado, codigos = emptyList(), guardadaEn = creada, pases = pases, urlPago = urlPago, creadaEn = creada,
    )
}
