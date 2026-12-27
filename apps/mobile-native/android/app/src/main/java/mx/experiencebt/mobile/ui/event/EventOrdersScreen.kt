package mx.experiencebt.mobile.ui.event

import androidx.compose.foundation.layout.Column
import androidx.compose.ui.Alignment
import mx.experiencebt.mobile.ui.components.EbtRowDivider
import android.app.Application
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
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
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.statusLabel
import mx.experiencebt.mobile.ui.util.statusTone
import mx.experiencebt.mobile.ui.components.EbtTablero
import mx.experiencebt.mobile.ui.util.folio

/**
 * Ordenes del evento.
 *
 * `GET /admin/orders` pagina por cursor pero es de TODA la organizacion: no
 * acepta `eventId` (la API rechaza cualquier query que no declare). El filtro
 * por evento se hace aqui contra `event.slug`, que si viene en cada fila, y la
 * pantalla dice cuantas ordenes de la organizacion tuvo que revisar para que el
 * conteo no parezca magia.
 */

private const val PageSize = 60
private const val MaxPagesPerRequest = 5
private const val MinRowsPerRequest = 12

data class OrderRowUi(
    val id: String,
    val publicId: String,
    val status: String,
    val channel: String,
    val total: Double?,
    val currency: String,
    val buyerName: String,
    val buyerEmail: String,
    val createdAt: String,
    val tickets: Int?,
)

data class OrdersUiState(
    val load: LoadState = LoadState(),
    val rows: List<OrderRowUi> = emptyList(),
    val cursor: String? = null,
    val endReached: Boolean = false,
    val loadingMore: Boolean = false,
    val moreError: String? = null,
    val scanned: Int = 0,
)

class EventOrdersViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(OrdersUiState())
    val state: StateFlow<OrdersUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventSlug: String, organizationId: String) {
        if (bound == eventSlug) return
        bound = eventSlug
        reload(eventSlug, organizationId)
    }

    fun reload(eventSlug: String, organizationId: String) {
        _state.update { OrdersUiState(load = LoadState(loading = true)) }
        fetch(eventSlug, organizationId, reset = true)
    }

    fun refresh(eventSlug: String, organizationId: String) {
        _state.update { it.copy(load = it.load.copy(refreshing = true), moreError = null) }
        fetch(eventSlug, organizationId, reset = true)
    }

    fun loadMore(eventSlug: String, organizationId: String) {
        val s = _state.value
        if (s.loadingMore || s.endReached) return
        _state.update { it.copy(loadingMore = true, moreError = null) }
        fetch(eventSlug, organizationId, reset = false)
    }

    private fun fetch(eventSlug: String, organizationId: String, reset: Boolean) {
        viewModelScope.launch {
            var cursor = if (reset) null else _state.value.cursor
            var scanned = if (reset) 0 else _state.value.scanned
            var end = false
            var pages = 0
            val acc = mutableListOf<OrderRowUi>()
            try {
                while (pages < MaxPagesPerRequest && !end && acc.size < MinRowsPerRequest) {
                    val raw = repo.orders(organizationId, cursor, PageSize)
                    pages++
                    scanned += raw.size
                    if (raw.size < PageSize) end = true
                    val last = raw.lastOrNull()?.let { JsonMaps.str(it, "id") }.orEmpty()
                    cursor = last.takeIf { it.isNotBlank() }
                    if (cursor == null) end = true
                    acc += raw
                        .filter { JsonMaps.str(JsonMaps.map(it, "event"), "slug") == eventSlug }
                        .map { it.toOrderRow() }
                }
                val nextCursor = cursor
                val finished = end
                val seen = scanned
                _state.update { s ->
                    s.copy(
                        load = LoadState.Idle,
                        loadingMore = false,
                        rows = if (reset) acc else s.rows + acc,
                        cursor = nextCursor,
                        endReached = finished,
                        scanned = seen,
                    )
                }
            } catch (e: Exception) {
                if (reset) {
                    _state.update { it.copy(load = e.toLoadState(), loadingMore = false) }
                } else {
                    _state.update { it.copy(loadingMore = false, moreError = e.toUserMessage()) }
                }
            }
        }
    }
}

