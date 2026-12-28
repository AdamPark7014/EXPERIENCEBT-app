package mx.experiencebt.mobile.core.pos

import mx.experiencebt.mobile.ui.pos.PosSellUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PosCompraTest {
    private fun boleto(id: String, precio: Double, quedan: Int? = null, maximo: Int = 10, efectivo: Double? = null) =
        PosOffer(id, id, null, null, precio, 0.0, "MXN", quedan, 1, maximo, true, efectivo)

    private val adulto = boleto("adulto", 60.0, efectivo = 57.0)
    private val nino = boleto("nino", 33.10)

    @Test
    fun sumaDosTiposConElPrecioDeLaFormaDePago() {
        val compra = PosSellUiState(offers = listOf(adulto, nino), cantidades = mapOf("adulto" to 2, "nino" to 3))
        assertEquals(5, compra.boletos)
        assertEquals(11_400L + 9_930L, compra.total)
        assertEquals(12_000L + 9_930L, compra.copy(method = PosPayment.CARD).total)
        assertTrue(compra.canPay)
    }

    @Test
    fun sinBoletosNoSeCobra() = assertFalse(PosSellUiState(offers = listOf(adulto)).canPay)

    @Test
    fun elTopeEsLoQueQuedaOLoQuePermiteLaCompra() {
        assertEquals(3, boleto("a", 1.0, quedan = 3).tope)
        assertEquals(10, boleto("a", 1.0, quedan = 500).tope)
        assertEquals(0, boleto("a", 1.0, quedan = 0).tope)
    }
}
