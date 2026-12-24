package mx.experiencebt.mobile.ui.access

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.ScanVerdict
import mx.experiencebt.mobile.core.model.ScannedTicket
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.scan.AccessRepository
import mx.experiencebt.mobile.core.scan.DIRECTION_ENTRY
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import mx.experiencebt.mobile.core.scan.QueueReplayEvent
import mx.experiencebt.mobile.core.scan.ScanPrefs
import mx.experiencebt.mobile.core.scan.ScanQueueSync
import mx.experiencebt.mobile.core.scan.ScanResult
import mx.experiencebt.mobile.core.scan.ZoneOption
import java.util.UUID

/** Una linea del historial de la sesion. */
data class ScanEntry(
    val id: String,
    val atEpochMs: Long,
    val label: String,
    val verdict: ScanVerdict,
    val message: String,
    val direction: String,
)

data class ScanCounters(
    val admitted: Int = 0,
    val denied: Int = 0,
    val duplicates: Int = 0,
    val queued: Int = 0,
)

/** Lo que se pinta a pantalla completa ~1.2 s despues de cada intento. */
data class ScanFlash(
    val id: Long,
    val verdict: ScanVerdict,
    val message: String,
    val direction: String,
    val ticket: ScannedTicket? = null,
    val clientMs: Long? = null,
    val serverMs: Long? = null,
)

data class AccessUiState(
    val loading: Boolean = true,
    val error: String? = null,
    /** No se pudieron leer las zonas por falta de red. Se puede escanear igual: la cola aguanta. */
    val zonesOffline: Boolean = false,
    val forbidden: Boolean = false,
    val zones: List<ZoneOption> = emptyList(),
    val zoneRequired: Boolean = false,
    val zoneId: String? = null,
    val station: String = "",
    val direction: String = DIRECTION_ENTRY,
    val torch: Boolean = false,
    val sound: Boolean = true,
    val submitting: Boolean = false,
    val flash: ScanFlash? = null,
    val history: List<ScanEntry> = emptyList(),
    val counters: ScanCounters = ScanCounters(),
) {
    val zoneName: String? get() = zones.firstOrNull { it.id == zoneId }?.name
    val needsZone: Boolean get() = zoneRequired && zoneId == null
    val canScan: Boolean get() = !forbidden && !needsZone
    val isExit: Boolean get() = direction == DIRECTION_EXIT
}

/**
 * Estado de la puerta: ajustes, zonas, escaneo y el historial de la sesion.
 *
 * Vive en el NavHost del modulo, no en cada pestana: cambiar de Escanear a
 * Actividad no puede perder los contadores del turno.
 */
class AccessViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = AccessRepository()
    private val prefs = ScanPrefs(app)

    private val _state = MutableStateFlow(AccessUiState())
    val state: StateFlow<AccessUiState> = _state

    private var eventId: String = ""
    private var bound = false
    private var collecting = false

    /** Filtro anti-relectura: la camara lee el mismo QR diez veces por segundo. */
    private val gate = Any()
    private var lastCode: String? = null
    private var lastCodeAt = 0L
    private var duplicateCounted = false
    private var flashSeq = 0L

    fun bind(eventId: String, defaultStation: String) {
        if (bound && this.eventId == eventId) return
        bound = true
        this.eventId = eventId
        ScanQueueSync.install()
        viewModelScope.launch {
            val settings = prefs.load(eventId, defaultStation)
            _state.update {
                it.copy(
                    zoneId = settings.zoneId,
                    station = settings.station,
                    direction = settings.direction,
                    torch = settings.torch,
                    sound = settings.sound,
                )
            }
            loadZones()
        }
        if (!collecting) {
            collecting = true
            viewModelScope.launch { ScanQueueSync.events.collect(::mergeReplay) }
        }
    }

    fun reload() {
        viewModelScope.launch { loadZones() }
    }

    private suspend fun loadZones() {
        _state.update { it.copy(loading = true, error = null, zonesOffline = false) }
        try {
            val snapshot = repo.zones(eventId)
            var persist: String? = null
            _state.update { s ->
                val kept = s.zoneId?.takeIf { id -> snapshot.zones.any { it.id == id } }
                // Con una sola zona no hay nada que elegir: se toma y se recuerda.
                val chosen = kept ?: snapshot.zones.singleOrNull()?.id
                if (chosen != null && chosen != s.zoneId) persist = chosen
                s.copy(
                    loading = false,
                    forbidden = false,
                    zones = snapshot.zones,
                    zoneRequired = snapshot.zoneRequired,
                    zoneId = chosen,
                )
            }
            persist?.let { prefs.setZone(eventId, it) }
        } catch (e: Exception) {
            when {
                e.isForbidden() -> _state.update { it.copy(loading = false, forbidden = true) }
                e.isOffline() -> _state.update { it.copy(loading = false, zonesOffline = true) }
                else -> _state.update { it.copy(loading = false, error = e.toUserMessage("No se pudieron cargar las zonas.")) }
            }
        }
    }

    // ------------------------------------------------------------- ajustes

    fun setZone(zoneId: String?) {
        _state.update { it.copy(zoneId = zoneId) }
        viewModelScope.launch { prefs.setZone(eventId, zoneId) }
    }

    fun setStation(station: String) {
        _state.update { it.copy(station = station) }
        viewModelScope.launch { prefs.setStation(eventId, station) }
    }

    fun setDirection(direction: String) {
        val value = if (direction == DIRECTION_EXIT) DIRECTION_EXIT else DIRECTION_ENTRY
        _state.update { it.copy(direction = value) }
        viewModelScope.launch { prefs.setDirection(value) }
    }

    fun toggleTorch() {
        val value = !_state.value.torch
        _state.update { it.copy(torch = value) }
        viewModelScope.launch { prefs.setTorch(value) }
    }

    fun setSound(enabled: Boolean) {
        _state.update { it.copy(sound = enabled) }
        viewModelScope.launch { prefs.setSound(enabled) }
    }

    // ------------------------------------------------------------- escaneo

    private enum class Gate { ACCEPT, IGNORE, DUPLICATE }

    /** Lectura de la camara. Corre en el hilo del analizador. */
    fun onCode(raw: String) {
        val code = raw.trim()
        if (code.isEmpty()) return
        when (decide(code)) {
            Gate.ACCEPT -> submit(code)
            Gate.DUPLICATE -> _state.update { it.copy(counters = it.counters.copy(duplicates = it.counters.duplicates + 1)) }
            Gate.IGNORE -> Unit
        }
    }

    /** Captura manual: el operador teclea el codigo impreso del boleto. */
    fun submitManual(code: String) {
        val clean = code.trim()
        if (clean.isEmpty()) return
        synchronized(gate) {
            lastCode = clean
            lastCodeAt = System.currentTimeMillis()
            duplicateCounted = false
        }
        submit(clean)
    }

    private fun decide(code: String): Gate {
        synchronized(gate) {
            val s = _state.value
            if (s.submitting || s.flash != null || !s.canScan) return Gate.IGNORE
            val now = System.currentTimeMillis()
            if (code == lastCode && now - lastCodeAt < DEDUPE_WINDOW_MS) {
                // Ventana deslizante: mientras el mismo codigo siga delante de la
                // camara no se reenvia, y solo cuenta un duplicado por ráfaga.
                lastCodeAt = now
                if (duplicateCounted) return Gate.IGNORE
                duplicateCounted = true
                return Gate.DUPLICATE
            }
            lastCode = code
            lastCodeAt = now
            duplicateCounted = false
            return Gate.ACCEPT
        }
    }

    private fun submit(code: String) {
        val readAtMs = System.currentTimeMillis()
        val s = _state.value
        _state.update { it.copy(submitting = true) }
        val isQrJson = code.startsWith("{")
        val key = UUID.randomUUID().toString()
        viewModelScope.launch {
            try {
                val result = repo.scan(
                    eventId = eventId,
                    qrPayload = if (isQrJson) code else null,
                    ticketCode = if (isQrJson) null else code,
                    zoneId = s.zoneId,
                    station = s.station,
                    direction = s.direction,
                    idempotencyKey = key,
                    readAtMs = readAtMs,
                )
                applyResult(result, fallbackLabel = if (isQrJson) "Código QR" else code, entryId = key, direction = s.direction)
                val scanId = result.outcome.scanId
                val clientMs = result.clientMs
                if (scanId != null && clientMs != null && !result.replayed) {
                    launch { repo.reportLatency(scanId, clientMs) }
                }
            } catch (e: Exception) {
                if (e.isForbidden()) {
                    _state.update { it.copy(submitting = false, flash = null, forbidden = true) }
                } else {
                    val message = e.toUserMessage("No se pudo validar el boleto.")
                    _state.update { st ->
                        st.copy(
                            submitting = false,
                            flash = ScanFlash(++flashSeq, ScanVerdict.ERROR, message, st.direction),
                            counters = st.counters.copy(denied = st.counters.denied + 1),
                            history = (
                                listOf(
                                    ScanEntry(UUID.randomUUID().toString(), System.currentTimeMillis(), if (isQrJson) "Código QR" else code, ScanVerdict.ERROR, message, st.direction),
                                ) + st.history
                                ).take(HISTORY_LIMIT),
                        )
                    }
                }
            }
        }
    }

    private fun applyResult(result: ScanResult, fallbackLabel: String, entryId: String, direction: String) {
        val outcome = result.outcome
        val label = outcome.ticket?.code?.takeIf { it.isNotBlank() } ?: fallbackLabel
        val entry = ScanEntry(
            id = entryId,
            atEpochMs = outcome.atEpochMs,
            label = label,
            verdict = outcome.verdict,
            message = outcome.message,
            direction = if (outcome.verdict == ScanVerdict.EXITED) DIRECTION_EXIT else direction,
        )
        _state.update { s ->
            s.copy(
                submitting = false,
                flash = ScanFlash(
                    id = ++flashSeq,
                    verdict = outcome.verdict,
                    message = outcome.message,
                    direction = entry.direction,
                    ticket = outcome.ticket,
                    clientMs = result.clientMs,
                    serverMs = outcome.serverMs,
                ),
                counters = s.counters.bump(outcome.verdict, result.replayed),
                history = (listOf(entry) + s.history).take(HISTORY_LIMIT),
            )
        }
    }

    /** Un escaneo que estaba en cola ya se resolvio: la fila cambia de veredicto. */
    private fun mergeReplay(event: QueueReplayEvent) {
        _state.update { s ->
            val index = s.history.indexOfFirst { it.id == event.opId }
            val history = if (index >= 0) {
                // Misma fila, mismo minuto de captura: solo cambia el veredicto.
                s.history.mapIndexed { i, entry ->
                    if (i == index) entry.copy(verdict = event.verdict, message = event.message) else entry
                }
            } else {
                val resolved = ScanEntry(
                    id = event.opId,
                    atEpochMs = event.queuedAtEpochMs,
                    label = event.label,
                    verdict = event.verdict,
                    message = event.message,
                    direction = if (event.verdict == ScanVerdict.EXITED) DIRECTION_EXIT else DIRECTION_ENTRY,
                )
                (listOf(resolved) + s.history).take(HISTORY_LIMIT)
            }
            val counters = if (index >= 0) {
                // Deja de estar "en cola" y pasa a admitido o denegado.
                s.counters.copy(queued = (s.counters.queued - 1).coerceAtLeast(0)).bump(event.verdict, replayed = false)
            } else {
                s.counters.bump(event.verdict, replayed = false)
            }
            s.copy(history = history, counters = counters)
        }
    }

    fun dismissFlash() {
        _state.update { it.copy(flash = null) }
    }

    private companion object {
        const val DEDUPE_WINDOW_MS = 2_000L
        const val HISTORY_LIMIT = 200
    }
}

private fun ScanCounters.bump(verdict: ScanVerdict, replayed: Boolean): ScanCounters = when (verdict) {
    ScanVerdict.ADMITTED, ScanVerdict.EXITED ->
        copy(admitted = admitted + 1, duplicates = if (replayed) duplicates + 1 else duplicates)
    ScanVerdict.OFFLINE_QUEUED -> copy(queued = queued + 1)
    else -> copy(denied = denied + 1)
}
