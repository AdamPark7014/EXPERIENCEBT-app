package mx.experiencebt.mobile.ui.pos

import mx.experiencebt.mobile.ui.components.EbtAvatar
import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.pos.PosAnulable
import mx.experiencebt.mobile.core.pos.PosPayment
import mx.experiencebt.mobile.core.pos.PosRecentSale
import mx.experiencebt.mobile.core.pos.PosRepository
import mx.experiencebt.mobile.core.pos.PosScanResult
import mx.experiencebt.mobile.core.pos.PosWillCallOrder
import mx.experiencebt.mobile.core.pos.ordenVigente
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtTextButton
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
import mx.experiencebt.mobile.ui.event.channelLabel
import mx.experiencebt.mobile.ui.util.formatDayShort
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
    /** La compra de la que habla el aviso: se pinta en su tarjeta, junto al boton que se toco. */
    val messageOrderId: String? = null,
    /** Venta que se va a anular; null = hoja cerrada. */
    val anular: PosAnulable? = null,
    val anulando: Boolean = false,
    val anularError: String? = null,
)

/**
 * Will call, reimpresion y anulacion.
 *
 * Dos caminos al mismo sitio: teclear lo que el cliente diga (nombre, correo,
 * folio o codigo) o leer el codigo del recibo con la camara. De ahi se entrega
 * el boleto, se vuelve a imprimir o se anula la venta.
 */
class PosTicketsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PosRepository(app)
    private val _state = MutableStateFlow(PosTicketsUiState())
    val state: StateFlow<PosTicketsUiState> = _state.asStateFlow()

    /** Borrar lo escrito regresa a las ultimas ventas. */
    fun setQuery(value: String) {
        _state.value = if (value.isBlank()) PosTicketsUiState() else _state.value.copy(query = value)
    }

    fun search(organizationId: String?) = buscar(_state.value.query.trim(), organizationId)

    /** Una de las ultimas ventas: en el campo se ve el folio corto y se busca por el completo. */
    fun abrirVenta(venta: PosRecentSale, organizationId: String?) {
        val publico = venta.publicId ?: return
        _state.value = _state.value.copy(query = folio(publico))
        buscar(publico, organizationId)
    }

    private fun buscar(query: String, organizationId: String?) {
        if (query.length < 3) {
            _state.value = _state.value.copy(message = "Escribe al menos 3 caracteres para buscar.", messageIsError = true, messageOrderId = null)
            return
        }
        limpiar(loading = true)
        viewModelScope.launch {
            runCatching { repo.willCall(query, organizationId) }
                .onSuccess { _state.value = _state.value.copy(loading = false, results = it, searched = true, scanResult = null) }
                .onFailure(::fallo)
        }
    }

    private fun limpiar(loading: Boolean) {
        _state.value = _state.value.copy(loading = loading, scanning = false, error = null, forbidden = false, offline = false, message = null)
    }

    private fun fallo(e: Throwable) {
        _state.value = _state.value.copy(
            loading = false,
            searched = true,
            results = emptyList(),
            scanResult = null,
            forbidden = e.isForbidden(),
            offline = e.isOffline(),
            error = if (e.isForbidden() || e.isOffline()) null else e.toUserMessage(),
        )
    }

    fun openScanner() {
        _state.value = _state.value.copy(scanning = true, message = null, scanResult = null)
    }

    fun closeScanner() {
        _state.value = _state.value.copy(scanning = false)
    }

    fun onScanned(terminalId: String, code: String) {
        limpiar(loading = true)
        viewModelScope.launch {
            runCatching { repo.scan(terminalId, code) }
                .onSuccess { _state.value = _state.value.copy(loading = false, scanResult = it, results = emptyList(), searched = true) }
                .onFailure(::fallo)
        }
    }

    /** Registra la entrega y luego imprime: antes de eso la puerta no acepta el papel. [imprimir] null: sin impresora. */
    fun entregar(orderId: String, cashierId: String, terminalId: String, imprimir: ((onDone: (String?) -> Unit) -> Unit)?) {
        if (_state.value.busyOrderId != null) return
        _state.value = _state.value.copy(busyOrderId = orderId, message = null)
        viewModelScope.launch {
            runCatching { repo.fulfillWillCall(orderId, cashierId, terminalId) }
                .onSuccess { entrega ->
                    val cuando = entrega.pickedUpAt ?: java.time.Instant.now().toString()
                    val s = _state.value
                    _state.value = s.copy(
                        results = s.results.map { if (it.orderId == orderId) it.copy(pickedUpAt = cuando) else it },
                        scanResult = s.scanResult?.let { if (it.orderId == orderId) it.copy(pickedUpAt = cuando) else it },
                    )
                    if (entrega.yaEntregada) {
                        setBusy(null)
                        report("Esta compra ya se había entregado${fechaDeEntrega(cuando)?.let { " el $it" }.orEmpty()}. No se imprimió.", isError = true, orderId)
                    } else if (imprimir == null) {
                        setBusy(null)
                        report("Entrega registrada.", isError = false, orderId)
                    } else {
                        imprimir { error ->
                            setBusy(null)
                            report(if (error == null) "Entrega registrada e impresa." else "Entrega registrada, pero no se imprimió. $error Usa Reimprimir.", error != null, orderId)
                        }
                    }
                }
                .onFailure {
                    setBusy(null)
                    report(it.toUserMessage(), isError = true, orderId)
                }
        }
    }

    fun pedirAnular(venta: PosAnulable?) {
        if (_state.value.anulando) return
        _state.value = _state.value.copy(anular = venta, anularError = null)
    }

    fun anular(sessionId: String, cashierId: String, pin: String, onHecho: () -> Unit) {
        val venta = _state.value.anular ?: return
        if (_state.value.anulando) return
        _state.value = _state.value.copy(anulando = true, anularError = null)
        viewModelScope.launch {
            runCatching { repo.anular(venta.orderId, sessionId, cashierId, pin) }
                .onSuccess {
                    val s = _state.value
                    _state.value = s.copy(
                        anulando = false,
                        anular = null,
                        results = s.results.map { if (it.orderId == venta.orderId) it.copy(orderStatus = "REFUNDED") else it },
                        scanResult = s.scanResult?.let { if (it.orderId == venta.orderId) it.copy(orderStatus = "REFUNDED", valid = false, status = "REFUNDED") else it },
                    )
                    report("Venta anulada. ${venta.devolucion(formatMoney(venta.total))}", isError = false, venta.orderId)
                    onHecho()
                }
                .onFailure { _state.value = _state.value.copy(anulando = false, anularError = it.toUserMessage()) }
        }
    }

    fun report(message: String, isError: Boolean, orderId: String? = null) {
        _state.value = _state.value.copy(message = message, messageIsError = isError, messageOrderId = orderId)
    }

    fun setBusy(orderId: String?) {
        _state.value = _state.value.copy(busyOrderId = orderId)
    }
}

