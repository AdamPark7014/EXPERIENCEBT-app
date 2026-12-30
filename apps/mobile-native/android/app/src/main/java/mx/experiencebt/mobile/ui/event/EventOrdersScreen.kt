package mx.experiencebt.mobile.ui.event

import mx.experiencebt.mobile.core.session.Memoria
import kotlinx.coroutines.CancellationException
import mx.experiencebt.mobile.ui.platform.OrdenSoporte
import mx.experiencebt.mobile.ui.platform.PlatformRepository
import mx.experiencebt.mobile.ui.platform.TarjetaComprador
import mx.experiencebt.mobile.ui.platform.motivoReembolso
import mx.experiencebt.mobile.ui.platform.aviso
import mx.experiencebt.mobile.ui.platform.OpcionesReembolso
import mx.experiencebt.mobile.ui.platform.HojaReembolso
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import mx.experiencebt.mobile.ui.platform.CabeceraOrden
import mx.experiencebt.mobile.ui.platform.ListaOrdenes
import mx.experiencebt.mobile.ui.platform.OrderRowView
import androidx.compose.foundation.layout.Column
import android.app.Application
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.statusLabel
import mx.experiencebt.mobile.ui.util.statusTone
import mx.experiencebt.mobile.ui.components.EbtTablero

private const val PageSize = 60

data class OrdersUiState(
    val load: LoadState = LoadState(),
    val rows: List<OrderRowView> = emptyList(),
    val cursor: String? = null,
    val hasMore: Boolean = false,
    val loadingMore: Boolean = false,
    val moreError: String? = null,
)

/** Las ordenes de un evento: las filtra el servidor, asi una pagina trae las suyas aunque el cliente tenga otros eventos. */
class EventOrdersViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(OrdersUiState())
    val state: StateFlow<OrdersUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventId: String, organizationId: String) {
        if (bound == eventId) return
        bound = eventId
        val vistas = Memoria.leer<OrdersUiState>("ordenes:$eventId")
        if (vistas == null) return reload(eventId, organizationId)
        _state.value = vistas
        fetch(eventId, organizationId, null)
    }

    fun reload(eventId: String, organizationId: String) {
        _state.value = OrdersUiState(load = LoadState(loading = true))
        fetch(eventId, organizationId, null)
    }

    fun refresh(eventId: String, organizationId: String) {
        _state.update { it.copy(load = it.load.copy(refreshing = true), moreError = null) }
        fetch(eventId, organizationId, null)
    }

    fun loadMore(eventId: String, organizationId: String) {
        val s = _state.value
        if (s.loadingMore || !s.hasMore || s.cursor == null) return
        _state.update { it.copy(loadingMore = true, moreError = null) }
        fetch(eventId, organizationId, s.cursor)
    }

    suspend fun buscar(eventId: String, organizationId: String, texto: String) =
        repo.orders(organizationId, null, PageSize, eventId, texto).rows

    private fun fetch(eventId: String, organizationId: String, cursor: String?) {
        viewModelScope.launch {
            try {
                val pagina = repo.orders(organizationId, cursor, PageSize, eventId)
                _state.update { s ->
                    OrdersUiState(
                        load = LoadState.Idle, cursor = pagina.cursor, hasMore = pagina.hasMore,
                        rows = if (cursor == null) pagina.rows else (s.rows + pagina.rows).distinctBy { it.id },
                    )
                }
                if (cursor == null) Memoria.guardar("ordenes:$eventId", _state.value)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (cursor == null) _state.update { it.copy(load = e.toLoadState(), loadingMore = false) }
                else _state.update { it.copy(loadingMore = false, moreError = e.toUserMessage()) }
            }
        }
    }
}

