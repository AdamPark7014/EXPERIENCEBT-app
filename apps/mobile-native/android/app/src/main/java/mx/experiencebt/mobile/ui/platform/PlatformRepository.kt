package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.ui.components.EbtPunto
import mx.experiencebt.mobile.ui.util.diaEnMexico
import mx.experiencebt.mobile.ui.util.formatDiaCorto
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.inicioDelDia
import mx.experiencebt.mobile.ui.util.parseInstant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.api.EventsApi
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.model.parseExecutiveMetrics
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.httpCode
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.temporal.ChronoUnit

/**
 * Todas las llamadas de la consola de plataforma, en un solo sitio.
 *
 * `organizationId == null` es "Todos los clientes". El resumen del dia y la lista
 * de ordenes los junta la API; las metricas, las liquidaciones y el detalle de una
 * orden exigen un cliente (400 si falta), asi que aqui se pregunta por cada uno y
 * se suma.
 */
class PlatformRepository {

    private val api: EventsApi = ApiClient.service()

    /**
     * La misma pregunta a cada cliente, a la vez y en el orden de la lista. Si uno
     * falla, falla todo: una suma incompleta se leeria como el total.
     */
    private suspend fun <T> porCliente(pregunta: suspend (PlatformClient) -> T): List<Pair<PlatformClient, T>> =
        coroutineScope { clients().map { cliente -> async { cliente to pregunta(cliente) } }.awaitAll() }

    // ------------------------------------------------------------------ inicio

    suspend fun overview(organizationId: String?): PlatformOverview = withContext(Dispatchers.IO) {
        parseOverview(JsonMaps.toMap(api.platformOverview(organizationId)))
    }

    suspend fun executive(organizationId: String?, from: String? = null, to: String? = null): ExecutiveMetrics =
        withContext(Dispatchers.IO) {
            if (organizationId == null) return@withContext sumarEjecutivos(porCliente { executive(it.id, from, to) }.map { it.second })
            parseExecutiveMetrics(
                JsonMaps.toMap(api.executive(organizationId = organizationId, from = from, to = to)),
            )
        }

    /** Solo lo contesta a quien opera la plataforma completa. */
    suspend fun porDevolver(): List<PorDevolver> = withContext(Dispatchers.IO) { parsePorDevolver(JsonMaps.toMap(api.moneyWaiting())) }

    suspend fun alerts(organizationId: String?): List<PlatformAlert> = withContext(Dispatchers.IO) {
        if (organizationId == null) {
            // Entre los avisos de todos hace falta decir de que cliente es cada uno.
            return@withContext porCliente { alerts(it.id) }
                .flatMap { (cliente, avisos) ->
                    avisos.map { it.copy(id = "${cliente.id}-${it.id}", entityLabel = listOfNotNull(cliente.name, it.entityLabel).joinToString(" · ")) }
                }
                .sortedBy { when (it.severity) { "critical" -> 0; "warning" -> 1; else -> 2 } }
        }
        parseAlerts(JsonMaps.toMap(api.alerts(organizationId)))
    }

    // ---------------------------------------------------------------- clientes

    suspend fun clients(): List<PlatformClient> = withContext(Dispatchers.IO) {
        parseClients(JsonMaps.toList(api.clients()))
    }

    // ---------------------------------------------------------------- recintos

    suspend fun venues(): List<VenueRow> = withContext(Dispatchers.IO) {
        parseVenues(api.venueCatalog().string())
    }

    suspend fun venue(id: String): VenueDetail = withContext(Dispatchers.IO) {
        parseVenueDetail(api.venueCatalogDetail(id).string())
    }

    /** El servidor entiende la frase y arma la vista con el plano guardado. */
    suspend fun buildVenue3D(id: String): VenueDetail = withContext(Dispatchers.IO) {
        val body = mapOf("message" to "Hazme este mapa en 3D realista", "history" to emptyList<Any>())
        parseVenueDetail(api.venueCatalogChat(id, body).string())
    }

    suspend fun buscarRecintos(q: String): List<VenueSuggestion> = withContext(Dispatchers.IO) {
        sugerencias(api.buscarRecintos(q).string(), delCatalogo = true)
    }

    suspend fun recintosDeCliente(orgId: String): List<VenueSuggestion> = withContext(Dispatchers.IO) {
        sugerencias(api.recintosDeCliente(orgId).string(), delCatalogo = false)
    }

    // ------------------------------------------- altas de clientes y eventos

    suspend fun interpretarArte(body: JSONObject): JSONObject = enviar { api.interpretarArte(body.cuerpo()) }
    suspend fun crearCliente(body: JSONObject): JSONObject = enviar { api.crearCliente(body.cuerpo()) }
    suspend fun cambiarCliente(orgId: String, body: JSONObject): JSONObject = enviar { api.cambiarCliente(orgId, body.cuerpo()) }
    suspend fun crearEvento(orgId: String, body: JSONObject): JSONObject = enviar { api.crearEventoDeCliente(orgId, body.cuerpo()) }
    suspend fun abrirDominio(orgId: String, body: JSONObject): JSONObject = enviar { api.abrirDominio(orgId, body.cuerpo()) }

