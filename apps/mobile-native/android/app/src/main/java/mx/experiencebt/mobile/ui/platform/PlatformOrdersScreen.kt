package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.ui.components.EbtFotoEvento
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.components.lineaAbajo
import mx.experiencebt.mobile.ui.util.diaRelativo
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.formatTime
import mx.experiencebt.mobile.ui.util.parseInstant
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
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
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

/** Los intentos seguidos de la misma persona, en el mismo evento y con el mismo final, son un renglon. */
private class DiaDeOrdenes(val id: String, val titulo: String) {
    var cobrado = 0.0
    val grupos = mutableListOf<MutableList<OrderRowView>>()
}

private fun comprador(o: OrderRowView) = o.buyerName ?: o.buyerEmail ?: "Sin datos del comprador"

private fun OrderRowView.cobrada() = status.equals("COMPLETED", ignoreCase = true)

private fun porDia(filas: List<OrderRowView>): List<DiaDeOrdenes> {
    val dias = mutableListOf<DiaDeOrdenes>()
    filas.forEach { fila ->
        val titulo = parseInstant(fila.createdAt)?.let { diaRelativo(it) } ?: "Sin fecha"
        if (dias.lastOrNull()?.titulo != titulo) dias += DiaDeOrdenes("$titulo-${fila.id}", titulo)
        val dia = dias.last()
        if (fila.cobrada()) dia.cobrado += fila.total ?: 0.0
        val previo = dia.grupos.lastOrNull()?.first()
        val repite = previo != null && CierreCompra.de(fila.status) != CierreCompra.Pagada && previo.status == fila.status &&
            previo.eventId == fila.eventId && comprador(previo) == comprador(fila)
        if (repite) dia.grupos.last() += fila else dia.grupos += mutableListOf(fila)
    }
    return dias
}

@Composable
fun PlatformOrdersScreen(
    onOpenOrder: (String) -> Unit,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val vm: PlatformOrdersViewModel = viewModel()
    val state by vm.state.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()
    var query by rememberSaveable { mutableStateOf("") }
    var filtro by rememberSaveable { mutableStateOf<CierreCompra?>(null) }
    var abiertos by remember { mutableStateOf(emptySet<String>()) }

    LaunchedEffect(orgId) { vm.load(orgId) }

    val fotos = remember(boot) { boot?.events.orEmpty().associate { it.id to it.image } }
    val needle = query.trim().lowercase()
    val dias = remember(state.rows, needle, filtro) {
        porDia(
            state.rows.filter { o ->
                (filtro == null || CierreCompra.de(o.status) == filtro) &&
                    (needle.isEmpty() || listOf(o.publicId, o.buyerName, o.buyerEmail, o.eventTitle).any { it?.lowercase()?.contains(needle) == true })
            },
        )
    }
    val resumen = remember(state.rows) { ResumenCompras(state.rows.groupingBy { CierreCompra.de(it.status) }.eachCount()) }
    val failure = state.error

    EbtModuleScaffold(title = "Órdenes", showBack = true, onBack = onBack, actions = { PildoraCliente() }) { padding ->
        when {
            state.loading && state.rows.isEmpty() -> EbtLoading("Cargando órdenes…", Modifier.padding(padding))
            state.rows.isEmpty() && failure != null -> Column(Modifier.padding(padding)) {
                PlatformFailure(failure, "las órdenes", { vm.refresh() })
                if (needsClient(failure)) {
                    Text(
                        "Las órdenes se listan por cliente. Elige uno arriba a la derecha.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Faint,
                        modifier = Modifier.padding(horizontal = 32.dp),
                    )
                }
            }
            state.rows.isEmpty() -> EbtEmpty("Sin órdenes", "Este cliente todavía no tiene ventas registradas.", "Recargar", { vm.refresh() }, Modifier.padding(padding))
            else -> EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }) {
                LazyColumn(Modifier.padding(padding).columna(), contentPadding = PaddingValues(top = EbtDimens.GapSmall, bottom = 32.dp)) {
                    item(key = "cobrado") { Cobrado(state, resumen) }
                    item(key = "filtros") {
                        Row(
                            Modifier.fillMaxWidth().padding(top = 10.dp).horizontalScroll(rememberScrollState()).padding(horizontal = EbtDimens.Gutter),
                            horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                        ) {
                            EbtFilterChip("Todas ${formatInt(resumen.total)}", filtro == null, { filtro = null })
                            resumen.presentes.forEach { c -> EbtFilterChip("${c.filtro} ${formatInt(resumen.cuenta(c))}", filtro == c, { filtro = c }) }
                        }
                    }
                    item(key = "buscar") {
                        EbtTextField(
                            value = query,
                            onValueChange = { query = it },
                            label = "Buscar por comprador, evento o folio",
                            modifier = Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                        )
                    }
                    if (dias.isEmpty()) item(key = "nada") {
                        EbtEmpty(
                            "Sin resultados",
                            if (query.isBlank()) "No hay compras así entre las que se ven." else "Ninguna orden coincide con “$query”.",
                            "Ver todas", { query = ""; filtro = null },
                        )
                    }
                    dias.forEach { dia ->
                        item(key = dia.id) { EncabezadoDia(dia.titulo, dia.cobrado) }
                        dia.grupos.forEach { grupo ->
                            val clave = grupo.first().id
                            item(key = clave) {
                                RenglonOrden(grupo, fotos[grupo.first().eventId], clave in abiertos) {
                                    if (grupo.size == 1) onOpenOrder(clave) else abiertos = if (clave in abiertos) abiertos - clave else abiertos + clave
                                }
                            }
                            if (grupo.size > 1 && clave in abiertos) items(grupo, key = { "intento-${it.id}" }) { Intento(it) { onOpenOrder(it.id) } }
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
                            EbtSecondaryButton(
                                if (state.loadingMore) "Cargando…" else "Cargar más",
                                { vm.loadMore() },
                                Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter),
                                enabled = !state.loadingMore,
                            )
                        }
                    }
                }
            }
        }
    }
}

