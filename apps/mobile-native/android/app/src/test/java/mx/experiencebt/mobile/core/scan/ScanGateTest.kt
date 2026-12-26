package mx.experiencebt.mobile.core.scan

import mx.experiencebt.mobile.core.scan.ScanGate.Paso
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ScanGateTest {
    private val gate = ScanGate<String>()
    private fun leer(codigo: String, ahora: Long, tecleado: Boolean = false) = gate.leer(codigo, ahora, codigo, tecleado)

    @Test
    fun unCodigoDistintoPasaAunqueElVeredictoSigaEnPantalla() {
        assertEquals(Paso.ENVIAR, leer("A", 0))
        assertNull(gate.siguiente(200)) // sale el veredicto de A
        assertEquals(Paso.ENVIAR, leer("B", 210))
    }

    @Test
    fun loLeidoDuranteUnaPeticionEsperaEnOrdenYNoSePierde() {
        assertEquals(Paso.ENVIAR, leer("A", 0))
        assertEquals(Paso.ESPERAR, leer("B", 100))
        assertEquals(Paso.ESPERAR, leer("C", 200))
        assertEquals("B", gate.siguiente(900))
        // Mientras B va en curso, otro tambien espera: nunca hay dos peticiones a la vez.
        assertEquals(Paso.ESPERAR, leer("D", 950))
        assertEquals("C", gate.siguiente(1_000))
        assertEquals("D", gate.siguiente(1_100))
        assertNull(gate.siguiente(1_200))
        assertEquals(Paso.ENVIAR, leer("E", 1_300))
    }

    @Test
    fun elMismoCodigoSeFiltraDosSegundosDesdeLaUltimaVez() {
        leer("A", 0)
        gate.siguiente(100)
        assertEquals(Paso.REPETIDO, leer("A", 1_000)) // cuenta una vez
        assertEquals(Paso.NADA, leer("A", 2_500)) // sigue enfrente: la ventana se corre
        assertEquals(Paso.NADA, leer("A", 4_400))
        assertEquals(Paso.ENVIAR, leer("A", 6_400))
    }

    @Test
    fun conRedLentaElMismoBoletoNoSeMandaDosVeces() {
        leer("A", 0)
        assertEquals(Paso.REPETIDO, leer("A", 8_000)) // su peticion sigue sin respuesta
        assertNull(gate.siguiente(8_100))
        assertEquals(Paso.NADA, leer("A", 9_000))
    }

    @Test
    fun dosCodigosEnCuadroNoSeTurnan() {
        leer("A", 0)
        gate.siguiente(50)
        assertEquals(Paso.ENVIAR, leer("B", 100))
        gate.siguiente(150)
        assertEquals(Paso.REPETIDO, leer("A", 200))
        assertEquals(Paso.REPETIDO, leer("B", 300))
        assertEquals(Paso.NADA, leer("A", 400))
    }

    @Test
    fun tecleadoVuelveAPreguntarPeroNoSiSigueSinRespuesta() {
        leer("A", 0)
        assertEquals(Paso.REPETIDO, leer("A", 100, tecleado = true))
        gate.siguiente(200)
        assertEquals(Paso.ENVIAR, leer("A", 300, tecleado = true))
    }

    @Test
    fun alCambiarDeSentidoElMismoBoletoCuenta() {
        leer("A", 0)
        gate.siguiente(100)
        gate.olvidar()
        assertEquals(Paso.ENVIAR, leer("A", 300))
    }

    @Test
    fun conLaFilaLlenaLaLecturaNoSeDaPorVista() {
        val corta = ScanGate<String>(cupo = 1)
        corta.leer("A", 0, "A")
        corta.leer("B", 10, "B")
        assertEquals(Paso.NADA, corta.leer("C", 20, "C"))
        assertEquals("B", corta.siguiente(30))
        assertEquals(Paso.ESPERAR, corta.leer("C", 40, "C"))
    }

    @Test
    fun sinPermisoLoFormadoYaNoSale() {
        leer("A", 0)
        leer("B", 10)
        gate.vaciar()
        assertNull(gate.siguiente(20))
    }
}
