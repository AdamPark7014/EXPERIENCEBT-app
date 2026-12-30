package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.net.JsonMaps

/*
 * Formas reales que devuelve la API de plataforma.
 *
 * Ninguno de estos endpoints tiene DTO tipado en `core/model`: responden objetos
 * ad hoc (`ResponseBody`). Aqui se leen con `JsonMaps` y se convierten en tipos
 * de pantalla. Todo campo es opcional: si la API no lo manda, la interfaz pinta
 * un guion, nunca un numero inventado.
 */

/** Un cliente de la plataforma como alcance de consulta. */
data class ScopeOrg(val id: String, val name: String)

// ------------------------------------------------------------------ overview

data class ChannelSlice(val channel: String, val orders: Int?, val revenue: Double?)

data class RecentOrder(
    val publicId: String,
    val status: String?,
    val channel: String?,
    val total: Double?,
    val eventTitle: String?,
    val createdAt: String?,
)

/** `GET admin/platform/overview`: cifras del dia mas totales del cliente. */
data class PlatformOverview(
    val ordersToday: Int?,
    val revenueToday: Double?,
    val activeEvents: Int?,
    val totalEvents: Int?,
    val totalVenues: Int?,
    val totalUsers: Int?,
    val activeHolds: Int?,
    val fraudFlags: Int?,
    val terminals: Int?,
    val channels: List<ChannelSlice>,
    val recentOrders: List<RecentOrder>,
)

// -------------------------------------------------------------------- alertas

data class PlatformAlert(
    val id: String,
    val severity: String,
    val title: String,
    val explanation: String?,
    val suggestedAction: String?,
    val entityLabel: String?,
)

// -------------------------------------------------------------------- clientes

data class PlatformClient(
    val id: String,
    val name: String,
    val slug: String,
    val email: String?,
    val country: String?,
    val verified: Boolean?,
    val createdAt: String?,
    val storefront: String?,
    val boxoffice: String?,
    val manager: String?,
    val admin: String?,
    val access: String?,
    /** Color de su marca; negro si todavia no tiene. */
    val primaryColor: String? = null,
) {
    val hostList: List<Pair<String, String>>
        get() = listOfNotNull(
            storefront?.let { "Tienda" to it },
            boxoffice?.let { "Taquilla" to it },
            manager?.let { "Panel" to it },
            admin?.let { "Administración" to it },
            access?.let { "Acceso" to it },
        )
}

// -------------------------------------------------------------------- ordenes

data class OrderRowView(
    val id: String,
    val publicId: String,
    val status: String?,
    val channel: String?,
    val total: Double?,
    val currency: String?,
    val buyerName: String?,
    val buyerEmail: String?,
    val eventId: String?,
    val eventTitle: String?,
    val paymentStatus: String?,
    val createdAt: String?,
)

data class OrdersPage(val rows: List<OrderRowView>, val cursor: String?, val hasMore: Boolean)

data class RefundRow(
    val id: String,
    val amount: Double?,
    val status: String?,
    val reason: String?,
    val requestedBy: String?,
    val requestedAt: String?,
    val processedAt: String?,
)

data class OrderDetailView(
    val id: String,
    val publicId: String,
    val status: String?,
    val channel: String?,
    val buyerName: String?,
    val buyerEmail: String?,
    val buyerPhone: String?,
    val eventId: String?,
    val eventTitle: String?,
    val currency: String?,
    val subtotal: Double?,
    val fees: Double?,
    val discount: Double?,
    val tax: Double?,
    val total: Double?,
    val commission: Double?,
    val paymentMethod: String?,
    val paymentGateway: String?,
    val paymentStatus: String?,
    val paymentBrand: String?,
    val paymentLastFour: String?,
    val paymentError: String?,
    val ticketsCount: Int,
    val createdAt: String?,
    val completedAt: String?,
    val refundedAt: String?,
    val refunds: List<RefundRow>,
    val reembolso: OpcionesReembolso,
    val soporte: OrdenSoporte,
    val fraudFlags: Int,
)

