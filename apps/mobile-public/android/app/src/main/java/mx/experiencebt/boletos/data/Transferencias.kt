package mx.experiencebt.boletos.data

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

/** Un boleto enviado a otra persona (o que otra persona envió a esta cuenta). */
data class Transferencia(
    val id: String,
    val ticketId: String,
    val correo: String,
    val codigo: String?,
    val estado: String,
    val evento: String,
    val lugar: String?,
    val vence: Long?,
) {
    /** Sigue esperando respuesta: ni aceptada, ni cancelada, ni vencida. */
    fun pendiente(ahoraMs: Long): Boolean = estado == "PENDING" && (vence == null || vence > ahoraMs)
}

data class BuzonTransferencias(val enviadas: List<Transferencia> = emptyList(), val recibidas: List<Transferencia> = emptyList())

object Transferencias {
    private val CODIGO = Regex("TRF-[0-9A-F]{16}", RegexOption.IGNORE_CASE)

    /** Los boletos recibidos van en la cartera como una orden propia, sin llave de compra: la compra es de otra persona. */
    const val PREFIJO = "TR-"

    /** El código, escrito solo o dentro del enlace del correo. */
    fun codigo(texto: String): String? = CODIGO.find(texto)?.value?.uppercase()

    fun leer(o: JSONObject) = BuzonTransferencias(lista(o.optJSONArray("sent")), lista(o.optJSONArray("received")))

    private fun lista(arr: JSONArray?): List<Transferencia> = (0 until (arr?.length() ?: 0)).mapNotNull { i ->
        val t = arr!!.optJSONObject(i) ?: return@mapNotNull null
        val b = t.optJSONObject("ticket")
        Transferencia(
            id = t.optStringOrNull("id") ?: return@mapNotNull null,
            ticketId = t.optStringOrNull("ticketId") ?: return@mapNotNull null,
            correo = t.optString("toEmail"),
            codigo = t.optStringOrNull("transferCode"),
            estado = t.optString("status"),
            evento = b?.optJSONObject("event")?.optStringOrNull("title") ?: "Boleto",
            lugar = Pase("", "", "", "", b?.optStringOrNull("section"), b?.optStringOrNull("row"), b?.optStringOrNull("seatNumber")).lugar,
            vence = fecha(t, "expiresAt"),
        )
    }

    /** `GET /tickets/transfer/received-passes` como órdenes de la cartera, con su QR listo para abrir sin señal. */
    fun recibidos(o: JSONObject, ahoraMs: Long, permitido: (String) -> Boolean): List<OrdenGuardada> {
        val arr = o.optJSONArray("tickets") ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i ->
            val t = arr.optJSONObject(i) ?: return@mapNotNull null
            val host = t.optStringOrNull("host")?.lowercase()?.takeIf(permitido) ?: return@mapNotNull null
            val id = PREFIJO + (t.optStringOrNull("transferId") ?: return@mapNotNull null)
            val pase = t.optJSONObject("pass") ?: return@mapNotNull null
            val ev = t.optJSONObject("event")
            val titulo = ev?.optStringOrNull("title") ?: "Boleto recibido"
            val pases = PasesOrden.deApi(
                JSONObject().put("publicId", id).put("eventTitle", titulo).put("startsAt", ev?.optStringOrNull("startsAt") ?: JSONObject.NULL)
                    .put("rotationSeconds", o.optInt("rotationSeconds", 15)).put("algorithm", o.optString("algorithm", "qr-v2"))
                    .put("serverTime", o.optLong("serverTime", ahoraMs)).put("passes", JSONArray().put(pase)),
                ahoraMs,
            )
            if (pases.pases.isEmpty()) return@mapNotNull null
            OrdenGuardada(
                host = host, publicId = id, token = "", titulo = titulo, estado = EstadoPago.PAGADA.api, codigos = emptyList(),
                guardadaEn = ahoraMs, pases = pases, vista = false, creadaEn = fecha(t, "acceptedAt"),
                eventoSlug = ev?.optStringOrNull("slug"), inicia = fecha(ev, "startsAt"), termina = fecha(ev, "endsAt"),
                zona = ev?.optStringOrNull("timezone"), eventoEstado = ev?.optStringOrNull("status"),
            )
        }
    }

    private fun fecha(o: JSONObject?, k: String): Long? =
        o?.optStringOrNull(k)?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
}
