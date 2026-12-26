package mx.experiencebt.mobile.ui.pos

import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.selection.selectable
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.components.superficie
import android.app.Application
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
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
import mx.experiencebt.mobile.core.pos.PosOffer
import mx.experiencebt.mobile.core.pos.PosPayment
import mx.experiencebt.mobile.core.pos.PosRepository
import mx.experiencebt.mobile.core.pos.PosSale
import mx.experiencebt.mobile.core.pos.PosSaleRequest
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtOffline
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.components.EbtPaneles
import mx.experiencebt.mobile.ui.components.LocalAncho

enum class PosSellStep { Pick, Pay, Done }

data class PosSellUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val offers: List<PosOffer> = emptyList(),
    val selectedId: String? = null,
    val quantity: Int = 1,
    val step: PosSellStep = PosSellStep.Pick,
    val method: String = PosPayment.CASH,
    val tendered: String = "",
    val buyerName: String = "",
    val buyerEmail: String = "",
    val buyerPhone: String = "",
    val cardLast4: String = "",
    val cardAuthCode: String = "",
    val compReason: String = "",
    val managerPin: String = "",
    val holdIds: List<String> = emptyList(),
    val reserved: Boolean = false,
    val submitting: Boolean = false,
    val payError: String? = null,
    val sale: PosSale? = null,
) {
    val offer: PosOffer? get() = offers.firstOrNull { it.id == selectedId }
    val total: Double get() = (offer?.forMethod(method)?.unitTotal ?: 0.0) * quantity
    val tenderedValue: Double? get() = tendered.toDoubleOrNull()
    val change: Double? get() = tenderedValue?.let { it - total }
    val maxQuantity: Int
        get() {
            val o = offer ?: return 1
            val byStock = o.remaining ?: o.maxPerOrder
            return minOf(o.maxPerOrder, byStock).coerceIn(1, 50)
        }
    val canPay: Boolean
        get() = when {
            offer == null || submitting -> false
            method == PosPayment.CASH -> (tenderedValue ?: -1.0) >= total
            method == PosPayment.CARD -> cardLast4.length == 4 && cardAuthCode.isNotBlank()
            method == PosPayment.COMP -> managerPin.isNotBlank()
            else -> true
        }
}

/**
 * La pantalla que da de comer: elegir boleto, cantidad, cobrar e imprimir.
 *
 * El flujo es hold -> checkout -> recibo. El apartado es un intento: si no se
 * consigue, la venta continua porque el servidor vuelve a apartar al cerrar la
 * orden; lo que no se negocia es que el cobro quede registrado, con red o sin
 * ella.
 */
class PosSellViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PosRepository(app)
    private val _state = MutableStateFlow(PosSellUiState())
    val state: StateFlow<PosSellUiState> = _state.asStateFlow()

    private var loadedEventId: String? = null

    fun load(eventId: String, force: Boolean = false) {
        if (eventId.isBlank()) return
        if (!force && loadedEventId == eventId && !_state.value.loading) return
        loadedEventId = eventId
        _state.value = _state.value.copy(loading = true, error = null, forbidden = false, offline = false)
        viewModelScope.launch {
            runCatching { repo.offers(eventId) }
                .onSuccess { offers ->
                    val sellable = offers.filter { it.available }
                    _state.value = _state.value.copy(
                        loading = false,
                        offers = sellable,
                        selectedId = _state.value.selectedId?.takeIf { id -> sellable.any { it.id == id } }
                            ?: sellable.firstOrNull { (it.remaining ?: 1) > 0 }?.id,
                        error = null,
                    )
                }
                .onFailure {
                    _state.value = _state.value.copy(
                        loading = false,
                        forbidden = it.isForbidden(),
                        offline = it.isOffline(),
                        error = if (it.isForbidden() || it.isOffline()) null else it.toUserMessage(),
                    )
                }
        }
    }

    fun selectOffer(id: String) {
        if (_state.value.offers.none { it.id == id }) return
        val next = _state.value.copy(selectedId = id)
        _state.value = next.copy(quantity = next.quantity.coerceIn(1, next.maxQuantity))
    }

    fun setQuantity(value: Int) {
        _state.value = _state.value.copy(quantity = value.coerceIn(1, _state.value.maxQuantity))
    }

    fun setMethod(method: String) {
        _state.value = _state.value.copy(method = method, payError = null)
    }

    fun setTendered(value: String) {
        _state.value = _state.value.copy(tendered = value)
    }

    fun setBuyerName(value: String) { _state.value = _state.value.copy(buyerName = value) }
    fun setBuyerEmail(value: String) { _state.value = _state.value.copy(buyerEmail = value) }
    fun setBuyerPhone(value: String) { _state.value = _state.value.copy(buyerPhone = value) }
    fun setCardLast4(value: String) { _state.value = _state.value.copy(cardLast4 = value.filter { it.isDigit() }.take(4)) }
    fun setCardAuthCode(value: String) { _state.value = _state.value.copy(cardAuthCode = value.take(20)) }
    fun setCompReason(value: String) { _state.value = _state.value.copy(compReason = value.take(120)) }
    fun setManagerPin(value: String) { _state.value = _state.value.copy(managerPin = value.filter { it.isDigit() }.take(16)) }

    /** Aparta inventario y pasa al cobro. El apartado no bloquea la venta. */
    fun startPayment(eventId: String) {
        val current = _state.value
        val offer = current.offer ?: return
        _state.value = current.copy(step = PosSellStep.Pay, payError = null, submitting = true)
        viewModelScope.launch {
            val holds = runCatching { repo.hold(eventId, offer.id, current.quantity) }.getOrNull().orEmpty()
            _state.value = _state.value.copy(submitting = false, holdIds = holds, reserved = holds.isNotEmpty())
        }
    }

    fun backToPick() {
        _state.value = _state.value.copy(step = PosSellStep.Pick, payError = null, holdIds = emptyList(), reserved = false)
    }

    fun confirm(eventId: String, terminalId: String, sessionId: String) {
        val current = _state.value
        val offer = current.offer ?: return
        if (!current.canPay) return
        _state.value = current.copy(submitting = true, payError = null)
        viewModelScope.launch {
            runCatching {
                repo.sell(
                    PosSaleRequest(
                        eventId = eventId,
                        terminalId = terminalId,
                        sessionId = sessionId,
                        offer = offer.forMethod(current.method),
                        quantity = current.quantity,
                        paymentMethod = current.method,
                        holdIds = current.holdIds,
                        tendered = if (current.method == PosPayment.CASH) current.tenderedValue else null,
                        buyerName = current.buyerName,
                        buyerEmail = current.buyerEmail,
                        buyerPhone = current.buyerPhone,
                        cardLast4 = current.cardLast4,
                        cardAuthCode = current.cardAuthCode,
                        compReason = current.compReason,
                        managerPin = current.managerPin,
                    ),
                )
            }
                .onSuccess { sale ->
                    _state.value = _state.value.copy(submitting = false, sale = sale, step = PosSellStep.Done)
                }
                .onFailure {
                    _state.value = _state.value.copy(submitting = false, payError = it.toUserMessage())
                    // Si el rechazo fue porque cambio el precio, el total nuevo ya queda en pantalla.
                    refreshOffers(eventId)
                }
        }
    }

    /** Vuelve a leer precios y existencias sin mover lo que el cajero ya eligio. */
    private suspend fun refreshOffers(eventId: String) {
        val fresh = runCatching { repo.offers(eventId) }.getOrNull()?.filter { it.available } ?: return
        if (fresh.isNotEmpty()) _state.value = _state.value.copy(offers = fresh)
    }

    /** Deja la pantalla lista para el siguiente cliente; los precios se releen sin tapar la pantalla. */
    fun newSale() {
        val current = _state.value
        _state.value = PosSellUiState(
            loading = false,
            offers = current.offers,
            selectedId = current.selectedId,
            quantity = 1,
            method = current.method,
        )
        loadedEventId?.let { eventId -> viewModelScope.launch { refreshOffers(eventId) } }
    }
}