    /** `kind`: "logo" o "cover". */
    suspend fun imagenDeCliente(orgId: String, kind: String, dataUrl: String): JSONObject =
        enviar { api.imagenDeCliente(orgId, JSONObject().put("kind", kind).put("dataUrl", dataUrl).cuerpo()) }

    suspend fun fotoDeCliente(orgId: String, dataUrl: String): JSONObject =
        enviar { api.fotoDeCliente(orgId, JSONObject().put("dataUrl", dataUrl).cuerpo()) }

    suspend fun arteDeEvento(eventIds: List<String>, dataUrl: String, tipo: String): JSONObject =
        enviar { api.arteDeEvento(JSONObject().put("eventIds", JSONArray(eventIds)).put("dataUrl", dataUrl).put("tipo", tipo).cuerpo()) }

    /**
     * El logotipo que propuso la IA; sin el, el primero que arma la plataforma. Tambien si el servidor no lo acepta: la
     * receta lleva el nombre escrito, y la persona pudo cambiarlo despues.
     */
    suspend fun ponerLogotipo(orgId: String, receta: JSONObject?) {
        fun con(r: JSONObject) = JSONObject().put("receta", r).cuerpo()
        withContext(Dispatchers.IO) {
            if (receta != null && attempt { api.ponerLogotipo(orgId, con(receta)).close() }.isSuccess) return@withContext
            val primera = JSONObject(api.logotipos(orgId).string()).optJSONArray("propuestas").objetos().firstOrNull()
                ?: error("No hubo logotipo que poner.")
            api.ponerLogotipo(orgId, con(primera)).close()
        }
    }

    private suspend fun enviar(llamada: suspend () -> ResponseBody): JSONObject = withContext(Dispatchers.IO) {
        val texto = llamada().string()
        if (texto.trimStart().startsWith("{")) JSONObject(texto) else JSONObject()
    }

    private fun JSONObject.cuerpo(): RequestBody = toString().toRequestBody("application/json; charset=utf-8".toMediaType())

    // ----------------------------------------------------------------- ordenes

    /** `admin/orders` pagina por cursor y no dice si quedan mas: se infiere de que la pagina venga llena. */
    suspend fun orders(organizationId: String?, cursor: String?, limit: Int = ORDERS_PAGE, eventId: String? = null, q: String? = null): OrdersPage =
        withContext(Dispatchers.IO) {
            val rows = JsonMaps.toList(api.orders(organizationId = organizationId, eventId = eventId, cursor = cursor, limit = limit, q = q))
                .mapNotNull(::parseOrderRow)
            OrdersPage(rows = rows, cursor = rows.lastOrNull()?.id, hasMore = rows.size >= limit)
        }

    suspend fun order(orderId: String, organizationId: String?): OrderDetailView? = withContext(Dispatchers.IO) {
        parseOrderDetail(JsonMaps.toMap(api.order(orderId, clienteDeLaOrden(orderId, organizationId))))
    }

    /** Con "Todos", de quien es la orden: solo su cliente la encuentra, los demas responden 403 o 404. */
    private suspend fun clienteDeLaOrden(orderId: String, elegido: String?): String {
        if (elegido != null) return elegido
        val respuestas = porCliente { cliente -> attempt { api.order(orderId, cliente.id).close() }.exceptionOrNull() }
        respuestas.firstOrNull { it.second == null }?.let { return it.first.id }
        // Si alguno no pudo contestar, el problema es ese y no que la orden no exista.
        val fallas = respuestas.mapNotNull { it.second }
        throw fallas.firstOrNull { it.httpCode() != 403 && it.httpCode() != 404 } ?: fallas.firstOrNull() ?: IllegalStateException("No se encontró la orden.")
    }

    suspend fun refund(orderId: String, pedido: Map<String, String>, organizationId: String?) = withContext(Dispatchers.IO) {
        api.refund(orderId, pedido, clienteDeLaOrden(orderId, organizationId)).close()
    }

    suspend fun reenviarBoletos(orderId: String, organizationId: String?, forzar: Boolean) = withContext(Dispatchers.IO) {
        api.reenviarBoletos(orderId, if (forzar) mapOf("force" to true) else emptyMap(), clienteDeLaOrden(orderId, organizationId)).close()
    }

    suspend fun corregirCorreo(orderId: String, organizationId: String?, correo: String, reenviar: Boolean) = withContext(Dispatchers.IO) {
        api.corregirCorreo(orderId, JSONObject().put("email", correo).put("resend", reenviar).cuerpo(), clienteDeLaOrden(orderId, organizationId)).close()
    }

