package mx.experiencebt.mobile.core.pos

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PosCobroTest {
    private fun efectivo(total: Long, recibido: PosRecibido = PosRecibido.Exacto) = PosCobro(total, PosPayment.CASH, recibido)

    @Test
    fun exactoSeCobraSinTeclearYSinCambio() {
        val c = efectivo(13_200)
        assertTrue(c.completo)
        assertEquals(0L, c.cambio)
        assertEquals(13_200L, c.recibidoCentavos)
    }

    @Test
    fun billeteDaElCambio() = assertEquals(6_800L, efectivo(13_200, PosRecibido.Billete(200)).cambio)

    @Test
    fun loTecleadoTieneQueAlcanzar() {
        val corto = efectivo(13_200, PosRecibido.Otro("100"))
        assertFalse(corto.completo)
        assertNull(corto.cambio)
        assertEquals(3_200L, corto.falta)
        assertFalse(efectivo(13_200, PosRecibido.Otro("")).completo)
        assertEquals(1_850L, efectivo(13_200, PosRecibido.Otro("150.5")).cambio)
    }

    @Test
    fun losCentavosNoEstorban() {
        val total = aCentavos(33.10) * 3
        assertEquals(9_930L, total)
        assertTrue(efectivo(total, PosRecibido.Otro("99.30")).completo)
        assertFalse(efectivo(total, PosRecibido.Otro("99.29")).completo)
    }

    @Test
    fun cadaFormaDePagoPideLoSuyo() {
        val tarjeta = PosCobro(13_200, PosPayment.CARD, tarjeta4 = "123")
        assertFalse(tarjeta.completo)
        assertFalse(tarjeta.copy(tarjeta4 = "1234").completo)
        assertTrue(tarjeta.copy(tarjeta4 = "1234", autorizacion = "A1").completo)
        assertFalse(PosCobro(13_200, PosPayment.COMP).completo)
        assertTrue(PosCobro(13_200, PosPayment.COMP, pinGerente = "prueba").completo)
        assertTrue(PosCobro(13_200, PosPayment.CHECK).completo)
    }

    @Test
    fun billetesProbables() {
        assertEquals(listOf(200, 500), billetesPara(13_200))
        assertEquals(listOf(50, 100), billetesPara(4_500))
        assertEquals(listOf(300, 500), billetesPara(20_000)) // con 200 seria exacto
        assertEquals(listOf(1_000), billetesPara(95_000))
        assertEquals(emptyList<Int>(), billetesPara(0))
    }

    @Test
    fun repetirElMismoCobroDudosoLlevaLaMismaClave() {
        var n = 0
        val claves = PosClaveDeVenta { "c${++n}" }
        val primera = claves.para("2 generales, efectivo")
        claves.fallo(503)
        assertEquals(primera, claves.para("2 generales, efectivo"))
        claves.fallo(null)
        assertEquals(primera, claves.para("2 generales, efectivo"))
        // Otra cantidad es otra venta.
        assertNotEquals(primera, claves.para("3 generales, efectivo"))
    }

    @Test
    fun trasUnNoClaroOUnaVentaCerradaLaClaveEsNueva() {
        var n = 0
        val claves = PosClaveDeVenta { "c${++n}" }
        val primera = claves.para("x")
        claves.fallo(400)
        val segunda = claves.para("x")
        assertNotEquals(primera, segunda)
        claves.cerrar()
        assertNotEquals(segunda, claves.para("x"))
    }
}