@Composable
fun PosSellScreen(shift: PosShiftViewModel, modifier: Modifier = Modifier, onCobrando: (Boolean) -> Unit = {}) {
    val vm: PosSellViewModel = viewModel()
    val state by vm.state.collectAsState()
    val shiftState by shift.state.collectAsState()

    LaunchedEffect(shiftState.eventId) { vm.load(shiftState.eventId) }

    val cobrando = state.step == PosSellStep.Pay
    DisposableEffect(cobrando) {
        onCobrando(cobrando)
        onDispose { onCobrando(false) }
    }

    Column(modifier.fillMaxWidth()) {
        when {
            state.loading -> EbtLoading("Cargando tipos de boleto…")
            state.forbidden -> EbtForbidden("la venta de este evento")
            state.offline && state.offers.isEmpty() -> EbtOffline(
                pending = shiftState.pending,
                onRetry = { vm.load(shiftState.eventId, force = true) },
            )
            state.error != null -> EbtError(state.error!!, onRetry = { vm.load(shiftState.eventId, force = true) })
            state.offers.isEmpty() -> EbtEmpty(
                title = "Sin boletos a la venta",
                body = "Este evento no tiene tipos de boleto disponibles en taquilla.",
                actionLabel = "Reintentar",
                onAction = { vm.load(shiftState.eventId, force = true) },
            )
            else -> when (state.step) {
                PosSellStep.Pick -> PickStep(state, vm, shiftState)
                PosSellStep.Pay -> PayStep(state, vm, shiftState)
                PosSellStep.Done -> DoneStep(state, vm, shift)
            }
        }
    }
}

// ------------------------------------------------------------------ paso 1

@Composable
private fun PickStep(state: PosSellUiState, vm: PosSellViewModel, shiftState: PosShiftUiState) {
    val doble = LocalAncho.current.doble
    EbtPaneles(
        izquierda = {
            EbtSectionHeader("Tipo de boleto", "Toca el que va a comprar.")
            state.offers.chunked(if (doble) 2 else 1).forEach { renglon ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                    renglon.forEach { offer ->
                        val soldOut = (offer.remaining ?: 1) <= 0
                        OfferCard(
                            offer = offer,
                            selected = offer.id == state.selectedId,
                            soldOut = soldOut,
                            modifier = Modifier.weight(1f),
                            onClick = { if (!soldOut) vm.selectOffer(offer.id) },
                        )
                    }
                    if (doble && renglon.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        },
        derecha = {
            EbtSectionHeader("Cantidad")
            PosQuantityPad(
                quantity = state.quantity,
                onQuantityChange = vm::setQuantity,
                max = state.maxQuantity,
            )

            if (!shiftState.online) {
                EbtChip("Sin conexión · la venta se guarda y se envía al volver la red", EbtTone.Warning)
            }
        },
        pie = {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Total", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                    Text(formatMoney(state.total), style = MaterialTheme.typography.headlineMedium, color = EbtColors.Paper)
                }
                Text(
                    "${state.quantity} × ${state.offer?.name.orEmpty()}",
                    style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted, textAlign = TextAlign.End,
                    modifier = Modifier.weight(1f),
                )
            }
            EbtPrimaryButton(
                text = "Cobrar ${formatMoney(state.total)}",
                onClick = { vm.startPayment(shiftState.eventId) },
                modifier = Modifier.fillMaxWidth(),
                enabled = state.offer != null && state.total >= 0.0,
            )
        },
    )
}