/** Suma lo que esta en la lista; si hay mas paginas, lo dice. */
@Composable
private fun Cobrado(state: PlatformOrdersUiState, resumen: ResumenCompras) {
    val cobrado = remember(state.rows) { state.rows.filter { it.cobrada() }.sumOf { it.total ?: 0.0 } }
    val tenue = Color.White.copy(alpha = 0.75f)
    Column(
        Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth()
            .background(if (EbtColors.oscuro) Color(0xFF1C1F24) else Color(0xFF0A0B0D), RoundedCornerShape(22.dp)).padding(18.dp),
    ) {
        Row {
            Column(Modifier.weight(1f)) {
                Text(if (state.hasMore) "Cobrado en las últimas ${state.rows.size}" else "Cobrado", style = MaterialTheme.typography.bodySmall, color = tenue)
                Text(formatMoneyCorto(cobrado), style = MaterialTheme.typography.displayLarge, color = Color.White, maxLines = 1)
            }
            Column(horizontalAlignment = Alignment.End) {
                Text("Se pagaron", style = MaterialTheme.typography.bodySmall, color = tenue)
                Text("${formatInt(resumen.cuenta(CierreCompra.Pagada))} de ${formatInt(resumen.total)}", style = MaterialTheme.typography.titleMedium, color = Color.White)
            }
        }
        BarraCompras(resumen, Modifier.padding(top = 12.dp), 10.dp)
    }
}

@Composable
private fun EncabezadoDia(titulo: String, cobrado: Double) {
    Row(
        Modifier.fillMaxWidth().padding(top = 18.dp).lineaAbajo(margen = EbtDimens.Gutter).padding(horizontal = EbtDimens.Gutter, vertical = 6.dp).semantics { heading() },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(titulo, style = MaterialTheme.typography.headlineSmall.copy(fontSize = 19.sp), color = EbtColors.Paper, modifier = Modifier.weight(1f))
        Text(
            if (cobrado > 0) "${formatMoneyCorto(cobrado)} cobrado" else "Nada cobrado",
            style = if (cobrado > 0) MaterialTheme.typography.labelMedium else MaterialTheme.typography.bodySmall,
            color = if (cobrado > 0) EbtColors.Success else EbtColors.Muted,
        )
    }
}

private val EnGris = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) })

@Composable
private fun RenglonOrden(grupo: List<OrderRowView>, foto: String?, abierto: Boolean, onClick: () -> Unit) {
    val orden = grupo.first()
    val cierre = CierreCompra.de(orden.status)
    val pagada = cierre == CierreCompra.Pagada
    val varias = grupo.size > 1
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = EbtDimens.Gutter, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(58.dp)) {
            EbtFotoEvento(foto, Modifier.size(52.dp).clip(RoundedCornerShape(13.dp)).alpha(if (pagada) 1f else 0.7f), orden.eventTitle.orEmpty(), filtro = if (pagada) null else EnGris)
            Box(Modifier.align(Alignment.BottomEnd).size(24.dp).background(EbtColors.Ink, CircleShape).padding(2.dp).background(cierre.color, CircleShape), contentAlignment = Alignment.Center) {
                Icon(cierre.icono, contentDescription = if (varias) null else "Folio ${folio(orden.publicId)}", tint = if (cierre == CierreCompra.SinTerminar) Color.Black else Color.White, modifier = Modifier.size(14.dp))
            }
        }
        Column(Modifier.weight(1f).padding(horizontal = EbtDimens.Gap)) {
            Text(comprador(orden), style = MaterialTheme.typography.titleSmall, color = EbtColors.Paper, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                listOfNotNull(CierreCompra.frase(orden.status, orden.createdAt, grupo.size), formatTime(orden.createdAt).takeIf { !varias }).joinToString(" · "),
                style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted,
            )
            orden.eventTitle?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(
                formatMoneyCorto(orden.total, orden.currency),
                style = if (pagada) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodyMedium,
                color = if (pagada) EbtColors.Paper else EbtColors.Muted,
            )
            if (varias) {
                Icon(if (abierto) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown, contentDescription = if (abierto) "Ocultar intentos" else "Ver cada intento", tint = EbtColors.Faint)
            } else {
                Text(channelLabel(orden.channel), style = MaterialTheme.typography.labelSmall, color = EbtColors.Muted)
            }
        }
    }
}

@Composable
private fun Intento(orden: OrderRowView, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = EbtDimens.Touch).clickable(role = Role.Button, onClick = onClick).padding(start = EbtDimens.Gutter + 70.dp, end = EbtDimens.Gutter),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(listOfNotNull(formatTime(orden.createdAt), folio(orden.publicId)).joinToString(" · "), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f))
        Text(formatMoneyCorto(orden.total, orden.currency), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = EbtColors.Faint)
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
