package mx.experiencebt.mobile.core.model

import mx.experiencebt.mobile.core.net.JsonMaps

/**
 * Aplana `metrics/executive`: la API manda `kpis.{key}.value` y el DTO de UI
 * espera campos planos. Si algun dia llega plano, se acepta como respaldo.
 */
fun parseExecutiveMetrics(root: Map<String, Any?>): ExecutiveMetrics {
    val kpis = JsonMaps.map(root, "kpis")
    fun kpiNum(key: String): Double? {
        val nested = JsonMaps.map(kpis, key)
        return JsonMaps.num(nested, "value")
            ?: JsonMaps.num(kpis, key)
            ?: JsonMaps.num(root, key)
    }
    fun kpiInt(key: String): Int? = kpiNum(key)?.toInt()

    return ExecutiveMetrics(
        revenue = kpiNum("grossRevenue") ?: kpiNum("revenue"),
        netRevenue = kpiNum("netRevenue"),
        ticketsSold = kpiInt("ticketsSold"),
        ordersCount = kpiInt("ordersCompleted") ?: kpiInt("ordersCount"),
        avgTicket = kpiNum("averageTicketPrice") ?: kpiNum("avgTicket"),
        capacity = kpiInt("capacity"),
        occupancyRate = kpiNum("occupancyRate"),
        refunds = kpiNum("refunds") ?: kpiNum("refundAmount"),
    )
}
