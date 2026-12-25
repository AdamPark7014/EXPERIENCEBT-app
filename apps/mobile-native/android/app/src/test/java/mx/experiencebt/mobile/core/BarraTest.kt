package mx.experiencebt.mobile.core

import mx.experiencebt.mobile.ui.components.lugaresDeBarra
import mx.experiencebt.mobile.ui.components.repartirBarra
import org.junit.Assert.assertEquals
import org.junit.Test

class BarraTest {
    @Test
    fun cincoEnTelefonoNormalSeisEnGrande() {
        assertEquals(listOf(4, 5, 5, 6), listOf(320, 360, 393, 430).map(::lugaresDeBarra))
    }

    @Test
    fun siCabenTodosNoHayMas() = assertEquals((1..5).toList() to emptyList<Int>(), repartirBarra((1..5).toList(), 5))

    @Test
    fun masLlevaSoloLosQueNoCupieron() = assertEquals(listOf(1, 2, 3, 4) to (5..10).toList(), repartirBarra((1..10).toList(), 5))
}
