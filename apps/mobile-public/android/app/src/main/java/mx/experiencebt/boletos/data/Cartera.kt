package mx.experiencebt.boletos.data

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.theme.Marca
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

/**
 * Boletos del comprador guardados en el teléfono. Cada orden guarda su enlace con
 * token (el mismo del correo) y los códigos QR ya descargados, para que en la puerta
 * de la feria se abran sin señal.
 */
data class OrdenGuardada(
    val host: String,
    val publicId: String,
    val token: String,
    val titulo: String,
    val estado: String,
    val codigos: List<String>,
    val guardadaEn: Long,
    /** Llaves del QR dinámico (`/passes`), con su desfase de reloj: lo único que entra en la puerta. */
    val pases: PasesOrden? = null,
    /** false mientras el comprador no haya visto este boleto pagado: enciende el punto de «Mis boletos». */
    val vista: Boolean = true,
    /** Página de cobro de la pasarela mientras la orden siga PENDING: «Continuar pago» la reabre (30 min). */
    val urlPago: String? = null,
    /** Cuándo se creó la orden (de la app o de `createdAt` de la API); null en órdenes viejas. */
    val creadaEn: Long? = null,
    /** Último detalle de la compra (recibo), para verlo sin señal. */
    val detalle: DetalleOrden? = null,
    /** Cuándo se bajó [detalle] (y se renovó la llave); 0 si nunca. */
    val detalleEn: Long = 0L,
    /** La API respondió 401: la llave venció. Los pases guardados siguen sirviendo, pero ya no se actualizan. */
    val enlaceVencido: Boolean = false,
    /** `posOps.paidUnfulfilled`: el pago llegó cuando ya no había lugar. */
    val pagoSinLugar: Boolean = false,
    /** Ronda 9 §1.8: el evento de la orden, para agrupar y pintar el pase sin red. */
    val eventoSlug: String? = null,
    val inicia: Long? = null,
    val termina: Long? = null,
    /** Colores del cliente al comprar (`#rrggbb`), para la cabecera del pase sin red; null = canon de la app. */
    val marca: Marca? = null,
    /** Zona horaria del evento; null en órdenes viejas (centro de México). */
    val zona: String? = null,
    /** `EventStatus` de la API la última vez que se supo; null en órdenes viejas. */
    val eventoEstado: String? = null,
) {
    /** Las fechas de la orden, en la hora de la ciudad del evento. */
    val reloj: mx.experiencebt.boletos.data.cliente.FechasEn get() = Fechas.en(zona ?: detalle?.eventoZona)

    val pago: EstadoPago get() = EstadoPago.deApi(estado)

    val eventoCancelado: Boolean get() = eventoEstado == "CANCELLED"

    /** El evento se movió: la fecha guardada ya es la nueva y el boleto sigue sirviendo. */
    val cambioDeFecha: Boolean get() = eventoEstado == "RESCHEDULED"

    /** Tiene accesos que entran: pagada o con reembolso parcial, y el evento sigue en pie. */
    val pagada: Boolean get() = pago.conAccesos && !eventoCancelado

    /** Inicio del evento: el guardado o el del recibo. */
    val iniciaEn: Instant? get() = inicia?.let { Instant.ofEpochMilli(it) } ?: detalle?.eventoInicia

    private val terminaEn: Instant? get() = termina?.let { Instant.ofEpochMilli(it) } ?: detalle?.eventoTermina

    /** «22 abr – 9 may 2027» o vacío si no se sabe. */
    val fechas: String get() = reloj.rango(iniciaEn, terminaEn)

    /** El evento dura más de un día: se dice su rango, no la hora en que abre. */
    val variosDias: Boolean get() = fechas.contains(" – ")

    /**
     * El evento ya pasó (un día después de su fin, o de su inicio si no se sabe el fin): la orden va a «Pasados».
     * Sin fechas nunca es pasada.
     */
    fun pasada(ahoraMs: Long): Boolean {
        val fin = (terminaEn ?: iniciaEn)?.toEpochMilli() ?: return false
        return ahoraMs > fin + 24 * 60 * 60_000L
    }

    fun situacion(ahoraMs: Long): Situacion =
        if (eventoCancelado && pago.conAccesos) Situacion.EVENTO_CANCELADO
        else Situacion.de(estado, creadaEn ?: guardadaEn, ahoraMs, pagoSinLugar)

    /** Qué pasa con el dinero cuando el evento se canceló. Mismas palabras que la tienda. */
    fun textoCancelado(pesos: (Double) -> String): String {
        val d = detalle
        return when {
            recibida -> "Este boleto ya no entra. El dinero se le devuelve a quien hizo la compra."
            d == null -> "Tus boletos ya no entran. Te devolvemos lo que pagaste, con el cargo por servicio incluido."
            d.total <= 0.004 -> "Tus boletos no tuvieron costo, así que no hay nada que devolver. No tienes que hacer nada."
            d.porDevolver <= 0.004 -> "Ya te devolvimos todo lo que pagaste."
            d.canal == "TAQUILLA" -> "Te devolvemos ${pesos(d.porDevolver)} en la taquilla donde compraste. Lleva tus boletos."
            else -> "Te devolvemos ${pesos(d.porDevolver)}, con el cargo por servicio incluido, al mismo medio de pago. No tienes que hacer nada: te escribimos cuando quede hecho."
        }
    }

    /** «Continuar pago» mientras la orden siga pendiente y el apartado de la pasarela viva. */
    fun puedeContinuarPago(ahoraMs: Long): Boolean =
        pago == EstadoPago.PENDIENTE && !urlPago.isNullOrBlank() && Situacion.pagoVigente(creadaEn, ahoraMs)

    /**
     * Fusiona el detalle recién bajado: guarda la llave nueva (pagada: hasta el fin del evento, entre 45 y 400 días),
     * el estado y el recibo, sin tocar los pases guardados (el QR sigue entrando aunque la API tarde en contestar).
     */
    fun conDetalle(d: DetalleOrden, ahoraMs: Long): OrdenGuardada {
        val estadoNuevo = d.estado.ifBlank { estado }
        return copy(
            token = d.token?.takeIf { it.isNotBlank() } ?: token,
            estado = estadoNuevo,
            titulo = d.eventoTitulo?.takeIf { it.isNotBlank() } ?: titulo,
            inicia = d.eventoInicia?.toEpochMilli() ?: inicia,
            zona = d.eventoZona ?: zona,
            termina = d.eventoTermina?.toEpochMilli() ?: termina,
            eventoEstado = d.eventoEstado ?: eventoEstado,
            creadaEn = d.creadaEn?.toEpochMilli() ?: creadaEn,
            pagoSinLugar = d.pagoSinLugar,
            detalle = d.copy(token = null, urlPago = null),
            detalleEn = ahoraMs,
            enlaceVencido = false,
            urlPago = if (EstadoPago.deApi(estadoNuevo) == EstadoPago.PENDIENTE) d.urlPago ?: urlPago else null,
        )
    }

    /** Accesos de la orden: los pases si ya se descargaron, si no los códigos viejos (solo para contarlos). */
    val accesos: Int get() = pases?.pases?.size ?: codigos.size
    val qrListo: Boolean get() = pagada && !pases?.pases.isNullOrEmpty()

    /** Llegó por transferencia: no hay compra que ver, solo el boleto. */
    val recibida: Boolean get() = publicId.startsWith(Transferencias.PREFIJO)
}

