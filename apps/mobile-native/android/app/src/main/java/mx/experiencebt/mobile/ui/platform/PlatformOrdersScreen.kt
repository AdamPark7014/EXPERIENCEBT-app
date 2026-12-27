package mx.experiencebt.mobile.ui.platform

import android.app.Application
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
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

// --------------------------------------------------------------------- lista

data class PlatformOrdersUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val loadingMore: Boolean = false,
    val rows: List<OrderRowView> = emptyList(),
    val cursor: String? = null,
    val hasMore: Boolean = false,
    val error: Throwable? = null,
    val moreError: String? = null,
)

/**
 * `admin/orders` pagina por cursor y no dice cuantas quedan: si la pagina vino
 * llena, se ofrece "Cargar más"; si vino corta, se acabo la lista. Nunca se
 * inventa un total.
 */
class PlatformOrdersViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformOrdersUiState())
    val state: StateFlow<PlatformOrdersUiState> = _state

    private var loadedScope: String? = null
    private var started = false
    private var organizationId: String? = null

    fun load(organizationId: String?, force: Boolean = false) {
        if (started && loadedScope == organizationId && !force) return
        started = true
        loadedScope = organizationId
        this.organizationId = organizationId
        _state.update { it.copy(loading = it.rows.isEmpty(), refreshing = it.rows.isNotEmpty(), error = null, moreError = null) }
        viewModelScope.launch {
            val result = attempt { repo.orders(organizationId, cursor = null) }
            val page = result.getOrNull()
            _state.value = PlatformOrdersUiState(
                loading = false,
                refreshing = false,
                rows = page?.rows ?: emptyList(),
                cursor = page?.cursor,
                hasMore = page?.hasMore ?: false,
                error = result.exceptionOrNull(),
            )
        }
    }

    fun loadMore() {
        val current = _state.value
        if (current.loadingMore || !current.hasMore || current.cursor == null) return
        _state.update { it.copy(loadingMore = true, moreError = null) }
        viewModelScope.launch {
            val result = attempt { repo.orders(organizationId, cursor = current.cursor) }
            val page = result.getOrNull()
            if (page == null) {
                _state.update { it.copy(loadingMore = false, moreError = result.exceptionOrNull()?.toUserMessage()) }
            } else {
                val merged = (current.rows + page.rows).distinctBy { it.id }
                _state.update {
                    it.copy(
                        loadingMore = false,
                        rows = merged,
                        cursor = page.cursor ?: it.cursor,
                        hasMore = page.hasMore && page.rows.isNotEmpty(),
                    )
                }
            }
        }
    }

    fun refresh() {
        load(loadedScope, force = true)
    }
}

