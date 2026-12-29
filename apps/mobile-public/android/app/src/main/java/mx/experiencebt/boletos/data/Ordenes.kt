package mx.experiencebt.boletos.data

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

/** `OrderStatus` de la API (`PENDING`, `COMPLETED`, `FAILED`, `CANCELLED`, `REFUNDED`, `PARTIALLY_REFUNDED`). */
enum class EstadoPago(val api: String) {
    PENDIENTE("PENDING"),
    PAGADA("COMPLETED"),
    FALLIDA("FAILED"),
    CANCELADA("CANCELLED"),
    REEMBOLSADA("REFUNDED"),
    REEMBOLSO_PARCIAL("PARTIALLY_REFUNDED");

    /** Hay accesos que entran: pagada, o con reembolso parcial (los reembolsados ya no vienen en `/passes`). */
    val conAccesos: Boolean get() = this == PAGADA || this == REEMBOLSO_PARCIAL

    /** Ya no va a cambiar sola: no hace falta preguntar su estado al abrir la app. */
    val final: Boolean get() = this == FALLIDA || this == CANCELADA || this == REEMBOLSADA

    companion object {
        fun deApi(estado: String?): EstadoPago = when (estado?.uppercase()) {
            "COMPLETED" -> PAGADA
            "FAILED" -> FALLIDA
            "CANCELLED", "EXPIRED" -> CANCELADA
            "REFUNDED" -> REEMBOLSADA
            "PARTIALLY_REFUNDED" -> REEMBOLSO_PARCIAL
            // PENDING, el «PENDING_PAYMENT» que guardaban versiones anteriores de la app, vacío o desconocido.
            else -> PENDIENTE
        }
    }
}

/**
 * Lo que la cartera enseña de una orden (pastilla en la tarjeta y pantalla del boleto), según ronda 8 §4.3.
 * [pastilla] es el texto corto de la tarjeta.
 */
enum class Situacion(val pastilla: String) {
    CONFIRMANDO("Confirmando pago"),
    PAGO_PENDIENTE("Pago pendiente"),
    NO_COMPLETADA("Pago no completado"),
    REQUIERE_ATENCION("Requiere atención"),
    REEMBOLSADA("Reembolsada"),
    REEMBOLSO_PARCIAL("Reembolso parcial"),
    /** El evento se canceló y la compra aún no se devuelve: no hay pase que enseñar, hay dinero que regresar. */
    EVENTO_CANCELADO("Evento cancelado"),
    PAGADA("Pagada");

    companion object {
        /** Minutos que dura el apartado con la pasarela: pasado esto, un PENDING ya no se va a confirmar solo. */
        const val MINUTOS_PAGO = 30L

        fun de(estado: String, creadaEnMs: Long?, ahoraMs: Long, pagoSinLugar: Boolean): Situacion =
            when (EstadoPago.deApi(estado)) {
                EstadoPago.PAGADA -> PAGADA
                EstadoPago.REEMBOLSO_PARCIAL -> REEMBOLSO_PARCIAL
                EstadoPago.REEMBOLSADA -> REEMBOLSADA
                EstadoPago.FALLIDA -> if (pagoSinLugar) REQUIERE_ATENCION else NO_COMPLETADA
                EstadoPago.CANCELADA -> NO_COMPLETADA
                EstadoPago.PENDIENTE ->
                    if (creadaEnMs != null && ahoraMs - creadaEnMs > MINUTOS_PAGO * 60_000) PAGO_PENDIENTE else CONFIRMANDO
            }

        /** «Continuar pago» solo mientras el apartado de la pasarela sigue vivo. */
        fun pagoVigente(creadaEnMs: Long?, ahoraMs: Long): Boolean =
            creadaEnMs != null && ahoraMs - creadaEnMs in 0..(MINUTOS_PAGO * 60_000)
    }
}

/** Un renglón del recibo: «Entrada General × 2». */
data class LineaOrden(
    val nombre: String,
    val zona: String?,
    val cantidad: Int,
    val precioUnitario: Double,
    val cargoUnitario: Double,
    val subtotal: Double,
)

/**
 * Detalle de la compra (`GET /orders/:publicId?token=`). Se guarda en la cartera para verlo sin señal. Nunca guarda
 * los códigos fijos de `items[].tickets[]` (en ventas en línea solo entra el QR dinámico) ni la llave de la orden:
 * [token] solo se usa para renovar la de la cartera.
 */
