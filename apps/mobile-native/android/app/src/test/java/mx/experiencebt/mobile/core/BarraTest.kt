package mx.experiencebt.mobile.core

import mx.experiencebt.mobile.ui.components.lugaresDeBarra
import org.junit.Assert.assertEquals
import org.junit.Test

class BarraTest {
    @Test
    fun cuatroEnChicoYCincoEnLosDemas() {
        assertEquals(listOf(4, 5, 5, 5), listOf(320, 360, 393, 430).map(::lugaresDeBarra))
    }
}