@Composable
fun EventOrdersScreen(event: EventCard, padding: PaddingValues, onOpenOrder: (String) -> Unit) {
    val vm: EventOrdersViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id

    LaunchedEffect(event.id) { vm.bind(event.id, orgId) }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.rows.isNotEmpty(),
        what = "las órdenes de este evento",
        onRetry = { vm.reload(event.id, orgId) },
        modifier = Modifier.padding(padding),
    ) {
        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.id, orgId) }) {
            if (ui.rows.isEmpty()) {
                EbtEmpty("Todavía no hay ventas", "Aquí verás cada compra en cuanto llegue.", "Actualizar", { vm.reload(event.id, orgId) }, Modifier.padding(padding))
            } else {
                ListaOrdenes(
                    ui.rows, hayMas = ui.hasMore, onAbrir = onOpenOrder, modifier = Modifier.padding(padding),
                    fotos = mapOf(event.id to event.image), conEvento = false,
                    cargando = ui.loadingMore, error = ui.moreError, onMas = { vm.loadMore(event.id, orgId) },
                    buscarEnTodas = { vm.buscar(event.id, orgId, it) },
                )
            }
        }
    }
}

// --------------------------------------------------------------- detalle

data class OrderDetailUiState(
    val load: LoadState = LoadState(),
    val order: Map<String, Any?>? = null,
    val working: Boolean = false,
    val actionError: String? = null,
    val refunded: Boolean = false,
)

class EventOrderDetailViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(OrderDetailUiState())
    val state: StateFlow<OrderDetailUiState> = _state.asStateFlow()
    private var bound: String? = null
    private var organizationId: String? = null

    fun bind(orderId: String, organizationId: String) {
        if (bound == orderId && this.organizationId == organizationId) return
        bound = orderId
        this.organizationId = organizationId
        load(orderId, organizationId, initial = true)
    }

    fun refresh(orderId: String) {
        val orgId = organizationId ?: return
        load(orderId, orgId, initial = false)
    }

    private fun load(orderId: String, organizationId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                val order = repo.order(orderId, organizationId)
                _state.update { it.copy(load = LoadState.Idle, order = order) }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
            }
        }
    }

    fun refund(orderId: String, pedido: Map<String, String>, onDone: () -> Unit) {
        val orgId = organizationId ?: return
        _state.update { it.copy(working = true, actionError = null) }
        viewModelScope.launch {
            try {
                repo.refund(orderId, pedido, orgId)
                _state.update { it.copy(working = false, refunded = true) }
                onDone()
                load(orderId, orgId, initial = false)
            } catch (e: Exception) {
                _state.update { it.copy(working = false, actionError = e.toUserMessage()) }
            }
        }
    }

    fun clearActionError() = _state.update { it.copy(actionError = null) }
}

