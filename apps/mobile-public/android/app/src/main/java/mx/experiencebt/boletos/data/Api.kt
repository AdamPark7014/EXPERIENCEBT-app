package mx.experiencebt.boletos.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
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
class ApiError(
    val status: Int,
    message: String,
    val codigo: String? = null,
    /** `ORDER_PENDING`: la compra sin pagar que ya tiene estos boletos (folio y llave). */
    val pendiente: Pair<String, String>? = null,
) : Exception(message) {
    val sinRed: Boolean get() = status == 0

    /** Los lugares apartados ya no son de esta compra: hay que volver a elegir. */
    val sinApartado: Boolean get() = status == 409 || status == 410 || codigo == APARTADO_VENCIDO

    /** La llave de la orden venció o no vale: hay que reabrir el enlace del correo. */
    val llaveVencida: Boolean get() = status == 401

    companion object {
        /** La API lo dice sin `code`; se le pone al leer el error. */
        const val APARTADO_VENCIDO = "HOLDS_EXPIRED"
    }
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
    /** Ronda 9 §1.4: lo que pinta el detalle genérico. Todo opcional: una API vieja no lo manda. */
    val extra: DetalleEvento = DetalleEvento(),
    /** `timezone` del evento: sus fechas se dicen en la hora de su ciudad. */
    val zona: String? = null,
) {
    val reloj: mx.experiencebt.boletos.data.cliente.FechasEn get() = mx.experiencebt.boletos.data.cliente.Fechas.en(zona)

    /** Tope por compra: `storefront.maxPerOrder ?? maxTicketsPerOrder ?? 10` (ronda 9 §1.6). */
    val maxPorOrden: Int get() = (extra.maxPorOrden ?: 10).coerceIn(1, 40)

    /**
     * Preventa con código abierta y sin venta general (ronda 9 §2.4): el código es el primer paso de la compra y va
     * como `saleCode` en el apartado. Con venta general abierta, `requiresCode` no obliga a nada.
     */
    val pideCodigo: Boolean get() = extra.requiereCodigo && !venta.puedeComprar

    /** Cuándo abre la venta, si aún no abre y se sabe. */
    val apertura: Instant?
        get() = if (venta.puedeComprar) null else mx.experiencebt.boletos.data.cliente.Cartelera.apertura(venta.estado, ventaInicia, venta.siguienteCambio)
}

/** Lo genérico de `/discovery/events/:slug` que la Feria no usaba. */
data class DetalleEvento(
    val estado: String = "",
    val imagen: String? = null,
    val banner: String? = null,
    val puertas: Instant? = null,
    val categoria: String? = null,
    val sede: SedeEvento? = null,
    val organizacion: String? = null,
    val verificado: Boolean = false,
    val reembolsable: Boolean? = null,
    val transferible: Boolean? = null,
    val legal: String? = null,
    val maxPorOrden: Int? = null,
    val mensajeVenta: String? = null,
    val requiereCodigo: Boolean = false,
    val cuentaRegresiva: Instant? = null,
    /** `saleMode == "map"`: además de la lista, el evento vende por zonas en su mapa (ronda 9 §2.1). */
    val modoMapa: Boolean = false,
)

data class SedeEvento(
    val nombre: String,
    val ciudad: String?,
    val direccion: String?,
    val latitud: Double?,
    val longitud: Double?,
) {
    /** Para «Cómo llegar»: coordenadas si las hay; si no, nombre, dirección y ciudad. */
    val consultaMapa: String
        get() = if (latitud != null && longitud != null) "$latitud,$longitud($nombre)"
        else listOfNotNull(nombre, direccion, ciudad).filter { it.isNotBlank() }.joinToString(", ")
}

