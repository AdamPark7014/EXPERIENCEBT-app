package mx.experiencebt.boletos.data

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Cuenta entre teléfonos (ola 3 §3.1): sesión de la API nativa y compras de `/orders/mine`. */
class CuentaTest {
    @Test
    fun sesionDeLaApiNativa() {
        val r = JSONObject()
            .put("accessToken", "a")
            .put("refreshToken", "r1")
            .put("expiresIn", 900)
            .put("user", JSONObject().put("email", "ana@correo.mx").put("firstName", "Ana").put("lastName", "-").put("emailVerified", false))
        val s = Sesion.deApi(r)!!
        assertEquals("ana@correo.mx", s.correo)
        assertEquals("Ana", s.nombre)
        assertEquals("r1", s.refresh)
        assertFalse(s.verificada)
        // `/auth/refresh` no siempre trae el usuario: se queda el de antes con el refresh nuevo.
        val renovada = Sesion.deApi(JSONObject().put("refreshToken", "r2"), s.copy(verificada = true))!!
        assertEquals("r2", renovada.refresh)
        assertEquals("ana@correo.mx", renovada.correo)
        assertTrue(renovada.verificada)
        // Sin refresh (navegador) no hay sesión que guardar.
        assertNull(Sesion.deApi(JSONObject().put("accessToken", "a")))
        assertEquals(s, Sesion.deJson(s.aJson()))
    }

    @Test
    fun comprasDeLaCuentaSoloDeHostsPermitidosYConLlave() {
        val arr = JSONArray()
            .put(
                JSONObject()
                    .put("publicId", "ORD-1").put("status", "COMPLETED").put("capabilityToken", "t1")
                    .put("host", "FeriaPuebla.experiencebt.com.mx").put("createdAt", "2026-12-20T10:00:00Z")
                    .put("event", JSONObject().put("title", "Feria de Puebla 2027").put("slug", "feria-puebla-2027").put("startsAt", "2027-04-22T18:00:00Z")),
            )
            .put(JSONObject().put("publicId", "ORD-2").put("capabilityToken", "t2").put("host", "otra.com"))
            .put(JSONObject().put("publicId", "ORD-3").put("host", "feriapuebla.experiencebt.com.mx"))
            .put(JSONObject().put("publicId", "ORD-4").put("capabilityToken", "t4").put("host", JSONObject.NULL))
        val lista = ComprasCuenta.leer(arr, 5L) { it.endsWith(".experiencebt.com.mx") }
        assertEquals(1, lista.size)
        val o = lista.single()
        assertEquals("feriapuebla.experiencebt.com.mx", o.host)
        assertEquals("ORD-1", o.publicId)
        assertEquals("t1", o.token)
        assertEquals("Feria de Puebla 2027", o.titulo)
        assertEquals("feria-puebla-2027", o.eventoSlug)
        assertTrue(o.pagada)
        assertEquals(5L, o.guardadaEn)
        assertEquals(java.time.Instant.parse("2027-04-22T18:00:00Z").toEpochMilli(), o.inicia)
    }
}
