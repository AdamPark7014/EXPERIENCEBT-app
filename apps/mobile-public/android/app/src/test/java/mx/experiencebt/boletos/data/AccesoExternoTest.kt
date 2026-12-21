package mx.experiencebt.boletos.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AccesoExternoTest {
    private val app = "mx.experiencebt.boletos"

    @Test fun retoComoElEstandar() {
        // Ejemplo del RFC 7636, apéndice B.
        assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", AccesoExterno.reto("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"))
        assertEquals(43, AccesoExterno.verificador().length)
        assertNotEquals(AccesoExterno.verificador(), AccesoExterno.verificador())
    }

    @Test fun direccionDeSalida() {
        val u = AccesoExterno.url("https://h/api/v1", "google", app, "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
        assertTrue(u.startsWith("https://h/api/v1/auth/oauth/google/start?return_to=mx.experiencebt.boletos%3A%2F%2Fcuenta&code_challenge="))
        assertTrue("no viaja el verificador", "dBjftJeZ" !in u)
    }

    @Test fun regreso() {
        val t = "a".repeat(43)
        assertEquals(AccesoExterno.Regreso.Boleto(t), AccesoExterno.leer("$app://cuenta?ticket=$t", app))
        assertEquals(AccesoExterno.Regreso.Fallo("cancelado"), AccesoExterno.leer("$app://cuenta?error=cancelado", app))
        assertEquals(AccesoExterno.Regreso.Fallo(""), AccesoExterno.leer("$app://cuenta?ticket=corto", app))
        assertNull(AccesoExterno.leer("$app://orden?x=1", app))
        assertNull(AccesoExterno.leer("otra.app://cuenta?ticket=$t", app))
        assertNull(AccesoExterno.leer("no es enlace", app))
    }

    @Test fun cancelarNoEsError() {
        assertNull(AccesoExterno.mensaje("cancelado"))
        assertTrue(AccesoExterno.mensaje("no_disponible")!!.contains("correo"))
        assertTrue(AccesoExterno.mensaje("")!!.isNotBlank())
    }
}
