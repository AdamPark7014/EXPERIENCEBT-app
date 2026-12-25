package mx.experiencebt.mobile.ui.platform

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.api.EventsApi
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.model.parseExecutiveMetrics
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.JsonMaps
import java.time.Instant
import java.time.temporal.ChronoUnit

/**
 * Todas las llamadas de la consola de plataforma, en un solo sitio.
 *
 * Detalle que manda en el diseno de estas pantallas: salvo `admin/platform/clients`,
 * cada endpoint de esta consola resuelve el tenant con `resolveOrganization()`. Un
 * SUPER_ADMIN sin organizacion en su token DEBE nombrar el cliente por
 * `organizationId`; si no, la API responde 400 pidiendolo. De ahi el selector de
 * cliente que comparten Inicio, Ordenes, Liquidaciones, Reportes y Auditoria.
 */
class PlatformRepository {

    private val api: EventsApi = ApiClient.service()

    // ------------------------------------------------------------------ inicio

    suspend fun overview(organizationId: String?): PlatformOverview = withContext(Dispatchers.IO) {
        parseOverview(JsonMaps.toMap(api.platformOverview(organizationId)))
    }

    suspend fun executive(organizationId: String?, from: String? = null, to: String? = null): ExecutiveMetrics =
        withContext(Dispatchers.IO) {
            parseExecutiveMetrics(
                JsonMaps.toMap(api.executive(organizationId = organizationId, from = from, to = to)),
            )
        }

    suspend fun alerts(organizationId: String?): List<PlatformAlert> = withContext(Dispatchers.IO) {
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

    // ----------------------------------------------------------------- ordenes

    /**
     * `admin/orders` pagina por cursor y no dice si quedan mas: se infiere de que
     * la pagina venga llena. Ojo con `status`/`eventId`: la API valida el query
     * con lista blanca y rechaza (400) cualquier parametro que no declare su DTO,
     * asi que solo se mandan `organizationId`, `cursor` y `limit`.
     */
    suspend fun orders(organizationId: String?, cursor: String?, limit: Int = ORDERS_PAGE): OrdersPage =
        withContext(Dispatchers.IO) {
            val rows = JsonMaps.toList(api.orders(organizationId = organizationId, cursor = cursor, limit = limit))
                .mapNotNull(::parseOrderRow)
            OrdersPage(rows = rows, cursor = rows.lastOrNull()?.id, hasMore = rows.size >= limit)
        }

    suspend fun order(orderId: String, organizationId: String?): OrderDetailView? = withContext(Dispatchers.IO) {
        parseOrderDetail(JsonMaps.toMap(api.order(orderId, organizationId)))
    }

    suspend fun refund(orderId: String, reason: String, organizationId: String?) = withContext(Dispatchers.IO) {
        api.refund(orderId, mapOf("reason" to reason), organizationId).close()
    }

    // ----------------------------------------------------------- liquidaciones

    suspend fun payouts(organizationId: String?): PayoutsView = withContext(Dispatchers.IO) {
        parsePayouts(JsonMaps.toMap(api.payouts(organizationId)))
    }

    // ---------------------------------------------------------------- reportes

    suspend fun salesPace(
        organizationId: String?,
        from: String? = null,
        to: String? = null,
    ): List<SalesPaceRow> = withContext(Dispatchers.IO) {
        parseSalesPace(JsonMaps.toList(api.salesPace(organizationId, null, from, to)))
    }

    // --------------------------------------------------------------- auditoria

    suspend fun audit(organizationId: String, cursor: String?, limit: Int = AUDIT_PAGE): List<AuditEntry> =
        withContext(Dispatchers.IO) {
            parseAudit(JsonMaps.toList(api.audit(orgId = organizationId, cursor = cursor, limit = limit)))
        }

    companion object {
        const val ORDERS_PAGE = 40
        const val AUDIT_PAGE = 50

        /** Rango en ISO-8601 que acepta `@IsDateString` de la API. */
        fun rangeFrom(days: Int): Pair<String, String> {
            val to = Instant.now()
            val from = to.minus(days.toLong(), ChronoUnit.DAYS)
            return from.toString() to to.toString()
        }
    }
}
