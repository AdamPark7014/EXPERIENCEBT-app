package mx.experiencebt.mobile.ui.pos

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.BootstrapResponse
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.offline.SyncState
import mx.experiencebt.mobile.core.pos.PosPendingSale
import mx.experiencebt.mobile.core.pos.PosPrintContext
import mx.experiencebt.mobile.core.pos.PosRepository
import mx.experiencebt.mobile.core.pos.PosSale
import mx.experiencebt.mobile.core.pos.PosSessionStore
import mx.experiencebt.mobile.core.pos.PosVentaRegistrada
import mx.experiencebt.mobile.core.pos.PosShiftInfo
import mx.experiencebt.mobile.core.pos.PosShiftSummary
import mx.experiencebt.mobile.core.pos.PosTerminalInfo
import mx.experiencebt.mobile.core.pos.PosZReport
import mx.experiencebt.mobile.core.print.PaperWidth
import mx.experiencebt.mobile.core.print.PrinterDevice
import mx.experiencebt.mobile.core.print.PrinterError
import mx.experiencebt.mobile.core.print.PrinterException
import mx.experiencebt.mobile.core.print.PrinterHub
import mx.experiencebt.mobile.core.print.PrinterState
import mx.experiencebt.mobile.core.print.PrintJob
import mx.experiencebt.mobile.core.print.PrintingRepository
import mx.experiencebt.mobile.core.print.ReceiptDoc
import mx.experiencebt.mobile.ui.util.formatEventDate
import java.time.Instant

/**
 * Estado del turno: terminal, cajero, caja, sincronizacion e impresora.
 *
 * Lo comparten las cuatro pestanas porque las cuatro dependen de lo mismo: sin
 * terminal no hay venta, sin turno no hay cobro, y sin saber si hay red la
 * pantalla no puede decidir si encola o cobra.
 */
data class PosShiftUiState(
    val loading: Boolean = true,
    val loadError: String? = null,
    val forbidden: Boolean = false,
    val eventId: String = "",
    val eventTitle: String = "",
    val eventDate: String? = null,
    val venue: String? = null,
    val brandName: String = "ExperienceBT",
    val organizationId: String? = null,
    val cashierId: String = "",
    val cashierName: String = "",
    val cashierEmail: String = "",
    val cashierRole: String = "",
    val terminal: PosTerminalInfo? = null,
    val shift: PosShiftInfo? = null,
    val summary: PosShiftSummary? = null,
    val summaryLoading: Boolean = false,
    val summaryError: String? = null,
    val busy: Boolean = false,
    val actionError: String? = null,
    val online: Boolean = true,
    val pendingSales: List<PosPendingSale> = emptyList(),
    /** Ventas guardadas sin red que acaban de entrar: faltan sus boletos en papel. */
    val registradas: List<PosVentaRegistrada> = emptyList(),
    val syncing: Boolean = false,
    val lastSyncAt: Long? = null,
    val syncError: String? = null,
    val printer: PrinterState = PrinterState.Idle,
    val paper: PaperWidth = PaperWidth.MM58,
    /** Ultimo corte cerrado en este dispositivo, para enseñarlo al abrir el siguiente turno. */
    val lastZReport: PosZReport? = null,
) {
    /** Solo ventas: la cola del telefono tambien guarda escaneos de puerta. */
    val pending: Int get() = pendingSales.size
    val rechazadas: Int get() = pendingSales.count { it.rejected }
    val hasTerminal: Boolean get() = terminal != null
    val hasShift: Boolean get() = shift != null
    val ready: Boolean get() = hasTerminal && hasShift
    val printerConnected: Boolean get() = printer is PrinterState.Connected
}

class PosShiftViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PosRepository(app)
    private val store = PosSessionStore.get(app)
    private val printer = PrinterHub.get(app)
    private val printing = PrintingRepository()

    private val _state = MutableStateFlow(PosShiftUiState())
    val state: StateFlow<PosShiftUiState> = _state.asStateFlow()

    private var bound = false

    init {
        viewModelScope.launch {
            NetworkMonitor.isOnline.collect { online ->
                _state.value = _state.value.copy(online = online)
                if (online) autoFlush() else repo.publishStatus(SyncState.OFFLINE)
            }
        }
        viewModelScope.launch {
            OfflineQueue.pendingCount.collect { _state.value = _state.value.copy(pendingSales = repo.pendingSales()) }
        }
        viewModelScope.launch {
            // Con la red puesta pero lenta no hay cambio de conexion que avise: se insiste cada tanto.
            while (true) {
                delay(CADA_CUANTO_INSISTE)
                autoFlush()
            }
        }
        viewModelScope.launch {
            printer.state.collect { _state.value = _state.value.copy(printer = it) }
        }
    }

    /** Se llama en cada recomposicion del anfitrion; solo trabaja la primera vez. */
    fun bind(eventId: String, boot: BootstrapResponse?) {
        val event = boot?.events?.firstOrNull { it.id == eventId }
        val allowed = boot != null && (boot.isPlatformOperator || event?.can("order:write") == true)
        _state.value = _state.value.copy(
            loading = boot == null,
            forbidden = boot != null && event != null && !allowed,
            loadError = if (boot != null && event == null) "Este evento ya no está en tu lista." else null,
            eventId = eventId,
            eventTitle = event?.title.orEmpty(),
            eventDate = formatEventDate(event?.startsAt, event?.timezone),
            venue = event?.venue?.let { venue -> listOfNotNull(venue.name, venue.city).joinToString(" · ") },
            brandName = event?.organization?.name ?: boot?.organization?.name ?: "ExperienceBT",
            organizationId = event?.organization?.id ?: boot?.organization?.id ?: boot?.user?.organizationId,
            cashierId = boot?.user?.id.orEmpty(),
            cashierName = boot?.user?.displayName.orEmpty(),
            cashierEmail = boot?.user?.email.orEmpty(),
            cashierRole = boot?.user?.role.orEmpty(),
            terminal = store.terminal(),
            shift = store.shift(),
            paper = store.paper(),
            pendingSales = repo.pendingSales(),
            online = NetworkMonitor.isOnline.value,
        )
        if (bound || boot == null || !allowed) return
        bound = true
        connectSavedPrinter()
        if (store.shift() != null) refreshSummary()
        autoFlush()
    }

    // ------------------------------------------------------------- apertura

    fun createTerminal(name: String, location: String) {
        val current = _state.value
        if (current.busy) return
        _state.value = current.copy(busy = true, actionError = null)
        viewModelScope.launch {
            runCatching { repo.initTerminal(current.organizationId, name.trim(), location.trim()) }
                .onSuccess { terminal ->
                    store.saveTerminal(terminal)
                    _state.value = _state.value.copy(busy = false, terminal = terminal, actionError = null)
                }
                .onFailure { _state.value = _state.value.copy(busy = false, actionError = it.toUserMessage()) }
        }
    }

    fun openShift(openingCash: Double) {
        val current = _state.value
        val terminal = current.terminal ?: return
        if (current.busy) return
        _state.value = current.copy(busy = true, actionError = null)
        viewModelScope.launch {
            runCatching { repo.startShift(terminal.id, current.cashierId, openingCash) }
                .onSuccess { shift ->
                    store.saveShift(shift)
                    _state.value = _state.value.copy(busy = false, shift = shift, actionError = null, lastZReport = null)
                    refreshSummary()
                    autoFlush()
                }
                .onFailure { _state.value = _state.value.copy(busy = false, actionError = it.toUserMessage()) }
        }
    }

    /** La terminal se cambia sin borrar la cola: las ventas guardadas siguen ahi. */
    fun forgetTerminal() {
        store.clearTerminal()
        _state.value = _state.value.copy(terminal = null, shift = null, summary = null, actionError = null)
    }

    fun dismissActionError() {
        _state.value = _state.value.copy(actionError = null)
    }

    fun dismissZReport() {
        _state.value = _state.value.copy(lastZReport = null)
    }

    // ------------------------------------------------------------- caja

    fun refreshSummary() {
        val shift = _state.value.shift ?: return
        if (_state.value.summaryLoading) return
        _state.value = _state.value.copy(summaryLoading = true)
        viewModelScope.launch {
            runCatching { repo.summary(shift.id) }
                .onSuccess { _state.value = _state.value.copy(summaryLoading = false, summary = it, summaryError = null) }
                .onFailure {
                    _state.value = _state.value.copy(
                        summaryLoading = false,
                        summaryError = when {
                            it.isForbidden() -> "Tu cuenta no puede ver el corte de este turno."
                            it.isOffline() -> "Sin conexión: el resumen es el último que se pudo leer."
                            else -> it.toUserMessage()
                        },
                    )
                }
        }
    }

    fun cashDrop(amount: Double, note: String?, onDone: (String?) -> Unit) {
        val shift = _state.value.shift ?: return onDone("No hay turno abierto.")
        if (_state.value.busy) return
        _state.value = _state.value.copy(busy = true)
        viewModelScope.launch {
            val error = runCatching { repo.cashDrop(shift.id, _state.value.cashierId, amount, note) }
                .fold(onSuccess = { null }, onFailure = { it.toUserMessage() })
            _state.value = _state.value.copy(busy = false)
            if (error == null) refreshSummary()
            onDone(error)
        }
    }

    /**
     * Cierre Z. El PIN se verifica antes de tocar el turno: si esta mal, el
     * cajero corrige y vuelve a intentar con la caja todavia abierta.
     */
    fun closeShift(counted: Double, managerPin: String, onDone: (PosZReport?, String?) -> Unit) {
        val current = _state.value
        val shift = current.shift ?: return onDone(null, "No hay turno abierto.")
        if (current.busy) return
        if (current.pending > 0) return onDone(null, "Resuelve primero las ventas guardadas: con el turno cerrado el sistema ya no las acepta.")
        _state.value = current.copy(busy = true)
        viewModelScope.launch {
            if (managerPin.isNotBlank()) {
                val pinError = runCatching { repo.verifyManagerPin(managerPin, current.organizationId) }
                    .fold(onSuccess = { null }, onFailure = { it.toUserMessage() })
                if (pinError != null) {
                    _state.value = _state.value.copy(busy = false)
                    return@launch onDone(null, pinError)
                }
            }
            runCatching { repo.endShift(shift.id, current.cashierId, counted, managerPin) }
                .onSuccess { report ->
                    store.clearShift()
                    _state.value = _state.value.copy(busy = false, shift = null, summary = null, lastZReport = report)
                    onDone(report, null)
                }
                .onFailure {
                    _state.value = _state.value.copy(busy = false)
                    onDone(null, it.toUserMessage())
                }
        }
    }

    // ------------------------------------------------------------- sincronizacion

    fun retrySync(forzar: Boolean = true) {
        val terminal = _state.value.terminal ?: return
        if (_state.value.syncing) return
        _state.value = _state.value.copy(syncing = true, syncError = null)
        viewModelScope.launch {
            val outcome = runCatching { repo.flushPending(terminal.id, forzar) }
            _state.value = _state.value.copy(
                syncing = false,
                pendingSales = repo.pendingSales(),
                registradas = _state.value.registradas + outcome.getOrNull()?.registradas.orEmpty(),
                lastSyncAt = System.currentTimeMillis(),
                syncError = outcome.getOrNull()?.lastError ?: outcome.exceptionOrNull()?.toUserMessage(),
            )
            if ((outcome.getOrNull()?.sent ?: 0) > 0) refreshSummary()
        }
    }

    private fun autoFlush() {
        if (repo.pendingSales().none { !it.rejected }) return
        if (_state.value.terminal == null || !_state.value.online) return
        retrySync(forzar = false)
    }

    fun descartarVenta(id: String) {
        repo.descartar(id)
        _state.value = _state.value.copy(syncError = null)
    }

    /** Ya se imprimio (o se dejo para despues): sale del aviso. */
    fun quitarRegistradas(ids: Set<String>) {
        _state.value = _state.value.copy(registradas = _state.value.registradas.filterNot { it.orderId in ids })
    }

    // ------------------------------------------------------------- impresora

    /** Conectada o guardada: con una guardada se reconecta sola al imprimir. */
    fun hayImpresora(): Boolean = _state.value.printerConnected || store.printer() != null

    fun connectSavedPrinter() {
        val saved = store.printer() ?: return
        if (_state.value.printerConnected) return
        viewModelScope.launch { printer.connect(saved) }
    }

    fun setPaper(paper: PaperWidth) {
        store.savePaper(paper)
        _state.value = _state.value.copy(paper = paper)
    }

    fun printSale(sale: PosSale, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            val local = { repo.receiptDoc(sale, printContext(), issuedNow()) }
            val orderId = sale.orderId?.takeIf { !sale.pending }
            onDone(if (orderId == null) printDoc(local()) else printTickets(orderId, withReceipt = true) { local() })
        }
    }

    /** Reimpresion desde will call o desde un codigo leido con la camara. */
    fun printOrder(orderId: String, onDone: (String?) -> Unit) {
        val terminal = _state.value.terminal
        viewModelScope.launch {
            onDone(
                runCatching {
                    printTickets(orderId, withReceipt = false) {
                        repo.receiptDoc(repo.receipt(orderId, terminal?.id), printContext(), issuedNow())
                    }
                }.getOrElse { it.toUserMessage("No se pudo obtener el recibo.") },
            )
        }
    }

    fun printTest(onDone: (String?) -> Unit) {
        viewModelScope.launch {
            val local: suspend () -> Result<Unit> = {
                printer.printTest(_state.value.paper, _state.value.terminal?.name, issuedNow())
            }
            val device = store.printer()?.takeIf { it.isNetwork }
            onDone(
                if (device == null) send(local)
                else sendJob(printing.test(_state.value.organizationId, device), device) { send(local) },
            )
        }
    }

    /**
     * En una impresora de red los boletos los arma el servidor, en el lenguaje de esa impresora y con un
     * corte por persona. Si no contesta, el telefono imprime el recibo que sabe armar solo.
     */
    private suspend fun printTickets(orderId: String, withReceipt: Boolean, local: suspend () -> ReceiptDoc): String? {
        val device = store.printer()?.takeIf { it.isNetwork } ?: return printDoc(local())
        val job = printing.tickets(orderId, device, withReceipt)
        val error = sendJob(job, device) { printDoc(local()) }
        if (error == null && job is PrintJob.Ready) viewModelScope.launch { printing.confirm(orderId, device) }
        return error
    }

    private suspend fun sendJob(job: PrintJob, device: PrinterDevice, local: suspend () -> String?): String? = when (job) {
        is PrintJob.Ready -> send { printer.print(job.bytes) }
        is PrintJob.Rejected -> job.message
        PrintJob.Unavailable ->
            if (device.isEscPos) local()
            else "Esta impresora necesita internet para armar el boleto. Revisa la conexión e intenta de nuevo."
    }

    private suspend fun printDoc(doc: ReceiptDoc): String? = send { printer.printReceipt(doc, _state.value.paper) }

    /** Imprime y, si la impresora no estaba conectada, la conecta y repite una vez. */
    private suspend fun send(print: suspend () -> Result<Unit>): String? {
        val result = print()
        if (!needsReconnect(result)) return errorOf(result)
        return reconnect() ?: errorOf(print())
    }

    /** Reintenta con la impresora guardada; devuelve el error si tampoco pudo. */
    private suspend fun reconnect(): String? {
        val saved = store.printer()
            ?: return "No hay impresora conectada. Configúrala en la pestaña Ajustes."
        val connected = printer.connect(saved)
        return errorOf(connected)
    }

    private fun needsReconnect(result: Result<Unit>): Boolean =
        (result.exceptionOrNull() as? PrinterException)?.error is PrinterError.NotConnected

    private fun errorOf(result: Result<Unit>): String? = when {
        result.isSuccess -> null
        else -> (result.exceptionOrNull() as? PrinterException)?.error?.message
            ?: result.exceptionOrNull()?.message
            ?: "No se pudo imprimir."
    }

    private fun printContext(): PosPrintContext {
        val current = _state.value
        return PosPrintContext(
            brandName = current.brandName,
            eventTitle = current.eventTitle,
            eventDate = current.eventDate,
            venue = current.venue,
            terminalName = current.terminal?.name,
            cashierName = current.cashierName,
        )
    }

    private fun issuedNow(): String = formatEventDate(Instant.now().toString()).orEmpty()

    private companion object {
        const val CADA_CUANTO_INSISTE = 20_000L
    }
}