/** `GET /discovery/checkout-fields/:slug`: datos por boleto y tope por compra (ronda 9 §1.6). */
data class CamposCompra(
    val nombreTitular: Boolean = false,
    val identificacion: Boolean = false,
    val preguntas: List<Pregunta> = emptyList(),
    val maxPorOrden: Int? = null,
) {
    data class Pregunta(val etiqueta: String, val requerida: Boolean)

    /** Hay que pedir un bloque por boleto («Datos de los asistentes»). */
    val pideAsistentes: Boolean get() = nombreTitular || identificacion || preguntas.isNotEmpty()

    companion object {
        /** `ATTENDEE_LIMITS` de la API: nombre 120, identificación 30, respuesta 200. */
        const val MAX_NOMBRE = 120
        const val MAX_ID = 30
        const val MAX_RESPUESTA = 200

        fun deApi(o: JSONObject): CamposCompra {
            val qs = o.optJSONArray("questions") ?: JSONArray()
            return CamposCompra(
                nombreTitular = o.optBoolean("holderName", false),
                identificacion = o.optBoolean("holderId", false),
                preguntas = (0 until qs.length()).mapNotNull { i ->
                    val q = qs.optJSONObject(i) ?: return@mapNotNull null
                    val etiqueta = q.optString("label").trim()
                    if (etiqueta.isEmpty()) null else Pregunta(etiqueta.take(120), q.optBoolean("required", false))
                }.take(2),
                maxPorOrden = if (o.has("maxPerOrder") && !o.isNull("maxPerOrder")) o.optInt("maxPerOrder").takeIf { it > 0 } else null,
            )
        }
    }
}

/** Datos de un boleto para `attendees[]` de `POST /orders` (mismo orden que los boletos). */
data class Asistente(val nombre: String = "", val identificacion: String = "", val respuestas: List<String> = emptyList()) {
    fun aJson(c: CamposCompra): JSONObject = JSONObject().apply {
        if (c.nombreTitular) put("name", nombre.trim().take(CamposCompra.MAX_NOMBRE))
        if (c.identificacion) put("idNumber", identificacion.trim().take(CamposCompra.MAX_ID))
        if (c.preguntas.isNotEmpty()) {
            put("answers", JSONArray(c.preguntas.indices.map { respuestas.getOrNull(it).orEmpty().trim().take(CamposCompra.MAX_RESPUESTA) }))
        }
    }

    /** Lo requerido está lleno. */
    fun completo(c: CamposCompra): Boolean =
        (!c.nombreTitular || nombre.trim().length >= 3) &&
            (!c.identificacion || identificacion.isNotBlank()) &&
            c.preguntas.withIndex().all { (i, q) -> !q.requerida || respuestas.getOrNull(i).orEmpty().isNotBlank() }
}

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

/** Ronda 9 §4.1: el cliente HTTP es por host. */
typealias ApiCliente = Api

/**
 * Cliente HTTP de un cliente (tenant) de ExperienceBT: mismo contrato que `apps/web` (sin sesión, token por orden).
 * La API resuelve el cliente por el Host, así que hay un [Api] por host: cada evento, orden y apartado lleva el suyo.
 */
class Api(val host: String) {

    private val json = "application/json; charset=utf-8".toMediaType()
    private val apiBase: String get() = "https://$host/api/v1"

    suspend fun evento(slug: String): Evento = withContext(Dispatchers.IO) {
        parseEvento(JSONObject(get("/discovery/events/${cod(slug)}")), host)
    }

    // --- Cliente (ronda 9 §4.1) ---------------------------------------------------------------

    /** `GET /tenant/current`: marca del cliente del host. 404 «Tenant not found» si el host no es de un cliente. */
    suspend fun tenant(): JSONObject = withContext(Dispatchers.IO) { JSONObject(get("/tenant/current")) }

    /** `GET /tenant/storefront-page?slug=`: la ficha armada por IA y los datos reales (`facts`). */
    suspend fun paginaTienda(slug: String, vistaPrevia: String? = null): JSONObject = withContext(Dispatchers.IO) {
        val extra = vistaPrevia?.let { "&preview=${cod(it)}" }.orEmpty()
        JSONObject(get("/tenant/storefront-page?slug=${cod(slug)}$extra"))
    }

    /**
     * `GET /discovery/events` (arreglo, sin `nextCursor`): [cursor] es el `id` de la última fila de la página anterior.
     */
    suspend fun cartelera(
        limite: Int = 40,
        cursor: String? = null,
        categoria: String? = null,
        cuando: String? = null,
        q: String? = null,
        ciudad: String? = null,
        /** `/marketplace/events`: los eventos de todos los clientes, cada uno con su `tenant`. */
        general: Boolean = false,
    ): JSONArray = withContext(Dispatchers.IO) {
        val qs = buildList {
            add("limit=${limite.coerceIn(1, 100)}")
            cursor?.let { add("cursor=${cod(it)}") }
            categoria?.takeIf { it != "ALL" }?.let { add("category=${cod(it)}") }
            cuando?.let { add("when=${cod(it)}") }
            q?.trim()?.takeIf { it.isNotEmpty() }?.let { add("q=${cod(it.take(120))}") }
            ciudad?.let { add("city=${cod(it)}") }
        }.joinToString("&")
        JSONArray(get((if (general) "/marketplace/events" else "/discovery/events") + "?$qs"))
    }