// --------------------------------------------------------------- liquidaciones

data class ChannelTotal(
    val channel: String,
    val currency: String?,
    val gross: Double?,
    val commission: Double?,
    val orders: Int?,
)

data class PayoutRow(
    val id: String,
    val periodStart: String?,
    val periodEnd: String?,
    val gross: Double?,
    val commission: Double?,
    val net: Double?,
    val status: String?,
    val method: String?,
    val referenceId: String?,
    val processedAt: String?,
    val createdAt: String?,
    /** Solo cuando se ven las de todos los clientes. */
    val cliente: String? = null,
)

data class PayoutsView(val byChannel: List<ChannelTotal>, val payouts: List<PayoutRow>)

// -------------------------------------------------------------------- reportes

data class SalesPaceRow(
    val eventId: String,
    val title: String,
    val status: String?,
    val startsAt: String?,
    val daysUntilEvent: Int?,
    val capacity: Int?,
    val sold: Int?,
    val occupancyPercent: Double?,
    val remaining: Int?,
    val grossRevenue: Double?,
    val paceDelta: Double?,
    val riskLevel: String?,
)

// ------------------------------------------------------------------- auditoria

data class AuditEntry(
    val id: String,
    val action: String,
    val entityType: String?,
    val entityId: String?,
    val userName: String?,
    val createdAt: String?,
)

// --------------------------------------------------------------------- lectura

internal fun text(m: Map<String, Any?>, vararg keys: String): String? =
    JsonMaps.str(m, *keys).ifBlank { null }

internal fun parseOverview(m: Map<String, Any?>): PlatformOverview = PlatformOverview(
    ordersToday = JsonMaps.int(m, "ordersToday"),
    revenueToday = JsonMaps.num(m, "revenueToday"),
    activeEvents = JsonMaps.int(m, "activeEvents"),
    totalEvents = JsonMaps.int(m, "totalEvents"),
    totalVenues = JsonMaps.int(m, "totalVenues"),
    totalUsers = JsonMaps.int(m, "totalUsers"),
    activeHolds = JsonMaps.int(m, "activeHolds"),
    fraudFlags = JsonMaps.int(m, "fraudFlags"),
    terminals = JsonMaps.int(m, "taquillaTerminals"),
    channels = JsonMaps.list(m, "channelBreakdown").map {
        ChannelSlice(
            channel = text(it, "channel") ?: "Sin canal",
            orders = JsonMaps.int(it, "orders"),
            revenue = JsonMaps.num(it, "revenue"),
        )
    },
    recentOrders = JsonMaps.list(m, "recentOrders").mapNotNull {
        val publicId = text(it, "publicId") ?: return@mapNotNull null
        RecentOrder(
            publicId = publicId,
            status = text(it, "status"),
            channel = text(it, "channel"),
            total = JsonMaps.num(it, "totalAmount"),
            eventTitle = text(it, "eventTitle"),
            createdAt = text(it, "createdAt"),
        )
    },
)

internal fun parseAlerts(m: Map<String, Any?>): List<PlatformAlert> =
    JsonMaps.list(m, "alerts").mapNotNull {
        val title = text(it, "title") ?: return@mapNotNull null
        PlatformAlert(
            id = text(it, "id") ?: title,
            severity = text(it, "severity") ?: "info",
            title = title,
            explanation = text(it, "explanation"),
            suggestedAction = text(it, "suggestedAction"),
            entityLabel = text(it, "entityLabel"),
        )
    }

internal fun parseClients(rows: List<Map<String, Any?>>): List<PlatformClient> =
    rows.mapNotNull { row ->
        val org = JsonMaps.map(row, "organization")
        val hosts = JsonMaps.map(row, "hosts")
        val id = text(org, "id") ?: return@mapNotNull null
        PlatformClient(
            id = id,
            name = text(org, "name") ?: text(org, "slug") ?: id,
            slug = text(org, "slug") ?: "",
            email = text(org, "email"),
            country = text(org, "country"),
            verified = JsonMaps.bool(org, "verified"),
            createdAt = text(org, "createdAt"),
            storefront = text(hosts, "storefront"),
            boxoffice = text(hosts, "boxoffice"),
            manager = text(hosts, "manager"),
            admin = text(hosts, "admin"),
            access = text(hosts, "access"),
            primaryColor = text(JsonMaps.map(org, "tenantTheme"), "primaryColor"),
        )
    }