@Composable
fun PosTicketsScreen(shift: PosShiftViewModel, onImpresora: () -> Unit, modifier: Modifier = Modifier) {
    val vm: PosTicketsViewModel = viewModel()
    val state by vm.state.collectAsState()
    val shiftState by shift.state.collectAsState()
    val terminalId = shiftState.terminal?.id.orEmpty()
    val org = shiftState.organizationId
    val teclado = LocalSoftwareKeyboardController.current
    val conImpresora = shift.hayImpresora()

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

    val acciones = AccionesDeVenta(
        conImpresora = conImpresora,
        aviso = state.message?.let { Triple(state.messageOrderId, it, state.messageIsError) },
        onPrint = { printOrder(shift, vm, it) },
        onDeliver = { orderId ->
            vm.entregar(orderId, shiftState.cashierId, terminalId, if (conImpresora) { listo -> shift.printOrder(orderId, listo) } else null)
        },
        onAnular = vm::pedirAnular,
    )

    Column(
        modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .columna(860.dp)
            .padding(EbtDimens.Gutter),
        verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
    ) {
        EbtSectionHeader("Entregar boletos", "Busca una compra para entregar, reimprimir o anular.")

        EbtTextField(
            value = state.query,
            onValueChange = vm::setQuery,
            label = "Nombre, correo, folio o código",
            imeAction = ImeAction.Search,
            onImeAction = { teclado?.hide(); vm.search(org) },
            trailing = if (state.query.isEmpty()) null else {
                { IconButton(onClick = { vm.setQuery("") }) { Icon(Icons.Outlined.Close, contentDescription = "Limpiar búsqueda", tint = EbtColors.Muted) } }
            },
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            EbtPrimaryButton(
                text = "Buscar",
                onClick = { teclado?.hide(); vm.search(org) },
                modifier = Modifier.weight(1f),
                loading = state.loading,
            )
            EbtSecondaryButton("Escanear", onClick = vm::openScanner, modifier = Modifier.weight(1f))
        }

        if (state.message != null && state.messageOrderId == null) {
            Aviso(state.message!!, state.messageIsError)
        }
        if (!conImpresora && (state.results.isNotEmpty() || state.scanResult != null)) {
            EbtCard {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                    Column(Modifier.weight(1f)) {
                        Text("Sin impresora conectada", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                        Text("Puedes registrar la entrega sin imprimir.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                    }
                    EbtTextButton("Conectar", onImpresora)
                }
            }
        }

        val recientes = shiftState.summary?.recent.orEmpty().filter { it.publicId != null }
        when {
            state.loading && state.results.isEmpty() -> EbtLoading("Buscando…")
            state.forbidden -> EbtForbidden("las órdenes de este evento")
            state.offline -> EbtOffline(
                pending = shiftState.pending,
                onRetry = { vm.search(org) },
            )
            state.error != null -> EbtError(state.error!!, onRetry = { vm.search(org) })
            state.scanResult != null -> ScanResultCard(state.scanResult!!, busy = state.busyOrderId != null, acciones)
            state.results.isNotEmpty() -> state.results.forEach { order ->
                // La llave ata la casilla de identificacion a la compra: sin ella, otra busqueda la heredaba palomeada.
                key(order.orderId) { WillCallCard(order, busy = state.busyOrderId == order.orderId, acciones) }
            }
            state.searched -> EbtEmpty(
                title = "Sin resultados",
                body = "No hay órdenes que coincidan con lo que escribiste. Prueba con el folio completo o el correo.",
            )
            recientes.isNotEmpty() -> {
                Spacer(Modifier.height(EbtDimens.GapSmall))
                EbtSectionHeader("Últimas ventas del turno", "Toca una para reimprimirla o anularla.")
                EbtCard(padding = 0.dp) {
                    recientes.forEachIndexed { i, venta ->
                        if (i > 0) EbtDivider()
                        VentaReciente(venta) { teclado?.hide(); vm.abrirVenta(venta, org) }
                    }
                }
            }
            else -> EbtEmpty(
                title = "Busca al comprador",
                body = "Escribe su nombre, correo, folio o el código del boleto. También puedes leer el código del recibo con la cámara.",
            )
        }
    }

    // Al cerrarse la hoja, Android le da el foco al buscador y el teclado tapa el resultado.
    val foco = LocalFocusManager.current
    var huboHoja by remember { mutableStateOf(false) }
    LaunchedEffect(state.anular == null) {
        if (state.anular != null) huboHoja = true
        else if (huboHoja) {
            huboHoja = false
            delay(400)
            foco.clearFocus()
            teclado?.hide()
        }
    }

    state.anular?.let { venta ->
        AnularHoja(
            venta = venta,
            enviando = state.anulando,
            error = state.anularError,
            onCerrar = { vm.pedirAnular(null) },
            onAnular = { pin -> vm.anular(shiftState.shift?.id.orEmpty(), shiftState.cashierId, pin) { shift.refreshSummary() } },
        )
    }
}

/** Lo que se puede hacer con una compra, igual desde la busqueda que desde un codigo leido. */
private class AccionesDeVenta(
    val conImpresora: Boolean,
    /** Compra, texto y si es error. */
    val aviso: Triple<String?, String, Boolean>?,
    val onPrint: (String) -> Unit,
    val onDeliver: (String) -> Unit,
    val onAnular: (PosAnulable) -> Unit,
)

private fun printOrder(shift: PosShiftViewModel, vm: PosTicketsViewModel, orderId: String) {
    vm.setBusy(orderId)
    shift.printOrder(orderId) { error ->
        vm.setBusy(null)
        vm.report(error ?: "Reimpresión enviada a la impresora.", error != null, orderId)
    }
}

/** El resultado de lo que se acaba de tocar. */
@Composable
internal fun Aviso(texto: String, esError: Boolean, modifier: Modifier = Modifier) {
    Text(
        texto,
        style = MaterialTheme.typography.bodyMedium,
        color = if (esError) EbtColors.Danger else EbtColors.Success,
        modifier = modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}

@Composable
private fun VentaReciente(venta: PosRecentSale, onClick: () -> Unit) {
    EbtRow(
        title = formatMoney(venta.total),
        subtitle = "${if (venta.quantity == 1) "1 boleto" else "${venta.quantity} boletos"} · ${PosPayment.label(venta.paymentMethod)}",
        meta = listOfNotNull(formatTime(venta.createdAt), venta.publicId?.let { "Folio ${folio(it)}" }).joinToString(" · "),
        onClick = onClick,
    )
}

/** Anular: que se devuelve, como, y el PIN de gerente. */
@Composable
private fun AnularHoja(venta: PosAnulable, enviando: Boolean, error: String?, onCerrar: () -> Unit, onAnular: (String) -> Unit) {
    var pin by remember(venta.orderId) { mutableStateOf("") }
    EbtHoja(
        titulo = "Anular venta",
        accion = "Anular ${formatMoney(venta.total)}",
        onAccion = { onAnular(pin) },
        onCerrar = onCerrar,
        activa = pin.length >= 4,
        cargando = enviando,
        peligro = true,
    ) {
        Text(
            listOfNotNull(
                venta.buyerName?.takeIf { it.isNotBlank() && !it.equals("Taquilla", true) },
                if (venta.boletos == 1) "1 boleto" else "${venta.boletos} boletos",
                venta.publicId?.let { "folio ${folio(it)}" },
            ).joinToString(" · "),
            style = MaterialTheme.typography.bodyMedium,
            color = EbtColors.Muted,
        )
        Spacer(Modifier.height(EbtDimens.Gap))
        EbtCard {
            Text(venta.devolucion(formatMoney(venta.total)), style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
            Spacer(Modifier.height(4.dp))
            Text(
                "Los boletos dejan de servir y vuelven a la venta. No se puede deshacer. Para cambiar boletos, anula aquí y cobra una venta nueva.",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Muted,
            )
        }
        Spacer(Modifier.height(EbtDimens.Gap))
        EbtTextField(
            value = pin,
            onValueChange = { pin = it.filter(Char::isDigit).take(8) },
            label = "PIN de gerente",
            password = true,
            keyboardType = KeyboardType.NumberPassword,
            imeAction = ImeAction.Done,
        )
        if (error != null) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Aviso(error, esError = true)
        }
    }
}

@Composable
private fun WillCallCard(order: PosWillCallOrder, busy: Boolean, acciones: AccionesDeVenta) {
    EbtCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            EbtAvatar(order.buyerName.orEmpty())
            Column(Modifier.weight(1f).padding(horizontal = EbtDimens.Gap)) {
                Text(
                    order.buyerName?.takeIf { it.isNotBlank() } ?: "Sin nombre",
                    style = MaterialTheme.typography.titleMedium,
                    color = EbtColors.Paper,
                )
                // La taquilla inventa un correo cuando el comprador no lo da: no le dice nada a nadie.
                order.buyerEmail?.takeUnless { it.endsWith(".local") }?.let {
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
        order.eventTitle?.let {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(
                listOfNotNull(it, formatDayShort(order.eventStartsAt)).joinToString(" · "),
                style = MaterialTheme.typography.bodyMedium,
                color = EbtColors.Paper,
            )
        }
        Spacer(Modifier.height(EbtDimens.GapSmall))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
            if (!order.vigente) EbtChip(statusLabel(order.orderStatus), EbtTone.Danger)
            else if (order.porEntregar) EbtChip("Por entregar", EbtTone.Warning)
            else fechaDeEntrega(order.pickedUpAt)?.let { EbtChip("Entregado el $it", EbtTone.Success) }
            order.channel?.let { EbtChip(channelLabel(it), EbtTone.Neutral) }
        }
        if (order.tickets.isNotEmpty()) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            order.tickets.take(6).forEach { ticket ->
                Text(
                    listOfNotNull(ticket.code, ticket.seatInfo, ticket.status?.takeIf { order.vigente }?.let { statusLabel(it) }).joinToString(" · "),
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
        AccionesDeLaVenta(order.orderId, order.vigente, order.porEntregar, order.tickets.size, order.anulable, busy, acciones)
    }
}

/** «28 dic, 09:41» */
private fun fechaDeEntrega(iso: String?): String? = formatDayShort(iso)?.let { "$it, ${formatTime(iso)}" }

/** Un solo camino a la vez: lo que falta entregar se entrega y se imprime; lo demas solo se reimprime. */
@Composable
private fun AccionesDeLaVenta(
    orderId: String,
    vigente: Boolean,
    porEntregar: Boolean,
    boletos: Int,
    anulable: PosAnulable?,
    busy: Boolean,
    acciones: AccionesDeVenta,
) {
    // Arriba de los botones: abajo lo tapaba la barra de pestanas.
    acciones.aviso?.takeIf { it.first == orderId }?.let { (_, texto, esError) ->
        Aviso(texto, esError)
        Spacer(Modifier.height(EbtDimens.GapSmall))
    }
    if (vigente) EntregarOReimprimir(porEntregar, boletos, busy, acciones.conImpresora, { acciones.onPrint(orderId) }, { acciones.onDeliver(orderId) })
    anulable?.let {
        EbtTextButton("Anular venta", { acciones.onAnular(it) }, Modifier.fillMaxWidth(), color = EbtColors.Danger)
    }
}

@Composable
private fun EntregarOReimprimir(porEntregar: Boolean, boletos: Int, busy: Boolean, conImpresora: Boolean, onPrint: () -> Unit, onDeliver: () -> Unit) {
    if (!porEntregar) {
        EbtSecondaryButton(if (busy) "Imprimiendo…" else "Reimprimir", onClick = onPrint, modifier = Modifier.fillMaxWidth(), enabled = !busy && conImpresora)
        return
    }
    var revisado by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(revisado, enabled = !busy, role = Role.Checkbox) { revisado = it },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
    ) {
        Checkbox(revisado, onCheckedChange = null, colors = CheckboxDefaults.colors(checkedColor = EbtColors.Paper, checkmarkColor = EbtColors.Ink, uncheckedColor = EbtColors.Muted))
        Text("Ya revisé su identificación y el nombre coincide", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper)
    }
    Spacer(Modifier.height(EbtDimens.GapSmall))
    EbtPrimaryButton(
        text = when {
            !conImpresora -> "Entregar sin imprimir"
            boletos == 0 -> "Entregar e imprimir"
            boletos == 1 -> "Entregar e imprimir 1 boleto"
            else -> "Entregar e imprimir $boletos boletos"
        },
        onClick = onDeliver,
        modifier = Modifier.fillMaxWidth(),
        enabled = revisado && !busy,
        loading = busy,
    )
}

@Composable
private fun ScanResultCard(
    result: PosScanResult,
    busy: Boolean,
    acciones: AccionesDeVenta,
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
                if (result.porEntregar) "Por entregar" else if (result.valid) "Válido" else statusLabel(result.status),
                if (result.valid && !result.porEntregar) EbtTone.Success else EbtTone.Warning,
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
            AccionesDeLaVenta(orderId, ordenVigente(result.orderStatus), result.porEntregar, result.boletos, result.anulable, busy, acciones)
        }
    }
}
