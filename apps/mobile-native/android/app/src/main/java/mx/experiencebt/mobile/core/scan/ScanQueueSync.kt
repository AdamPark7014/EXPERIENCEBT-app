package mx.experiencebt.mobile.core.scan

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import mx.experiencebt.mobile.core.api.AccessApi
import mx.experiencebt.mobile.core.model.ScanRequest
import mx.experiencebt.mobile.core.model.ScanVerdict
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.offline.QueuedOp
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.offline.SyncState
import mx.experiencebt.mobile.core.offline.SyncStatusBus
import retrofit2.HttpException
import java.io.IOException

/** Un escaneo de la cola que ya se resolvio contra el servidor. */
data class QueueReplayEvent(
    val opId: String,
    val label: String,
    val verdict: ScanVerdict,
    val message: String,
    val queuedAtEpochMs: Long,
    val atEpochMs: Long = System.currentTimeMillis(),
)

/** Un escaneo que el servidor rechazo al sincronizar y ya no se reintenta. */
data class DiscardedScan(
    val opId: String,
    val label: String,
    val reason: String,
    val queuedAtEpochMs: Long,
    val atEpochMs: Long = System.currentTimeMillis(),
)

/**
 * Reproduce la cola de escaneos cuando vuelve la red.
 *
 * Tres reglas que no se negocian:
 *  1. Se reenvia con la MISMA `Idempotency-Key`. El servidor deduplica y
 *     responde `replayed=true`; eso es exito, no un segundo ingreso.
 *  2. En orden de captura. La puerta es una secuencia: entrada, salida,
 *     reingreso. Reenviarlas desordenadas produce presencia falsa.
 *  3. Un solo reproductor a la vez (mutex). Dos pasadas simultaneas con la
 *     misma clave son la forma mas facil de duplicar un ingreso.
 *
 * Un rechazo de negocio (400/403/404/409/422) NO se reintenta: el boleto no
 * entro y reintentarlo mil veces no lo va a cambiar. Se descarta con registro
 * para que el operador lo vea en Actividad.
 */
object ScanQueueSync {

    private const val MAX_ATTEMPTS = 6

    /** La API admite 60 lecturas por minuto: seis esperas cubren la ventana completa. */
    private const val RATE_LIMIT_WAIT_MS = 15_000L

    private val api: AccessApi by lazy { ApiClient.service<AccessApi>() }
    private val mutex = Mutex()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _replaying = MutableStateFlow(false)
    val isReplaying: StateFlow<Boolean> = _replaying.asStateFlow()

    private val _events = MutableSharedFlow<QueueReplayEvent>(replay = 0, extraBufferCapacity = 64)
    val events: SharedFlow<QueueReplayEvent> = _events.asSharedFlow()

    private val _discarded = MutableStateFlow<List<DiscardedScan>>(emptyList())
    val discarded: StateFlow<List<DiscardedScan>> = _discarded.asStateFlow()

    @Volatile private var installed = false
    @Volatile private var lastSyncAt: Long? = null
    @Volatile private var lastError: String? = null

    /** Idempotente: se llama al entrar a la puerta y sobra llamarlo de nuevo. */
    fun install() {
        if (installed) return
        installed = true
        publish()
        scope.launch {
            NetworkMonitor.isOnline.collect { online ->
                publish()
                if (online) replay()
            }
        }
        scope.launch {
            OfflineQueue.pendingCount.collect { publish() }
        }
    }

    /** Reintento manual desde la barra de estado. */
    fun requestSync() {
        scope.launch { replay() }
    }

    /** Devuelve cuantas operaciones se enviaron en esta pasada. */
    suspend fun replay(): Int = mutex.withLock {
        if (!NetworkMonitor.isOnline.value) {
            publish()
            return@withLock 0
        }
        val pending = OfflineQueue.load()
            .filter { it.kind == QUEUE_KIND_SCAN }
            .sortedBy { it.createdAt }
        if (pending.isEmpty()) {
            publish()
            return@withLock 0
        }
        _replaying.value = true
        lastError = null
        publish()
        try {
            drain(pending)
        } finally {
            _replaying.value = false
            publish()
        }
    }