    suspend fun cancelarOrden(orderId: String, organizationId: String?) = withContext(Dispatchers.IO) {
        api.cancelarOrden(orderId, emptyMap(), clienteDeLaOrden(orderId, organizationId)).close()
    }

    // ----------------------------------------------------------- liquidaciones

    suspend fun payouts(organizationId: String?): PayoutsView = withContext(Dispatchers.IO) {
        if (organizationId == null) return@withContext juntarLiquidaciones(porCliente { payouts(it.id) })
        parsePayouts(JsonMaps.toMap(api.payouts(organizationId)))
    }

    // ---------------------------------------------------------------- reportes

    suspend fun salesPace(
        organizationId: String?,
        from: String? = null,
        to: String? = null,
    ): List<SalesPaceRow> = withContext(Dispatchers.IO) {
        if (organizationId == null) {
            return@withContext porCliente { salesPace(it.id, from, to) }.flatMap { it.second }.sortedBy { it.startsAt ?: "9" }
        }
        parseSalesPace(JsonMaps.toList(api.salesPace(organizationId, null, from, to)))
    }

    /**
     * Lo cobrado dia por dia, con los dias sin venta en cero. Se pide por hora porque los dias del servidor son UTC: lo
     * vendido despues de las 6 de la tarde en Mexico caeria al dia siguiente.
     */
    suspend fun ventaPorDia(organizationId: String?, desde: Instant, hasta: Instant = Instant.now()): List<EbtPunto> =
        withContext(Dispatchers.IO) {
            val from = desde.truncatedTo(ChronoUnit.SECONDS).toString()
            val to = hasta.truncatedTo(ChronoUnit.SECONDS).toString()
            val porHora = if (organizationId != null) horas(organizationId, from, to) else porCliente { horas(it.id, from, to) }.flatMap { it.second }
            val suma = porHora.groupBy({ diaEnMexico(it.first) }, { it.second }).mapValues { it.value.sum() }
            generateSequence(diaEnMexico(desde)) { it.plusDays(1) }.takeWhile { !it.isAfter(diaEnMexico(hasta)) }.map { dia ->
                val valor = suma[dia] ?: 0.0
                EbtPunto(formatDiaCorto(dia), valor, formatMoneyCorto(valor))
            }.toList()
        }

    private suspend fun horas(organizationId: String, from: String, to: String): List<Pair<Instant, Double>> {
        val serie = JsonMaps.list(JsonMaps.toMap(api.timeseries(organizationId, "revenue", "hour", null, from, to)), "series").firstOrNull() ?: return emptyList()
        return JsonMaps.list(serie, "points").mapNotNull { p -> parseInstant(JsonMaps.str(p, "bucket"))?.let { it to (JsonMaps.num(p, "value") ?: 0.0) } }
    }

    /** Cuantas compras se pagaron y cuantas no, de todas las que empezaron en el periodo. */
    suspend fun compras(organizationId: String?, desde: Instant, hasta: Instant = Instant.now()): ResumenCompras = withContext(Dispatchers.IO) {
        val from = desde.truncatedTo(ChronoUnit.SECONDS).toString()
        val to = hasta.truncatedTo(ChronoUnit.SECONDS).toString()
        val filas = if (organizationId != null) porEstado(organizationId, from, to) else porCliente { porEstado(it.id, from, to) }.flatMap { it.second }
        ResumenCompras(filas.groupBy({ it.first }, { it.second }).mapValues { it.value.sum() })
    }

    private suspend fun porEstado(organizationId: String, from: String, to: String): List<Pair<CierreCompra, Int>> =
        JsonMaps.list(JsonMaps.map(JsonMaps.toMap(api.ordersMetrics(organizationId, null, from, to)), "volumeByStatus"), "rows")
            .map { CierreCompra.de(JsonMaps.str(it, "key")) to (JsonMaps.int(it, "value") ?: 0) }

    // --------------------------------------------------------------- auditoria

    suspend fun audit(organizationId: String, cursor: String?, limit: Int = AUDIT_PAGE): List<AuditEntry> =
        withContext(Dispatchers.IO) {
            parseAudit(JsonMaps.toList(api.audit(orgId = organizationId, cursor = cursor, limit = limit)))
        }

    companion object {
        const val ORDERS_PAGE = 40
        const val AUDIT_PAGE = 50

        /** El dia 1 del mes en curso, en hora de Mexico. */
        fun inicioDeMes(): Instant = inicioDelDia(diaEnMexico(Instant.now()).withDayOfMonth(1))

        /** Rango en ISO-8601 que acepta `@IsDateString` de la API. */
        fun rangeFrom(days: Int): Pair<String, String> {
            val to = Instant.now()
            val from = to.minus(days.toLong(), ChronoUnit.DAYS)
            return from.toString() to to.toString()
        }
    }
}
