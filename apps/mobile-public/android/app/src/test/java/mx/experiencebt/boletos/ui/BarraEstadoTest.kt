package mx.experiencebt.boletos.ui

import mx.experiencebt.boletos.ui.components.PilaBarras
import org.junit.Assert.assertEquals
import org.junit.Test

class BarraEstadoTest {
    private val pila = PilaBarras()
    private val foto = PilaBarras.Pedido()
    private val pagar = PilaBarras.Pedido()

    @Test
    fun sinPantallasMandaElTema() {
        assertEquals(false to false, pila.vigente())
        pila.temaOscuro = true
        assertEquals(true to true, pila.vigente())
    }

    @Test
    fun mandaLaDeArribaAunqueLaDeAbajoCambieDespues() {
        pila.entra(foto)
        pila.entra(pagar)
        foto.estadoOscuro = true
        assertEquals(false to false, pila.vigente())
        pila.sale(pagar)
        assertEquals(true to false, pila.vigente())
    }

    @Test
    fun siCierraPrimeroLaDeAbajoNoCambiaLaDeArriba() {
        pila.entra(foto)
        pila.entra(pagar)
        foto.estadoOscuro = true
        pila.sale(foto)
        assertEquals(false to false, pila.vigente())
    }
}
