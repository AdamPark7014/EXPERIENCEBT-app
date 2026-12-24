package mx.experiencebt.mobile.core.scan

import mx.experiencebt.mobile.core.model.ScanRequest
import mx.experiencebt.mobile.core.offline.QueuedOp
import java.time.Instant

/** Que hacer con un escaneo de la cola segun el codigo HTTP que devolvio la API. */
enum class ReplayAction {
    /** El servidor ya decidio sobre el boleto: sale de la cola con registro. */
    DISCARD,

    /** Sesion vencida: se queda en la cola y se deja de enviar hasta volver a entrar. */
    WAIT_SESSION,

    /** Demasiados envios por minuto: se queda en la cola y se espera a que pase la ventana. */
    WAIT_RATE_LIMIT,

    /** Falla del servidor: se reintenta con espera corta. */
    RETRY,
}

fun replayActionFor(httpCode: Int): ReplayAction = when (httpCode) {
    400, 403, 404, 409, 422 -> ReplayAction.DISCARD
    401 -> ReplayAction.WAIT_SESSION
    429 -> ReplayAction.WAIT_RATE_LIMIT
    else -> ReplayAction.RETRY
}

/**
 * Operacion que se guarda al no haber red. El QR rota cada 15 s, asi que lleva
 * la hora en que se LEYO el boleto, no la hora en que fallo el envio.
 */
fun queuedScan(eventId: String, request: ScanRequest, idempotencyKey: String, readAtMs: Long): QueuedOp = QueuedOp(
    // El id de la operacion ES la clave de idempotencia: asi la pantalla
    // correlaciona la fila "en cola" con el resultado que llega despues, al
    // sincronizar.
    id = idempotencyKey,
    kind = QUEUE_KIND_SCAN,
    eventId = eventId,
    payloadJson = encodeScanRequest(request.copy(offlineScannedAt = isoInstant(readAtMs))),
    idempotencyKey = idempotencyKey,
    createdAt = readAtMs,
)

/**
 * Peticion lista para reenviar, o null si lo guardado no se puede leer. Las
 * lecturas de versiones anteriores no traen hora: se usa la de su alta en la
 * cola, que es la mas cercana que existe.
 */
fun replayRequest(op: QueuedOp): ScanRequest? {
    val request = decodeScanRequest(op.payloadJson) ?: return null
    return if (request.offlineScannedAt != null) request else request.copy(offlineScannedAt = isoInstant(op.createdAt))
}

private fun isoInstant(epochMs: Long): String = Instant.ofEpochMilli(epochMs).toString()