@Composable
fun PlatformOrdersScreen(
    onOpenOrder: (String) -> Unit,
    onBack: () -> Unit,
) {
    val vm: PlatformOrdersViewModel = viewModel()
    val state by vm.state.collectAsState()
    val orgs by PlatformScope.orgs.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()
    var query by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(orgId) { vm.load(orgId) }

    val clientName = orgs.firstOrNull { it.id == orgId }?.name
    val needle = query.trim().lowercase()
    val rows = state.rows.filter {
        needle.isEmpty() || it.publicId.lowercase().contains(needle) ||
            it.buyerName?.lowercase()?.contains(needle) == true ||
            it.buyerEmail?.lowercase()?.contains(needle) == true ||
            it.eventTitle?.lowercase()?.contains(needle) == true
    }
    val failure = state.error

    EbtModuleScaffold(
        title = "Órdenes",
        showBack = true,
        onBack = onBack,
    ) { padding ->
        when {
            state.loading && state.rows.isEmpty() -> EbtLoading("Cargando órdenes…", Modifier.padding(padding))
            state.rows.isEmpty() && failure != null -> Column(Modifier.padding(padding)) {
                if (orgs.isNotEmpty()) {
                    Spacer(Modifier.height(EbtDimens.Gap))
                    PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                }
                PlatformFailure(failure, "las órdenes", { vm.refresh() })
                if (needsClient(failure)) {
                    Text(
                        "Las órdenes se listan por cliente. Elige uno arriba.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Faint,
                        modifier = Modifier.padding(horizontal = 32.dp),
                    )
                }
            }
            state.rows.isEmpty() -> Column(Modifier.padding(padding)) {
                if (orgs.isNotEmpty()) {
                    Spacer(Modifier.height(EbtDimens.Gap))
                    PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                }
                EbtEmpty("Sin órdenes", "Este cliente todavía no tiene ventas registradas.", "Recargar", { vm.refresh() })
            }
            else -> EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }) {
                LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(bottom = 32.dp)) {
                    if (orgs.isNotEmpty()) {
                        item {
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                        }
                    }
                    item {
                        Column(Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall)) {
                            EbtTextField(
                                value = query,
                                onValueChange = { query = it },
                                label = "Buscar por comprador, evento o folio",
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                    item {
                        EbtEyebrow(
                            if (rows.size == 1) "1 orden" else "${rows.size} órdenes",
                            Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                        )
                    }
                    if (rows.isEmpty()) {
                        item { EbtEmpty("Sin resultados", "Ninguna orden coincide con “$query”.", "Limpiar", { query = "" }) }
                    } else {
                        items(rows, key = { it.id }) { order ->
                            EbtRow(
                                title = order.buyerName ?: order.buyerEmail ?: "Sin datos del comprador",
                                subtitle = listOfNotNull(order.eventTitle, folio(order.publicId)).joinToString(" · "),
                                meta = listOfNotNull(formatEventDate(order.createdAt), channelLabel(order.channel)).joinToString(" · "),
                                trailing = {
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(formatMoney(order.total, order.currency), style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper)
                                        EbtChip(statusLabel(order.status), statusTone(order.status))
                                    }
                                },
                                onClick = { onOpenOrder(order.id) },
                            )
                        }
                    }
                    val more = state.moreError
                    if (more != null) {
                        item {
                            Text(
                                more,
                                style = MaterialTheme.typography.bodySmall,
                                color = EbtColors.Danger,
                                modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                            )
                        }
                    }
                    if (state.hasMore) {
                        item {
                            Spacer(Modifier.height(EbtDimens.Gap))
                            EbtPrimaryButton(
                                text = if (state.loadingMore) "Cargando…" else "Cargar más",
                                onClick = { vm.loadMore() },
                                modifier = Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter),
                                enabled = !state.loadingMore,
                                loading = state.loadingMore,
                            )
                        }
                    } else {
                        item {
                            Text(
                                "No hay más órdenes.",
                                style = MaterialTheme.typography.bodySmall,
                                color = EbtColors.Faint,
                                modifier = Modifier.padding(EbtDimens.Gutter),
                            )
                        }
                    }
                }
            }
        }
    }
}

// -------------------------------------------------------------------- detalle

data class PlatformOrderUiState(
    val loading: Boolean = true,
    val order: OrderDetailView? = null,
    val error: Throwable? = null,
    val refunding: Boolean = false,
    val refundError: String? = null,
    val refundDone: Boolean = false,
)

class PlatformOrderViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformOrderUiState())
    val state: StateFlow<PlatformOrderUiState> = _state
    private var orderId: String? = null
    private var organizationId: String? = null
    private var started = false

    fun load(orderId: String, organizationId: String?, force: Boolean = false) {
        if (started && this.orderId == orderId && this.organizationId == organizationId && !force) return
        started = true
        this.orderId = orderId
        this.organizationId = organizationId
        _state.update { it.copy(loading = it.order == null, error = null) }
        viewModelScope.launch {
            val result = attempt { repo.order(orderId, organizationId) }
            _state.update {
                it.copy(loading = false, order = result.getOrNull() ?: it.order, error = result.exceptionOrNull())
            }
        }
    }

    fun refund(reason: String) {
        val id = orderId ?: return
        if (_state.value.refunding) return
        _state.update { it.copy(refunding = true, refundError = null) }
        viewModelScope.launch {
            val result = attempt { repo.refund(id, reason.trim(), organizationId) }
            if (result.isSuccess) {
                _state.update { it.copy(refunding = false, refundDone = true) }
                load(id, organizationId, force = true)
            } else {
                _state.update {
                    it.copy(refunding = false, refundError = result.exceptionOrNull()?.toUserMessage("No se pudo pedir el reembolso."))
                }
            }
        }
    }

    fun dismissRefundResult() = _state.update { it.copy(refundDone = false, refundError = null) }
}

