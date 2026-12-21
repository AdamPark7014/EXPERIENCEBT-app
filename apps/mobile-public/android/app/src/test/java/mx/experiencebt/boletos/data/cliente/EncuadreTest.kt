package mx.experiencebt.boletos.data.cliente

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismo contrato que `packages/shared/src/encuadre.ts`. */
class EncuadreTest {
    @Test fun leeFocoTipoYColor() {
        val e = Encuadre.leer("https://x.mx/a.webp?v=2#foco=62,30&tipo=cartel&color=b3131b")
        assertEquals("https://x.mx/a.webp?v=2", e.src)
        assertEquals(62 to 30, e.x to e.y)
        assertTrue(e.cartel && e.conocido)
        assertEquals(0xB3131B, e.color)
    }

    @Test fun sinEncuadreEsFotoAlCentro() {
        listOf(
            "https://x.mx/a.webp", "https://x.mx/a.webp#", "https://x.mx/a.webp#foco=62",
            "https://x.mx/a.webp#foco=,3&tipo=cartel", "https://x.mx/a.webp#foco=NaN,3",
        ).forEach {
            val e = Encuadre.leer(it)
            assertEquals("https://x.mx/a.webp", e.src)
            assertEquals(it, 50 to 50, e.x to e.y)
            assertFalse(it, e.conocido || e.cartel)
        }
    }

    @Test fun limitaYDescartaLoInvalido() {
        val e = Encuadre.leer("res:foto_teatro#foco=140,-5&tipo=otro&color=rojo")
        assertEquals("res:foto_teatro", e.src)
        assertEquals(100 to 0, e.x to e.y)
        assertFalse(e.cartel)
        assertNull(e.color)
    }

    @Test fun elFocoQuedaAlCentroYSeDetieneEnLaOrilla() {
        // Imagen 3:2 en caja 1:2 de 1000 de alto: escalada mide 1500 de ancho y se ven 500.
        assertEquals(1000, Encuadre.corte(86, 1500, 500)) // tramo 67–100 %
        assertEquals(0, Encuadre.corte(5, 1500, 500))
        assertEquals(500, Encuadre.corte(50, 1500, 500))
        assertEquals(350, Encuadre.corte(40, 1500, 500))
        assertEquals(-100, Encuadre.corte(86, 300, 500)) // no llena la caja: centrada
    }
}