    private suspend fun drain(pending: List<QueuedOp>): Int {
        var sent = 0
        var stop = false
        for (op in pending) {
            if (stop) break
            val request = replayRequest(op)
            if (request == null) {
                discard(op, label(null), "La operación guardada no se pudo leer")
                continue
            }
            var attempts = op.attempts
            var settled = false
            while (!settled && !stop) {
                try {
                    val response = api.scan(request, op.idempotencyKey)
                    OfflineQueue.remove(setOf(op.id))
                    lastSyncAt = System.currentTimeMillis()
                    sent++
                    settled = true
                    val exit = (response.direction ?: request.direction) == DIRECTION_EXIT
                    _events.tryEmit(
                        QueueReplayEvent(
                            opId = op.id,
                            label = label(request),
                            verdict = if (exit) ScanVerdict.EXITED else ScanVerdict.ADMITTED,
                            message = if (response.replayed == true) {
                                "Ya estaba registrado en el servidor."
                            } else if (exit) {
                                "Salida registrada al sincronizar."
                            } else {
                                "Entrada registrada al sincronizar."
                            },
                            queuedAtEpochMs = op.createdAt,
                        ),
                    )
                } catch (e: HttpException) {
                    when (val action = replayActionFor(e.code())) {
                        ReplayAction.DISCARD -> {
                            val outcome = classifyScanError(e)
                            discard(op, label(request), outcome.message)
                            _events.tryEmit(
                                QueueReplayEvent(
                                    opId = op.id,
                                    label = label(request),
                                    verdict = outcome.verdict,
                                    message = outcome.message,
                                    queuedAtEpochMs = op.createdAt,
                                ),
                            )
                            settled = true
                        }
                        ReplayAction.WAIT_SESSION -> {
                            keep(op, attempts, "Tu sesión expiró: la cola espera a que vuelvas a entrar.")
                            stop = true
                        }
                        ReplayAction.WAIT_RATE_LIMIT, ReplayAction.RETRY -> {
                            attempts++
                            if (attempts >= MAX_ATTEMPTS) {
                                keep(op, attempts, e.toUserMessage("El servidor no aceptó el reenvío."))
                                settled = true
                            } else {
                                delay(if (action == ReplayAction.WAIT_RATE_LIMIT) RATE_LIMIT_WAIT_MS else backoffMs(attempts))
                            }
                        }
                    }
                } catch (_: IOException) {
                    // Se cayo la red otra vez: el resto de la cola espera intacta.
                    keep(op, attempts + 1, "Sin conexión: pendiente de reenviar.")
                    stop = true
                }
            }
        }
        return sent
    }

    private fun keep(op: QueuedOp, attempts: Int, error: String) {
        lastError = error
        OfflineQueue.upsert(
            op.copy(attempts = attempts, lastAttemptAt = System.currentTimeMillis(), lastError = error),
        )
    }

    private fun discard(op: QueuedOp, label: String, reason: String) {
        OfflineQueue.remove(setOf(op.id))
        lastError = reason
        _discarded.value = (
            listOf(DiscardedScan(opId = op.id, label = label, reason = reason, queuedAtEpochMs = op.createdAt)) +
                _discarded.value
            ).take(50)
    }

    /** 0.5 s, 1 s, 2 s… con techo de 30 s. */
    private fun backoffMs(attempts: Int): Long {
        val shift = attempts.coerceIn(1, 6)
        return (500L shl (shift - 1)).coerceAtMost(30_000L)
    }

    private fun label(request: ScanRequest?): String =
        request?.ticketCode?.takeIf { it.isNotBlank() } ?: "Código QR"

    private fun publish() {
        val pending = OfflineQueue.pendingCount.value
        val online = NetworkMonitor.isOnline.value
        val state = when {
            !online -> SyncState.OFFLINE
            _replaying.value -> SyncState.SYNCING
            pending == 0 && lastSyncAt != null -> SyncState.SYNCED
            else -> SyncState.ONLINE
        }
        SyncStatusBus.update { current ->
            current.copy(
                state = state,
                pending = pending,
                lastSyncAt = lastSyncAt,
                lastError = lastError,
            )
        }
    }
}
