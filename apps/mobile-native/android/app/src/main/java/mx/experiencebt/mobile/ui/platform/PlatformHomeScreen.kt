package mx.experiencebt.mobile.ui.platform

import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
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
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.net.httpCode
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.util.parseInstant
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.statusLabel
import mx.experiencebt.mobile.ui.util.statusTone
import java.time.Instant
import mx.experiencebt.mobile.ui.components.EbtTablero

data class PlatformHomeUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val overview: PlatformOverview? = null,
    val overviewError: Throwable? = null,
    val executive: ExecutiveMetrics? = null,
    val executiveError: Throwable? = null,
    val alerts: List<PlatformAlert> = emptyList(),
    val alertsError: Throwable? = null,
) {
    val anyData: Boolean get() = overview != null || executive != null || alerts.isNotEmpty()
}

/**
 * Tablero de entrada. Tres fuentes independientes (resumen del cliente, resumen
 * ejecutivo y alertas) que se piden a la vez y fallan por separado: que la API
 * niegue una no puede dejar la pantalla en blanco.
 */
class PlatformHomeViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformHomeUiState())
    val state: StateFlow<PlatformHomeUiState> = _state

    private var loadedScope: String? = null
    private var started = false

    fun load(organizationId: String?, force: Boolean = false) {
        if (started && loadedScope == organizationId && !force) return
        started = true
        loadedScope = organizationId
        _state.update { it.copy(loading = !it.anyData, refreshing = it.anyData) }
        viewModelScope.launch {
            val overview = attempt { repo.overview(organizationId) }
            val executive = attempt { repo.executive(organizationId) }
            val alerts = attempt { repo.alerts(organizationId) }
            _state.value = PlatformHomeUiState(
                loading = false,
                refreshing = false,
                overview = overview.getOrNull(),
                overviewError = overview.exceptionOrNull(),
                executive = executive.getOrNull(),
                executiveError = executive.exceptionOrNull(),
                alerts = alerts.getOrNull().orEmpty(),
                alertsError = alerts.exceptionOrNull(),
            )
        }
    }

    fun refresh() {
        load(loadedScope, force = true)
    }
}

