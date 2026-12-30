package mx.experiencebt.mobile.ui.pos

import mx.experiencebt.mobile.EbtVerPublico
import mx.experiencebt.mobile.ui.components.EbtSegmentos
import android.app.Application
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.pos.PosSessionStore
import mx.experiencebt.mobile.core.model.PrinterProfile
import mx.experiencebt.mobile.core.print.BluetoothPrinter
import mx.experiencebt.mobile.core.print.NetworkAddress
import mx.experiencebt.mobile.core.print.PaperWidth
import mx.experiencebt.mobile.core.print.PrinterDevice
import mx.experiencebt.mobile.core.print.PrinterException
import mx.experiencebt.mobile.core.print.PrinterHub
import mx.experiencebt.mobile.core.print.PrinterState
import mx.experiencebt.mobile.core.print.PrintingRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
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
    /** Wi-Fi o Bluetooth: qué impresoras se buscan y se enseñan. */
    val wifi: Boolean = true,
    val profiles: List<PrinterProfile> = PrinterProfile.BASICOS,
    /** Las de red que ya dio de alta otro equipo de la organización. */
    val shared: List<PrinterDevice> = emptyList(),
    /** Alta de una impresora de red; `null` = hoja cerrada. */
    val draft: PrinterDraft? = null,
)

/** Lo que se está escribiendo en la hoja de alta. */
data class PrinterDraft(
    val host: String = "",
    val name: String = "",
    val profileId: String = PrinterProfile.BASICOS.first().id,
    val saving: Boolean = false,
    val error: String? = null,
) {
    val hostValid: Boolean get() = NetworkAddress.isLocalIp(host.trim())
}

/**
 * Impresora, terminal y cuenta.
 *
 * El emparejado y la conexion viven aqui y no en la venta: se configuran una
 * vez por dispositivo y despues la impresora se reconecta sola al imprimir.
 */
class PosMoreViewModel(app: Application) : AndroidViewModel(app) {

    private val printer = PrinterHub.get(app)
    private val printing = PrintingRepository()
    private val store = PosSessionStore.get(app)

    private val _state = MutableStateFlow(PosMoreUiState(wifi = store.printer()?.isNetwork ?: true))
    val state: StateFlow<PosMoreUiState> = _state.asStateFlow()

    private var devicesJob: Job? = null
    private var organizationId: String? = null

    init {
        watchDevices()
    }

    private val channel get() = if (_state.value.wifi) printer.network else printer.bluetooth

    private fun watchDevices() {
        devicesJob?.cancel()
        devicesJob = viewModelScope.launch {
            channel.devices.collect { _state.value = _state.value.copy(devices = it) }
        }
    }

    fun setWifi(wifi: Boolean) {
        if (wifi == _state.value.wifi || _state.value.searching) return
        _state.value = _state.value.copy(wifi = wifi, message = null)
        watchDevices()
    }

    /** Tipos de impresora y las que ya estan dadas de alta; sin internet quedan los dos genericos. */
    fun loadShared(organizationId: String?) {
        this.organizationId = organizationId
        viewModelScope.launch {
            val profiles = printing.profiles()
            _state.value = _state.value.copy(profiles = profiles, shared = printing.saved(organizationId, profiles))
        }
    }

    fun discover() {
        if (_state.value.searching) return
        _state.value = _state.value.copy(searching = true, message = null)
        viewModelScope.launch {
            val result = channel.discover()
            val count = result.getOrNull()?.size ?: 0
            _state.value = _state.value.copy(
                searching = false,
                message = errorOf(result.exceptionOrNull())
                    ?: if (count == 1) "Se encontró 1 impresora." else "Se encontraron $count impresoras.",
                messageIsError = result.isFailure,
            )
        }
    }

    /** Abre el alta: vacia para escribir la direccion, o con la de una impresora encontrada. */
    fun startDraft(device: PrinterDevice? = null) {
        val host = device?.let { NetworkAddress.parse(it.address)?.host }.orEmpty()
        _state.value = _state.value.copy(draft = PrinterDraft(host = host), message = null)
    }

    fun editDraft(draft: PrinterDraft?) {
        _state.value = _state.value.copy(draft = draft?.copy(error = null))
    }

