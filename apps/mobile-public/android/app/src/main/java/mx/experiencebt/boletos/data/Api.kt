package mx.experiencebt.boletos.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.time.Instant
import java.util.UUID
import java.util.concurrent.TimeUnit

/**
 * Error con mensaje ya legible para el comprador. [codigo] es la constante que la API manda para que el cliente
 * reaccione (`QUEUE_REQUIRED`, `QUEUE_PASS_EXPIRED`, `QUEUE_PASS_USED`…), o null.
 */
class ApiError(val status: Int, message: String, val codigo: String? = null) : Exception(message) {
    val sinRed: Boolean get() = status == 0

    /** La llave de la orden venció o no vale: hay que reabrir el enlace del correo. */
    val llaveVencida: Boolean get() = status == 401
}

data class Oferta(
    val id: String,
    val nombre: String,
    val zona: String,
    val precio: Double,
    val restantes: Int,
    val maxPorOrden: Int,
    val disponible: Boolean,
)

data class EstadoVenta(val estado: String, val puedeComprar: Boolean, val siguienteCambio: Instant?)

data class Evento(
    val id: String,
    val slug: String,
    val titulo: String,
    val descripcion: String?,
    val inicia: Instant?,
    val termina: Instant?,
    val ventaInicia: Instant?,
    val precioMin: Double?,
    val moneda: String,
    val ofertas: List<Oferta>,
    val venta: EstadoVenta,
    val filaVirtual: Boolean,
)

data class ConfigPago(
    val pasarela: String?,
    val lista: Boolean,
    /** `onlineSales` de la API: la pasarela de ESTA tienda puede cobrar (CentumPay, Mercado Pago…). */
    val ventaApi: Boolean? = null,
) {
    /**
     * Misma regla que `onlineSalesOpen` de la web: manda lo que diga la API por tienda; solo una API vieja sin
     * `onlineSales` cae a la regla anterior (Mercado Pago con token).
     */
    val ventaEnLinea: Boolean get() = ventaApi ?: (pasarela == "MERCADOPAGO" && lista)
}

data class OrdenCreada(val publicId: String, val token: String, val urlPago: String?, val total: Double)

/** `GET /orders/:id/status`: estado público de la orden (sin token). */
data class EstadoOrden(val estado: String, val total: Double) {
    private val pago: EstadoPago get() = EstadoPago.deApi(estado)

    /** Hay accesos válidos: pagada o con reembolso parcial. */
    val pagada: Boolean get() = pago.conAccesos

    /** El cobro no se completó (FAILED o CANCELLED): no se hizo cargo. */
    val cancelada: Boolean get() = pago == EstadoPago.FALLIDA || pago == EstadoPago.CANCELADA
}

data class CodigoQr(val id: String, val codigo: String)

/** Cliente HTTP de la tienda: mismo contrato que `apps/web` (sin sesión, token por orden). */
class Api(private val evento: EventoCatalogo) {

    private val json = "application/json; charset=utf-8".toMediaType()

    suspend fun evento(): Evento = withContext(Dispatchers.IO) {
        parseEvento(JSONObject(get("/discovery/events/${evento.slug}")))
    }

    suspend fun configPago(): ConfigPago = withContext(Dispatchers.IO) {
        val o = JSONObject(get("/payments/config"))
        val faltan = o.optJSONObject("validation")?.optJSONArray("missing")?.strings().orEmpty()
        ConfigPago(
            o.optStringOrNull("gateway"),
            lista = "MP_ACCESS_TOKEN" !in faltan,
            ventaApi = if (o.has("onlineSales") && !o.isNull("onlineSales")) o.optBoolean("onlineSales") else null,
        )
    }

    /**
     * Total real del carrito (`POST /pricing/calculate-cart`): la API suma cargo por servicio e IVA. La app nunca
     * cobra un monto que solo calculó el teléfono.
     */
    suspend fun cotizar(eventId: String, ofertaId: String, cantidad: Int): Desglose = withContext(Dispatchers.IO) {
        val body = JSONObject()
            .put("eventId", eventId)
            .put("items", JSONArray().put(JSONObject().put("offerId", ofertaId).put("quantity", cantidad)))
        Desglose.deApi(JSONObject(post("/pricing/calculate-cart", body, emptyMap())), cantidad)
    }

    /** Formarse en la fila virtual (`POST /queue/:eventId/join`, 10 por minuto). */
    suspend fun unirseFila(eventId: String): EstadoFila = withContext(Dispatchers.IO) {
        EstadoFila.deApi(JSONObject(post("/queue/$eventId/join", JSONObject(), emptyMap())))
    }