    /** `GET /discovery/facets`: ciudades y categorías con eventos. */
    suspend fun facetas(): JSONObject = withContext(Dispatchers.IO) { JSONObject(get("/discovery/facets")) }

    /** `GET /discovery/checkout-fields/:slug`: datos por boleto y tope por compra. */
    suspend fun camposCompra(slug: String): CamposCompra = withContext(Dispatchers.IO) {
        CamposCompra.deApi(JSONObject(get("/discovery/checkout-fields/${cod(slug)}")))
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
    suspend fun cotizar(eventId: String, ofertaId: String, cantidad: Int): Desglose = cotizar(eventId, mapOf(ofertaId to cantidad))

    /** Varias ofertas en un carrito (`items[]`, ronda 9 §1.6). Las de cantidad 0 no se mandan. */
    suspend fun cotizar(eventId: String, carrito: Map<String, Int>, promo: String? = null): Desglose = withContext(Dispatchers.IO) {
        val items = JSONArray()
        carrito.filterValues { it > 0 }.forEach { (oferta, n) -> items.put(JSONObject().put("offerId", oferta).put("quantity", n)) }
        val body = JSONObject().put("eventId", eventId).put("items", items)
        if (!promo.isNullOrBlank()) body.put("promotionCode", promo)
        Desglose.deApi(JSONObject(post("/pricing/calculate-cart", body, emptyMap())), carrito.values.sum())
    }

    /** Formarse en la fila virtual (`POST /queue/:eventId/join`, 10 por minuto). */
    suspend fun unirseFila(eventId: String): EstadoFila = withContext(Dispatchers.IO) {
        EstadoFila.recibido(JSONObject(post("/queue/$eventId/join", JSONObject(), emptyMap())))
    }

    /** Lugar en la fila (`GET /queue/:eventId/status?ticket=`, 60 por minuto). */
    suspend fun estadoFila(eventId: String, ticket: String): EstadoFila = withContext(Dispatchers.IO) {
        EstadoFila.recibido(JSONObject(get("/queue/$eventId/status?ticket=${cod(ticket)}")))
    }

    /**
     * Aparta [cantidad] accesos de una oferta de admisión general. Devuelve los ids del apartado y su vencimiento
     * (`expiresAt`). Con la fila encendida, [pasoFila] es el pase que entregó la fila (`x-queue-pass`); en una
     * preventa con código, [codigoVenta] va como `saleCode` (403 si no vale).
     */
    suspend fun apartar(
        eventId: String,
        ofertaId: String,
        cantidad: Int,
        sesion: String,
        pasoFila: String? = null,
        codigoVenta: String? = null,
    ): ApartadoOferta =
        withContext(Dispatchers.IO) {
            val body = JSONObject()
                .put("eventId", eventId)
                .put("offerId", ofertaId)
                .put("quantity", cantidad)
                .put("sessionId", sesion)
            if (!codigoVenta.isNullOrBlank()) body.put("saleCode", codigoVenta)
            apartadoDe(pedirApartado("/inventory/holds", body, pasoFila, sesion), cantidad)
        }

    /**
     * Mejores lugares de una zona numerada (`POST /inventory/holds/best-available`, ronda 9 §2.2): la API elige
     * asientos juntos y los aparta; si la oferta no tiene asientos, aparta como acceso general.
     */
    suspend fun apartarMejores(
        eventId: String,
        ofertaId: String,
        cantidad: Int,
        sesion: String,
        pasoFila: String? = null,
        codigoVenta: String? = null,
    ): ApartadoOferta = withContext(Dispatchers.IO) {
        val body = JSONObject()
            .put("eventId", eventId)
            .put("offerId", ofertaId)
            .put("quantity", cantidad)
            .put("sessionId", sesion)
            .put("contiguous", true)
        if (!codigoVenta.isNullOrBlank()) body.put("saleCode", codigoVenta)
        apartadoDe(pedirApartado("/inventory/holds/best-available", body, pasoFila, sesion), cantidad)
    }

    /** `POST /campaigns/validate-code`: valida un código de promoción antes de aplicarlo al total. */
    suspend fun validarCodigo(eventId: String, codigo: String): ValidacionCodigo = withContext(Dispatchers.IO) {
        val body = JSONObject().put("code", codigo).put("eventId", eventId).put("userId", "guest")
        ValidacionCodigo.deApi(JSONObject(post("/campaigns/validate-code", body, emptyMap())))
    }

    /** Lugares exactos (`POST /inventory/holds` con `seatIds`). La respuesta no trae fila ni número: ya los sabemos. */
    suspend fun apartarLugares(
        eventId: String, butacas: List<Butaca>, seccion: String?, sesion: String, pasoFila: String? = null, codigoVenta: String? = null,
    ): ApartadoOferta = withContext(Dispatchers.IO) {
        val body = JSONObject().put("eventId", eventId).put("sessionId", sesion).put("seatIds", JSONArray(butacas.map { it.id }))
        if (!codigoVenta.isNullOrBlank()) body.put("saleCode", codigoVenta)
        apartadoDe(pedirApartado("/inventory/holds", body, pasoFila, sesion), butacas.size).copy(lugares = butacas.map { Lugar(seccion, it.fila, it.numero) })
    }

    /** `GET /inventory/:eventId/availability`: qué lugares siguen libres. */
    suspend fun disponibilidad(eventId: String): List<BoletoLugar> = withContext(Dispatchers.IO) {
        LectorButacas.boletos(JSONObject(get("/inventory/${cod(eventId)}/availability")))
    }

    /** `GET /inventory/:eventId/map`: el mapa publicado (`snapshotData`). 404 si el evento no tiene mapa. */
    suspend fun mapa(eventId: String): JSONObject = withContext(Dispatchers.IO) {
        JSONObject(get("/inventory/${cod(eventId)}/map"))
    }

    /**
     * `POST /waitlist/join` (ronda 9 §2.5): lista de espera de un evento agotado. La misma llave de idempotencia
     * devuelve la misma inscripción si se toca dos veces.
     */
    suspend fun listaEspera(eventId: String, correo: String, cantidad: Int, llave: String) = withContext(Dispatchers.IO) {
        val body = JSONObject().put("eventId", eventId).put("email", correo.trim().lowercase()).put("quantity", cantidad.coerceIn(1, 20))
        post("/waitlist/join", body, mapOf("Idempotency-Key" to llave))
        Unit
    }

    suspend fun crearOrden(
        eventId: String,
        ofertaId: String,
        apartados: List<String>,
        nombre: String,
        correo: String,
        llave: String,
        pasoFila: String? = null,
    ): OrdenCreada = crearOrden(eventId, linkedMapOf(ofertaId to apartados), nombre, correo, llave, pasoFila)

    /**
     * Orden con una línea por oferta (`items[] { offerId, holdIds }`) y, si el evento los pide, los datos de cada
     * boleto (`attendees[]`, mismo orden que los apartados).
     */
    suspend fun crearOrden(
        eventId: String,
        lineas: Map<String, List<String>>,
        nombre: String,
        correo: String,
        llave: String,
        pasoFila: String? = null,
        asistentes: JSONArray? = null,
        promo: String? = null,
        origen: String? = null,
    ): OrdenCreada = withContext(Dispatchers.IO) {
        val todos = JSONArray(lineas.values.flatten())
        val items = JSONArray()
        lineas.filterValues { it.isNotEmpty() }.forEach { (oferta, ids) -> items.put(JSONObject().put("offerId", oferta).put("holdIds", JSONArray(ids))) }
        val body = JSONObject()
            .put("eventId", eventId)
            .put("items", items)
            .put("holdIds", todos)
            .put("buyerName", nombre.trim())
            .put("buyerEmail", correo.trim().lowercase())
            .put("paymentMethod", "CARD")
        if (asistentes != null && asistentes.length() > 0) body.put("attendees", asistentes)
        if (!promo.isNullOrBlank()) body.put("promotionCode", promo)
        if (origen != null) body.put("source", origen)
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
    suspend fun recuperar(correo: String, general: Boolean = false) = withContext(Dispatchers.IO) {
        // La app ExperienceBT pide las compras de todos los clientes en un solo correo.
        post(if (general) "/orders/recover/app" else "/orders/recover", JSONObject().put("email", correo.trim().lowercase()), emptyMap())
        Unit
    }

    /**
     * `POST /assistant/ask` (ola 3): respuesta con la ficha del cliente y, si van, las compras con su llave. `x-device-id`
     * es el id de instalación (tope de 40 al día por teléfono). 429/503 con `ASSISTANT_LIMIT`/`ASSISTANT_OFF`: FAQ local.
     */
    suspend fun preguntar(cuerpo: JSONObject, dispositivo: String): AsistenteIa.Respuesta = withContext(Dispatchers.IO) {
        AsistenteIa.leer(JSONObject(post("/assistant/ask", cuerpo, mapOf("x-device-id" to dispositivo))))
    }

    /**
     * `POST /devices` (avisos push, ola 3): el teléfono manda su lista completa (reemplaza la anterior): guardados por
     * slug y compras con su llave. 404 en una API vieja: se ignora.
     */
    suspend fun registrarDispositivo(token: String, slugs: List<String>, ordenes: List<Pair<String, String>>) =
        registrar("/devices", token, ordenes) { put("eventSlugs", JSONArray(slugs.filter { it.matches(SLUG) }.distinct().take(50))) }

    /** Lo mismo para la app ExperienceBT (`POST /devices/app`): cada evento guardado dice de qué cliente es. */
    suspend fun registrarDispositivoApp(token: String, eventos: List<Pair<String, String>>, ordenes: List<Pair<String, String>>) =
        registrar("/devices/app", token, ordenes) {
            val lista = eventos.filter { (t, s) -> t.matches(SLUG) && t.length <= 63 && s.matches(SLUG) }.distinct().take(50)
            put("events", JSONArray(lista.map { (t, s) -> JSONObject().put("tenant", t).put("slug", s) }))
        }

    private suspend fun registrar(ruta: String, token: String, ordenes: List<Pair<String, String>>, mas: JSONObject.() -> Unit) = withContext(Dispatchers.IO) {
        val cuerpo = JSONObject()
            .put("token", token)
            .put("platform", "android")
            .apply(mas)
            .put(
                "orders",
                JSONArray(
                    ordenes.filter { (id, t) -> id.matches(Regex("[A-Za-z0-9_-]{4,40}")) && t.length in 16..600 }.take(20)
                        .map { (id, t) -> JSONObject().put("publicId", id).put("token", t) },
                ),
            )
        post(ruta, cuerpo, emptyMap())
        Unit
    }

    // --- Cuenta entre teléfonos (ola 3 §3.1) -----------------------------------------------
    // Las cuentas son de toda la plataforma: cualquier host sirve. Con `X-Client-Platform: android` la API devuelve
    // `{ accessToken, refreshToken, expiresIn, user }` y acepta el refresh en el cuerpo (sin cookie ni CSRF).

    /** [codigo]: verificación en dos pasos (el de su app o uno de respaldo); solo si la cuenta lo pide. */
    suspend fun entrar(correo: String, contrasena: String, codigo: String? = null): JSONObject = withContext(Dispatchers.IO) {
        val cuerpo = JSONObject().put("email", correo.trim().lowercase()).put("password", contrasena)
        if (!codigo.isNullOrBlank()) cuerpo.put("code", codigo.trim())
        JSONObject(post("/auth/login", cuerpo, emptyMap()))
    }

    suspend fun registrar(nombre: String, apellido: String, correo: String, contrasena: String): JSONObject = withContext(Dispatchers.IO) {
        val cuerpo = JSONObject()
            .put("firstName", nombre.trim())
            .put("lastName", apellido.trim().ifBlank { "-" })
            .put("email", correo.trim().lowercase())
            .put("password", contrasena)
        JSONObject(post("/auth/register", cuerpo, emptyMap()))
    }

    /** Accesos externos con sus llaves puestas en el servidor (`google`). API vieja o sin red: ninguno. */
    suspend fun accesos(): Set<String> = withContext(Dispatchers.IO) {
        val o = JSONObject(ejecutar(Request.Builder().url("$apiBase/auth/oauth/providers").get()))
        o.keys().asSequence().filter { o.optBoolean(it) }.toSet()
    }

    fun urlAcceso(proveedor: String, appId: String, verificador: String): String =
        AccesoExterno.url(apiBase, proveedor, appId, verificador)

    suspend fun canjearAcceso(ticket: String, verificador: String): JSONObject = withContext(Dispatchers.IO) {
        JSONObject(post("/auth/oauth/exchange", JSONObject().put("ticket", ticket).put("verifier", verificador), emptyMap()))
    }

    /** Correo para elegir contraseña nueva. Al abrirlo, el correo queda verificado y salen todas sus compras. */
    suspend fun olvideContrasena(correo: String) = withContext(Dispatchers.IO) {
        post("/auth/forgot-password", JSONObject().put("email", correo.trim().lowercase()), emptyMap())
        Unit
    }

    suspend fun renovarSesion(refresh: String): JSONObject = withContext(Dispatchers.IO) {
        JSONObject(post("/auth/refresh", JSONObject().put("refreshToken", refresh), emptyMap()))
    }

    suspend fun salirSesion(refresh: String) = withContext(Dispatchers.IO) {
        post("/auth/logout", JSONObject().put("refreshToken", refresh), emptyMap())
        Unit
    }

    suspend fun miCuenta(acceso: String): JSONObject = withContext(Dispatchers.IO) {
        JSONObject(ejecutar(Request.Builder().url("$apiBase/auth/me").get().header("Authorization", "Bearer $acceso")))
    }

    /** `GET /mobile/bootstrap`: puesto, cliente y eventos de una cuenta de trabajo. */
    suspend fun trabajo(acceso: String): JSONObject = withContext(Dispatchers.IO) {
        JSONObject(ejecutar(Request.Builder().url("$apiBase/mobile/bootstrap").get().header("Authorization", "Bearer $acceso")))
    }

    suspend fun borrarCuenta(acceso: String, contrasena: String?) = withContext(Dispatchers.IO) {
        val cuerpo = JSONObject().apply { if (contrasena != null) put("password", contrasena) }.toString().toRequestBody(json)
        ejecutar(Request.Builder().url("$apiBase/auth/me").delete(cuerpo).header("Authorization", "Bearer $acceso"))
        Unit
    }

    /** `GET /orders/mine`: compras de la cuenta en todos los clientes, cada una con su host y su llave. */
    suspend fun comprasDeCuenta(acceso: String): JSONArray = withContext(Dispatchers.IO) {
        JSONArray(ejecutar(Request.Builder().url("$apiBase/orders/mine?limit=100").get().header("Authorization", "Bearer $acceso")))
    }

    /** `POST /orders/claim`: la cuenta se queda con las compras que este teléfono ya tiene (publicId + llave). */
    suspend fun ligarCompras(acceso: String, ordenes: List<Pair<String, String>>): Int = withContext(Dispatchers.IO) {
        val arr = JSONArray(ordenes.take(50).map { (id, t) -> JSONObject().put("publicId", id).put("token", t) })
        JSONObject(post("/orders/claim", JSONObject().put("orders", arr), mapOf("Authorization" to "Bearer $acceso"))).optInt("claimed")
    }

    // --- Transferir boletos ---------------------------------------------------------------------

    private fun conAcceso(acceso: String) = mapOf("Authorization" to "Bearer $acceso")

    suspend fun transferir(acceso: String, ticketId: String, correo: String, mensaje: String?) = withContext(Dispatchers.IO) {
        val cuerpo = JSONObject().put("ticketId", ticketId).put("toEmail", correo)
        if (!mensaje.isNullOrBlank()) cuerpo.put("message", mensaje)
        post("/tickets/transfer", cuerpo, conAcceso(acceso))
        Unit
    }

    suspend fun aceptarTransferencia(acceso: String, codigo: String) = withContext(Dispatchers.IO) {
        post("/tickets/transfer/accept", JSONObject().put("transferCode", codigo), conAcceso(acceso))
        Unit
    }

    suspend fun cancelarTransferencia(acceso: String, id: String) = withContext(Dispatchers.IO) {
        post("/tickets/transfer/${cod(id)}/cancel", JSONObject(), conAcceso(acceso))
        Unit
    }

    suspend fun transferencias(acceso: String): JSONObject = withContext(Dispatchers.IO) {
        JSONObject(ejecutar(Request.Builder().url("$apiBase/tickets/transfer/mine").get().header("Authorization", "Bearer $acceso")))
    }

    suspend fun pasesRecibidos(acceso: String): JSONObject = withContext(Dispatchers.IO) {
        JSONObject(ejecutar(Request.Builder().url("$apiBase/tickets/transfer/received-passes").get().header("Authorization", "Bearer $acceso")))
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

    /**
     * Aparta y, si la respuesta tarda más de 20 s, avisa sin dejar de escuchar: lo que llegue después se suelta, para que
     * el siguiente intento no encuentre esos lugares ocupados por la misma persona.
     */
    private suspend fun pedirApartado(ruta: String, cuerpo: JSONObject, pase: String?, sesion: String): JSONObject {
        val pedido = SEGUNDO_PLANO.async { JSONObject(post(ruta, cuerpo, encabezadoFila(pase), paciente)) }
        var recibido = false
        try {
            val o = withTimeoutOrNull(20_000L) { pedido.await() }
            recibido = o != null
            return o ?: throw ApiError(0, "La conexión está muy lenta y no hubo respuesta. Inténtalo de nuevo.")
        } finally {
            if (!recibido) {
                SEGUNDO_PLANO.launch { runCatching { pedido.await() }.getOrNull()?.let { liberar(idsDe(it), sesion) } }
            }
        }
    }

    suspend fun liberar(apartados: List<String>, sesion: String) = withContext(Dispatchers.IO) {
        apartados.forEach { id ->
            runCatching {
                client.newCall(
                    Request.Builder().url("$apiBase/inventory/holds/$id?sessionId=$sesion").delete()
                        .header("X-Client-Platform", "android").header("User-Agent", AGENTE).build(),
                ).execute().close()
            }
        }
    }

    // --- HTTP -------------------------------------------------------------------------

    private fun cod(valor: String): String = java.net.URLEncoder.encode(valor, "UTF-8")

    private fun encabezadoFila(pase: String?): Map<String, String> =
        if (pase.isNullOrBlank()) emptyMap() else mapOf("x-queue-pass" to pase)

    private fun get(path: String): String = ejecutar(Request.Builder().url(apiBase + path).get())

    private fun post(path: String, body: JSONObject, headers: Map<String, String>, cliente: OkHttpClient = client): String {
        val b = Request.Builder().url(apiBase + path).post(body.toString().toRequestBody(json))
        headers.forEach { (k, v) -> b.header(k, v) }
        return ejecutar(b, cliente)
    }

    private fun ejecutar(builder: Request.Builder, cliente: OkHttpClient = client): String {
        val req = builder
            .header("Accept", "application/json")
            .header("Accept-Language", "es-MX")
            .header("X-Client-Platform", "android")
            .header("User-Agent", AGENTE)
            .build()
        val res = try {
            cliente.newCall(req).execute()
        } catch (e: IOException) {
            throw ApiError(0, "Revisa tu señal e inténtalo de nuevo. Tus boletos guardados siguen abriendo.")
        }
        res.use {
            it.headers.getDate("Date")?.let { d -> RelojServidor.anotar(d.time) }
            val text = it.body?.string().orEmpty()
            if (!it.isSuccessful) throw ApiError(it.code, mensaje(it.code, text), codigoDe(text), pendienteDe(text))
            return text
        }
    }

    /** Con el vencimiento en la hora de este teléfono. */
    private fun apartadoDe(o: JSONObject, cantidad: Int): ApartadoOferta =
        leerApartado(o, cantidad).let { it.copy(expira = RelojServidor.enTelefono(it.expira)) }

    private fun pendienteDe(text: String): Pair<String, String>? = runCatching {
        val o = JSONObject(text)
        if (o.optString("code") == "ORDER_PENDING") o.getString("publicId") to o.getString("capabilityToken") else null
    }.getOrNull()

    private fun codigoDe(text: String): String? =
        runCatching { JSONObject(text).optStringOrNull("code") }.getOrNull()?.takeIf { it.matches(Regex("[A-Z][A-Z0-9_]{2,47}")) }
            ?: ApiError.APARTADO_VENCIDO.takeIf { APARTADO_YA_NO.containsMatchIn(text) }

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
            desdeApi != null && traducir(desdeApi) != null -> traducir(desdeApi)!!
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

        /** Para apartar: la apertura puede tardar, y la respuesta tardía hay que oírla para soltar lo apartado. */
        private val paciente: OkHttpClient by lazy { client.newBuilder().readTimeout(90, TimeUnit.SECONDS).build() }
        private val SEGUNDO_PLANO = CoroutineScope(SupervisorJob() + Dispatchers.IO)

        private val APARTADO_YA_NO = Regex("Invalid or expired holds|Hold expired")

        /** Los avisos que la API manda en inglés y que un comprador sí puede ver el día de la apertura. */
        internal fun traducir(mensaje: String): String? = when {
            "Not enough tickets" in mensaje -> "Ya no quedan suficientes boletos de este tipo. Elige menos o prueba con otro."
            APARTADO_YA_NO.containsMatchIn(mensaje) -> "Tus boletos se liberaron antes de pagar. Vuelve a elegirlos."
            "fraud" in mensaje -> "No pudimos completar esta compra. Inténtalo más tarde o compra en taquilla."
            mensaje.startsWith("Offer ") -> "Estos boletos ya no están a la venta. Elige otros."
            else -> null
        }

        private fun idsDe(o: JSONObject): List<String> =
            o.optJSONArray("holds")?.let { arr -> (0 until arr.length()).map { arr.getJSONObject(it).getString("id") } }.orEmpty()

        private val SLUG = Regex("[a-z0-9-]{1,120}")

        fun nuevaLlave(): String = UUID.randomUUID().toString()

        /** Respuesta de `POST /inventory/holds` (`{ holds: [{ id }], expiresAt }`). Menos ids que [cantidad] = 409. */
        internal fun leerApartado(o: JSONObject, cantidad: Int): ApartadoOferta {
            val ids = idsDe(o)
            if (ids.size < cantidad) throw ApiError(409, "Solo quedan ${ids.size} accesos. Ajusta la cantidad.")
            val asientos = o.optJSONArray("seats") ?: JSONArray()
            val lugares = (0 until asientos.length()).mapNotNull { i ->
                val l = asientos.optJSONObject(i) ?: return@mapNotNull null
                Lugar(l.optStringOrNull("section"), l.optStringOrNull("row"), l.optStringOrNull("seatNumber"))
            }
            return ApartadoOferta(ids, o.instant("expiresAt"), lugares)
        }

        /** `User-Agent: ExperienceBT-Boletos/{versión} (android)` (ronda 9 §4.1); la versión la pone `MainActivity`. */
        @Volatile var version: String = "1"
        private val AGENTE: String get() = "ExperienceBT-Boletos/$version (android)"

        internal fun parseEvento(o: JSONObject, host: String = ""): Evento {
            val ofertas = o.optJSONArray("offers") ?: JSONArray()
            val venta = o.optJSONObject("sale") ?: JSONObject()
            val tienda = o.optJSONObject("storefront")
            val sede = o.optJSONObject("venue")
            val org = o.optJSONObject("organization")
            fun abs(u: String?) = if (host.isBlank()) u?.takeIf { it.isNotBlank() } else mx.experiencebt.boletos.data.cliente.Cartelera.absoluta(u, host)
            return Evento(
                id = o.getString("id"),
                slug = o.getString("slug"),
                titulo = o.getString("title"),
                descripcion = o.optStringOrNull("description"),
                zona = o.optStringOrNull("timezone"),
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
                extra = DetalleEvento(
                    estado = o.optString("status"),
                    imagen = abs(o.optStringOrNull("image")),
                    banner = abs(o.optStringOrNull("bannerImage")),
                    puertas = o.instant("doorsAt"),
                    categoria = o.optStringOrNull("category"),
                    sede = sede?.optStringOrNull("name")?.let { n ->
                        SedeEvento(
                            nombre = n,
                            ciudad = sede.optStringOrNull("city"),
                            direccion = sede.optStringOrNull("address"),
                            latitud = sede.optDoubleOrNull("latitude") ?: sede.optDoubleOrNull("lat"),
                            longitud = sede.optDoubleOrNull("longitude") ?: sede.optDoubleOrNull("lng"),
                        )
                    },
                    organizacion = org?.optStringOrNull("name"),
                    verificado = org?.optBoolean("verified", false) == true,
                    reembolsable = if (o.has("refundable") && !o.isNull("refundable")) o.optBoolean("refundable") else null,
                    transferible = if (o.has("transferAllowed") && !o.isNull("transferAllowed")) o.optBoolean("transferAllowed") else null,
                    legal = tienda?.optStringOrNull("legalText"),
                    maxPorOrden = tienda?.optPositiveInt("maxPerOrder") ?: o.optPositiveInt("maxTicketsPerOrder"),
                    mensajeVenta = venta.optStringOrNull("message"),
                    requiereCodigo = venta.optBoolean("requiresCode", false),
                    cuentaRegresiva = venta.instant("countdownTo"),
                    modoMapa = o.optString("saleMode") == "map",
                ),
            )
        }
    }
}

private fun JSONArray.strings(): List<String> = (0 until length()).map { optString(it) }

internal fun JSONObject.optStringOrNull(key: String): String? =
    if (isNull(key) || !has(key)) null else optString(key).takeIf { it.isNotBlank() }

private fun JSONObject.instant(key: String): Instant? = optStringOrNull(key)?.let { runCatching { Instant.parse(it) }.getOrNull() }

private fun JSONObject.optDoubleOrNull(key: String): Double? =
    if (!has(key) || isNull(key)) null else optString(key).toDoubleOrNull()

private fun JSONObject.optPositiveInt(key: String): Int? =
    if (!has(key) || isNull(key)) null else optString(key).toDoubleOrNull()?.toInt()?.takeIf { it > 0 }