@Composable
fun PlatformHomeScreen(
    onOpenEvent: (String) -> Unit,
    onOpenOrder: (String) -> Unit,
    onOpenClients: () -> Unit,
    onExit: () -> Unit,
    bottomBar: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val vm: PlatformHomeViewModel = viewModel()
    val state by vm.state.collectAsState()
    val orgs by PlatformScope.orgs.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()
    val online by NetworkMonitor.isOnline.collectAsState()

    LaunchedEffect(orgId) { vm.load(orgId) }

    val clientName = orgs.firstOrNull { it.id == orgId }?.name
    val allEvents = boot?.events.orEmpty()
    val upcoming = remember(allEvents) { upcomingEvents(allEvents) }
    val snapshot = state

    EbtModuleScaffold(
        title = "Plataforma",
        context = clientName ?: boot?.user?.displayName,
        showBack = true,
        onBack = onExit,
        bottomBar = bottomBar,
        topExtra = {
            if (!online) {
                EbtSyncBar("Sin conexión. Estás viendo la última carga.", EbtTone.Warning, onClick = { vm.refresh() })
            }
        },
    ) { padding ->
        if (snapshot.loading && !snapshot.anyData) {
            EbtLoading("Cargando la plataforma…", Modifier.padding(padding))
        } else {
            EbtScreen(isRefreshing = snapshot.refreshing, onRefresh = { vm.refresh() }) {
                EbtTablero(
                    Modifier.padding(padding),
                    contentPadding = PaddingValues(bottom = 32.dp),
                    espacio = EbtDimens.Gap,
                ) {
                    if (orgs.isNotEmpty()) {
                        item(ancho = true) {
                            Spacer(Modifier.height(4.dp))
                            PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                        }
                    }

                    item { OverviewCard(snapshot, { vm.refresh() }, onOpenClients) }
                    item { ExecutiveCard(snapshot, { vm.refresh() }, onOpenClients, clientName) }
                    item { AlertsCard(snapshot, { vm.refresh() }) }

                    val channels = snapshot.overview?.channels.orEmpty()
                    if (channels.isNotEmpty()) {
                        item { ChannelsCard(channels) }
                    }

                    item {
                        Column {
                            EbtSectionHeader(
                                "Próximos eventos",
                                if (upcoming.isEmpty()) "Ninguno con fecha futura" else "Los ${upcoming.size} más cercanos",
                                Modifier.padding(horizontal = EbtDimens.Gutter),
                            )
                            if (upcoming.isEmpty()) {
                                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                                    PlatformCardEmpty(
                                        if (allEvents.isEmpty()) "Todavía no hay eventos en la plataforma."
                                        else "Todos los eventos visibles ya ocurrieron o no tienen fecha.",
                                    )
                                }
                            } else {
                                upcoming.forEach { ev ->
                                    EbtRow(
                                        title = ev.title,
                                        subtitle = listOfNotNull(formatEventDate(ev.startsAt), ev.venue?.name).joinToString(" · "),
                                        meta = ev.organization.name,
                                        trailing = { EbtChip(eventStatusLabel(ev.status), statusTone(ev.status)) },
                                        onClick = { onOpenEvent(ev.id) },
                                    )
                                }
                            }
                        }
                    }

                    val recent = snapshot.overview?.recentOrders.orEmpty()
                    if (recent.isNotEmpty()) {
                        item {
                            Column {
                                EbtSectionHeader("Últimas órdenes", "Las más recientes del cliente", Modifier.padding(horizontal = EbtDimens.Gutter))
                                recent.forEach { order ->
                                    EbtRow(
                                        title = order.publicId,
                                        subtitle = listOfNotNull(order.eventTitle, channelLabel(order.channel)).joinToString(" · "),
                                        meta = formatEventDate(order.createdAt),
                                        trailing = {
                                            Column(horizontalAlignment = Alignment.End) {
                                                Text(formatMoney(order.total), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper)
                                                Text(statusLabel(order.status), style = MaterialTheme.typography.labelSmall, color = EbtColors.Muted)
                                            }
                                        },
                                        onClick = { onOpenOrder(order.publicId) },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun OverviewCard(state: PlatformHomeUiState, onRetry: () -> Unit, onOpenClients: () -> Unit) {
    val overview = state.overview
    val error = state.overviewError
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        EbtSectionHeader("Hoy", "Resumen operativo del cliente")
        Spacer(Modifier.height(EbtDimens.Gap))
        when {
            overview != null -> KpiGrid(overviewKpis(overview))
            error != null -> {
                PlatformCardFailure(error, "el resumen de la plataforma", onRetry)
                if (needsClient(error)) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(
                        "Este resumen se calcula por cliente y tu cuenta no tiene uno fijo.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Faint,
                    )
                    EbtTextButton("Ver clientes", onOpenClients)
                }
            }
            else -> PlatformCardEmpty("La API no devolvió cifras para este resumen.")
        }
    }
}

@Composable
private fun ExecutiveCard(
    state: PlatformHomeUiState,
    onRetry: () -> Unit,
    onOpenClients: () -> Unit,
    clientName: String?,
) {
    val executive = state.executive
    val error = state.executiveError
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        EbtSectionHeader("Resumen ejecutivo", clientName?.let { "$it · mes en curso" } ?: "Mes en curso")
        Spacer(Modifier.height(EbtDimens.Gap))
        when {
            executive != null && executive.hasNumbers() -> KpiGrid(executiveKpis(executive))
            error != null -> {
                PlatformCardFailure(error, "el resumen ejecutivo", onRetry)
                if (needsClient(error)) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtTextButton("Elegir cliente", onOpenClients)
                }
            }
            else -> PlatformCardEmpty(
                "El resumen ejecutivo llegó sin cifras que esta versión de la app pueda leer. " +
                    "Las de arriba y las alertas sí son reales.",
            )
        }
    }
}

@Composable
private fun AlertsCard(state: PlatformHomeUiState, onRetry: () -> Unit) {
    val error = state.alertsError
    val shown = state.alerts.take(6)
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        EbtSectionHeader("Alertas", "Calculadas por la API sobre el periodo en curso")
        when {
            shown.isNotEmpty() -> {
                shown.forEach { alert ->
                    Spacer(Modifier.height(EbtDimens.Gap))
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        EbtChip(severityLabel(alert.severity), severityTone(alert.severity))
                        Spacer(Modifier.width(EbtDimens.GapSmall))
                        Text(
                            alert.title,
                            style = MaterialTheme.typography.bodyMedium,
                            color = EbtColors.Paper,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    if (!alert.explanation.isNullOrBlank()) {
                        Spacer(Modifier.height(2.dp))
                        Text(alert.explanation, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                    }
                    if (!alert.suggestedAction.isNullOrBlank()) {
                        Spacer(Modifier.height(2.dp))
                        Text(alert.suggestedAction, style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint)
                    }
                }
                if (state.alerts.size > shown.size) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(
                        "y ${state.alerts.size - shown.size} alertas más en el periodo",
                        style = MaterialTheme.typography.labelSmall,
                        color = EbtColors.Faint,
                    )
                }
            }
            error != null -> {
                Spacer(Modifier.height(EbtDimens.GapSmall))
                PlatformCardFailure(error, "las alertas", onRetry)
            }
            else -> {
                Spacer(Modifier.height(EbtDimens.GapSmall))
                PlatformCardEmpty("Sin alertas abiertas en el periodo.")
            }
        }
    }
}

@Composable
private fun ChannelsCard(channels: List<ChannelSlice>) {
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        EbtSectionHeader("Ventas de hoy por canal", "Órdenes completadas del día")
        Spacer(Modifier.height(EbtDimens.GapSmall))
        channels.forEach { slice ->
            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    channelLabel(slice.channel),
                    style = MaterialTheme.typography.bodyMedium,
                    color = EbtColors.Paper,
                    modifier = Modifier.weight(1f),
                )
                Text("${formatInt(slice.orders)} órd.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                Spacer(Modifier.width(EbtDimens.Gap))
                Text(formatMoney(slice.revenue), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper)
            }
        }
    }
}

internal fun overviewKpis(o: PlatformOverview): List<Kpi> = buildList {
    add(Kpi("Órdenes hoy", formatInt(o.ordersToday)))
    add(Kpi("Ingresos hoy", formatMoney(o.revenueToday)))
    add(Kpi("Eventos", formatInt(o.totalEvents), o.activeEvents?.let { "$it programados" }))
    add(Kpi("Recintos", formatInt(o.totalVenues)))
    add(Kpi("Usuarios", formatInt(o.totalUsers)))
    add(Kpi("Terminales", formatInt(o.terminals)))
    val holds = o.activeHolds
    if (holds != null) add(Kpi("Apartados activos", formatInt(holds)))
    val flags = o.fraudFlags
    if (flags != null) {
        add(
            Kpi(
                label = "Señales de fraude",
                value = formatInt(flags),
                hint = if (flags > 0) "Abiertas" else "Sin abiertas",
                tone = if (flags > 0) EbtTone.Danger else EbtTone.Success,
            ),
        )
    }
}

internal fun executiveKpis(e: ExecutiveMetrics): List<Kpi> = buildList {
    val revenue = e.revenue
    if (revenue != null) add(Kpi("Ingresos", formatMoney(revenue)))
    val net = e.netRevenue
    if (net != null) add(Kpi("Ingresos netos", formatMoney(net)))
    val orders = e.ordersCount
    if (orders != null) add(Kpi("Órdenes", formatInt(orders)))
    val tickets = e.ticketsSold
    if (tickets != null) add(Kpi("Boletos vendidos", formatInt(tickets)))
    val avg = e.avgTicket
    if (avg != null) add(Kpi("Boleto promedio", formatMoney(avg)))
    val capacity = e.capacity
    if (capacity != null) add(Kpi("Aforo", formatInt(capacity)))
    val occupancy = e.occupancyRate
    if (occupancy != null) add(Kpi("Ocupación", formatPercent(occupancy)))
    val refunds = e.refunds
    if (refunds != null) add(Kpi("Reembolsos", formatMoney(refunds), tone = EbtTone.Warning))
}

/**
 * La API responde 400 cuando una cuenta que opera varios clientes no nombra
 * ninguno. No es un fallo del usuario: es la senal de que hay que elegir cliente.
 */
internal fun needsClient(error: Throwable): Boolean = error.httpCode() == 400

internal fun upcomingEvents(events: List<EventCard>): List<EventCard> {
    val now = Instant.now()
    return events
        .mapNotNull { ev -> parseInstant(ev.startsAt)?.let { it to ev } }
        .filter { !it.first.isBefore(now) }
        .sortedBy { it.first }
        .take(5)
        .map { it.second }
}