@Composable
fun PlatformOrderDetailScreen(
    orderId: String,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()
    val vm: PlatformOrderViewModel = viewModel()
    val state by vm.state.collectAsState()
    var askRefund by remember { mutableStateOf(false) }

    LaunchedEffect(orderId, orgId) { vm.load(orderId, orgId) }

    val canRefund = boot?.permissions.orEmpty().contains("payment:refund")
    val order = state.order
    val failure = state.error

    EbtModuleScaffold(
        title = order?.let { "Orden ${folio(it.publicId)}" } ?: "Orden",
        showBack = true,
        onBack = onBack,
    ) { padding ->
        when {
            order == null && state.loading -> EbtLoading("Cargando la orden…", Modifier.padding(padding))
            order == null && failure != null -> PlatformFailure(failure, "esta orden", { vm.load(orderId, orgId, force = true) }, Modifier.padding(padding))
            order == null -> EbtEmpty(
                "Orden no encontrada",
                "No encontramos los datos de esta orden.",
                "Reintentar",
                { vm.load(orderId, orgId, force = true) },
                Modifier.padding(padding),
            )
            else -> EbtScreen(isRefreshing = state.loading, onRefresh = { vm.load(orderId, orgId, force = true) }) {
                EbtTablero(Modifier.padding(padding), contentPadding = PaddingValues(top = EbtDimens.Gutter, bottom = 32.dp), espacio = EbtDimens.Gap) {
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader(
                                order.eventTitle ?: "Orden",
                                "Folio ${folio(order.publicId)}",
                                trailing = { EbtChip(statusLabel(order.status), statusTone(order.status)) },
                            )
                            Spacer(Modifier.height(EbtDimens.Gap))
                            // Se lee como un recibo: lo que suma arriba y el total al final. Un cargo en cero no se menciona.
                            PlatformField("Boletos", formatInt(order.ticketsCount))
                            PlatformField("Subtotal", formatMoney(order.subtotal, order.currency))
                            PlatformField("Cargos", order.fees.sinCero(order.currency))
                            PlatformField("Impuestos", order.tax.sinCero(order.currency))
                            PlatformField("Descuento", order.discount.sinCero(order.currency)?.let { "−$it" })
                            EbtDivider(Modifier.padding(vertical = EbtDimens.GapSmall))
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                Text("Total", style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f))
                                Text(formatMoney(order.total, order.currency), style = MaterialTheme.typography.headlineSmall, color = EbtColors.Paper)
                            }
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            PlatformField("Canal", channelLabel(order.channel))
                            PlatformField("Comisión de ExperienceBT", order.commission.sinCero(order.currency))
                        }
                    }
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Comprador")
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            PlatformField("Nombre", order.buyerName)
                            PlatformField("Correo", order.buyerEmail)
                            PlatformField("Teléfono", order.buyerPhone)
                        }
                    }
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Pago", order.paymentGateway)
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            PlatformField("Estado", statusLabel(order.paymentStatus))
                            PlatformField("Método", mx.experiencebt.mobile.ui.util.paymentMethodLabel(order.paymentMethod))
                            PlatformField(
                                "Tarjeta",
                                listOfNotNull(order.paymentBrand, order.paymentLastFour?.let { "•••• $it" })
                                    .joinToString(" ")
                                    .ifBlank { null },
                            )
                            PlatformField("Creada", formatEventDate(order.createdAt))
                            PlatformField("Completada", formatEventDate(order.completedAt))
                            PlatformField("Reembolsada", formatEventDate(order.refundedAt))
                            if (!order.paymentError.isNullOrBlank()) {
                                Spacer(Modifier.height(EbtDimens.GapSmall))
                                Text(order.paymentError, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
                            }
                            if (order.fraudFlags > 0) {
                                Spacer(Modifier.height(EbtDimens.GapSmall))
                                EbtChip("${order.fraudFlags} señal(es) de fraude", EbtTone.Danger)
                            }
                        }
                    }
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Reembolsos", if (order.refunds.isEmpty()) "Ninguno solicitado" else "${order.refunds.size} en el historial")
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            if (order.refunds.isEmpty()) {
                                PlatformCardEmpty("Esta orden no tiene reembolsos.")
                            } else {
                                order.refunds.forEach { refund ->
                                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text(formatMoney(refund.amount, order.currency), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper)
                                            Text(
                                                listOfNotNull(refund.reason, refund.requestedBy).joinToString(" · ").ifBlank { "Sin motivo registrado" },
                                                style = MaterialTheme.typography.bodySmall,
                                                color = EbtColors.Muted,
                                            )
                                            Text(
                                                listOfNotNull(
                                                    formatEventDate(refund.requestedAt)?.let { "Pedido $it" },
                                                    formatEventDate(refund.processedAt)?.let { "Procesado $it" },
                                                ).joinToString(" · "),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = EbtColors.Faint,
                                            )
                                        }
                                        EbtChip(statusLabel(refund.status), statusTone(refund.status))
                                    }
                                    EbtDivider()
                                }
                            }
                            if (canRefund) {
                                Spacer(Modifier.height(EbtDimens.Gap))
                                EbtDangerButton("Solicitar reembolso", { askRefund = true }, Modifier.fillMaxWidth())
                            } else {
                                Spacer(Modifier.height(EbtDimens.GapSmall))
                                Text(
                                    "Tu cuenta no puede pedir reembolsos.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = EbtColors.Faint,
                                )
                            }
                            if (state.refundDone) {
                                Spacer(Modifier.height(EbtDimens.GapSmall))
                                Text(
                                    "Reembolso solicitado. El estado se actualiza cuando la pasarela responde.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = EbtColors.Success,
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (askRefund && order != null) {
        RefundDialog(
            orderLabel = folio(order.publicId),
            amount = formatMoney(order.total, order.currency),
            refunding = state.refunding,
            error = state.refundError,
            onDismiss = {
                askRefund = false
                vm.dismissRefundResult()
            },
            onConfirm = { reason -> vm.refund(reason) },
        )
    }

    LaunchedEffect(state.refundDone) { if (state.refundDone) askRefund = false }
}

@Composable
private fun RefundDialog(
    orderLabel: String,
    amount: String,
    refunding: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit,
) {
    var reason by remember { mutableStateOf("") }
    val valid = reason.trim().length in 3..120
    androidx.compose.material3.AlertDialog(
        onDismissRequest = { if (!refunding) onDismiss() },
        title = { Text("Reembolsar $orderLabel") },
        text = {
            Column {
                Text(
                    "Se pedirá el reembolso completo de $amount a la pasarela. La operación queda en la auditoría a tu nombre.",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                )
                Spacer(Modifier.height(EbtDimens.Gap))
                EbtTextField(
                    value = reason,
                    onValueChange = { if (it.length <= 120) reason = it },
                    label = "Motivo",
                    modifier = Modifier.fillMaxWidth(),
                    hint = "Entre 3 y 120 caracteres. Lo verá quien revise la auditoría.",
                    enabled = !refunding,
                )
                if (error != null) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
                }
            }
        },
        confirmButton = {
            EbtDangerButton(
                text = if (refunding) "Enviando…" else "Confirmar reembolso",
                onClick = { onConfirm(reason) },
                enabled = valid && !refunding,
            )
        },
        dismissButton = { EbtSecondaryButton("Cancelar", onDismiss, enabled = !refunding) },
        containerColor = EbtColors.Surface,
        titleContentColor = EbtColors.Paper,
        textContentColor = EbtColors.Muted,
    )
}

/** Un importe en cero no dice nada en un recibo. */
private fun Double?.sinCero(moneda: String?): String? = this?.takeIf { it != 0.0 }?.let { formatMoney(it, moneda) }
