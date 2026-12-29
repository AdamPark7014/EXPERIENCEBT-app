package mx.experiencebt.boletos.data

import org.json.JSONObject
import java.time.Instant

/**
 * Fila virtual del día de la apertura (`POST /queue/:eventId/join`, `GET /queue/:eventId/status?ticket=`). Con la fila
 * encendida, apartar exige el header `x-queue-pass` con el pase que entrega la fila al llegar el turno.
 */
sealed interface EstadoFila {
    /** El evento no tiene fila (o se apagó): se aparta sin pase. */
    data object Abierta : EstadoFila

    data class Esperando(
        val ticket: String,
        val turno: Long,
        val delante: Long,
        val etaSegundos: Long,
        val porMinuto: Int,
    ) : EstadoFila {
        /** Avance de la barra: cuánto de la fila ya pasó hasta el turno propio (0…1). */
        val avance: Float get() = if (turno <= 0) 0f else ((turno - delante).toFloat() / turno.toFloat()).coerceIn(0f, 1f)
    }

    data class Admitida(val ticket: String, val turno: Long, val pase: String, val expira: Instant?) : EstadoFila {
        fun vigente(ahora: Instant): Boolean = pase.isNotBlank() && (expira == null || expira.isAfter(ahora))
    }

    data class Vencida(val turno: Long) : EstadoFila

    companion object {
        /** Con el vencimiento del pase en la hora de este teléfono. */
        fun recibido(o: JSONObject): EstadoFila = deApi(o).let { if (it is Admitida) it.copy(expira = RelojServidor.enTelefono(it.expira)) else it }

        fun deApi(o: JSONObject): EstadoFila = when (o.optString("state")) {
            "waiting" -> Esperando(
                ticket = o.optString("ticket"),
                turno = o.optLong("turn"),
                delante = o.optLong("ahead").coerceAtLeast(0),
                etaSegundos = o.optLong("etaSeconds").coerceAtLeast(0),
                porMinuto = o.optInt("admitPerMinute"),
            )
            "admitted" -> Admitida(
                ticket = o.optString("ticket"),
                turno = o.optLong("turn"),
                pase = o.optString("pass"),
                expira = o.optStringOrNull("passExpiresAt")?.let { runCatching { Instant.parse(it) }.getOrNull() },
            )
            "expired" -> Vencida(o.optLong("turn"))
            // «open» o un estado que esta versión no conoce: se intenta apartar; si la API exige fila, responde
            // QUEUE_REQUIRED y la app se forma sin enseñar error.
            else -> Abierta
        }

        /** «Tiempo estimado: ~4 min»; menos de 60 s → «menos de un minuto». */
        fun textoEspera(etaSegundos: Long): String = when {
            etaSegundos < 60 -> "menos de un minuto"
            else -> "~${(etaSegundos + 30) / 60} min"
        }

        /** «9:41» para la cuenta regresiva del turno. */
        fun reloj(segundos: Long): String {
            val s = segundos.coerceAtLeast(0)
            return "%d:%02d".format(s / 60, s % 60)
        }

        /** Códigos de `POST /inventory/holds` que piden volver a la fila. */
        const val REQUERIDA = "QUEUE_REQUIRED"
        val PASE_GASTADO = setOf("QUEUE_PASS_EXPIRED", "QUEUE_PASS_USED")
    }
}

/** Lo que se guarda en el teléfono para sobrevivir a cerrar la app con el turno en la mano. */
data class LugarFila(val ticket: String, val pase: String?, val expira: Instant?) {
    fun aJson(): JSONObject = JSONObject()
        .put("ticket", ticket)
        .put("pass", pase ?: JSONObject.NULL)
        .put("passExpiresAt", expira?.toString() ?: JSONObject.NULL)

    companion object {
        fun deJson(o: JSONObject): LugarFila? {
            val ticket = o.optStringOrNull("ticket") ?: return null
            return LugarFila(
                ticket = ticket,
                pase = o.optStringOrNull("pass"),
                expira = o.optStringOrNull("passExpiresAt")?.let { runCatching { Instant.parse(it) }.getOrNull() },
            )
        }
    }
}
