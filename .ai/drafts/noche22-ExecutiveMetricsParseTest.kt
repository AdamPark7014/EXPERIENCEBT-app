package mx.experiencebt.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class ExecutiveMetricsParseTest {

    @Test
    fun aplanaKpisAnidadosDeLaApi() {
        val root = mapOf(
            "organizationId" to "org-1",
            "currency" to "MXN",
            "kpis" to mapOf(
                "grossRevenue" to mapOf("key" to "grossRevenue", "value" to 12500.5),
                "netRevenue" to mapOf("key" to "netRevenue", "value" to 11000.0),
                "ticketsSold" to mapOf("key" to "ticketsSold", "value" to 42),
                "averageTicketPrice" to mapOf("key" to "averageTicketPrice", "value" to 297.6309),
                "ordersCompleted" to mapOf("key" to "ordersCompleted", "value" to 18),
            ),
        )

        val m = parseExecutiveMetrics(root)

        assertEquals(12500.5, m.revenue!!, 0.001)
        assertEquals(11000.0, m.netRevenue!!, 0.001)
        assertEquals(42, m.ticketsSold)
        assertEquals(18, m.ordersCount)
        assertEquals(297.6309, m.avgTicket!!, 0.001)
        assertNull(m.capacity)
        assertNotNull(m.revenue)
    }

    @Test
    fun aceptaCamposPlanosComoRespaldo() {
        val m = parseExecutiveMetrics(
            mapOf(
                "revenue" to 900.0,
                "ordersCount" to 3,
                "avgTicket" to 300.0,
            ),
        )
        assertEquals(900.0, m.revenue!!, 0.001)
        assertEquals(3, m.ordersCount)
        assertEquals(300.0, m.avgTicket!!, 0.001)
        assertNotNull(m.revenue)
    }

    @Test
    fun sinKpisQuedaVacioSinInventar() {
        val m = parseExecutiveMetrics(mapOf("organizationId" to "org-1"))
        assertNull(m.revenue)
        assertNull(m.ordersCount)
        assertNull(m.ticketsSold)
    }
}