    /** Lugar en la fila (`GET /queue/:eventId/status?ticket=`, 60 por minuto). */
    suspend fun estadoFila(eventId: String, ticket: String): EstadoFila = withContext(Dispatchers.IO) {
        EstadoFila.deApi(JSONObject(get("/queue/$eventId/status?ticket=${cod(ticket)}")))
    }

    /**
     * Aparta [cantidad] accesos de una oferta de admisión general. Devuelve los ids del apartado. Con la fila
     * encendida, [pasoFila] es el pase que entregó la fila (`x-queue-pass`).
     */
    suspend fun apartar(eventId: String, ofertaId: String, cantidad: Int, sesion: String, pasoFila: String? = null): List<String> =
        withContext(Dispatchers.IO) {
            val body = JSONObject()
                .put("eventId", eventId)
                .put("offerId", ofertaId)
                .put("quantity", cantidad)
                .put("sessionId", sesion)
            val o = JSONObject(post("/inventory/holds", body, encabezadoFila(pasoFila)))
            val ids = o.optJSONArray("holds")?.let { arr -> (0 until arr.length()).map { arr.getJSONObject(it).getString("id") } }.orEmpty()
            if (ids.size < cantidad) throw ApiError(409, "Solo quedan ${ids.size} accesos. Ajusta la cantidad.")
            ids
        }

    suspend fun crearOrden(
        eventId: String,
        ofertaId: String,
        apartados: List<String>,
        nombre: String,
        correo: String,
        llave: String,
        pasoFila: String? = null,
    ): OrdenCreada = withContext(Dispatchers.IO) {
        val ids = JSONArray(apartados)
        val body = JSONObject()
            .put("eventId", eventId)
            .put("items", JSONArray().put(JSONObject().put("offerId", ofertaId).put("holdIds", ids)))
            .put("holdIds", ids)
            .put("buyerName", nombre.trim())
            .put("buyerEmail", correo.trim().lowercase())
            .put("paymentMethod", "CARD")
        val o = JSONObject(post("/orders", body, mapOf("Idempotency-Key" to llave) + encabezadoFila(pasoFila)))
        OrdenCreada(
            publicId = o.getString("publicId"),
            token = o.optString("capabilityToken"),
            urlPago = o.optJSONObject("paymentAction")?.optStringOrNull("redirectUrl"),
            total = o.optString("totalAmount").toDoubleOrNull() ?: 0.0,
        )
    }

    suspend fun estadoOrden(publicId: String): EstadoOrden = withContext(Dispatchers.IO) {
        val o = JSONObject(get("/orders/$publicId/status"))
        EstadoOrden(o.optString("status"), o.optString("totalAmount").toDoubleOrNull() ?: 0.0)
    }

    /**
     * Detalle de la compra (`GET /orders/:publicId?token=`). Trae una `capabilityToken` nueva: si la orden está pagada
     * dura hasta un día después del evento (entre 45 y 400 días); si no, 45 días. Guardarla mantiene viva la llave de
     * la orden hasta la feria.
     */
    suspend fun detalle(publicId: String, token: String): DetalleOrden = withContext(Dispatchers.IO) {
        DetalleOrden.deApi(JSONObject(get("/orders/$publicId?token=${cod(token)}")))
    }

    /**
     * Pide reenviar los enlaces de las compras de un correo (`POST /orders/recover`). La API responde 202 siempre,
     * haya o no compras; 429 si se pidió hace poco; 404 si el servidor aún no tiene esta función.
     */
    suspend fun recuperar(correo: String) = withContext(Dispatchers.IO) {
        post("/orders/recover", JSONObject().put("email", correo.trim().lowercase()), emptyMap())
        Unit
    }

    suspend fun codigos(publicId: String, token: String): Pair<String, List<CodigoQr>> = withContext(Dispatchers.IO) {
        val o = JSONObject(get("/orders/$publicId/qrcodes?token=${cod(token)}"))
        val arr = o.optJSONArray("tickets") ?: JSONArray()
        o.optString("eventTitle") to (0 until arr.length()).map {
            val t = arr.getJSONObject(it)
            CodigoQr(t.getString("id"), t.optString("qrPayload").ifBlank { t.getString("code") })
        }
    }

    /**
     * Llaves del QR dinámico de cada boleto (`/orders/:publicId/passes`). El desfase de reloj se mide al recibir:
     * el QR se firma con la hora del servidor aunque la del teléfono esté movida.
     */
    suspend fun pases(publicId: String, token: String): PasesOrden = withContext(Dispatchers.IO) {
        val texto = get("/orders/$publicId/passes?token=${cod(token)}")
        PasesOrden.deApi(JSONObject(texto), System.currentTimeMillis())
    }

