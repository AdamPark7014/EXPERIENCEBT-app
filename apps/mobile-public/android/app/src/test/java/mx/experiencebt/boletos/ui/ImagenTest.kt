package mx.experiencebt.boletos.ui

import mx.experiencebt.boletos.ui.components.muestraDe
import org.junit.Assert.assertEquals
import org.junit.Test

class ImagenTest {
    @Test
    fun laMiniaturaNoSeDecodificaEntera() {
        // Una foto de 1600 × 900 en una caja de 160 px queda en 400 × 225.
        assertEquals(4, muestraDe(1600, 900, 160))
        assertEquals(1, muestraDe(1600, 900, 640))
    }

    @Test
    fun nuncaPasaDelMaximoNiSeEncogeLoChico() {
        assertEquals(4, muestraDe(6000, 4000, 1600))
        assertEquals(1, muestraDe(120, 80, 160))
    }
}
