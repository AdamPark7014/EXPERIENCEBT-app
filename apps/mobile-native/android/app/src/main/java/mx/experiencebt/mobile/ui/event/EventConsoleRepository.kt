package mx.experiencebt.mobile.ui.event

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.api.EventoExtraApi
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.core.api.AccessApi
import mx.experiencebt.mobile.core.api.EventsApi
import mx.experiencebt.mobile.core.api.TaquillaApi
import mx.experiencebt.mobile.core.model.AccessLive
import mx.experiencebt.mobile.core.model.ChannelHealth
import mx.experiencebt.mobile.core.model.EventHub
import mx.experiencebt.mobile.core.model.EventSchedule
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.model.parseExecutiveMetrics
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

/**
 * Acceso a la API para toda la consola de evento.
 *
 * Las respuestas con DTO fijo se devuelven tipadas; las demas se leen con
 * `JsonMaps` porque la API no envuelve ni tipa: unas rutas devuelven un array
 * pelado (`admin/orders`, `venues/:id/access-zones`, `taquilla/z-reports`) y
 * otras un objeto con la lista dentro (las rutas de `metrics`).
 */
class EventConsoleRepository {

    private val events: EventsApi by lazy { ApiClient.service<EventsApi>() }
    private val accessApi: AccessApi by lazy { ApiClient.service<AccessApi>() }
    private val taquilla: TaquillaApi by lazy { ApiClient.service<TaquillaApi>() }

    // ------------------------------------------------------------- evento

    /** Lo usan cinco modulos: el que se abra despues sale al instante con lo que trajo el anterior. */
    suspend fun hub(eventId: String): EventHub = withContext(Dispatchers.IO) { events.hub(eventId) }.also { Memoria.guardar("hub:$eventId", it) }

    fun hubVisto(eventId: String): EventHub? = Memoria.leer("hub:$eventId")

    suspend fun schedule(eventId: String): EventSchedule =
        withContext(Dispatchers.IO) { events.schedule(eventId) }

    /**
     * `reason` es obligatorio en la API (1..500) y queda en la auditoria; por eso
     * la pantalla lo pide en vez de inventar un texto.
     */
    suspend fun reschedule(eventId: String, startsAtIso: String, reason: String, avisar: Boolean, aunqueChoque: Boolean) {
        withContext(Dispatchers.IO) {
            events.reschedule(eventId, mapOf("startsAt" to startsAtIso, "reason" to reason, "notify" to avisar, "force" to aunqueChoque)).close()
        }
    }

    suspend fun cancelar(eventId: String, reason: String, avisar: Boolean) {
        withContext(Dispatchers.IO) { events.cancelar(eventId, mapOf("reason" to reason, "notify" to avisar)).close() }
    }

    suspend fun compradores(eventId: String): Int = withContext(Dispatchers.IO) { JSONObject(events.compradores(eventId).string()).getInt("people") }

    /** Cuanto vendio cada enlace compartido. */
    suspend fun origenes(eventId: String): OrigenesVenta =
        withContext(Dispatchers.IO) { OrigenesVenta.leer(JsonMaps.toMap(ApiClient.service<EventoExtraApi>().origenes(eventId))) }

    // ------------------------------------------------------------- venta

    private fun JSONObject.cuerpo(): RequestBody = toString().toRequestBody("application/json; charset=utf-8".toMediaType())

    suspend fun setWindows(eventId: String, body: JSONObject) = withContext(Dispatchers.IO) { events.windows(eventId, body.cuerpo()).close() }

    suspend fun updateOffer(eventId: String, offerId: String, body: JSONObject) =
        withContext(Dispatchers.IO) { events.offer(eventId, offerId, body.cuerpo()).close() }

    suspend fun saleSettings(eventId: String): JSONObject = withContext(Dispatchers.IO) { JSONObject(events.saleSettings(eventId).string()) }

    suspend fun saveSaleSettings(eventId: String, body: JSONObject): JSONObject =
        withContext(Dispatchers.IO) { JSONObject(events.saveSaleSettings(eventId, body.cuerpo()).string()) }

    suspend fun configureChannels(eventId: String, body: JSONObject) =
        withContext(Dispatchers.IO) { events.configureChannels(eventId, body.cuerpo()).close() }

    suspend fun salesCsv(organizationId: String, page: Int): String =
        withContext(Dispatchers.IO) { events.salesCsv(organizationId, page, 5000).string() }

    // ------------------------------------------------------------- metricas