data class DetalleOrden(
    val publicId: String,
    val estado: String,
    val creadaEn: Instant?,
    val completadaEn: Instant?,
    val nombre: String?,
    val correo: String?,
    val subtotal: Double,
    val cargos: Double,
    val descuento: Double,
    val iva: Double,
    val total: Double,
    val moneda: String,
    val metodo: String?,
    val canal: String?,
    val lineas: List<LineaOrden>,
    val eventoTitulo: String?,
    val eventoInicia: Instant?,
    /** Sin el, un evento de varios dias se iria a «Pasados» al segundo dia. */
    val eventoTermina: Instant?,
    val eventoZona: String? = null,
    val sede: String?,
    val ciudad: String?,
    val direccion: String?,
    /** `posOps.paidUnfulfilled`: el pago llegó cuando ya no había lugar (hay que devolverlo). */
    val pagoSinLugar: Boolean,
    val token: String?,
    /** `EventStatus` de la API: aquí importan `CANCELLED` y `RESCHEDULED`. */
    val eventoEstado: String? = null,
    /** Lo ya devuelto de esta compra. */
    val devuelto: Double = 0.0,
    /** Página de cobro de una compra que sigue sin pagarse. */
    val urlPago: String? = null,
) {
    val porDevolver: Double get() = (total - devuelto).coerceAtLeast(0.0)

    /** «Tarjeta», «SPEI», «OXXO»… */
    val metodoTexto: String?
        get() = when (metodo?.uppercase()) {
            null, "" -> null
            "CARD" -> "Tarjeta"
            "SPEI" -> "SPEI"
            "OXXO" -> "OXXO"
            "CASH" -> "Efectivo"
            else -> metodo.lowercase().replaceFirstChar { it.uppercase() }
        }

    /** Copia para guardar: los mismos nombres de la API (se relee con [deApi]) y sin token ni códigos. */
    fun aJson(): JSONObject = JSONObject()
        .put("publicId", publicId)
        .put("status", estado)
        .put("createdAt", creadaEn?.toString() ?: JSONObject.NULL)
        .put("completedAt", completadaEn?.toString() ?: JSONObject.NULL)
        .put("buyerName", nombre ?: JSONObject.NULL)
        .put("buyerEmail", correo ?: JSONObject.NULL)
        .put("subtotal", subtotal.toString())
        .put("fees", cargos.toString())
        .put("discountAmount", descuento.toString())
        .put("taxAmount", iva.toString())
        .put("totalAmount", total.toString())
        .put("refundedAmount", devuelto.toString())
        .put("currency", moneda)
        .put("paymentMethod", metodo ?: JSONObject.NULL)
        .put("channel", canal ?: JSONObject.NULL)
        .put(
            "items",
            JSONArray().apply {
                lineas.forEach { l ->
                    put(
                        JSONObject()
                            .put("quantity", l.cantidad)
                            .put("unitPrice", l.precioUnitario.toString())
                            .put("unitFees", l.cargoUnitario.toString())
                            .put("subtotal", l.subtotal.toString())
                            .put("offer", JSONObject().put("name", l.nombre).put("zone", l.zona ?: JSONObject.NULL)),
                    )
                }
            },
        )
        .put(
            "event",
            JSONObject()
                .put("title", eventoTitulo ?: JSONObject.NULL)
                .put("startsAt", eventoInicia?.toString() ?: JSONObject.NULL)
                .put("timezone", eventoZona ?: JSONObject.NULL)
                .put("status", eventoEstado ?: JSONObject.NULL)
                .put("endsAt", eventoTermina?.toString() ?: JSONObject.NULL)
                .put(
                    "venue",
                    JSONObject().put("name", sede ?: JSONObject.NULL).put("city", ciudad ?: JSONObject.NULL)
                        .put("address", direccion ?: JSONObject.NULL),
                ),
        )
        .put("posOps", JSONObject().put("paidUnfulfilled", pagoSinLugar))

    companion object {
        fun deApi(o: JSONObject): DetalleOrden {
            val items = o.optJSONArray("items") ?: JSONArray()
            val evento = o.optJSONObject("event")
            val sede = evento?.optJSONObject("venue")
            return DetalleOrden(
                publicId = o.optString("publicId"),
                estado = o.optString("status"),
                creadaEn = o.instante("createdAt"),
                completadaEn = o.instante("completedAt"),
                nombre = o.optStringOrNull("buyerName"),
                correo = o.optStringOrNull("buyerEmail"),
                subtotal = o.monto("subtotal"),
                cargos = o.monto("fees"),
                descuento = o.monto("discountAmount"),
                iva = o.monto("taxAmount"),
                total = o.monto("totalAmount"),
                moneda = o.optStringOrNull("currency") ?: "MXN",
                metodo = o.optStringOrNull("paymentMethod"),
                canal = o.optStringOrNull("channel"),
                lineas = (0 until items.length()).mapNotNull { i ->
                    val it = items.optJSONObject(i) ?: return@mapNotNull null
                    val oferta = it.optJSONObject("offer")
                    LineaOrden(
                        nombre = oferta?.optStringOrNull("name") ?: "Acceso",
                        zona = oferta?.optStringOrNull("zone"),
                        cantidad = it.optInt("quantity", 1),
                        precioUnitario = it.monto("unitPrice"),
                        cargoUnitario = it.monto("unitFees"),
                        subtotal = it.monto("subtotal"),
                    )
                },
                eventoTitulo = evento?.optStringOrNull("title"),
                eventoInicia = evento?.instante("startsAt"),
                eventoZona = evento?.optStringOrNull("timezone"),
                eventoTermina = evento?.instante("endsAt"),
                sede = sede?.optStringOrNull("name"),
                ciudad = sede?.optStringOrNull("city"),
                direccion = sede?.optStringOrNull("address"),
                pagoSinLugar = o.optJSONObject("posOps")?.optBoolean("paidUnfulfilled", false) == true,
                token = o.optStringOrNull("capabilityToken"),
                eventoEstado = evento?.optStringOrNull("status"),
                devuelto = o.monto("refundedAmount"),
                urlPago = o.optJSONObject("pendingPayment")?.optJSONObject("metadata")?.optStringOrNull("redirectUrl"),
            )
        }
    }
}

private fun JSONObject.instante(key: String): Instant? =
    optStringOrNull(key)?.let { runCatching { Instant.parse(it) }.getOrNull() }