@Composable
private fun OfferCard(offer: PosOffer, selected: Boolean, soldOut: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(EbtDimens.Radius)
    val quedan = offer.remaining
    Column(
        modifier
            .fillMaxWidth()
            .superficie(shape)
            .then(if (selected) Modifier.border(2.5.dp, EbtColors.Grafica, shape) else Modifier)
            .selectable(selected = selected, enabled = !soldOut, role = Role.RadioButton, onClick = onClick)
            .padding(18.dp),
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(offer.name, style = MaterialTheme.typography.titleLarge, color = if (soldOut) EbtColors.Faint else EbtColors.Paper)
                listOf(offer.zone, offer.description).filter { !it.isNullOrBlank() && it != offer.name }.forEach {
                    Text(it.orEmpty(), style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                }
            }
            Text(
                formatMoneyCorto(offer.unitTotal, offer.currency),
                style = MaterialTheme.typography.headlineSmall,
                color = if (soldOut) EbtColors.Faint else EbtColors.Paper,
            )
        }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            when {
                soldOut -> EbtChip("Agotado", EbtTone.Danger)
                quedan != null -> EbtChip(if (quedan < 50) "Últimos $quedan" else "Quedan ${formatInt(quedan)}", if (quedan < 50) EbtTone.Warning else EbtTone.Neutral)
                else -> EbtChip("Disponible", EbtTone.Success)
            }
            Spacer(Modifier.weight(1f))
            offer.cashPrice?.let { cash ->
                Text("En efectivo ${formatMoneyCorto(cash, offer.currency)}", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper)
            }
            if (offer.fees > 0.0) {
                Text("Incluye ${formatMoneyCorto(offer.fees, offer.currency)} de cargos", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            }
        }
    }
}

// ------------------------------------------------------------------ paso 2

