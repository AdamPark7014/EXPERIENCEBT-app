package mx.experiencebt.mobile.ui.pos

import mx.experiencebt.mobile.ui.components.EbtAvatar
import android.app.Application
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.pos.PosRepository
import mx.experiencebt.mobile.core.pos.PosScanResult
import mx.experiencebt.mobile.core.pos.PosWillCallOrder
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtOffline
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatTime
import mx.experiencebt.mobile.ui.util.statusLabel
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.util.folio

data class PosTicketsUiState(
    val query: String = "",
    val loading: Boolean = false,
    val searched: Boolean = false,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val results: List<PosWillCallOrder> = emptyList(),
    val scanning: Boolean = false,
    val scanResult: PosScanResult? = null,
    val busyOrderId: String? = null,
    val message: String? = null,
    val messageIsError: Boolean = false,
)

/**
 * Will call y reimpresion.
 *
 * Dos caminos al mismo sitio: teclear lo que el cliente diga (nombre, correo,
 * folio o codigo) o leer el codigo del recibo con la camara. De ahi se entrega
 * el boleto o se vuelve a imprimir.
 */
class PosTicketsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PosRepository(app)
    private val _state = MutableStateFlow(PosTicketsUiState())
    val state: StateFlow<PosTicketsUiState> = _state.asStateFlow()

    fun setQuery(value: String) {
        _state.value = _state.value.copy(query = value)
    }

    fun search(eventId: String) {
        val query = _state.value.query.trim()
        if (query.length < 3) {
            _state.value = _state.value.copy(
                message = "Escribe al menos 3 caracteres para buscar.",
                messageIsError = true,
            )
            return
        }
        _state.value = _state.value.copy(loading = true, error = null, forbidden = false, offline = false, message = null)
        viewModelScope.launch {
            runCatching { repo.willCall(query, eventId) }
                .onSuccess {
                    _state.value = _state.value.copy(loading = false, results = it, searched = true, scanResult = null)
                }
                .onFailure {
                    _state.value = _state.value.copy(
                        loading = false,
                        searched = true,
                        results = emptyList(),
                        forbidden = it.isForbidden(),
                        offline = it.isOffline(),
                        error = if (it.isForbidden() || it.isOffline()) null else it.toUserMessage(),
                    )
                }
        }
    }

    fun openScanner() {
        _state.value = _state.value.copy(scanning = true, message = null, scanResult = null)
    }

    fun closeScanner() {
        _state.value = _state.value.copy(scanning = false)
    }

    fun onScanned(terminalId: String, code: String) {
        _state.value = _state.value.copy(scanning = false, loading = true, message = null, error = null)
        viewModelScope.launch {
            runCatching { repo.scan(terminalId, code) }
                .onSuccess { _state.value = _state.value.copy(loading = false, scanResult = it, results = emptyList(), searched = true) }
                .onFailure {
                    _state.value = _state.value.copy(
                        loading = false,
                        searched = true,
                        forbidden = it.isForbidden(),
                        offline = it.isOffline(),
                        error = if (it.isForbidden() || it.isOffline()) null else it.toUserMessage(),
                    )
                }
        }
    }

    fun fulfill(orderId: String, terminalId: String) {
        if (_state.value.busyOrderId != null) return
        _state.value = _state.value.copy(busyOrderId = orderId, message = null)
        viewModelScope.launch {
            runCatching { repo.fulfillWillCall(orderId, terminalId) }
                .onSuccess {
                    _state.value = _state.value.copy(
                        busyOrderId = null,
                        message = "Boletos marcados como entregados.",
                        messageIsError = false,
                        results = _state.value.results.map {
                            if (it.orderId == orderId && it.pickedUpAt == null) {
                                it.copy(pickedUpAt = java.time.Instant.now().toString())
                            } else {
                                it
                            }
                        },
                    )
                }
                .onFailure {
                    _state.value = _state.value.copy(
                        busyOrderId = null,
                        message = it.toUserMessage(),
                        messageIsError = true,
                    )
                }
        }
    }

    fun report(message: String, isError: Boolean) {
        _state.value = _state.value.copy(message = message, messageIsError = isError)
    }

    fun setBusy(orderId: String?) {
        _state.value = _state.value.copy(busyOrderId = orderId)
    }
}

