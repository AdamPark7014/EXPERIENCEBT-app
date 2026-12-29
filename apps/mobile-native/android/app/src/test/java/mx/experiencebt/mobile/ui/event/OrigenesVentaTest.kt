package mx.experiencebt.mobile.ui.event

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class OrigenesVentaTest {
    private fun de(vararg filas: Pair<String?, Int>) = OrigenesVenta.leer(
        mapOf("link" to "https://x.mx/", "sources" to filas.map { (l, n) -> mapOf("source" to l, "orders" to n, "tickets" to n * 2, "gross" to n * 100.0) }),
    )

    @Test fun laEtiquetaEsLaMismaQueUsaLaTienda() {
        assertEquals("volante-zocalo", OrigenesVenta.etiqueta(" Volante Zócalo! "))
        assertEquals("", OrigenesVenta.etiqueta("¿?"))
        assertEquals("WhatsApp", OrigenesVenta.nombre("whatsapp"))
        assertEquals("Volante zocalo", OrigenesVenta.nombre("volante-zocalo"))
    }

    @Test fun lasComprasSinEnlaceSoloSalenJuntoALasQueSiLoTraen() {
        assertTrue(de(null to 9).visibles.isEmpty())
        assertEquals(listOf("instagram", null), de(null to 9, "instagram" to 2).visibles.map { it.lugar })
    }
}