private fun Map<String, Any?>.toOrderRow(): OrderRowUi = OrderRowUi(
    id = JsonMaps.str(this, "id"),
    publicId = JsonMaps.str(this, "publicId", "id"),
    status = JsonMaps.str(this, "status"),
    channel = JsonMaps.str(this, "channel"),
    total = JsonMaps.num(this, "totalAmount", "total"),
    currency = JsonMaps.str(this, "currency").ifBlank { "MXN" },
    buyerName = JsonMaps.str(this, "buyerName"),
    buyerEmail = JsonMaps.str(this, "buyerEmail"),
    createdAt = JsonMaps.str(this, "createdAt"),
    tickets = JsonMaps.int(this, "ticketsCount"),
)

@Composable
fun EventOrdersScreen(event: EventCard, padding: PaddingValues, onOpenOrder: (String) -> Unit) {
    val vm: EventOrdersViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id

    var buscar by rememberSaveable { mutableStateOf("") }
    var estado by rememberSaveable { mutableStateOf<String?>(null) }

    LaunchedEffect(event.id) { vm.bind(event.slug, orgId) }

    // Los estados que hay entre las ordenes cargadas, en el orden en que importan.
    val estados = remember(ui.rows) {
        val orden = listOf("COMPLETED", "PENDING", "REFUNDED", "FAILED")
        ui.rows.map { it.status }.distinct().sortedBy { s -> orden.indexOf(s).let { if (it < 0) orden.size else it } }
    }
    val q = buscar.trim()
    val visibles = ui.rows.filter { r ->
        (estado == null || r.status == estado) && (q.isEmpty() || listOf(r.buyerName, r.buyerEmail, r.publicId).any { it.contains(q, ignoreCase = true) })
    }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.rows.isNotEmpty(),
        what = "las órdenes de este evento",
        onRetry = { vm.reload(event.slug, orgId) },
        modifier = Modifier.padding(padding),
    ) {
        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.slug, orgId) }) {
            LazyColumn(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
            ) {
                if (ui.rows.isEmpty()) {
                    item(key = "vacio") {
                        EbtEmpty(
                            "Sin órdenes de este evento",
                            "Se revisaron ${formatInt(ui.scanned)} órdenes de ${event.organization.name} y ninguna es de este evento. Puede haber más: sigue buscando.",
                            if (ui.endReached) "Reintentar" else "Buscar en más páginas",
                            onAction = {
                                if (ui.endReached) vm.reload(event.slug, orgId) else vm.loadMore(event.slug, orgId)
                            },
                        )
                    }
                } else {
                    item(key = "buscar") {
                        EbtTextField(
                            value = buscar, onValueChange = { buscar = it }, label = "Buscar por comprador, correo o folio",
                            modifier = Modifier.padding(horizontal = EbtDimens.Gutter).padding(top = EbtDimens.GapSmall).fillMaxWidth(),
                            imeAction = ImeAction.Search,
                        )
                        if (estados.size > 1) Row(
                            Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = EbtDimens.Gutter).padding(top = EbtDimens.GapSmall),
                            horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                        ) {
                            EbtFilterChip("Todas", estado == null, { estado = null })
                            estados.forEach { e -> EbtFilterChip(statusLabel(e), estado == e, { estado = e }) }
                        }
                    }
                    item(key = "resumen") {
                        EbtSectionHeader(
                            if (visibles.size == 1) "1 orden" else "${formatInt(visibles.size)} órdenes",
                            // Solo lo cobrado: una pendiente, fallida o reembolsada no es venta.
                            formatMoney(visibles.filter { it.status == "COMPLETED" }.sumOf { it.total ?: 0.0 }, ui.rows.firstOrNull()?.currency ?: "MXN") + " en completadas",
                            Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 10.dp),
                        )
                    }
                    if (visibles.isEmpty()) {
                        item(key = "sin-coincidencias") {
                            Text(
                                if (ui.endReached) "Ninguna orden coincide." else "Ninguna de las órdenes cargadas coincide. Carga más para seguir buscando.",
                                Modifier.padding(EbtDimens.Gutter), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted,
                            )
                        }
                    }
                    items(visibles, key = { it.id }) { row ->
                        EbtRow(
                            title = row.buyerName.ifBlank { row.buyerEmail }.ifBlank { "Sin datos del comprador" },
                            subtitle = listOf(folio(row.publicId.ifBlank { row.id }), channelLabel(row.channel)).joinToString(" · "),
                            meta = formatEventDate(row.createdAt),
                            trailing = {
                                Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    Text(formatMoney(row.total, row.currency), style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper)
                                    EbtChip(statusLabel(row.status), statusTone(row.status))
                                }
                            },
                            onClick = { onOpenOrder(row.id) },
                        )
                        EbtRowDivider()
                    }
                }

                if (ui.moreError != null) {
                    item(key = "more-error") {
                        ConsoleNote(
                            ui.moreError.orEmpty(),
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                            EbtTone.Danger,
                        )
                    }
                }

                if (!ui.endReached) {
                    item(key = "mas") {
                        EbtSecondaryButton(
                            if (ui.loadingMore) "Buscando…" else "Cargar más",
                            { vm.loadMore(event.slug, orgId) },
                            Modifier.padding(EbtDimens.Gutter).fillMaxWidth(),
                            enabled = !ui.loadingMore,
                        )
                    }
                }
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

    fun refund(orderId: String, reason: String, notes: String?, onDone: () -> Unit) {
        val orgId = organizationId ?: return
        _state.update { it.copy(working = true, actionError = null) }
        viewModelScope.launch {
            try {
                repo.refund(orderId, reason, notes, orgId)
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
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader(
                            JsonMaps.str(order, "publicId", "id").ifBlank { orderId },
                            JsonMaps.str(JsonMaps.map(order, "event"), "title").ifBlank { event.title },
                            trailing = { EbtChip(statusLabel(status), statusTone(status)) },
                        )
                        DataRow("Total", formatMoney(JsonMaps.num(order, "totalAmount"), currency))
                        DataRow("Canal", channelLabel(JsonMaps.str(order, "channel")))
                        DataRow("Creada", formatEventDate(JsonMaps.str(order, "createdAt")) ?: "—")
                        val completed = formatEventDate(JsonMaps.str(order, "completedAt"))
                        if (completed != null) DataRow("Completada", completed)
                        val refundedAt = formatEventDate(JsonMaps.str(order, "refundedAt"))
                        if (refundedAt != null) DataRow("Reembolsada", refundedAt)
                        val cashier = JsonMaps.str(order, "cashierName")
                        if (cashier.isNotBlank()) DataRow("Cajero", cashier)
                    }
                }

                item(key = "comprador") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Comprador")
                        DataRow("Nombre", JsonMaps.str(order, "buyerName").ifBlank { "Sin nombre" })
                        DataRow("Correo", JsonMaps.str(order, "buyerEmail").ifBlank { "Sin correo" })
                        val phone = JsonMaps.str(order, "buyerPhone")
                        if (phone.isNotBlank()) DataRow("Teléfono", phone)
                        if (JsonMaps.bool(order, "emailDeliveryBlocked") == true) {
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            EbtChip("Envío de correo bloqueado", EbtTone.Warning)
                        }
                    }
                }

                item(key = "importes") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Importes", currency)
                        DataRow("Subtotal", formatMoney(JsonMaps.num(order, "subtotal"), currency))
                        DataRow("Cargos por servicio", formatMoney(JsonMaps.num(order, "fees"), currency))
                        DataRow("Descuento", formatMoney(JsonMaps.num(order, "discountAmount"), currency))
                        DataRow("Impuestos", formatMoney(JsonMaps.num(order, "taxAmount"), currency))
                        DataRow("Comisión", formatMoney(JsonMaps.num(order, "commissionAmount"), currency))
                        EbtDivider(Modifier.padding(vertical = 6.dp))
                        DataRow("Total", formatMoney(JsonMaps.num(order, "totalAmount"), currency))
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

                val orderLines = JsonMaps.list(order, "items")
                if (orderLines.isNotEmpty()) {
                    item(key = "boletos-header", ancho = true) {
                        EbtSectionHeader(
                            "Boletos",
                            "${orderLines.sumOf { JsonMaps.int(it, "quantity") ?: 0 }} en la orden",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    items(orderLines) { line ->
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            DataRow("Cantidad", formatInt(JsonMaps.int(line, "quantity")))
                            DataRow("Precio unitario", formatMoney(JsonMaps.num(line, "unitPrice"), currency))
                            DataRow("Subtotal", formatMoney(JsonMaps.num(line, "subtotal"), currency))
                            val tickets = JsonMaps.list(line, "tickets")
                            tickets.forEach { t ->
                                EbtDivider(Modifier.padding(vertical = 6.dp))
                                val seat = listOf(
                                    JsonMaps.str(t, "section"),
                                    JsonMaps.str(t, "row"),
                                    JsonMaps.str(t, "seatNumber"),
                                ).filter { it.isNotBlank() }.joinToString(" · ")
                                DataRow(
                                    JsonMaps.str(t, "code").ifBlank { "Boleto" },
                                    listOf(statusLabel(JsonMaps.str(t, "status")), seat)
                                        .filter { it.isNotBlank() }
                                        .joinToString(" · "),
                                )
                            }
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
                                JsonMaps.str(r, "reason").ifBlank { null },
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
                    if (canRefund) {
                        EbtDangerButton(
                            "Solicitar reembolso",
                            { showRefund = true },
                            Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth(),
                            enabled = !ui.working,
                        )
                    } else {
                        ConsoleNote(
                            "Tu cuenta no puede hacer reembolsos en este evento. Pídeselo a quien lo administra.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }

                item(key = "nota-api") {
                    ConsoleNote(
                        "Reenviar el correo, cambiar el correo del comprador o cancelar la orden no están disponibles desde la app.",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
            }
        }
    }

    if (showRefund && canRefund) {
        RefundDialog(
            working = ui.working,
            error = ui.actionError,
            onDismiss = { showRefund = false; vm.clearActionError() },
            onConfirm = { reason, notes ->
                vm.refund(orderId, reason, notes) { showRefund = false }
            },
        )
    }
}

@Composable
private fun RefundDialog(
    working: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onConfirm: (String, String?) -> Unit,
) {
    var reason by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }
    var confirming by remember { mutableStateOf(false) }
    val reasonOk = reason.trim().length in 1..120

    if (confirming) {
        ConsoleDialog(
            title = "Confirmar reembolso",
            confirmLabel = "Sí, reembolsar",
            working = working,
            onConfirm = { onConfirm(reason.trim(), notes.trim().ifBlank { null }) },
            onDismiss = { if (!working) confirming = false },
        ) {
            Text(
                "Se solicita el reembolso completo de la orden a la pasarela. La operación queda en la auditoría y no se puede deshacer desde la app.",
                style = MaterialTheme.typography.bodyMedium,
                color = EbtColors.Paper,
            )
            if (error != null) {
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
            }
        }
        return
    }

    ConsoleDialog(
        title = "Solicitar reembolso",
        confirmLabel = "Continuar",
        confirmEnabled = reasonOk,
        working = working,
        onConfirm = { confirming = true },
        onDismiss = onDismiss,
    ) {
        EbtTextField(
            value = reason,
            onValueChange = { if (it.length <= 120) reason = it },
            label = "Motivo",
            hint = "Obligatorio, máximo 120 caracteres",
        )
        Spacer(Modifier.height(EbtDimens.GapSmall))
        EbtTextField(
            value = notes,
            onValueChange = { if (it.length <= 500) notes = it },
            label = "Notas (opcional)",
            singleLine = false,
        )
        if (error != null) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
        }
    }
}