    suspend fun executive(organizationId: String, eventId: String): ExecutiveMetrics =
        withContext(Dispatchers.IO) {
            parseExecutiveMetrics(JsonMaps.toMap(events.executive(organizationId, eventId)))
        }

    suspend fun accessLive(organizationId: String, eventId: String): AccessLive =
        withContext(Dispatchers.IO) { accessApi.live(organizationId, eventId) }

    /** Filas de `metrics/events/sales-pace`; la API las devuelve de toda la organizacion. */
    suspend fun salesPace(organizationId: String): List<Map<String, Any?>> =
        withContext(Dispatchers.IO) {
            val root = JsonMaps.toMap(events.salesPace(organizationId, null))
            JsonMaps.list(root, "events")
        }

    /** Puntos de la primera serie de `metrics/timeseries`, ya filtrados por evento. */
    suspend fun timeseries(
        organizationId: String,
        eventId: String,
        metric: String,
        granularity: String = "day",
    ): TimeSeriesResult = withContext(Dispatchers.IO) {
        val root = JsonMaps.toMap(
            events.timeseries(organizationId, metric, granularity, eventId, null, null),
        )
        val series = JsonMaps.list(root, "series").firstOrNull().orEmpty()
        TimeSeriesResult(
            label = JsonMaps.str(series, "label").ifBlank { metric },
            unit = JsonMaps.str(series, "unit"),
            points = JsonMaps.list(series, "points"),
        )
    }

    // ------------------------------------------------------------- ordenes

    suspend fun orders(organizationId: String, cursor: String?, limit: Int): List<Map<String, Any?>> =
        withContext(Dispatchers.IO) {
            // `eventId` y `status` van en null a proposito: la API rechaza con 400
            // cualquier query que no declare (`forbidNonWhitelisted`), y
            // `admin/orders` solo acepta organizationId, cursor y limit.
            JsonMaps.toList(events.orders(organizationId, null, null, cursor, limit))
        }

    suspend fun order(orderId: String, organizationId: String): Map<String, Any?> =
        withContext(Dispatchers.IO) { JsonMaps.toMap(events.order(orderId, organizationId)) }

    suspend fun refund(orderId: String, pedido: Map<String, String>, organizationId: String) {
        withContext(Dispatchers.IO) { events.refund(orderId, pedido, organizationId).close() }
    }

    // ------------------------------------------------------------- canales

    suspend fun channelHealth(eventId: String): List<ChannelHealth> =
        withContext(Dispatchers.IO) { events.channelHealth(eventId) }

    suspend fun allocate(eventId: String, totalTickets: Int) {
        withContext(Dispatchers.IO) {
            events.allocate(eventId, mapOf("totalTickets" to totalTickets)).close()
        }
    }

    // ------------------------------------------------------------- taquillas

    suspend fun zReports(organizationId: String, take: Int, skip: Int): List<Map<String, Any?>> =
        withContext(Dispatchers.IO) { JsonMaps.toList(taquilla.zReports(organizationId, take, skip)) }

    suspend fun sessionSummary(sessionId: String): Map<String, Any?> =
        withContext(Dispatchers.IO) { JsonMaps.toMap(taquilla.sessionSummary(sessionId)) }

    // ------------------------------------------------------------- zonas

    suspend fun zones(venueId: String): List<Map<String, Any?>> =
        withContext(Dispatchers.IO) { JsonMaps.toList(events.accessZones(venueId)) }

    suspend fun createZone(venueId: String, name: String, capacity: Int?) {
        withContext(Dispatchers.IO) {
            val body = mutableMapOf<String, Any?>("name" to name)
            if (capacity != null) body["capacity"] = capacity
            events.createZone(venueId, body).close()
        }
    }

    suspend fun updateZone(venueId: String, zoneId: String, name: String?, capacity: Int?) {
        withContext(Dispatchers.IO) {
            val body = mutableMapOf<String, Any?>()
            if (!name.isNullOrBlank()) body["name"] = name
            if (capacity != null) body["capacity"] = capacity
            events.updateZone(venueId, zoneId, body).close()
        }
    }

    // ------------------------------------------------------------- auditoria

    suspend fun audit(organizationId: String, cursor: String?, limit: Int): List<Map<String, Any?>> =
        withContext(Dispatchers.IO) { JsonMaps.toList(events.audit(organizationId, cursor, limit, null)) }
}

data class TimeSeriesResult(
    val label: String,
    val unit: String,
    val points: List<Map<String, Any?>>,
)
