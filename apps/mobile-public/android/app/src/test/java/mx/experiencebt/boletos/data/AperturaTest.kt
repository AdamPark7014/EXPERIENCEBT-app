package mx.experiencebt.boletos.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** Horas de los avisos de apertura (T−24 h, T−10 min, T) con la hora de Puebla en el texto. */
class AperturaTest {
    private val apertura = Instant.parse("2027-01-15T16:00:00Z") // 10:00 en America/Mexico_City

    @Test fun tresAvisosAntesDeAbrir() {
        val a = Apertura.avisos(apertura, "Feria de Puebla 2027", Instant.parse("2026-12-20T12:00:00Z"))
        assertEquals(listOf(1, 2, 3), a.map { it.id })
        assertEquals(Instant.parse("2027-01-14T16:00:00Z"), a[0].cuando)
        assertEquals(Instant.parse("2027-01-15T15:50:00Z"), a[1].cuando)
        assertEquals(apertura, a[2].cuando)
        assertEquals("Mañana abre la venta", a[0].titulo)
        assertEquals("La Feria de Puebla 2027 sale a la venta mañana a las 10:00.", a[0].texto)
        assertEquals("La venta abre en 10 minutos", a[1].titulo)
        assertEquals("¡Ya está a la venta!", a[2].titulo)
        assertEquals("Compra tus boletos de la Feria de Puebla 2027.", a[2].texto)
    }

    @Test fun losAvisosPasadosNoSeProgramaron() {
        val a = Apertura.avisos(apertura, "Feria de Puebla 2027", Instant.parse("2027-01-15T15:55:00Z"))
        assertEquals(listOf(3), a.map { it.id })
        assertTrue(Apertura.avisos(apertura, "Feria", apertura).isEmpty())
    }

    @Test fun textoCortoDelBoton() {
        val t = Apertura.textoCorto(apertura)
        assertTrue(t, t.startsWith("15 ene") && t.endsWith("10:00"))
    }
}