@Composable
private fun PayStep(state: PosSellUiState, vm: PosSellViewModel, shiftState: PosShiftUiState) {
    var showBuyer by remember { mutableStateOf(false) }

    val doble = LocalAncho.current.doble
    // Lo que se cobra va arriba en telefono y sobre el boton en tableta.
    val resumen = @Composable {
        EbtCard {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    if (doble) EbtEyebrow("Cobrar")
                    Text(formatMoney(state.total), style = if (doble) MaterialTheme.typography.headlineMedium else MaterialTheme.typography.headlineSmall, color = EbtColors.Paper)
                    Text(
                        "${state.quantity} × ${state.offer?.label.orEmpty()}",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                }
                if (state.reserved) EbtChip("Lugares apartados", EbtTone.Success)
                else EbtChip("Sin apartar", EbtTone.Warning)
            }
        }
    }
    EbtPaneles(
        izquierda = {
            if (!doble) resumen()
            if (doble) EbtSectionHeader("Forma de pago")
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                PosPayment.all.forEach { method ->
                    MethodButton(
                        label = PosPayment.label(method),
                        selected = state.method == method,
                        modifier = Modifier.weight(1f),
                        onClick = { vm.setMethod(method) },
                    )
                }
            }

            when (state.method) {
                PosPayment.CASH -> CompositionLocalProvider(LocalAltoTecla provides when {
                    doble -> 64.dp
                    // En un teléfono bajito el teclado completo cabe sin deslizar.
                    androidx.compose.ui.platform.LocalConfiguration.current.screenHeightDp < 700 -> 44.dp
                    else -> 52.dp
                }) { CashPanel(state, vm) }
                PosPayment.CARD -> EbtCard {
                    Text(
                        "Cobra en la terminal bancaria y captura el voucher: sin estos datos el corte no cuadra contra el estado de cuenta.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtTextField(
                        value = state.cardLast4,
                        onValueChange = vm::setCardLast4,
                        label = "Últimos 4 dígitos",
                        keyboardType = KeyboardType.Number,
                        error = if (state.cardLast4.isNotEmpty() && state.cardLast4.length < 4) "Faltan dígitos." else null,
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtTextField(
                        value = state.cardAuthCode,
                        onValueChange = vm::setCardAuthCode,
                        label = "Número de autorización",
                        imeAction = ImeAction.Done,
                    )
                }
                PosPayment.CHECK -> EbtCard {
                    Text(
                        "Recibe el cheque y guárdalo con el corte del turno.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                }
                PosPayment.COMP -> EbtCard {
                    Text(
                        "Una cortesía no cobra dinero y necesita autorización de gerencia.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtTextField(
                        value = state.compReason,
                        onValueChange = vm::setCompReason,
                        label = "Motivo de la cortesía",
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtTextField(
                        value = state.managerPin,
                        onValueChange = vm::setManagerPin,
                        label = "PIN de gerente",
                        password = true,
                        keyboardType = KeyboardType.NumberPassword,
                        imeAction = ImeAction.Done,
                    )
                }
            }
        },
        derecha = {
            if (doble) resumen()
            EbtCard(onClick = { showBuyer = !showBuyer }) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Datos del comprador", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                        Text(
                            if (showBuyer) "Opcionales. Sirven para reenviar los boletos por correo." else "Toca para capturarlos (opcional).",
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Muted,
                        )
                    }
                    EbtChip(if (showBuyer) "Ocultar" else "Agregar", EbtTone.Neutral)
                }
                if (showBuyer) {
                    Spacer(Modifier.height(EbtDimens.Gap))
                    EbtTextField(value = state.buyerName, onValueChange = vm::setBuyerName, label = "Nombre")
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtTextField(
                        value = state.buyerEmail,
                        onValueChange = vm::setBuyerEmail,
                        label = "Correo",
                        keyboardType = KeyboardType.Email,
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtTextField(
                        value = state.buyerPhone,
                        onValueChange = vm::setBuyerPhone,
                        label = "Teléfono",
                        keyboardType = KeyboardType.Phone,
                        imeAction = ImeAction.Done,
                    )
                }
            }

            if (!shiftState.online) {
                EbtChip("Sin conexión · se cobra y se envía al volver la red", EbtTone.Warning)
            }
            if (state.payError != null) {
                EbtCard {
                    Text("No se pudo cobrar", style = MaterialTheme.typography.titleMedium, color = EbtColors.Danger)
                    Spacer(Modifier.height(4.dp))
                    Text(state.payError, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                }
            }

        },
        pie = {
            // En un renglón: en teléfonos chicos el teclado necesita ese alto.
            Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall), verticalAlignment = Alignment.CenterVertically) {
                EbtSecondaryButton("Cancelar", onClick = vm::backToPick)
                EbtPrimaryButton(
                    text = if (state.method == PosPayment.CASH && state.change != null && state.change!! > 0) {
                        "Cobrar · cambio ${formatMoney(state.change)}"
                    } else {
                        "Cobrar ${formatMoney(state.total)}"
                    },
                    onClick = {
                        vm.confirm(
                            eventId = shiftState.eventId,
                            terminalId = shiftState.terminal?.id.orEmpty(),
                            sessionId = shiftState.shift?.id.orEmpty(),
                        )
                    },
                    modifier = Modifier.weight(1f),
                    enabled = state.canPay && shiftState.ready,
                    loading = state.submitting,
                )
            }
        },
    )
}

