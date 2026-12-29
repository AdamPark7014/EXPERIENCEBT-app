package mx.experiencebt.boletos.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class OrigenTest {
    @Test fun seLeeDelEnlaceIgualQueEnLaTienda() {
        assertEquals("instagram", Origen.deEnlace("https://feria.experiencebt.com.mx/events/feria?de=Instagram"))
        assertEquals("volante-centro", Origen.deEnlace("https://h/events/a?x=1&de=Volante%20c%C3%A9ntro!#mapa"))
        assertEquals("tiktok", Origen.deEnlace("https://h/events/a?utm_source=tiktok"))
        assertNull(Origen.deEnlace("https://h/events/a"))
        assertNull(Origen.deEnlace("https://h/events/a?de=%%%"))
    }

    @Test fun duraSieteDias() {
        assertEquals("x", Origen.vigente("1000 x", 1000 + 6 * 86_400_000L))
        assertNull(Origen.vigente("1000 x", 1000 + 7 * 86_400_000L))
        assertNull(Origen.vigente(null, 0))
    }
}