@Composable
fun PosTicketsScreen(shift: PosShiftViewModel, modifier: Modifier = Modifier) {
    val vm: PosTicketsViewModel = viewModel()
    val state by vm.state.collectAsState()
    val shiftState by shift.state.collectAsState()
    val terminalId = shiftState.terminal?.id.orEmpty()

    if (state.scanning) {
        PosBarcodeScanner(
            title = "Leer código",
            hint = "Sirve el código del recibo o el del boleto.",
            onResult = { code -> vm.onScanned(terminalId, code) },
            onClose = vm::closeScanner,
            modifier = modifier,
        )
        return
    }

    Column(
        modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .columna(860.dp)
            .padding(EbtDimens.Gutter),
        verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
    ) {
        EbtSectionHeader("Entregar boletos", "Busca al comprador para entregar o reimprimir boletos ya vendidos.")

        EbtTextField(
            value = state.query,
            onValueChange = vm::setQuery,
            label = "Nombre, correo, folio o código",
            imeAction = ImeAction.Search,
            onImeAction = { vm.search(shiftState.eventId) },
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            EbtPrimaryButton(
                text = "Buscar",
                onClick = { vm.search(shiftState.eventId) },
                modifier = Modifier.weight(1f),
                loading = state.loading,
            )
            EbtSecondaryButton("Escanear", onClick = vm::openScanner, modifier = Modifier.weight(1f))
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

        when {
            state.loading && state.results.isEmpty() -> EbtLoading("Buscando…")
            state.forbidden -> EbtForbidden("las órdenes de este evento")
            state.offline -> EbtOffline(
                pending = shiftState.pending,
                onRetry = { vm.search(shiftState.eventId) },
            )
            state.error != null -> EbtError(state.error!!, onRetry = { vm.search(shiftState.eventId) })
            state.scanResult != null -> ScanResultCard(
                result = state.scanResult!!,
                busy = state.busyOrderId != null,
                onPrint = { orderId -> printOrder(shift, vm, orderId) },
                onDeliver = { orderId -> vm.fulfill(orderId, terminalId) },
            )
            state.results.isNotEmpty() -> state.results.forEach { order ->
                WillCallCard(
                    order = order,
                    busy = state.busyOrderId == order.orderId,
                    onPrint = { printOrder(shift, vm, order.orderId) },
                    onDeliver = { vm.fulfill(order.orderId, terminalId) },
                )
            }
            state.searched -> EbtEmpty(
                title = "Sin resultados",
                body = "No hay órdenes que coincidan con lo que escribiste. Prueba con el folio completo o el correo.",
            )
            else -> EbtEmpty(
                title = "Busca al comprador",
                body = "Escribe su nombre, correo, folio o el código del boleto. También puedes leer el código del recibo con la cámara.",
            )
        }
    }
}

private fun printOrder(shift: PosShiftViewModel, vm: PosTicketsViewModel, orderId: String) {
    vm.setBusy(orderId)
    shift.printOrder(orderId) { error ->
        vm.setBusy(null)
        vm.report(error ?: "Reimpresión enviada a la impresora.", error != null)
    }
}

@Composable
private fun WillCallCard(
    order: PosWillCallOrder,
    busy: Boolean,
    onPrint: () -> Unit,
    onDeliver: () -> Unit,
) {
    EbtCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            EbtAvatar(order.buyerName.orEmpty())
            Column(Modifier.weight(1f).padding(horizontal = EbtDimens.Gap)) {
                Text(
                    order.buyerName?.takeIf { it.isNotBlank() } ?: "Sin nombre",
                    style = MaterialTheme.typography.titleMedium,
                    color = EbtColors.Paper,
                )
                order.buyerEmail?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                }
                order.publicId?.let {
                    Text("Folio ${folio(it)}", style = MaterialTheme.typography.labelSmall, color = EbtColors.Faint)
                }
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(formatMoney(order.total), style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                Text(
                    if (order.tickets.size == 1) "1 boleto" else "${order.tickets.size} boletos",
                    style = MaterialTheme.typography.labelSmall,
                    color = EbtColors.Faint,
                )
            }
        }
        Spacer(Modifier.height(EbtDimens.GapSmall))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            if (order.delivered) {
                EbtChip("Entregado ${formatTime(order.pickedUpAt).orEmpty()}".trim(), EbtTone.Success)
            } else {
                EbtChip("Sin entregar", EbtTone.Warning)
            }
            order.channel?.let { EbtChip(it, EbtTone.Neutral) }
        }
        if (order.tickets.isNotEmpty()) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            order.tickets.take(6).forEach { ticket ->
                Text(
                    listOfNotNull(ticket.code, ticket.seatInfo, ticket.status?.let { statusLabel(it) }).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                )
            }
            if (order.tickets.size > 6) {
                Text(
                    "y ${order.tickets.size - 6} más",
                    style = MaterialTheme.typography.labelSmall,
                    color = EbtColors.Faint,
                )
            }
        }
        Spacer(Modifier.height(EbtDimens.Gap))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            EbtPrimaryButton(
                text = if (order.delivered) "Entregado" else "Entregar",
                onClick = onDeliver,
                modifier = Modifier.weight(1f),
                enabled = !order.delivered && !busy,
                loading = busy,
            )
            EbtSecondaryButton("Reimprimir", onClick = onPrint, modifier = Modifier.weight(1f), enabled = !busy)
        }
    }
}

@Composable
private fun ScanResultCard(
    result: PosScanResult,
    busy: Boolean,
    onPrint: (String) -> Unit,
    onDeliver: (String) -> Unit,
) {
    EbtCard {
        EbtEyebrow("Código leído")
        Spacer(Modifier.height(4.dp))
        Text(
            result.eventTitle?.takeIf { it.isNotBlank() } ?: "Boleto",
            style = MaterialTheme.typography.titleMedium,
            color = EbtColors.Paper,
        )
        result.seatInfo?.let {
            Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
        Spacer(Modifier.height(EbtDimens.GapSmall))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            EbtChip(
                if (result.valid) "Válido" else statusLabel(result.status),
                if (result.valid) EbtTone.Success else EbtTone.Warning,
            )
            result.publicId?.let { EbtChip("Folio ${folio(it)}", EbtTone.Neutral) }
        }
        if (result.total != null) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(
                "Total de la orden: ${formatMoney(result.total)}",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Muted,
            )
        }
        Spacer(Modifier.height(EbtDimens.Gap))
        val orderId = result.orderId
        if (orderId.isNullOrBlank()) {
            Text(
                "Este código no está ligado a una orden, así que no hay recibo que reimprimir.",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Faint,
            )
        } else {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                EbtPrimaryButton(
                    text = "Reimprimir",
                    onClick = { onPrint(orderId) },
                    modifier = Modifier.weight(1f),
                    loading = busy,
                )
                EbtSecondaryButton(
                    "Entregar",
                    onClick = { onDeliver(orderId) },
                    modifier = Modifier.weight(1f),
                    enabled = !busy,
                )
            }
        }
    }
}
