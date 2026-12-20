package mx.experiencebt.boletos.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * QR dinámico (qr-v2) con la receta de `apps/web/lib/dynamic-qr.ts`. El vector se calculó aparte, en Python:
 *   hmac.new(b"ebt-prueba-llave-1", b"3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b:ev-feria-2027:117815040",
 *            hashlib.sha256).hexdigest()[:32]
 */
class QrDinamicoTest {
    private val pase = Pase(
        ticketId = "3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b",
        eventId = "ev-feria-2027",
        key = "ebt-prueba-llave-1",
        status = "SOLD",
    )

    @Test fun ventanaDeQuinceSegundos() {
        assertEquals(117815040L, QrDinamico.ventana(1_767_225_600_000L, 15))
        assertEquals(117815040L, QrDinamico.ventana(1_767_225_614_999L, 15))
        assertEquals(117815041L, QrDinamico.ventana(1_767_225_615_000L, 15))
        // Sin rotación de la API se usan 15 s, igual que la web.
        assertEquals(117815040L, QrDinamico.ventana(1_767_225_600_000L, 0))
        assertEquals(14_999L, QrDinamico.dentroDeVentana(1_767_225_614_999L, 15))
    }

    @Test fun firmaConVectorFijo() {
        assertEquals("d6d985ab9bff198ab72c37d19aacd5fe", QrDinamico.firma(pase.key, pase.ticketId, pase.eventId, 117815040L))
    }

    @Test fun llaveUtf8() {
        // hmac.new("llave-ñ".encode(), b"...:117815041", sha256).hexdigest()[:32]
        assertEquals("790eca290d08f59f51ca576dbfd7eace", QrDinamico.firma("llave-ñ", pase.ticketId, pase.eventId, 117815041L))
    }

    @Test fun payloadComoJsonStringify() {
        assertEquals(
            "{\"t\":\"3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b\",\"e\":\"ev-feria-2027\",\"s\":\"d6d985ab9bff198ab72c37d19aacd5fe\",\"v\":2}",
            QrDinamico.payload(pase, 117815040L),
        )
        assertNull(QrDinamico.payload(pase.copy(key = ""), 117815040L))
    }

    private val muestra = """
        {"publicId":"EBT-7Q2K9M","eventTitle":"Feria de Puebla 2027","startsAt":"2027-04-22T16:00:00.000Z",
         "rotationSeconds":15,"serverTime":1767225600000,"algorithm":"qr-v2",
         "passes":[
           {"ticketId":"t1","eventId":"e1","key":"k1","status":"SOLD","section":null,"row":null,"seatNumber":null},
           {"ticketId":"t2","eventId":"e1","key":"k2","status":"USED","section":"Palco","row":"3","seatNumber":"12"}
         ]}
    """.trimIndent()

    @Test fun leePasesYDesfaseDeReloj() {
        // El teléfono va 5 s atrasado respecto del servidor.
        val datos = PasesOrden.deApi(JSONObject(muestra), ahoraLocal = 1_767_225_595_000L)
        assertEquals("EBT-7Q2K9M", datos.publicId)
        assertEquals("Feria de Puebla 2027", datos.eventTitle)
        assertEquals(15, datos.rotacion)
        assertEquals(5_000L, datos.offsetMs)
        assertEquals(1_767_225_600_000L, datos.horaServidor(1_767_225_595_000L))
        assertEquals(2, datos.pases.size)
        assertFalse(datos.pases[0].usado)
        assertNull(datos.pases[0].lugar)
        assertTrue(datos.pases[1].usado)
        assertEquals("Palco · Fila 3 · Asiento 12", datos.pases[1].lugar)
    }

    @Test fun copiaGuardadaConservaElDesfase() {
        val datos = PasesOrden.deApi(JSONObject(muestra), ahoraLocal = 1_767_225_595_000L)
        val leida = PasesOrden.deGuardado(JSONObject(datos.aJson().toString()))
        assertEquals(datos, leida)
    }
}
