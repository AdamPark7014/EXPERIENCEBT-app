package mx.experiencebt.mobile.ui.pos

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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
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
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.pos.PosClaveDeVenta
import mx.experiencebt.mobile.core.pos.PosCobro
import mx.experiencebt.mobile.core.pos.PosLinea
import mx.experiencebt.mobile.core.pos.PosOffer
import mx.experiencebt.mobile.core.pos.PosPayment
import mx.experiencebt.mobile.core.pos.PosRecibido
import mx.experiencebt.mobile.core.pos.PosRepository
import mx.experiencebt.mobile.core.pos.PosSale
import mx.experiencebt.mobile.core.pos.PosSaleRequest
import mx.experiencebt.mobile.core.pos.aCentavos
import mx.experiencebt.mobile.core.pos.billetesPara
import mx.experiencebt.mobile.core.pos.tope
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.ui.components.CifraAjustada
import mx.experiencebt.mobile.ui.components.DatoDeTalon
import mx.experiencebt.mobile.ui.components.EbtTalon
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtOffline
import mx.experiencebt.mobile.ui.components.EbtPaneles
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSegmentos
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.components.LocalAncho
import mx.experiencebt.mobile.ui.components.lineaArriba
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.folio
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import retrofit2.HttpException

data class PosSellUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val offers: List<PosOffer> = emptyList(),
    /** Cuantos lleva de cada tipo; lo que no esta aqui va en cero. */
    val cantidades: Map<String, Int> = emptyMap(),
    val method: String = PosPayment.CASH,
    val recibido: PosRecibido = PosRecibido.Exacto,
    val buyerName: String = "",
    val buyerEmail: String = "",
    val buyerPhone: String = "",
    val cardLast4: String = "",
    val cardAuthCode: String = "",
    val compReason: String = "",
    val managerPin: String = "",
    val submitting: Boolean = false,
    val payError: String? = null,
    /** La venta recien cerrada; con ella en pantalla solo se imprime o se empieza otra. */
    val sale: PosSale? = null,
) {
    val lineas: List<PosLinea>
        get() = offers.mapNotNull { o -> cantidades[o.id]?.takeIf { it > 0 }?.let { PosLinea(o.forMethod(method), it) } }
    val boletos: Int get() = lineas.sumOf { it.quantity }
    val total: Long get() = lineas.sumOf { aCentavos(it.offer.unitTotal) * it.quantity }
    val cobro: PosCobro get() = PosCobro(total, method, recibido, cardLast4, cardAuthCode, managerPin)
    val canPay: Boolean get() = boletos > 0 && !submitting && sale == null && cobro.completo
}

/**
 * Toda la venta en una pantalla: boleto, cantidad, forma de pago y cobrar.
 *
 * El cobro queda registrado con red o sin ella, y una sola vez: mientras va en
 * camino no se puede tocar nada, y repetir uno dudoso lleva la misma clave.
 */
class PosSellViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PosRepository(app)
    private val _state = MutableStateFlow(PosSellUiState())
    val state: StateFlow<PosSellUiState> = _state.asStateFlow()

    private var loadedEventId: String? = null
    private val claves = PosClaveDeVenta()

    fun load(eventId: String, force: Boolean = false) {
        if (eventId.isBlank()) return
        if (!force && loadedEventId == eventId) return
        loadedEventId = eventId
        // Los boletos que ya se vieron salen al instante; los precios se confirman por atras.
        val vistos = Memoria.leer<List<PosOffer>>("taquilla:$eventId").orEmpty()
        _state.update { it.copy(loading = vistos.isEmpty(), offers = vistos, cantidades = ajustar(vistos, it.cantidades), error = null, forbidden = false, offline = false) }
        viewModelScope.launch {
            runCatching { repo.offers(eventId) }
                .onSuccess { recibir(eventId, it) }
                .onFailure { e ->
                    _state.update {
                        it.copy(
                            loading = false,
                            forbidden = e.isForbidden(),
                            offline = e.isOffline(),
                            error = if (e.isForbidden() || e.isOffline()) null else e.toUserMessage(),
                        )
                    }
                }
        }
    }

    /** Lo que ya no se vende o ya no alcanza se recorta. Con un solo tipo de boleto, uno ya viene puesto. */
    private fun ajustar(offers: List<PosOffer>, lleva: Map<String, Int>): Map<String, Int> {
        val quedan = offers.mapNotNull { o -> lleva[o.id]?.coerceAtMost(o.tope)?.takeIf { it > 0 }?.let { o.id to it } }.toMap()
        val unico = offers.singleOrNull()?.takeIf { it.tope > 0 }
        return if (quedan.isEmpty() && unico != null) mapOf(unico.id to 1) else quedan
    }

    private fun recibir(eventId: String, todas: List<PosOffer>) {
        val offers = todas.filter { it.available }
        Memoria.guardar("taquilla:$eventId", offers)
        _state.update { s ->
            // Si en lo que llego ya se esta cobrando otra vez, el total no cambia a medio cobro.
            if (s.submitting) return@update s
            val nuevo = s.copy(loading = false, offers = offers, cantidades = ajustar(offers, s.cantidades), error = null, offline = false)
            if (nuevo.total == s.total) nuevo else nuevo.copy(recibido = PosRecibido.Exacto)
        }
    }

    /** Nada se mueve mientras un cobro va en camino. */
    private fun editar(cambio: (PosSellUiState) -> PosSellUiState) {
        _state.update { if (it.submitting) it else cambio(it) }
    }

    fun sumar(id: String, cuantos: Int) = editar { s ->
        val offer = s.offers.firstOrNull { it.id == id } ?: return@editar s
        val lleva = ((s.cantidades[id] ?: 0) + cuantos).coerceIn(0, offer.tope)
        s.copy(cantidades = if (lleva == 0) s.cantidades - id else s.cantidades + (id to lleva), recibido = PosRecibido.Exacto, payError = null)
    }

    fun setMethod(method: String) = editar { it.copy(method = method, recibido = PosRecibido.Exacto, payError = null) }
    fun setRecibido(value: PosRecibido) = editar { it.copy(recibido = value) }
    fun setBuyerName(value: String) = editar { it.copy(buyerName = value) }
    fun setBuyerEmail(value: String) = editar { it.copy(buyerEmail = value) }
    fun setBuyerPhone(value: String) = editar { it.copy(buyerPhone = value) }
    fun setCardLast4(value: String) = editar { it.copy(cardLast4 = value.filter { c -> c.isDigit() }.take(4)) }
    fun setCardAuthCode(value: String) = editar { it.copy(cardAuthCode = value.take(20)) }
    fun setCompReason(value: String) = editar { it.copy(compReason = value.take(120)) }
    fun setManagerPin(value: String) = editar { it.copy(managerPin = value.filter { c -> c.isDigit() }.take(16)) }

    fun confirm(eventId: String, terminalId: String, sessionId: String) {
        val current = _state.value
        // `canPay` es falso en cuanto hay un cobro en camino: el segundo toque no llega a la red.
        if (!current.canPay) return
        _state.value = current.copy(submitting = true, payError = null)
        val clave = claves.para(listOf(sessionId, current.cantidades, current.method, current.cardLast4, current.cardAuthCode))
        val efectivo = current.method == PosPayment.CASH
        viewModelScope.launch {
            runCatching {
                repo.sell(
                    PosSaleRequest(
                        eventId = eventId,
                        terminalId = terminalId,
                        sessionId = sessionId,
                        lineas = current.lineas,
                        paymentMethod = current.method,
                        clientSaleId = clave,
                        tendered = if (efectivo) current.cobro.recibidoCentavos?.let { it / 100.0 } else null,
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
                    claves.cerrar()
                    _state.update { it.copy(submitting = false, sale = sale) }
                }
                .onFailure { e ->
                    val seguro = claves.fallo((e as? HttpException)?.code())
                    val aviso = if (seguro) "" else " Vuelve a tocar Cobrar: si la venta ya quedó, no se cobra dos veces."
                    _state.update { it.copy(submitting = false, payError = e.toUserMessage() + aviso) }
                    // Si el rechazo fue porque cambio el precio, el total nuevo ya queda en pantalla.
                    refreshOffers(eventId)
                }
        }
    }

    /** Vuelve a leer precios y existencias sin tapar la pantalla. */
    private suspend fun refreshOffers(eventId: String) {
        runCatching { repo.offers(eventId) }.getOrNull()?.takeIf { it.isNotEmpty() }?.let { recibir(eventId, it) }
    }

    /** Lista para el siguiente cliente: sin boletos, misma forma de pago, exacto. */
    fun newSale() {
        val current = _state.value
        if (current.submitting) return
        _state.value = PosSellUiState(loading = false, offers = current.offers, cantidades = ajustar(current.offers, emptyMap()), method = current.method)
        loadedEventId?.let { eventId -> viewModelScope.launch { refreshOffers(eventId) } }
    }
}

@Composable
fun PosSellScreen(shift: PosShiftViewModel, modifier: Modifier = Modifier, onCobrando: (Boolean) -> Unit = {}) {
    val vm: PosSellViewModel = viewModel()
    val state by vm.state.collectAsState()
    val shiftState by shift.state.collectAsState()

    LaunchedEffect(shiftState.eventId) { vm.load(shiftState.eventId) }

    DisposableEffect(state.submitting) {
        onCobrando(state.submitting)
        onDispose { onCobrando(false) }
    }

    Column(modifier.fillMaxWidth()) {
        val sale = state.sale
        when {
            sale != null -> Cobrada(sale, vm, shift)
            state.loading -> EbtLoading("Cargando tipos de boleto…")
            state.forbidden -> EbtForbidden("la venta de este evento")
            state.offline && state.offers.isEmpty() -> EbtOffline(
                pending = shiftState.pending,
                onRetry = { vm.load(shiftState.eventId, force = true) },
            )
            state.error != null && state.offers.isEmpty() -> EbtError(state.error!!, onRetry = { vm.load(shiftState.eventId, force = true) })
            state.offers.isEmpty() -> EbtEmpty(
                title = "Sin boletos a la venta",
                body = "Este evento no tiene tipos de boleto disponibles en taquilla.",
                actionLabel = "Reintentar",
                onAction = { vm.load(shiftState.eventId, force = true) },
            )
            else -> Venta(state, vm, shiftState)
        }
    }
}

// ------------------------------------------------------------------ la venta

@Composable
private fun Venta(state: PosSellUiState, vm: PosSellViewModel, shiftState: PosShiftUiState) {
    val doble = LocalAncho.current.doble
    val haptic = LocalHapticFeedback.current
    val libre = !state.submitting
    EbtPaneles(
        izquierda = {
            Column(verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                state.offers.chunked(if (doble) 2 else 1).forEach { renglon ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                        renglon.forEach { offer ->
                            key(offer.id) {
                                Boleto(offer, state.method, state.cantidades[offer.id] ?: 0, libre, Modifier.weight(1f)) { cuantos ->
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    vm.sumar(offer.id, cuantos)
                                }
                            }
                        }
                        if (doble && renglon.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            }
        },
        derecha = {
            EbtSegmentos(PosPayment.all.map { it to PosPayment.label(it) }, state.method, vm::setMethod, enabled = libre)
            when (state.method) {
                PosPayment.CASH -> Efectivo(state, vm, doble)
                PosPayment.CARD -> {
                    Text("Cobra en la terminal bancaria y anota lo que dice el voucher.", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
                    EbtTextField(
                        value = state.cardLast4, onValueChange = vm::setCardLast4, label = "Últimos 4 dígitos", keyboardType = KeyboardType.Number, enabled = libre,
                        error = if (state.cardLast4.isNotEmpty() && state.cardLast4.length < 4) "Faltan dígitos." else null,
                    )
                    EbtTextField(value = state.cardAuthCode, onValueChange = vm::setCardAuthCode, label = "Número de autorización", imeAction = ImeAction.Done, enabled = libre)
                }
                PosPayment.CHECK -> Text("Recibe el cheque y guárdalo con el corte del turno.", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
                PosPayment.COMP -> {
                    Text("No cobra dinero y necesita autorización de gerencia.", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
                    EbtTextField(value = state.compReason, onValueChange = vm::setCompReason, label = "Motivo de la cortesía", enabled = libre)
                    EbtTextField(
                        value = state.managerPin, onValueChange = vm::setManagerPin, label = "PIN de gerente", password = true, enabled = libre,
                        keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done,
                    )
                }
            }
            Comprador(state, vm, libre)
        },
        pie = {
            if (state.payError != null) {
                Text(
                    state.payError, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger,
                    modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Assertive },
                )
            }
            EbtPrimaryButton(
                text = when {
                    state.boletos == 0 -> "Elige los boletos"
                    state.method == PosPayment.COMP -> if (state.boletos == 1) "Emitir cortesía" else "Emitir ${state.boletos} cortesías"
                    state.boletos > 1 -> "Cobrar ${pesos(state.total)} · ${state.boletos} boletos"
                    else -> "Cobrar ${pesos(state.total)}"
                },
                onClick = {
                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                    vm.confirm(
                        eventId = shiftState.eventId,
                        terminalId = shiftState.terminal?.id.orEmpty(),
                        sessionId = shiftState.shift?.id.orEmpty(),
                    )
                },
                modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
                enabled = state.canPay && shiftState.ready,
                loading = state.submitting,
            )
        },
    )
}

@Composable
private fun Boleto(offer: PosOffer, method: String, lleva: Int, enabled: Boolean, modifier: Modifier, onSumar: (Int) -> Unit) {
    val selected = lleva > 0
    val shape = RoundedCornerShape(EbtDimens.Radius)
    val quedan = offer.remaining
    val agotado = (quedan ?: 1) <= 0
    val pocos = !agotado && quedan != null && quedan < 50
    val tinta = if (agotado) EbtColors.Faint else EbtColors.Paper
    Row(
        modifier.clip(shape)
            .border(if (selected) 2.5.dp else 1.dp, if (selected) EbtColors.Paper else EbtColors.BorderStrong, shape)
            .clickable(enabled = enabled && lleva < offer.tope, role = Role.Button, onClickLabel = "Agregar un boleto") { onSumar(1) }
            .heightIn(min = 84.dp).padding(start = 16.dp, end = 10.dp, top = 12.dp, bottom = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(offer.name, style = MaterialTheme.typography.titleMedium, color = tinta)
            Text(formatMoneyCorto(offer.forMethod(method).unitTotal, offer.currency), style = MaterialTheme.typography.titleLarge, color = tinta)
            val detalle = listOfNotNull(
                offer.zone?.takeIf { it.isNotBlank() && !it.equals(offer.name, true) },
                when {
                    agotado -> "Agotado"
                    quedan != null && !pocos -> "Quedan ${formatInt(quedan)}"
                    else -> null
                },
                offer.cashPrice?.let { if (method == PosPayment.CASH) "Con tarjeta ${formatMoneyCorto(offer.unitTotal, offer.currency)}" else "En efectivo ${formatMoneyCorto(it, offer.currency)}" },
                if (offer.fees > 0.0) "incluye ${formatMoneyCorto(offer.fees, offer.currency)} de cargos" else null,
            ).joinToString(" · ")
            if (detalle.isNotBlank()) Text(detalle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
            if (pocos) Text("Últimos $quedan", style = MaterialTheme.typography.labelMedium, color = EbtColors.Warning)
        }
        if (!agotado) PosMasMenos(offer.label, lleva, offer.tope, enabled, onSumar, Modifier.padding(start = 8.dp))
    }
}

/** Recibido y cambio. «Exacto» ya viene puesto: lo normal es no tocar nada aqui. */
@Composable
private fun Efectivo(state: PosSellUiState, vm: PosSellViewModel, doble: Boolean) {
    val cobro = state.cobro
    val tecleado = state.recibido as? PosRecibido.Otro
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
        Column(Modifier.weight(1f)) {
            Text("Recibido", style = MaterialTheme.typography.labelMedium, color = EbtColors.Muted)
            Text(cobro.recibidoCentavos?.let(::pesos) ?: "—", style = MaterialTheme.typography.headlineMedium, color = EbtColors.Paper)
        }
        Column(Modifier.weight(1f)) {
            val falta = cobro.falta
            Text(if (falta != null) "Falta" else "Cambio", style = MaterialTheme.typography.labelMedium, color = EbtColors.Muted)
            Text(
                falta?.let(::pesos) ?: cobro.cambio?.let(::pesos) ?: "—",
                style = MaterialTheme.typography.headlineMedium,
                color = when { falta != null -> EbtColors.Warning; cobro.cambio != null -> EbtColors.Success; else -> EbtColors.Faint },
            )
        }
    }
    val opciones = buildList<Pair<String, PosRecibido>> {
        add("Exacto" to PosRecibido.Exacto)
        billetesPara(state.total).forEach { add(formatMoneyCorto(it.toDouble()) to PosRecibido.Billete(it)) }
        add("Otro" to (tecleado ?: PosRecibido.Otro()))
    }
    Row(Modifier.fillMaxWidth().selectableGroup(), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
        opciones.forEach { (nombre, valor) ->
            val puesta = valor == state.recibido
            Box(
                Modifier.weight(1f).heightIn(min = EbtDimens.Touch).clip(CircleShape).background(if (puesta) EbtColors.Silver else EbtColors.SurfaceHigh)
                    .selectable(selected = puesta, enabled = !state.submitting, role = Role.RadioButton) { vm.setRecibido(valor) }.padding(horizontal = 4.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(nombre, style = MaterialTheme.typography.labelLarge, color = if (puesta) EbtColors.Ink else EbtColors.Paper, maxLines = 1)
            }
        }
    }
    if (tecleado != null) {
        CompositionLocalProvider(LocalAltoTecla provides if (doble) 64.dp else 52.dp) {
            PosAmountKeypad(value = tecleado.texto, onValueChange = { vm.setRecibido(PosRecibido.Otro(it)) })
        }
    }
}

@Composable
private fun Comprador(state: PosSellUiState, vm: PosSellViewModel, enabled: Boolean) {
    var abierto by rememberSaveable { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button) { abierto = !abierto }.lineaArriba().heightIn(min = 56.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text("Datos del comprador", style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper, modifier = Modifier.weight(1f))
        Text(if (abierto) "Ocultar" else state.buyerName.ifBlank { "Opcional" }, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
        Icon(if (abierto) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = EbtColors.Muted, modifier = Modifier.padding(start = 6.dp))
    }
    if (abierto) {
        EbtTextField(value = state.buyerName, onValueChange = vm::setBuyerName, label = "Nombre", enabled = enabled)
        EbtTextField(value = state.buyerEmail, onValueChange = vm::setBuyerEmail, label = "Correo", hint = "Para reenviarle los boletos.", keyboardType = KeyboardType.Email, enabled = enabled)
        EbtTextField(value = state.buyerPhone, onValueChange = vm::setBuyerPhone, label = "Teléfono", keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done, enabled = enabled)
    }
}

// ------------------------------------------------------------------ cobrada

@Composable
private fun Cobrada(sale: PosSale, vm: PosSellViewModel, shift: PosShiftViewModel) {
    var printing by remember(sale.issuedAtMs) { mutableStateOf(false) }
    var printMessage by remember(sale.issuedAtMs) { mutableStateOf<String?>(null) }
    var printed by remember(sale.issuedAtMs) { mutableStateOf(false) }

    LaunchedEffect(sale.issuedAtMs) { shift.refreshSummary() }

    EbtPaneles(
        izquierda = {
            val cambio = sale.change?.takeIf { sale.paymentMethod == PosPayment.CASH && it > 0 }
            EbtTalon(
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                pie = {
                    sale.lineas.forEach { Text("${it.quantity} × ${it.offer.label}", style = MaterialTheme.typography.titleMedium) }
                    Spacer(Modifier.height(4.dp))
                    val localizador = if (sale.pending) sale.pendingReference else sale.localizador ?: sale.receiptNumber
                    if (!localizador.isNullOrBlank()) DatoDeTalon(if (sale.pending) "Referencia" else "Folio", folio(localizador))
                    sale.tickets.forEach { ticket -> DatoDeTalon(ticket.seatInfo?.takeIf { it.isNotBlank() } ?: "Código", ticket.code) }
                },
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        Modifier.size(32.dp).background(if (sale.pending) Color(0xFF8A5A00) else Color(0xFF0F7A43), CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(if (sale.pending) Icons.Outlined.CloudOff else Icons.Outlined.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                    }
                    Text(if (sale.pending) "Venta guardada sin red" else "Venta hecha", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(start = 10.dp))
                }
                // Lo que el cajero tiene que hacer ahora va en grande: el cambio, si hay que darlo.
                Text(if (cambio != null) "Entrega de cambio" else "Cobrado", style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.82f), modifier = Modifier.padding(top = 18.dp))
                CifraAjustada(formatMoneyCorto(cambio ?: sale.total))
                val pago = PosPayment.label(sale.paymentMethod)
                Text(if (cambio != null) "Cobrado ${formatMoneyCorto(sale.total)} · $pago" else pago, style = MaterialTheme.typography.bodyMedium)
            }
            if (sale.pending) {
                Text("Se envía sola al volver la red y ahí se emiten los boletos. El recibo sale marcado como pendiente.", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
            }
        },
        derecha = {
            printMessage?.let {
                Text(it, style = MaterialTheme.typography.bodyMedium, color = if (printed) EbtColors.Success else EbtColors.Danger, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
            }
        },
        pie = {
            EbtSecondaryButton(
                if (printing) "Imprimiendo…" else if (printed) "Imprimir otra copia" else when (sale.tickets.size) { 0 -> "Imprimir recibo"; 1 -> "Imprimir boleto"; else -> "Imprimir boletos" },
                onClick = {
                    printing = true
                    shift.printSale(sale) { error ->
                        printing = false
                        printed = error == null
                        printMessage = error ?: if (sale.tickets.isEmpty()) "El recibo salió por la impresora." else "Listo: salió por la impresora."
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = !printing,
            )
            EbtPrimaryButton("Nueva venta", onClick = vm::newSale, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp))
        },
    )
}

private fun pesos(centavos: Long): String = formatMoneyCorto(centavos / 100.0)
