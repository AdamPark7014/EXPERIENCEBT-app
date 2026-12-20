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

/** Error con mensaje ya legible para el comprador. */
class ApiError(val status: Int, message: String) : Exception(message) {
    val sinRed: Boolean get() = status == 0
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

data class EstadoOrden(val estado: String, val total: Double) {
    val pagada: Boolean get() = estado == "COMPLETED"
    val cancelada: Boolean get() = estado == "CANCELLED" || estado == "EXPIRED" || estado == "FAILED"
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

    /** Aparta [cantidad] accesos de una oferta de admisión general. Devuelve los ids del apartado. */
    suspend fun apartar(eventId: String, ofertaId: String, cantidad: Int, sesion: String): List<String> =
        withContext(Dispatchers.IO) {
            val body = JSONObject()
                .put("eventId", eventId)
                .put("offerId", ofertaId)
                .put("quantity", cantidad)
                .put("sessionId", sesion)
            val o = JSONObject(post("/inventory/holds", body, emptyMap()))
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
    ): OrdenCreada = withContext(Dispatchers.IO) {
        val ids = JSONArray(apartados)
        val body = JSONObject()
            .put("eventId", eventId)
            .put("items", JSONArray().put(JSONObject().put("offerId", ofertaId).put("holdIds", ids)))
            .put("holdIds", ids)
            .put("buyerName", nombre.trim())
            .put("buyerEmail", correo.trim().lowercase())
            .put("paymentMethod", "CARD")
        val o = JSONObject(post("/orders", body, mapOf("Idempotency-Key" to llave)))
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

    suspend fun codigos(publicId: String, token: String): Pair<String, List<CodigoQr>> = withContext(Dispatchers.IO) {
        val o = JSONObject(get("/orders/$publicId/qrcodes?token=${java.net.URLEncoder.encode(token, "UTF-8")}"))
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
        val texto = get("/orders/$publicId/passes?token=${java.net.URLEncoder.encode(token, "UTF-8")}")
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
            if (!it.isSuccessful) throw ApiError(it.code, mensaje(it.code, text))
            return text
        }
    }

    private fun mensaje(code: Int, text: String): String {
        val desdeApi = runCatching {
            val o = JSONObject(text)
            o.optJSONArray("message")?.strings()?.joinToString(". ") ?: o.optStringOrNull("message")
        }.getOrNull()
        return when {
            code >= 500 -> "El servicio no respondió. Inténtalo en un momento."
            code == 429 -> "Hay mucha demanda. Espera unos segundos e inténtalo otra vez."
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