    /** Se guarda solo si la impresora contesta; luego se comparte con los demas equipos. */
    fun saveDraft() {
        val draft = _state.value.draft ?: return
        val profile = _state.value.profiles.firstOrNull { it.id == draft.profileId } ?: return
        if (draft.saving || !draft.hostValid) return
        val host = draft.host.trim()
        val device = PrinterDevice(
            address = NetworkAddress(host).toString(),
            name = draft.name.trim().ifBlank { "Impresora $host" },
            paired = true,
            profile = profile,
        )
        _state.value = _state.value.copy(draft = draft.copy(saving = true, error = null))
        viewModelScope.launch {
            val result = printer.connect(device)
            if (result.isFailure) {
                _state.value = _state.value.copy(draft = draft.copy(error = errorOf(result.exceptionOrNull())))
                return@launch
            }
            store.savePrinter(device)
            val shared = printing.share(organizationId, device)
            store.savePrinter(shared)
            _state.value = _state.value.copy(
                draft = null,
                shared = _state.value.shared.filter { it.address != shared.address } + shared,
                message = if (shared.serverId != null) {
                    "Impresora lista. Los demás equipos de la taquilla ya la pueden usar."
                } else {
                    "Impresora lista en este equipo."
                },
                messageIsError = false,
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
    LaunchedEffect(shiftState.organizationId) { vm.loadShared(shiftState.organizationId) }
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
        EbtSectionHeader("Impresora", "Imprime los boletos desde este equipo, sin computadora.")

        EbtSegmentos(
            listOf("wifi" to "Wi-Fi", "bluetooth" to "Bluetooth"),
            if (state.wifi) "wifi" else "bluetooth",
            { vm.setWifi(it == "wifi") },
            enabled = !state.searching,
        )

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
                Text(
                    printerDetail(connected.device),
                    style = MaterialTheme.typography.labelSmall,
                    color = EbtColors.Faint,
                )
            }
            Spacer(Modifier.height(EbtDimens.Gap))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                EbtPrimaryButton(
                    text = "Buscar",
                    onClick = {
                        val permissions = if (state.wifi) emptyArray() else BluetoothPrinter.runtimePermissions()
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
            if (state.wifi) {
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Text(
                    "El teléfono y la impresora van en el mismo Wi-Fi.",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Faint,
                )
                EbtTextButton("Escribir la dirección de la impresora", onClick = { vm.startDraft() })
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

        if (state.wifi) {
            val known = state.shared.map { it.address }
            PrinterList(state.shared, state.busyAddress, "Usar") { vm.connect(it) }
            PrinterList(state.devices.filter { it.address !in known }, state.busyAddress, "Configurar") { vm.startDraft(it) }
        } else {
            PrinterList(state.devices, state.busyAddress, null) { if (it.paired) vm.connect(it) else vm.pair(it) }
            EbtCard {
                EbtEyebrow("Ancho del papel")
                Spacer(Modifier.height(EbtDimens.GapSmall))
                EbtSegmentos(PaperWidth.entries.map { it.name to it.label }, shiftState.paper.name, { shift.setPaper(PaperWidth.valueOf(it)) })
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Text(
                    "Elige el ancho del rollo que tiene puesto tu impresora.",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Faint,
                )
            }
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
                        "Quedan ventas guardadas sin enviar (${shiftState.pending}). Siguen en este teléfono, pero solo se envían con la sesión iniciada."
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

    state.draft?.let { draft ->
        PrinterSheet(draft, state.profiles, onChange = vm::editDraft, onSave = vm::saveDraft)
    }
}

/** `action` nulo: Bluetooth, donde depende de si ya está emparejada. */
@Composable
private fun PrinterList(devices: List<PrinterDevice>, busyAddress: String?, action: String?, onPick: (PrinterDevice) -> Unit) {
    if (devices.isEmpty()) return
    EbtCard(padding = 0.dp) {
        devices.forEachIndexed { index, device ->
            if (index > 0) EbtDivider()
            EbtRow(
                title = device.name,
                subtitle = printerDetail(device),
                meta = if (action != null) null else if (device.paired) "Emparejada" else "Sin emparejar",
                trailing = {
                    EbtSecondaryButton(
                        action ?: if (device.paired) "Conectar" else "Emparejar",
                        onClick = { onPick(device) },
                        enabled = busyAddress != device.address,
                    )
                },
            )
        }
    }
}

@Composable
private fun PrinterSheet(
    draft: PrinterDraft,
    profiles: List<PrinterProfile>,
    onChange: (PrinterDraft?) -> Unit,
    onSave: () -> Unit,
) {
    EbtHoja(
        titulo = "Impresora por Wi-Fi",
        accion = "Conectar y guardar",
        onAccion = onSave,
        onCerrar = { onChange(null) },
        activa = draft.hostValid,
        cargando = draft.saving,
    ) {
        EbtTextField(
            draft.host,
            { onChange(draft.copy(host = it)) },
            "Dirección IP",
            error = draft.error,
            hint = "Viene en la hoja que imprime al encenderla con el botón de avance apretado. Ejemplo: 192.168.1.50",
            enabled = !draft.saving,
            keyboardType = KeyboardType.Decimal,
        )
        Spacer(Modifier.height(EbtDimens.GapSmall))
        EbtTextField(
            draft.name,
            { onChange(draft.copy(name = it.take(80))) },
            "Nombre (opcional)",
            hint = "Por ejemplo: Taquilla norte",
            enabled = !draft.saving,
            imeAction = ImeAction.Done,
        )
        Spacer(Modifier.height(EbtDimens.Gap))
        EbtEyebrow("Tipo de impresora")
        Column(Modifier.selectableGroup()) {
            profiles.forEach { profile ->
                val selected = profile.id == draft.profileId
                Row(
                    Modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch)
                        .selectable(selected, enabled = !draft.saving, role = Role.RadioButton) { onChange(draft.copy(profileId = profile.id)) },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                ) {
                    RadioButton(
                        selected,
                        onClick = null,
                        colors = RadioButtonDefaults.colors(selectedColor = EbtColors.Silver, unselectedColor = EbtColors.Muted),
                    )
                    Text(profile.name, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper)
                }
            }
        }
    }
}

private fun printerDetail(device: PrinterDevice): String =
    listOfNotNull(NetworkAddress.parse(device.address)?.host ?: device.address, device.profile?.name).joinToString(" · ")

private fun printerStateLabel(state: PrinterState): String = when (state) {
    is PrinterState.Connected -> state.device.name
    is PrinterState.Connecting -> "Conectando…"
    is PrinterState.Pairing -> "Emparejando…"
    PrinterState.Scanning -> "Buscando impresoras…"
    is PrinterState.Failed -> state.error.message
    PrinterState.Idle -> "Sin impresora conectada"
}
