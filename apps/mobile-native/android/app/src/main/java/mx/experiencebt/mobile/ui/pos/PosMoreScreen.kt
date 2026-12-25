package mx.experiencebt.mobile.ui.pos

import mx.experiencebt.mobile.EbtVerPublico
import mx.experiencebt.mobile.ui.components.EbtSelectedButton
import android.app.Application
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.pos.PosSessionStore
import mx.experiencebt.mobile.core.print.BluetoothPrinter
import mx.experiencebt.mobile.core.print.PaperWidth
import mx.experiencebt.mobile.core.print.PrinterDevice
import mx.experiencebt.mobile.core.print.PrinterException
import mx.experiencebt.mobile.core.print.PrinterState
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.components.columna

data class PosMoreUiState(
    val searching: Boolean = false,
    val devices: List<PrinterDevice> = emptyList(),
    val busyAddress: String? = null,
    val printing: Boolean = false,
    val message: String? = null,
    val messageIsError: Boolean = false,
)

/**
 * Impresora, terminal y cuenta.
 *
 * El emparejado y la conexion viven aqui y no en la venta: se configuran una
 * vez por dispositivo y despues la impresora se reconecta sola al imprimir.
 */
class PosMoreViewModel(app: Application) : AndroidViewModel(app) {

    private val printer = BluetoothPrinter.get(app)
    private val store = PosSessionStore.get(app)

    private val _state = MutableStateFlow(PosMoreUiState())
    val state: StateFlow<PosMoreUiState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            printer.devices.collect { _state.value = _state.value.copy(devices = it) }
        }
    }

    fun discover() {
        if (_state.value.searching) return
        _state.value = _state.value.copy(searching = true, message = null)
        viewModelScope.launch {
            val result = printer.discover()
            _state.value = _state.value.copy(
                searching = false,
                message = errorOf(result.exceptionOrNull())
                    ?: "Se encontraron ${result.getOrNull()?.size ?: 0} impresoras.",
                messageIsError = result.isFailure,
            )
        }
    }

    fun pair(device: PrinterDevice) {
        if (_state.value.busyAddress != null) return
        _state.value = _state.value.copy(busyAddress = device.address, message = null)
        viewModelScope.launch {
            val result = printer.pair(device)
            _state.value = _state.value.copy(
                busyAddress = null,
                message = errorOf(result.exceptionOrNull()) ?: "Impresora emparejada.",
                messageIsError = result.isFailure,
            )
        }
    }

    fun connect(device: PrinterDevice) {
        if (_state.value.busyAddress != null) return
        _state.value = _state.value.copy(busyAddress = device.address, message = null)
        viewModelScope.launch {
            val result = printer.connect(device)
            if (result.isSuccess) store.savePrinter(device)
            _state.value = _state.value.copy(
                busyAddress = null,
                message = errorOf(result.exceptionOrNull()) ?: "Impresora conectada y guardada.",
                messageIsError = result.isFailure,
            )
        }
    }

    fun disconnect() {
        printer.disconnect()
        _state.value = _state.value.copy(message = "Impresora desconectada.", messageIsError = false)
    }

    /** Olvidar la impresora: el siguiente recibo no intentara reconectar sola. */
    fun forget() {
        printer.disconnect()
        store.savePrinter(null)
        _state.value = _state.value.copy(message = "Impresora olvidada en este dispositivo.", messageIsError = false)
    }

    fun startPrinting() {
        _state.value = _state.value.copy(printing = true, message = null)
    }

    fun finishPrinting(error: String?) {
        _state.value = _state.value.copy(
            printing = false,
            message = error ?: "Prueba enviada a la impresora.",
            messageIsError = error != null,
        )
    }

    fun report(message: String, isError: Boolean) {
        _state.value = _state.value.copy(message = message, messageIsError = isError)
    }

    private fun errorOf(error: Throwable?): String? = when (error) {
        null -> null
        is PrinterException -> error.error.message
        else -> error.message ?: "No se pudo completar la operación con la impresora."
    }
}

