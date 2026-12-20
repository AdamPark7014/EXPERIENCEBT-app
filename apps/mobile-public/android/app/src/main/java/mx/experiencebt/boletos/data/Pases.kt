package mx.experiencebt.boletos.data

import org.json.JSONArray
import org.json.JSONObject
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Un acceso con QR dinámico (qr-v2). La API (`GET /orders/:publicId/passes`) entrega por boleto una llave; con ella
 * el teléfono firma un QR que cambia cada [PasesOrden.rotationSeconds], también sin señal. Nunca trae el código fijo.
 */
data class Pase(
    val ticketId: String,
    val eventId: String,
    val key: String,
    val status: String,
    val section: String? = null,
    val row: String? = null,
    val seatNumber: String? = null,
) {
    val usado: Boolean get() = status == "USED"

    /** «Sección A · Fila 3 · Asiento 12», o null en admisión general. */
    val lugar: String?
        get() = listOfNotNull(
            section?.takeIf { it.isNotBlank() },
            row?.takeIf { it.isNotBlank() }?.let { "Fila $it" },
            seatNumber?.takeIf { it.isNotBlank() }?.let { "Asiento $it" },
        ).takeIf { it.isNotEmpty() }?.joinToString(" · ")
}

/**
 * Respuesta de `/passes` tal como se guarda en el teléfono. [offsetMs] = `serverTime − reloj local` al recibirla:
 * el QR se firma con la hora del servidor aunque el reloj del teléfono esté movido.
 */
data class PasesOrden(
    val publicId: String,
    val eventTitle: String?,
    val startsAt: String?,
    val rotationSeconds: Int,
    val algorithm: String,
    val pases: List<Pase>,
    val offsetMs: Long,
    val descargadoEn: Long,
) {
    /** Segundos de cada ventana; 15 si la API mandara 0 o nada (igual que la web). */
    val rotacion: Int get() = if (rotationSeconds > 0) rotationSeconds else 15

    fun horaServidor(ahoraLocal: Long): Long = ahoraLocal + offsetMs

    fun aJson(): JSONObject = JSONObject()
        .put("publicId", publicId)
        .put("eventTitle", eventTitle ?: JSONObject.NULL)
        .put("startsAt", startsAt ?: JSONObject.NULL)
        .put("rotationSeconds", rotationSeconds)
        .put("algorithm", algorithm)
        .put("offsetMs", offsetMs)
        .put("descargadoEn", descargadoEn)
        .put(
            "passes",
            JSONArray().apply {
                pases.forEach { p ->
                    put(
                        JSONObject()
                            .put("ticketId", p.ticketId)
                            .put("eventId", p.eventId)
                            .put("key", p.key)
                            .put("status", p.status)
                            .put("section", p.section ?: JSONObject.NULL)
                            .put("row", p.row ?: JSONObject.NULL)
                            .put("seatNumber", p.seatNumber ?: JSONObject.NULL),
                    )
                }
            },
        )

    companion object {
        /** Lee la respuesta de la API; [ahoraLocal] es el reloj del teléfono al recibirla. */
        fun deApi(o: JSONObject, ahoraLocal: Long): PasesOrden {
            val servidor = if (o.has("serverTime") && !o.isNull("serverTime")) o.optLong("serverTime", ahoraLocal) else ahoraLocal
            return leer(o, offsetMs = servidor - ahoraLocal, descargadoEn = ahoraLocal)
        }

        /** Lee la copia guardada en la cartera (con su desfase ya calculado). */
        fun deGuardado(o: JSONObject): PasesOrden =
            leer(o, offsetMs = o.optLong("offsetMs", 0L), descargadoEn = o.optLong("descargadoEn", 0L))

        private fun leer(o: JSONObject, offsetMs: Long, descargadoEn: Long): PasesOrden {
            val arr = o.optJSONArray("passes") ?: JSONArray()
            return PasesOrden(
                publicId = o.optString("publicId"),
                eventTitle = o.optStringOrNull("eventTitle"),
                startsAt = o.optStringOrNull("startsAt"),
                rotationSeconds = o.optInt("rotationSeconds", 15),
                algorithm = o.optString("algorithm", "qr-v2"),
                pases = (0 until arr.length()).mapNotNull { i ->
                    val p = arr.optJSONObject(i) ?: return@mapNotNull null
                    val ticketId = p.optStringOrNull("ticketId") ?: return@mapNotNull null
                    Pase(
                        ticketId = ticketId,
                        eventId = p.optString("eventId"),
                        key = p.optString("key"),
                        status = p.optString("status"),
                        section = p.optStringOrNull("section"),
                        row = p.optStringOrNull("row"),
                        seatNumber = p.optStringOrNull("seatNumber"),
                    )
                },
                offsetMs = offsetMs,
                descargadoEn = descargadoEn,
            )
        }
    }
}

/**
 * Receta del QR dinámico, la misma de `apps/web/lib/dynamic-qr.ts` y `packages/crypto` (buildTicketQr):
 *   w   = floor(horaServidor / (rotationSeconds · 1000))
 *   sig = hex(HMAC-SHA256(llave = UTF-8 de key, mensaje = "ticketId:eventId:w")) primeros 32
 *   QR  = {"t":"<ticketId>","e":"<eventId>","s":"<sig>","v":2}
 */
object QrDinamico {
    fun ventana(horaServidorMs: Long, rotationSeconds: Int): Long {
        val r = (if (rotationSeconds > 0) rotationSeconds else 15) * 1000L
        return Math.floorDiv(horaServidorMs, r)
    }

    /** Milisegundos transcurridos dentro de la ventana actual (0 ≤ n < rotación). */
    fun dentroDeVentana(horaServidorMs: Long, rotationSeconds: Int): Long {
        val r = (if (rotationSeconds > 0) rotationSeconds else 15) * 1000L
        return Math.floorMod(horaServidorMs, r)
    }

    fun firma(key: String, ticketId: String, eventId: String, ventana: Long): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(key.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        val bytes = mac.doFinal("$ticketId:$eventId:$ventana".toByteArray(Charsets.UTF_8))
        val hex = StringBuilder(bytes.size * 2)
        bytes.forEach { b ->
            val v = b.toInt() and 0xFF
            hex.append(HEX[v ushr 4]).append(HEX[v and 0x0F])
        }
        return hex.substring(0, 32)
    }

    /** Texto del QR, en el mismo orden y formato que `JSON.stringify` de la web. Null si el pase no trae llave. */
    fun payload(pase: Pase, ventana: Long): String? {
        if (pase.key.isEmpty()) return null
        val s = firma(pase.key, pase.ticketId, pase.eventId, ventana)
        return "{\"t\":${cadena(pase.ticketId)},\"e\":${cadena(pase.eventId)},\"s\":${cadena(s)},\"v\":2}"
    }

    private const val HEX = "0123456789abcdef"

    /** Cadena JSON como la escribe `JSON.stringify` (org.json escaparía también «/», y la firma no coincidiría). */
    private fun cadena(s: String): String {
        val b = StringBuilder(s.length + 2).append('"')
        s.forEach { c ->
            when {
                c == '"' -> b.append("\\\"")
                c == '\\' -> b.append("\\\\")
                c == '\n' -> b.append("\\n")
                c == '\r' -> b.append("\\r")
                c == '\t' -> b.append("\\t")
                c == '\b' -> b.append("\\b")
                c == '\u000C' -> b.append("\\f")
                c < ' ' -> b.append("\\u").append(String.format("%04x", c.code))
                else -> b.append(c)
            }
        }
        return b.append('"').toString()
    }
}