@Composable
fun EventOrderDetailScreen(event: EventCard, orderId: String, padding: PaddingValues) {
    val vm: EventOrderDetailViewModel = viewModel()
    val ui by vm.state.collectAsState()
    var showRefund by remember { mutableStateOf(false) }
    val canRefund = event.can("payment:refund")
    val reembolso = remember(ui.order) { OpcionesReembolso.de(ui.order.orEmpty()) }

    LaunchedEffect(orderId, event.organization.id) { vm.bind(orderId, event.organization.id) }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.order != null,
        what = "esta orden",
        onRetry = { vm.refresh(orderId) },
        modifier = Modifier.padding(padding),
    ) {
        val order = ui.order.orEmpty()
        val currency = JsonMaps.str(order, "currency").ifBlank { "MXN" }
        val status = JsonMaps.str(order, "status")

        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(orderId) }) {
            EbtTablero(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                espacio = EbtDimens.Gap,
            ) {
                item(key = "cabecera") {
                    CabeceraOrden(
                        foto = event.image, evento = event.title, publicId = JsonMaps.str(order, "publicId", "id").ifBlank { orderId },
                        status = status, createdAt = JsonMaps.str(order, "createdAt"), total = formatMoney(JsonMaps.num(order, "totalAmount"), currency),
                        modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }

                item(key = "comprador") {
                    TarjetaComprador(
                        remember(order) { OrdenSoporte.de(order) }, event.organization.id, event.can("order:write"),
                        onCambio = { vm.refresh(orderId) }, modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }

                item(key = "boletos") {
                    // Se lee como un recibo: lo que suma arriba y el total al final. Un cargo en cero no se menciona.
                    val lineas = JsonMaps.list(order, "items")
                    val cuantos = lineas.sumOf { JsonMaps.int(it, "quantity") ?: 0 }
                    fun importe(clave: String) = JsonMaps.num(order, clave)?.takeIf { it != 0.0 }?.let { formatMoney(it, currency) }
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader(if (cuantos == 1) "1 boleto" else "${formatInt(cuantos)} boletos")
                        lineas.forEach { linea ->
                            val boletos = JsonMaps.list(linea, "tickets")
                            RenglonBoletos(
                                nombre = JsonMaps.str(linea, "offerName").ifBlank { boletos.firstOrNull()?.let { JsonMaps.str(it, "section") }.orEmpty() }.ifBlank { "Entrada" },
                                detalle = "${formatInt(JsonMaps.int(linea, "quantity"))} × ${formatMoney(JsonMaps.num(linea, "unitPrice"), currency)}",
                                suma = formatMoney(JsonMaps.num(linea, "subtotal"), currency),
                            )
                            boletos.forEach { t ->
                                val lugar = listOf(JsonMaps.str(t, "section"), JsonMaps.str(t, "row"), JsonMaps.str(t, "seatNumber")).filter { it.isNotBlank() }.joinToString(" · ")
                                DataRow(
                                    JsonMaps.str(t, "code").ifBlank { "Boleto" },
                                    listOf(statusLabel(JsonMaps.str(t, "status")), lugar).filter { it.isNotBlank() }.joinToString(" · "),
                                )
                            }
                        }
                        EbtDivider(Modifier.padding(vertical = 6.dp))
                        if (lineas.isEmpty()) DataRow("Subtotal", formatMoney(JsonMaps.num(order, "subtotal"), currency))
                        importe("fees")?.let { DataRow("Cargos por servicio", it) }
                        importe("discountAmount")?.let { DataRow("Descuento", "−$it") }
                        importe("taxAmount")?.let { DataRow("Impuestos", it) }
                        TotalRecibo(formatMoney(JsonMaps.num(order, "totalAmount"), currency))
                        importe("commissionAmount")?.let { DataRow("Comisión de ExperienceBT", it) }
                    }
                }

                item(key = "venta") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Venta")
                        DataRow("Canal", channelLabel(JsonMaps.str(order, "channel")))
                        DataRow("Creada", formatEventDate(JsonMaps.str(order, "createdAt")) ?: "—")
                        formatEventDate(JsonMaps.str(order, "completedAt"))?.let { DataRow("Completada", it) }
                        formatEventDate(JsonMaps.str(order, "refundedAt"))?.let { DataRow("Reembolsada", it) }
                        JsonMaps.str(order, "cashierName").takeIf { it.isNotBlank() }?.let { DataRow("Cajero", it) }
                    }
                }

                val payment = JsonMaps.map(order, "payment")
                if (payment.isNotEmpty()) {
                    item(key = "pago") {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader(
                                "Pago",
                                JsonMaps.str(payment, "gateway").ifBlank { null },
                                trailing = {
                                    val ps = JsonMaps.str(payment, "status")
                                    EbtChip(statusLabel(ps), statusTone(ps))
                                },
                            )
                            DataRow("Método", mx.experiencebt.mobile.ui.util.paymentMethodLabel(JsonMaps.str(payment, "method").ifBlank { JsonMaps.str(order, "paymentMethod") }))
                            val brand = JsonMaps.str(payment, "brand")
                            val last4 = JsonMaps.str(payment, "lastFourDigits")
                            if (brand.isNotBlank() || last4.isNotBlank()) {
                                DataRow("Tarjeta", listOf(brand, if (last4.isNotBlank()) "•••• $last4" else "").filter { it.isNotBlank() }.joinToString(" "))
                            }
                            DataRow("Importe", formatMoney(JsonMaps.num(payment, "amount"), currency))
                            val processed = formatEventDate(JsonMaps.str(payment, "processedAt"))
                            if (processed != null) DataRow("Procesado", processed)
                            val err = JsonMaps.str(payment, "errorMessage")
                            if (err.isNotBlank()) DataRow("Error del cobro", err)
                        }
                    }
                }

                val refunds = JsonMaps.list(order, "refunds")
                if (refunds.isNotEmpty()) {
                    item(key = "reembolsos-header", ancho = true) {
                        EbtSectionHeader(
                            "Reembolsos",
                            "${refunds.size} registrados",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    items(refunds) { r ->
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader(
                                formatMoney(JsonMaps.num(r, "amount"), currency),
                                motivoReembolso(JsonMaps.str(r, "reason")),
                                trailing = {
                                    val rs = JsonMaps.str(r, "status")
                                    EbtChip(statusLabel(rs), statusTone(rs))
                                },
                            )
                            val requested = formatEventDate(JsonMaps.str(r, "requestedAt"))
                            if (requested != null) DataRow("Solicitado", requested)
                            val processed = formatEventDate(JsonMaps.str(r, "processedAt"))
                            if (processed != null) DataRow("Procesado", processed)
                            val by = JsonMaps.str(r, "requestedBy")
                            if (by.isNotBlank()) DataRow("Solicitado por", by)
                            val notes = JsonMaps.str(r, "notes")
                            if (notes.isNotBlank()) DataRow("Notas", notes)
                        }
                    }
                }

                val flags = JsonMaps.list(order, "fraudFlags")
                if (flags.isNotEmpty()) {
                    item(key = "fraude") {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Señales de riesgo", "${flags.size} marcadas")
                            flags.forEach { f ->
                                DataRow(
                                    JsonMaps.str(f, "type").ifBlank { "Señal" },
                                    listOf(
                                        JsonMaps.str(f, "severity"),
                                        JsonMaps.str(f, "reason"),
                                    ).filter { it.isNotBlank() }.joinToString(" · "),
                                )
                            }
                        }
                    }
                }

                item(key = "acciones") {
                    val aviso = reembolso.aviso()
                    if (canRefund && aviso != null) {
                        ConsoleNote(aviso, Modifier.padding(horizontal = EbtDimens.Gutter))
                    } else if (canRefund && reembolso.disponible) {
                        EbtDangerButton(
                            "Solicitar reembolso",
                            { showRefund = true },
                            Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth(),
                            enabled = !ui.working,
                        )
                    } else if (!canRefund) {
                        ConsoleNote(
                            "Tu cuenta no puede hacer reembolsos en este evento. Pídeselo a quien lo administra.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }
            }
        }
    }

    if (showRefund && canRefund) {
        HojaReembolso(
            opciones = reembolso, publicId = JsonMaps.str(ui.order.orEmpty(), "publicId", "id").ifBlank { orderId },
            moneda = JsonMaps.str(ui.order.orEmpty(), "currency").ifBlank { "MXN" },
            cargando = ui.working, error = ui.actionError,
            onCerrar = { showRefund = false; vm.clearActionError() },
            onConfirmar = { pedido -> vm.refund(orderId, pedido) { showRefund = false } },
        )
    }
}

/** «2 × $120.00» y lo que suman. */
@Composable
private fun RenglonBoletos(nombre: String, detalle: String, suma: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp).semantics(mergeDescendants = true) {}) {
        Column(Modifier.weight(1f).alignByBaseline()) {
            Text(nombre, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
            Text(detalle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
        Text(suma, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, modifier = Modifier.padding(start = EbtDimens.GapSmall).alignByBaseline())
    }
}

/** El total de una orden, al pie del recibo y mas grande que lo que suma. */
@Composable
internal fun TotalRecibo(total: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp).semantics(mergeDescendants = true) {}) {
        Text("Total", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f).alignByBaseline())
        Text(total, style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper, modifier = Modifier.alignByBaseline())
    }
}