@Composable
fun PosMoreScreen(
    shift: PosShiftViewModel,
    onExit: () -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val vm: PosMoreViewModel = viewModel()
    val state by vm.state.collectAsState()
    val shiftState by shift.state.collectAsState()
    var confirmTerminal by remember { mutableStateOf(false) }
    var confirmLogout by remember { mutableStateOf(false) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { grants ->
        if (grants.values.all { it }) vm.discover() else vm.report("Sin permiso de Bluetooth no se puede buscar la impresora.", true)
    }

    Column(
        modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .columna(860.dp)
            .padding(EbtDimens.Gutter),
        verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
    ) {
        // ------------------------------------------------------ impresora
        EbtSectionHeader("Impresora", "Bluetooth térmica de 58 o 80 mm.")

        EbtCard {
            val connected = shiftState.printer as? PrinterState.Connected
            EbtEyebrow("Estado")
            Spacer(Modifier.height(4.dp))
            Text(
                connected?.device?.name ?: printerStateLabel(shiftState.printer),
                style = MaterialTheme.typography.titleMedium,
                color = if (connected != null) EbtColors.Paper else EbtColors.Muted,
            )
            if (connected != null) {
                Text(connected.device.address, style = MaterialTheme.typography.labelSmall, color = EbtColors.Faint)
            }
            Spacer(Modifier.height(EbtDimens.Gap))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                EbtPrimaryButton(
                    text = "Buscar",
                    onClick = {
                        val permissions = BluetoothPrinter.runtimePermissions()
                        if (permissions.isEmpty()) vm.discover() else permissionLauncher.launch(permissions)
                    },
                    modifier = Modifier.weight(1f),
                    loading = state.searching,
                )
                EbtSecondaryButton(
                    "Imprimir prueba",
                    onClick = {
                        vm.startPrinting()
                        shift.printTest { error -> vm.finishPrinting(error) }
                    },
                    modifier = Modifier.weight(1f),
                    enabled = !state.printing,
                )
            }
            if (connected != null) {
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                    EbtSecondaryButton("Desconectar", onClick = vm::disconnect, modifier = Modifier.weight(1f))
                    EbtSecondaryButton("Olvidar", onClick = vm::forget, modifier = Modifier.weight(1f))
                }
            }
        }

        if (state.message != null) {
            EbtCard {
                Text(
                    state.message!!,
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (state.messageIsError) EbtColors.Danger else EbtColors.Success,
                )
            }
        }

        if (state.devices.isNotEmpty()) {
            EbtCard(padding = 0.dp) {
                state.devices.forEachIndexed { index, device ->
                    if (index > 0) EbtDivider()
                    val busy = state.busyAddress == device.address
                    EbtRow(
                        title = device.name,
                        subtitle = device.address,
                        meta = if (device.paired) "Emparejada" else "Sin emparejar",
                        trailing = {
                            if (device.paired) {
                                EbtSecondaryButton("Conectar", onClick = { vm.connect(device) }, enabled = !busy)
                            } else {
                                EbtSecondaryButton("Emparejar", onClick = { vm.pair(device) }, enabled = !busy)
                            }
                        },
                    )
                }
            }
        }

        EbtCard {
            EbtEyebrow("Ancho del papel")
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                PaperWidth.entries.forEach { paper ->
                    val selected = shiftState.paper == paper
                    if (selected) EbtSelectedButton(paper.label, { shift.setPaper(paper) }, Modifier.weight(1f))
                    else EbtSecondaryButton(paper.label, { shift.setPaper(paper) }, Modifier.weight(1f))
                }
            }
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(
                "Elige el ancho del rollo que tiene puesto tu impresora.",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Faint,
            )
        }

        // ------------------------------------------------------ terminal
        EbtSectionHeader("Terminal", "Este dispositivo dentro de la organización.")
        EbtCard {
            Text(
                shiftState.terminal?.name.orEmpty().ifBlank { "Sin terminal" },
                style = MaterialTheme.typography.titleMedium,
                color = EbtColors.Paper,
            )
            Text(
                shiftState.terminal?.location.orEmpty(),
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Muted,
            )
            Spacer(Modifier.height(EbtDimens.GapSmall))
            EbtChip(shiftState.brandName, EbtTone.Neutral)
            Spacer(Modifier.height(EbtDimens.Gap))
            if (!confirmTerminal) {
                EbtSecondaryButton(
                    "Cambiar de terminal",
                    onClick = { confirmTerminal = true },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !shiftState.hasShift,
                )
                if (shiftState.hasShift) {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Cierra el turno antes de cambiar de terminal.",
                        style = MaterialTheme.typography.labelSmall,
                        color = EbtColors.Faint,
                    )
                }
            } else {
                Text(
                    "Se borrará la terminal guardada en este dispositivo y se pedirá darla de alta otra vez. Las ventas guardadas sin conexión no se pierden.",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Warning,
                )
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                    EbtDangerButton(
                        text = "Sí, cambiar",
                        onClick = {
                            confirmTerminal = false
                            shift.forgetTerminal()
                        },
                        modifier = Modifier.weight(1f),
                    )
                    EbtSecondaryButton("Cancelar", onClick = { confirmTerminal = false }, modifier = Modifier.weight(1f))
                }
            }
        }

        // ------------------------------------------------------ cuenta
        EbtSectionHeader("Tu cuenta")
        EbtCard {
            Text(
                shiftState.cashierName.ifBlank { "Cajero" },
                style = MaterialTheme.typography.titleMedium,
                color = EbtColors.Paper,
            )
            if (shiftState.cashierEmail.isNotBlank()) {
                Text(shiftState.cashierEmail, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            }
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                if (shiftState.cashierRole.isNotBlank()) EbtChip(shiftState.cashierRole, EbtTone.Neutral)
                EbtChip(if (shiftState.online) "En línea" else "Sin conexión", if (shiftState.online) EbtTone.Success else EbtTone.Warning)
            }
        }

        EbtSecondaryButton("Salir de taquilla", onClick = onExit, modifier = Modifier.fillMaxWidth())
        EbtVerPublico()

        if (!confirmLogout) {
            EbtDangerButton("Cerrar sesión", onClick = { confirmLogout = true }, modifier = Modifier.fillMaxWidth())
        } else {
            EbtCard {
                Text(
                    if (shiftState.pending > 0) {
                        "Hay ${shiftState.pending} ventas sin sincronizar. Quedan guardadas en el equipo, pero solo se envían con la sesión iniciada."
                    } else {
                        "Se cerrará la sesión en este dispositivo. El turno abierto no se cierra solo."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Warning,
                )
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                    EbtDangerButton("Sí, salir", onClick = onLogout, modifier = Modifier.weight(1f))
                    EbtSecondaryButton("Cancelar", onClick = { confirmLogout = false }, modifier = Modifier.weight(1f))
                }
            }
        }
        Spacer(Modifier.height(EbtDimens.Gutter))
    }
}

private fun printerStateLabel(state: PrinterState): String = when (state) {
    is PrinterState.Connected -> state.device.name
    is PrinterState.Connecting -> "Conectando…"
    is PrinterState.Pairing -> "Emparejando…"
    PrinterState.Scanning -> "Buscando impresoras…"
    is PrinterState.Failed -> state.error.message
    PrinterState.Idle -> "Sin impresora conectada"
}
