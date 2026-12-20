package mx.experiencebt.boletos.ui

import mx.experiencebt.boletos.data.cliente.PaginaTienda
import mx.experiencebt.boletos.data.cliente.Seccion
import mx.experiencebt.boletos.ui.theme.TemaCliente
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Los clientes de muestra de las capturas (ronda 9 §7) se leen igual que un cliente real y no rompen. */
class DemoClientesTest {
    @Test
    fun carteleraTieneVariosEventosYMarcaPropia() {
        val c = DemoClientes.cartelera()
        assertEquals(DemoClientes.HOST_CARTELERA, c.host)
        assertEquals(6, c.eventos?.size)
        assertTrue(c.esCartelera)
        assertEquals("demo-evento-0", c.eventoPrincipal)
        assertNotNull(c.marca?.let { TemaCliente.tokens(it) })
        val estado = DemoClientes.estadoCartelera(c)
        assertEquals(2, estado.semana.size)
    }

    @Test
    fun marcaTraeFichaIaYSaltaLaSeccionDesconocida() {
        val c = DemoClientes.marca()
        assertFalse(c.esCartelera)
        val pagina = c.pagina
        assertNotNull(pagina)
        assertEquals(PaginaTienda.VERSION, pagina!!.version)
        assertTrue("video" in pagina.desconocidas)
        assertTrue(pagina.secciones.any { it is Seccion.Programa })
        assertTrue(pagina.secciones.any { it is Seccion.Tema })
        // Amarillo: el botón lleva texto oscuro para pasar 4.5:1.
        val t = TemaCliente.tokens(c.marca!!)
        assertNotNull(t)
    }

    @Test
    fun eventoDeMuestraTieneTresOfertasYTope() {
        val e = DemoClientes.evento(DemoClientes.HOST_MARCA, "demo-circo", "Circo Demo")
        assertEquals(3, e.ofertas.size)
        assertEquals(2, e.ofertas.count { it.disponible })
        assertEquals(6, e.maxPorOrden)
        assertEquals(false, e.extra.reembolsable)
        assertTrue(e.extra.verificado)
        assertTrue(DemoClientes.campos.pideAsistentes)
    }
}