internal fun parseOrderRow(row: Map<String, Any?>): OrderRowView? {
    val id = text(row, "id") ?: return null
    val event = JsonMaps.map(row, "event")
    val payment = JsonMaps.map(row, "payment")
    return OrderRowView(
        id = id,
        publicId = text(row, "publicId") ?: id,
        status = text(row, "status"),
        channel = text(row, "channel"),
        total = JsonMaps.num(row, "totalAmount"),
        currency = text(row, "currency"),
        buyerName = text(row, "buyerName"),
        buyerEmail = text(row, "buyerEmail"),
        eventId = text(event, "id"),
        eventTitle = text(event, "title"),
        paymentStatus = text(payment, "status"),
        createdAt = text(row, "createdAt"),
    )
}

internal fun parseOrderDetail(m: Map<String, Any?>): OrderDetailView? {
    val id = text(m, "id") ?: return null
    val event = JsonMaps.map(m, "event")
    val payment = JsonMaps.map(m, "payment")
    val items = JsonMaps.list(m, "items")
    val tickets = items.sumOf { JsonMaps.list(it, "tickets").size }
    return OrderDetailView(
        id = id,
        publicId = text(m, "publicId") ?: id,
        status = text(m, "status"),
        channel = text(m, "channel"),
        buyerName = text(m, "buyerName"),
        buyerEmail = text(m, "buyerEmail"),
        buyerPhone = text(m, "buyerPhone"),
        eventId = text(event, "id"),
        eventTitle = text(event, "title"),
        currency = text(m, "currency"),
        subtotal = JsonMaps.num(m, "subtotal"),
        fees = JsonMaps.num(m, "fees"),
        discount = JsonMaps.num(m, "discountAmount"),
        tax = JsonMaps.num(m, "taxAmount"),
        total = JsonMaps.num(m, "totalAmount"),
        commission = JsonMaps.num(m, "commissionAmount"),
        paymentMethod = text(m, "paymentMethod") ?: text(payment, "method"),
        paymentGateway = text(payment, "gateway"),
        paymentStatus = text(payment, "status"),
        paymentBrand = text(payment, "brand"),
        paymentLastFour = text(payment, "lastFourDigits"),
        paymentError = text(payment, "errorMessage"),
        ticketsCount = tickets,
        createdAt = text(m, "createdAt"),
        completedAt = text(m, "completedAt"),
        refundedAt = text(m, "refundedAt"),
        reembolso = OpcionesReembolso.de(m),
        soporte = OrdenSoporte.de(m),
        refunds = JsonMaps.list(m, "refunds").mapNotNull { r ->
            val rid = text(r, "id") ?: return@mapNotNull null
            RefundRow(
                id = rid,
                amount = JsonMaps.num(r, "amount"),
                status = text(r, "status"),
                reason = text(r, "reason"),
                requestedBy = text(r, "requestedBy"),
                requestedAt = text(r, "requestedAt"),
                processedAt = text(r, "processedAt"),
            )
        },
        fraudFlags = JsonMaps.list(m, "fraudFlags").size,
    )
}

