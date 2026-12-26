package mx.experiencebt.mobile.ui.access

import android.app.Application
import android.os.SystemClock
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.ScanVerdict
import mx.experiencebt.mobile.core.model.ScannedTicket
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.scan.AccessRepository
import mx.experiencebt.mobile.core.scan.DIRECTION_ENTRY
import mx.experiencebt.mobile.core.scan.DIRECTION_EXIT
import mx.experiencebt.mobile.core.scan.QueueReplayEvent
import mx.experiencebt.mobile.core.scan.ScanGate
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

/** El veredicto a la vista. No detiene la lectura: el siguiente lo reemplaza. */
data class ScanFlash(
    val id: Long,
    val verdict: ScanVerdict,
    val message: String,
    val direction: String,
    val ticket: ScannedTicket? = null,
)

/** Una lectura con todo lo que habia al hacerla: cambiar de zona o de sentido despues no la altera. */
private data class Lectura(
    val codigo: String,
    val clave: String,
    val eventId: String,
    val zoneId: String?,
    val station: String,
    val direction: String,
    val leidaMs: Long,
) {
    val esQr: Boolean get() = codigo.startsWith("{")
    val rotulo: String get() = if (esQr) "Código QR" else codigo
}

data class AccessUiState(
    val loading: Boolean = true,
    /** Ya se leyo lo guardado en el telefono: zona, sentido y estacion son los buenos. */
    val listo: Boolean = false,
    val error: String? = null,
    /** No se pudieron leer las zonas por falta de red. Se puede escanear igual: la cola aguanta. */
    val zonesOffline: Boolean = false,
    val forbidden: Boolean = false,
    val zones: List<ZoneOption> = emptyList(),
    val zoneRequired: Boolean = false,
    val zoneId: String? = null,
    val zonaElegida: Boolean = false,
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
    /** Con la zona ya guardada no se espera a la red; sin zona, primero hay que saber si el recinto la exige. */
    val canScan: Boolean get() = listo && !forbidden && !needsZone && (zoneId != null || (!loading && error == null))
    /** Varias zonas y ninguna guardada: se pregunta antes de empezar. */
    val preguntaZona: Boolean get() = listo && !loading && zoneId == null && (zoneRequired || (!zonaElegida && zones.size > 1))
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

    private val gate = ScanGate<Lectura>()
    private var flashSeq = 0L
    private var flashEn = 0L
    private var apagado: Job? = null

    fun bind(eventId: String, defaultStation: String) {
        if (bound && this.eventId == eventId) return
        bound = true
        this.eventId = eventId
        ScanQueueSync.install()
        viewModelScope.launch {
            val settings = prefs.load(eventId, defaultStation)
            _state.update {
                it.copy(
                    listo = true,
                    zoneId = settings.zoneId,
                    zonaElegida = settings.zonaElegida,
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
                    zonaElegida = chosen != null || (s.zonaElegida && s.zoneId == null),
                )
            }
            persist?.let { prefs.setZone(eventId, it) }
        } catch (e: CancellationException) {
            throw e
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
        gate.olvidar()
        _state.update { it.copy(zoneId = zoneId, zonaElegida = true) }
        viewModelScope.launch { prefs.setZone(eventId, zoneId) }
    }

    fun setStation(station: String) {
        _state.update { it.copy(station = station) }
        viewModelScope.launch { prefs.setStation(eventId, station) }
    }

    fun setDirection(direction: String) {
        val value = if (direction == DIRECTION_EXIT) DIRECTION_EXIT else DIRECTION_ENTRY
        if (value != _state.value.direction) gate.olvidar()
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

    /** Lectura de la camara: llega varias veces por segundo y nunca se detiene. */
    fun onCode(raw: String) = leer(raw, tecleado = false)

    /** Captura manual: el operador teclea el codigo impreso del boleto. */
    fun submitManual(code: String) = leer(code, tecleado = true)

    private fun leer(raw: String, tecleado: Boolean) {
        val codigo = raw.trim()
        val s = _state.value
        if (codigo.isEmpty() || !s.canScan) return
        val lectura = Lectura(codigo, UUID.randomUUID().toString(), eventId, s.zoneId, s.station, s.direction, System.currentTimeMillis())
        when (gate.leer(codigo, SystemClock.elapsedRealtime(), lectura, tecleado)) {
            ScanGate.Paso.ENVIAR -> atender(lectura)
            ScanGate.Paso.REPETIDO -> _state.update { it.copy(counters = it.counters.copy(duplicates = it.counters.duplicates + 1)) }
            ScanGate.Paso.ESPERAR, ScanGate.Paso.NADA -> Unit
        }
    }

    /** Una por una hasta vaciar la fila. Solo hay un `atender` vivo: lo garantiza `ScanGate`. */
    private fun atender(primera: Lectura) {
        _state.update { it.copy(submitting = true) }
        viewModelScope.launch {
            var actual: Lectura? = primera
            while (actual != null) {
                validar(actual)
                actual = gate.siguiente(SystemClock.elapsedRealtime())
            }
            _state.update { it.copy(submitting = false) }
        }
    }

    private suspend fun validar(l: Lectura) {
        try {
            val result = repo.scan(
                eventId = l.eventId,
                qrPayload = if (l.esQr) l.codigo else null,
                ticketCode = if (l.esQr) null else l.codigo,
                zoneId = l.zoneId,
                station = l.station,
                direction = l.direction,
                idempotencyKey = l.clave,
                readAtMs = l.leidaMs,
            )
            dejarVerRechazo()
            applyResult(result, l)
            // Si el servidor contesto, hay red: lo guardado sale ya.
            if (result.outcome.verdict != ScanVerdict.OFFLINE_QUEUED && OfflineQueue.pendingCount.value > 0) ScanQueueSync.requestSync()
            val scanId = result.outcome.scanId
            val clientMs = result.clientMs
            if (scanId != null && clientMs != null && !result.replayed) {
                viewModelScope.launch { repo.reportLatency(scanId, clientMs) }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (e.isForbidden()) {
                gate.vaciar()
                _state.update { it.copy(flash = null, forbidden = true) }
            } else {
                dejarVerRechazo()
                val message = e.toUserMessage("No se pudo validar el boleto.")
                mostrar(ScanVerdict.ERROR, message, l.direction, null)
                _state.update { st ->
                    st.copy(
                        counters = st.counters.copy(denied = st.counters.denied + 1),
                        history = (listOf(ScanEntry(l.clave, System.currentTimeMillis(), l.rotulo, ScanVerdict.ERROR, message, l.direction)) + st.history).take(HISTORY_LIMIT),
                    )
                }
            }
        }
    }

    /** Si el que sigue ya estaba formado, su verde no borra un rechazo que nadie alcanzo a ver. */
    private suspend fun dejarVerRechazo() {
        val actual = _state.value.flash ?: return
        if (actual.verdict.duracionMs() < RECHAZO_MS) return
        delay(MINIMO_RECHAZO_MS - (SystemClock.elapsedRealtime() - flashEn))
    }

    /** Pone el veredicto y lo quita solo; si otro lo reemplazo antes, el temporizador viejo ya no existe. */
    private fun mostrar(verdict: ScanVerdict, message: String, direction: String, ticket: ScannedTicket?) {
        apagado?.cancel()
        flashEn = SystemClock.elapsedRealtime()
        val flash = ScanFlash(++flashSeq, verdict, message, direction, ticket)
        _state.update { it.copy(flash = flash) }
        apagado = viewModelScope.launch {
            delay(verdict.duracionMs())
            quitar(flash.id)
        }
    }

    fun quitar(id: Long) {
        _state.update { if (it.flash?.id == id) it.copy(flash = null) else it }
    }

    private fun applyResult(result: ScanResult, l: Lectura) {
        val outcome = result.outcome
        val direction = if (outcome.verdict == ScanVerdict.EXITED) DIRECTION_EXIT else l.direction
        mostrar(outcome.verdict, outcome.message, direction, outcome.ticket)
        val entry = ScanEntry(
            id = l.clave,
            atEpochMs = l.leidaMs,
            label = outcome.ticket?.code?.takeIf { it.isNotBlank() } ?: l.rotulo,
            verdict = outcome.verdict,
            message = outcome.message,
            direction = direction,
        )
        _state.update { s ->
            // La cola pudo resolverlo antes de llegar aqui: esa fila ya esta y ya se conto.
            if (s.history.any { it.id == entry.id }) return@update s
            s.copy(counters = s.counters.bump(outcome.verdict, result.replayed), history = (listOf(entry) + s.history).take(HISTORY_LIMIT))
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

    private companion object {
        const val HISTORY_LIMIT = 200
        const val MINIMO_RECHAZO_MS = 700L
    }
}

private const val RECHAZO_MS = 2_500L

private fun ScanVerdict.duracionMs(): Long = when (this) {
    ScanVerdict.ADMITTED, ScanVerdict.EXITED -> 700L
    ScanVerdict.OFFLINE_QUEUED -> 1_500L
    else -> RECHAZO_MS
}

private fun ScanCounters.bump(verdict: ScanVerdict, replayed: Boolean): ScanCounters = when (verdict) {
    ScanVerdict.ADMITTED, ScanVerdict.EXITED ->
        copy(admitted = admitted + 1, duplicates = if (replayed) duplicates + 1 else duplicates)
    ScanVerdict.OFFLINE_QUEUED -> copy(queued = queued + 1)
    else -> copy(denied = denied + 1)
}
