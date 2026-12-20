package mx.experiencebt.boletos.data

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject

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
) {
    val pago: EstadoPago get() = EstadoPago.deApi(estado)

    /** Tiene accesos que entran: pagada o con reembolso parcial. */
    val pagada: Boolean get() = pago.conAccesos
    val evento: EventoCatalogo? get() = Catalogo.porHost(host)

    fun situacion(ahoraMs: Long): Situacion = Situacion.de(estado, creadaEn ?: guardadaEn, ahoraMs, pagoSinLugar)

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
            creadaEn = d.creadaEn?.toEpochMilli() ?: creadaEn,
            pagoSinLugar = d.pagoSinLugar,
            detalle = d.copy(token = null),
            detalleEn = ahoraMs,
            enlaceVencido = false,
            urlPago = if (EstadoPago.deApi(estadoNuevo) == EstadoPago.PENDIENTE) urlPago else null,
        )
    }

    /** Accesos de la orden: los pases si ya se descargaron, si no los códigos viejos (solo para contarlos). */
    val accesos: Int get() = pases?.pases?.size ?: codigos.size
    val qrListo: Boolean get() = pagada && !pases?.pases.isNullOrEmpty()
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
                    .put("pagoSinLugar", o.pagoSinLugar),
            )
        }
        prefs.edit().putString("ordenes", arr.toString()).apply()
        _ordenes.value = lista
    }

    private fun leer(): List<OrdenGuardada> {
        val raw = prefs.getString("ordenes", null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                val cods = o.optJSONArray("codigos") ?: JSONArray()
                OrdenGuardada(
                    host = o.getString("host"),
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
                )
            }
        }.getOrDefault(emptyList())
    }

    companion object {
        /**
         * Lee el enlace del correo de compra: `https://{host}/orders/{publicId}?token=…`
         * o `experiencebt://orden/{publicId}?token=…&host=…`. Devuelve host, id y token.
         */
        fun leerEnlace(texto: String): Triple<String, String, String>? {
            val inicio = listOf("https://", "http://", "experiencebt://")
                .map { texto.indexOf(it) }.filter { it >= 0 }.minOrNull() ?: return null
            val limpio = texto.substring(inicio).split(Regex("\\s")).first()
            val uri = runCatching { Uri.parse(limpio) }.getOrNull() ?: return null
            val token = uri.getQueryParameter("token")?.takeIf { it.isNotBlank() } ?: return null
            return when (uri.scheme) {
                "https", "http" -> {
                    val seg = uri.pathSegments
                    val i = seg.indexOf("orders")
                    if (i < 0 || i + 1 >= seg.size) return null
                    val host = uri.host ?: return null
                    if (Catalogo.porHost(host) == null) return null
                    Triple(host, seg[i + 1], token)
                }
                "experiencebt" -> {
                    val id = uri.pathSegments.firstOrNull() ?: return null
                    val host = uri.getQueryParameter("host") ?: Catalogo.feria.host
                    Triple(host, id, token)
                }
                else -> null
            }
        }
    }
}