@Composable
private fun MethodButton(label: String, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(EbtDimens.RadiusSmall)
    Box(
        modifier
            .heightIn(min = EbtDimens.Touch)
            .background(if (selected) EbtColors.Silver else EbtColors.SurfaceHigh, shape)
            .border(1.dp, if (selected) EbtColors.Silver else EbtColors.Border, shape)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            label,
            style = MaterialTheme.typography.labelLarge,
            color = if (selected) EbtColors.Ink else EbtColors.Paper,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun CashPanel(state: PosSellUiState, vm: PosSellViewModel) {
    EbtCard {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                EbtEyebrow("Recibido")
                Text(
                    formatMoney(state.tenderedValue ?: 0.0),
                    style = MaterialTheme.typography.headlineMedium,
                    color = EbtColors.Paper,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                EbtEyebrow("Cambio")
                val change = state.change
                Text(
                    if (change == null || change < 0) "—" else formatMoney(change),
                    style = MaterialTheme.typography.headlineMedium,
                    color = if (change != null && change >= 0) EbtColors.Success else EbtColors.Faint,
                )
            }
        }
        if (state.tenderedValue != null && state.tenderedValue!! < state.total) {
            Spacer(Modifier.height(4.dp))
            Text(
                "Faltan ${formatMoney(state.total - state.tenderedValue!!)}",
                style = MaterialTheme.typography.bodySmall,
                color = EbtColors.Warning,
            )
        }
        Spacer(Modifier.height(EbtDimens.Gap))
        PosQuickAmounts(total = state.total, onPick = { vm.setTendered(trimAmount(it)) })
        Spacer(Modifier.height(EbtDimens.GapSmall))
        PosAmountKeypad(value = state.tendered, onValueChange = vm::setTendered)
    }
}

// ------------------------------------------------------------------ paso 3

@Composable
private fun DoneStep(state: PosSellUiState, vm: PosSellViewModel, shift: PosShiftViewModel) {
    val sale = state.sale ?: return
    var printing by remember(sale.issuedAtMs) { mutableStateOf(false) }
    var printMessage by remember(sale.issuedAtMs) { mutableStateOf<String?>(null) }
    var printed by remember(sale.issuedAtMs) { mutableStateOf(false) }

    LaunchedEffect(sale.issuedAtMs) { shift.refreshSummary() }

    EbtPaneles(
        izquierda = {
            EbtCard {
                EbtEyebrow(if (sale.pending) "Venta guardada" else "Venta cobrada")
                Spacer(Modifier.height(4.dp))
                Text(formatMoney(sale.total), style = MaterialTheme.typography.displaySmall, color = EbtColors.Paper)
                Text(
                    "${sale.quantity} × ${sale.offerName} · ${PosPayment.label(sale.paymentMethod)}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = EbtColors.Muted,
                )
                if (sale.change != null && sale.change > 0) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(
                        "Cambio a entregar: ${formatMoney(sale.change)}",
                        style = MaterialTheme.typography.titleMedium,
                        color = EbtColors.Success,
                    )
                }
                Spacer(Modifier.height(EbtDimens.Gap))
                if (sale.pending) {
                    EbtChip("Pendiente de sincronizar · ref. ${sale.pendingReference.orEmpty()}", EbtTone.Warning)
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(
                        "El recibo sale marcado como pendiente. Los boletos se emiten cuando vuelva la red.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Faint,
                    )
                } else {
                    sale.localizador?.let { EbtChip("Localizador $it", EbtTone.Success) }
                }
            }

            if (sale.tickets.isNotEmpty()) {
                EbtCard(padding = 0.dp) {
                    Spacer(Modifier.height(EbtDimens.Gap))
                    EbtSectionHeader(
                        "Boletos emitidos",
                        "${sale.tickets.size} códigos",
                        modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    sale.tickets.forEachIndexed { index, ticket ->
                        if (index > 0) EbtDivider()
                        Column(Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 10.dp)) {
                            Text(ticket.code, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper)
                            if (!ticket.seatInfo.isNullOrBlank()) {
                                Text(ticket.seatInfo, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                            }
                        }
                    }
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                }
            }
        },
        derecha = {
            if (printMessage != null) {
                EbtCard {
                    Text(
                        if (printed) "Impresión enviada" else "No se pudo imprimir",
                        style = MaterialTheme.typography.titleMedium,
                        color = if (printed) EbtColors.Success else EbtColors.Danger,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(printMessage!!, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                }
            }

            EbtPrimaryButton(
                text = if (printed) "Imprimir otra copia" else "Imprimir recibo",
                onClick = {
                    printing = true
                    shift.printSale(sale) { error ->
                        printing = false
                        printed = error == null
                        printMessage = error ?: "El recibo salió por la impresora conectada."
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                loading = printing,
            )
            EbtSecondaryButton("Nueva venta", onClick = vm::newSale, modifier = Modifier.fillMaxWidth())
        },
    )
}

/** "500.0" se ve mal en el teclado; el cajero teclea "500". */
private fun trimAmount(value: Double): String =
    if (value % 1.0 == 0.0) value.toLong().toString() else String.format(java.util.Locale.US, "%.2f", value)