    suspend fun liberar(apartados: List<String>, sesion: String) = withContext(Dispatchers.IO) {
        apartados.forEach { id ->
            runCatching {
                client.newCall(
                    Request.Builder().url("${evento.apiBase}/inventory/holds/$id?sessionId=$sesion").delete().build(),
                ).execute().close()
            }
        }
    }

    // --- HTTP -------------------------------------------------------------------------

    private fun cod(valor: String): String = java.net.URLEncoder.encode(valor, "UTF-8")

    private fun encabezadoFila(pase: String?): Map<String, String> =
        if (pase.isNullOrBlank()) emptyMap() else mapOf("x-queue-pass" to pase)

    private fun get(path: String): String = ejecutar(Request.Builder().url(evento.apiBase + path).get())

    private fun post(path: String, body: JSONObject, headers: Map<String, String>): String {
        val b = Request.Builder().url(evento.apiBase + path).post(body.toString().toRequestBody(json))
        headers.forEach { (k, v) -> b.header(k, v) }
        return ejecutar(b)
    }

    private fun ejecutar(builder: Request.Builder): String {
        val req = builder.header("Accept", "application/json").header("X-Client-Platform", "android").build()
        val res = try {
            client.newCall(req).execute()
        } catch (e: IOException) {
            throw ApiError(0, "Revisa tu señal e inténtalo de nuevo. Tus boletos guardados siguen abriendo.")
        }
        res.use {
            val text = it.body?.string().orEmpty()
            if (!it.isSuccessful) throw ApiError(it.code, mensaje(it.code, text), codigoDe(text))
            return text
        }
    }

    private fun codigoDe(text: String): String? =
        runCatching { JSONObject(text).optStringOrNull("code") }.getOrNull()?.takeIf { it.matches(Regex("[A-Z][A-Z0-9_]{2,47}")) }

    private fun mensaje(code: Int, text: String): String {
        val desdeApi = runCatching {
            val o = JSONObject(text)
            o.optJSONArray("message")?.strings()?.joinToString(". ") ?: o.optStringOrNull("message")
        }.getOrNull()
        return when {
            code >= 500 -> "El servicio no respondió. Inténtalo en un momento."
            code == 429 -> "Hay mucha demanda. Espera unos segundos e inténtalo otra vez."
            code == 401 -> "Abre el enlace de tu correo para reactivar este boleto."
            !desdeApi.isNullOrBlank() && desdeApi.any { it in "áéíóúñ¿" } -> desdeApi
            code == 409 || code == 410 -> "Los accesos cambiaron mientras comprabas. Vuelve a elegir."
            else -> "No pudimos completar la operación ($code)."
        }
    }

    companion object {
        val client: OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .build()

        fun nuevaLlave(): String = UUID.randomUUID().toString()

        internal fun parseEvento(o: JSONObject): Evento {
            val ofertas = o.optJSONArray("offers") ?: JSONArray()
            val venta = o.optJSONObject("sale") ?: JSONObject()
            return Evento(
                id = o.getString("id"),
                slug = o.getString("slug"),
                titulo = o.getString("title"),
                descripcion = o.optStringOrNull("description"),
                inicia = o.instant("startsAt"),
                termina = o.instant("endsAt"),
                ventaInicia = o.instant("salesStartAt"),
                precioMin = o.optString("minPrice").toDoubleOrNull(),
                moneda = o.optString("currency", "MXN"),
                ofertas = (0 until ofertas.length()).map {
                    val f = ofertas.getJSONObject(it)
                    Oferta(
                        id = f.getString("id"),
                        nombre = f.getString("name"),
                        zona = f.optString("zone"),
                        precio = f.optString("basePrice").toDoubleOrNull() ?: 0.0,
                        restantes = f.optInt("remainingQuantity"),
                        maxPorOrden = f.optInt("maxPerOrder", 10).coerceAtLeast(1),
                        disponible = f.optBoolean("isAvailable", true),
                    )
                },
                venta = EstadoVenta(
                    estado = venta.optString("state"),
                    puedeComprar = venta.optBoolean("canPurchase", false),
                    siguienteCambio = venta.instant("nextChangeAt"),
                ),
                filaVirtual = o.optBoolean("queueEnabled", false),
            )
        }
    }
}

private fun JSONArray.strings(): List<String> = (0 until length()).map { optString(it) }

internal fun JSONObject.optStringOrNull(key: String): String? =
    if (isNull(key) || !has(key)) null else optString(key).takeIf { it.isNotBlank() }

private fun JSONObject.instant(key: String): Instant? = optStringOrNull(key)?.let { runCatching { Instant.parse(it) }.getOrNull() }
