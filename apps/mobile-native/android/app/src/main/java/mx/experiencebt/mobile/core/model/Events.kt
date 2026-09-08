package mx.experiencebt.mobile.core.model

import com.squareup.moshi.JsonClass

/**
 * Respuestas de eventos, metricas y reportes. La API devuelve objetos ad hoc
 * sin envoltorio; se modelan los campos que la app pinta y el resto se ignora.
 */
@JsonClass(generateAdapter = false)
data class EventHub(
    val event: Map<String, Any?>? = null,
    val inventory: Map<String, Any?>? = null,
    val channels: List<Map<String, Any?>>? = null,
    val config: Map<String, Any?>? = null,
)

@JsonClass(generateAdapter = false)
data class EventSchedule(
    val eventId: String? = null,
    val startsAt: String? = null,
    val endsAt: String? = null,
    val status: String? = null,
    val windows: Map<String, Any?>? = null,
    val phases: List<Map<String, Any?>>? = null,
    val conflicts: List<Map<String, Any?>>? = null,
)

@JsonClass(generateAdapter = false)
data class ExecutiveMetrics(
    val revenue: Double? = null,
    val ordersCount: Int? = null,
    val ticketsSold: Int? = null,
    val capacity: Int? = null,
    val occupancyRate: Double? = null,
    val refunds: Double? = null,
    val netRevenue: Double? = null,
    val avgTicket: Double? = null,
)

@JsonClass(generateAdapter = false)
data class AccessLive(
    val insideNow: Int? = null,
    val entriesToday: Int? = null,
    val exitsToday: Int? = null,
    val reentriesToday: Int? = null,
    val denialRate: Double? = null,
    val byZone: List<ZoneOccupancy>? = null,
    val feed: List<Map<String, Any?>>? = null,
    val latency: Map<String, Any?>? = null,
)

@JsonClass(generateAdapter = false)
data class ZoneOccupancy(
    val zoneId: String? = null,
    val name: String? = null,
    val inside: Int? = null,
    val capacity: Int? = null,
)

@JsonClass(generateAdapter = false)
data class OrderRow(
    val id: String,
    val publicId: String? = null,
    val status: String? = null,
    val total: Double? = null,
    val currency: String? = null,
    val buyerName: String? = null,
    val buyerEmail: String? = null,
    val channel: String? = null,
    val createdAt: String? = null,
    val eventTitle: String? = null,
    val ticketsCount: Int? = null,
)

@JsonClass(generateAdapter = false)
data class ChannelHealth(
    val channel: String? = null,
    val name: String? = null,
    val allocated: Int? = null,
    val sold: Int? = null,
    val remaining: Int? = null,
    val status: String? = null,
)

@JsonClass(generateAdapter = false)
data class ClientCard(
    val id: String,
    val name: String,
    val slug: String,
    val email: String? = null,
    val logoUrl: String? = null,
    val eventsCount: Int? = null,
    val tenantTheme: TenantTheme? = null,
)