class Cartera(context: Context) {
    private val prefs = context.getSharedPreferences("boletos", Context.MODE_PRIVATE)
    private val _ordenes = MutableStateFlow(leer())
    val ordenes: StateFlow<List<OrdenGuardada>> = _ordenes

    fun guardar(orden: OrdenGuardada) {
        val resto = _ordenes.value.filterNot { it.publicId == orden.publicId }
        escribir(listOf(orden) + resto)
    }

    fun quitar(publicId: String) = escribir(_ordenes.value.filterNot { it.publicId == publicId })

    fun buscar(publicId: String): OrdenGuardada? = _ordenes.value.firstOrNull { it.publicId == publicId }

    /** Cambia una orden sin moverla de lugar en la lista. */
    fun actualizar(publicId: String, cambio: (OrdenGuardada) -> OrdenGuardada) {
        if (_ordenes.value.none { it.publicId == publicId }) return
        escribir(_ordenes.value.map { if (it.publicId == publicId) cambio(it) else it })
    }

    /** Al abrir «Mis boletos» se apaga el punto de boleto nuevo. */
    fun marcarVistas() {
        if (_ordenes.value.all { it.vista }) return
        escribir(_ordenes.value.map { it.copy(vista = true) })
    }

    private fun escribir(lista: List<OrdenGuardada>) {
        val arr = JSONArray()
        lista.forEach { o ->
            arr.put(
                JSONObject()
                    .put("host", o.host)
                    .put("publicId", o.publicId)
                    .put("token", o.token)
                    .put("titulo", o.titulo)
                    .put("estado", o.estado)
                    .put("codigos", JSONArray(o.codigos))
                    .put("guardadaEn", o.guardadaEn)
                    .put("vista", o.vista)
                    .put("pases", o.pases?.aJson() ?: JSONObject.NULL)
                    .put("urlPago", o.urlPago ?: JSONObject.NULL)
                    .put("creadaEn", o.creadaEn ?: JSONObject.NULL)
                    .put("detalle", o.detalle?.aJson() ?: JSONObject.NULL)
                    .put("detalleEn", o.detalleEn)
                    .put("enlaceVencido", o.enlaceVencido)
                    .put("pagoSinLugar", o.pagoSinLugar)
                    .put("eventoSlug", o.eventoSlug ?: JSONObject.NULL)
                    .put("zona", o.zona ?: JSONObject.NULL)
                    .put("eventoEstado", o.eventoEstado ?: JSONObject.NULL)
                    .put("inicia", o.inicia ?: JSONObject.NULL)
                    .put("termina", o.termina ?: JSONObject.NULL)
                    .put(
                        "marca",
                        o.marca?.let { m -> JSONObject().put("primario", m.primario).put("secundario", m.secundario).put("acento", m.acento ?: JSONObject.NULL) }
                            ?: JSONObject.NULL,
                    ),
            )
        }
        prefs.edit().putString("ordenes", arr.toString()).apply()
        _ordenes.value = lista
    }