internal fun parsePayouts(m: Map<String, Any?>): PayoutsView = PayoutsView(
    byChannel = JsonMaps.list(m, "byChannel").map { row ->
        val sum = JsonMaps.map(row, "_sum")
        ChannelTotal(
            channel = text(row, "channel") ?: "Sin canal",
            currency = text(row, "currency"),
            gross = JsonMaps.num(sum, "totalAmount"),
            commission = JsonMaps.num(sum, "commissionAmount"),
            orders = JsonMaps.int(row, "_count"),
        )
    },
    payouts = JsonMaps.list(m, "payouts").mapNotNull { row ->
        val id = text(row, "id") ?: return@mapNotNull null
        PayoutRow(
            id = id,
            periodStart = text(row, "periodStart"),
            periodEnd = text(row, "periodEnd"),
            gross = JsonMaps.num(row, "grossRevenue"),
            commission = JsonMaps.num(row, "commission"),
            net = JsonMaps.num(row, "netAmount"),
            status = text(row, "status"),
            method = text(row, "method"),
            referenceId = text(row, "referenceId"),
            processedAt = text(row, "processedAt"),
            createdAt = text(row, "createdAt"),
        )
    },
)

/** Todos los clientes: los canales se suman (por moneda) y las liquidaciones van de la mas nueva a la mas vieja. */
internal fun juntarLiquidaciones(partes: List<Pair<PlatformClient, PayoutsView>>): PayoutsView = PayoutsView(
    byChannel = partes.flatMap { it.second.byChannel }
        .groupBy { it.channel to it.currency }
        .map { (clave, filas) ->
            ChannelTotal(
                channel = clave.first,
                currency = clave.second,
                gross = filas.sumOf { it.gross ?: 0.0 },
                commission = filas.sumOf { it.commission ?: 0.0 },
                orders = filas.sumOf { it.orders ?: 0 },
            )
        }
        .sortedByDescending { it.gross },
    payouts = partes.flatMap { (cliente, vista) -> vista.payouts.map { it.copy(cliente = cliente.name) } }
        .sortedByDescending { it.createdAt.orEmpty() },
)

/** El total de varios clientes. El promedio se recalcula; la ocupacion no se puede sumar. */
internal fun sumarEjecutivos(partes: List<ExecutiveMetrics>): ExecutiveMetrics {
    fun suma(campo: (ExecutiveMetrics) -> Double?): Double? = partes.mapNotNull(campo).takeIf { it.isNotEmpty() }?.sum()
    fun cuenta(campo: (ExecutiveMetrics) -> Int?): Int? = partes.mapNotNull(campo).takeIf { it.isNotEmpty() }?.sum()
    val ingresos = suma { it.revenue }
    val boletos = cuenta { it.ticketsSold }
    return ExecutiveMetrics(
        revenue = ingresos,
        ordersCount = cuenta { it.ordersCount },
        ticketsSold = boletos,
        capacity = cuenta { it.capacity },
        refunds = suma { it.refunds },
        netRevenue = suma { it.netRevenue },
        avgTicket = if (ingresos == null || boletos == null) null else if (boletos > 0) ingresos / boletos else 0.0,
    )
}

internal fun parseSalesPace(rows: List<Map<String, Any?>>): List<SalesPaceRow> =
    rows.mapNotNull { row ->
        val id = text(row, "eventId") ?: return@mapNotNull null
        SalesPaceRow(
            eventId = id,
            title = text(row, "title") ?: id,
            status = text(row, "status"),
            startsAt = text(row, "startsAt"),
            daysUntilEvent = JsonMaps.int(row, "daysUntilEvent"),
            capacity = JsonMaps.int(row, "totalCapacity"),
            sold = JsonMaps.int(row, "ticketsSold"),
            occupancyPercent = JsonMaps.num(row, "occupancyPercent"),
            remaining = JsonMaps.int(row, "remainingCapacity"),
            grossRevenue = JsonMaps.num(row, "grossRevenue"),
            paceDelta = JsonMaps.num(row, "paceDelta"),
            riskLevel = text(row, "riskLevel"),
        )
    }

internal fun parseAudit(rows: List<Map<String, Any?>>): List<AuditEntry> =
    rows.mapNotNull { row ->
        val id = text(row, "id") ?: return@mapNotNull null
        AuditEntry(
            id = id,
            action = text(row, "action") ?: "—",
            entityType = text(row, "entityType"),
            entityId = text(row, "entityId"),
            userName = text(row, "userName"),
            createdAt = text(row, "createdAt"),
        )
    }