    private fun leer(): List<OrdenGuardada> = leerLista(prefs.getString("ordenes", null))

    companion object {
        /** Lee la cartera guardada; las órdenes de antes de la ronda 9 (sin host) pasan a la Feria. */
        fun leerLista(raw: String?): List<OrdenGuardada> {
            if (raw == null) return emptyList()
            return runCatching {
                val arr = JSONArray(raw)
                (0 until arr.length()).map { i ->
                    val o = arr.getJSONObject(i)
                    val cods = o.optJSONArray("codigos") ?: JSONArray()
                    OrdenGuardada(
                        // Migración ronda 9: las órdenes de antes eran todas de la Feria.
                        host = o.optString("host").trim().lowercase().ifBlank { Catalogo.HOST_FERIA },
                        publicId = o.getString("publicId"),
                        token = o.optString("token"),
                        titulo = o.optString("titulo"),
                        estado = o.optString("estado"),
                        codigos = (0 until cods.length()).map { cods.getString(it) },
                        guardadaEn = o.optLong("guardadaEn"),
                        pases = o.optJSONObject("pases")?.let { runCatching { PasesOrden.deGuardado(it) }.getOrNull() },
                        vista = o.optBoolean("vista", true),
                        urlPago = o.optStringOrNull("urlPago"),
                        creadaEn = if (o.has("creadaEn") && !o.isNull("creadaEn")) o.optLong("creadaEn") else null,
                        detalle = o.optJSONObject("detalle")?.let { runCatching { DetalleOrden.deApi(it) }.getOrNull() },
                        detalleEn = o.optLong("detalleEn", 0L),
                        enlaceVencido = o.optBoolean("enlaceVencido", false),
                        pagoSinLugar = o.optBoolean("pagoSinLugar", false),
                        eventoSlug = o.optStringOrNull("eventoSlug"),
                        zona = o.optStringOrNull("zona"),
                        eventoEstado = o.optStringOrNull("eventoEstado"),
                        inicia = o.optLongOrNull("inicia"),
                        termina = o.optLongOrNull("termina"),
                        marca = o.optJSONObject("marca")?.let { m ->
                            m.optStringOrNull("primario")?.let { p -> Marca(p, m.optStringOrNull("secundario") ?: p, m.optStringOrNull("acento")) }
                        },
                    )
                }
            }.getOrDefault(emptyList())
        }

        /** Esquemas propios: `experiencebt://` (builds de antes) y el `applicationId` de esta app (ronda 9 §4.5). */
        private val ESQUEMAS: Set<String> get() = setOf("experiencebt", BuildConfig.APPLICATION_ID.lowercase())

        private fun uriDe(texto: String): Uri? {
            val inicio = (listOf("https://", "http://") + ESQUEMAS.map { "$it://" })
                .map { texto.indexOf(it) }.filter { it >= 0 }.minOrNull() ?: return null
            val limpio = texto.substring(inicio).split(Regex("\\s")).first()
            return runCatching { Uri.parse(limpio) }.getOrNull()
        }

        /**
         * Lee el enlace del correo de compra: `https://{host}/orders/{publicId}?token=…`
         * o `{esquema}://orden/{publicId}?token=…&host=…`. Devuelve host, id y token. Un host fuera de la lista
         * blanca de la build se ignora (ronda 9 §1.9).
         */
        fun leerEnlace(texto: String): Triple<String, String, String>? {
            val uri = uriDe(texto) ?: return null
            val token = uri.getQueryParameter("token")?.takeIf { it.isNotBlank() } ?: return null
            return when (uri.scheme?.lowercase()) {
                "https", "http" -> {
                    val seg = uri.pathSegments
                    val i = seg.indexOf("orders")
                    if (i < 0 || i + 1 >= seg.size) return null
                    val host = uri.host?.lowercase() ?: return null
                    if (!Catalogo.permitido(host)) return null
                    Triple(host, seg[i + 1], token)
                }
                in ESQUEMAS -> {
                    val id = uri.pathSegments.firstOrNull() ?: return null
                    val host = uri.getQueryParameter("host")?.lowercase() ?: Catalogo.hostSinDecir
                    if (!Catalogo.permitido(host)) return null
                    Triple(host, id, token)
                }
                else -> null
            }
        }

        /** `https://{host}/events/{slug}` (App Links, ronda 9 §1.4/§1.9) → host y slug. */
        fun leerEnlaceEvento(texto: String): Pair<String, String>? {
            val uri = uriDe(texto) ?: return null
            if (uri.scheme?.lowercase() != "https" && uri.scheme?.lowercase() != "http") return null
            val seg = uri.pathSegments
            val i = seg.indexOf("events")
            if (i < 0 || i + 1 >= seg.size) return null
            val host = uri.host?.lowercase() ?: return null
            if (!Catalogo.permitido(host)) return null
            return host to seg[i + 1]
        }
    }
}

private fun JSONObject.optLongOrNull(key: String): Long? = if (!has(key) || isNull(key)) null else optLong(key)
