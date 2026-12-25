package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.components.EbtBarra
import android.app.Application
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.components.EbtTablero

/** Rangos que ofrece la pantalla. `0` = el periodo que la API toma por defecto. */
internal val REPORT_RANGES: List<Pair<Int, String>> = listOf(
    0 to "Mes en curso",
    7 to "7 días",
    30 to "30 días",
    90 to "90 días",
)

data class PlatformReportsUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val days: Int = 0,
    val executive: ExecutiveMetrics? = null,
    val executiveError: Throwable? = null,
    val pace: List<SalesPaceRow> = emptyList(),
    val paceError: Throwable? = null,
)

class PlatformReportsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformReportsUiState())
    val state: StateFlow<PlatformReportsUiState> = _state
    private var loadedScope: String? = null
    private var started = false

    fun load(organizationId: String?, days: Int = _state.value.days, force: Boolean = false) {
        if (started && loadedScope == organizationId && days == _state.value.days && !force) return
        started = true
        loadedScope = organizationId
        val hadData = _state.value.executive != null || _state.value.pace.isNotEmpty()
        _state.update { it.copy(days = days, loading = !hadData, refreshing = hadData) }
        viewModelScope.launch {
            val range = if (days > 0) PlatformRepository.rangeFrom(days) else null
            val executive = attempt { repo.executive(organizationId, range?.first, range?.second) }
            val pace = attempt { repo.salesPace(organizationId, range?.first, range?.second) }
            _state.value = PlatformReportsUiState(
                loading = false,
                refreshing = false,
                days = days,
                executive = executive.getOrNull(),
                executiveError = executive.exceptionOrNull(),
                pace = pace.getOrNull().orEmpty(),
                paceError = pace.exceptionOrNull(),
            )
        }
    }

    fun refresh() {
        load(loadedScope, _state.value.days, force = true)
    }
}

/**
 * Reportes en texto, sin graficas: cifras del resumen ejecutivo para el rango
 * elegido y la tabla de ritmo de venta por evento.
 */
@Composable
fun PlatformReportsScreen(onOpenEvent: (String) -> Unit, onBack: () -> Unit) {
    val vm: PlatformReportsViewModel = viewModel()
    val state by vm.state.collectAsState()
    val orgs by PlatformScope.orgs.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()

    LaunchedEffect(orgId) { vm.load(orgId) }

    val clientName = orgs.firstOrNull { it.id == orgId }?.name
    val executive = state.executive
    val executiveError = state.executiveError
    val paceError = state.paceError
    val pace = state.pace
    val rangeLabel = REPORT_RANGES.firstOrNull { it.first == state.days }?.second ?: "Mes en curso"

    EbtModuleScaffold(
        title = "Reportes",
        context = clientName ?: "Todos los clientes",
        showBack = true,
        onBack = onBack,
    ) { padding ->
        if (state.loading && executive == null && pace.isEmpty()) {
            EbtLoading("Calculando reportes…", Modifier.padding(padding))
        } else {
            EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }) {
                EbtTablero(
                    Modifier.padding(padding),
                    contentPadding = PaddingValues(bottom = 32.dp),
                    espacio = EbtDimens.Gap,
                ) {
                    if (orgs.isNotEmpty()) {
                        item(ancho = true) {
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                        }
                    }
                    item(ancho = true) {
                        Column(Modifier.fillMaxWidth()) {
                            EbtEyebrow("Periodo", Modifier.padding(horizontal = EbtDimens.Gutter))
                            Spacer(Modifier.height(6.dp))
                            Row(
                                Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState())
                                    .padding(horizontal = EbtDimens.Gutter),
                                horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                REPORT_RANGES.forEach { (days, label) ->
                                    EbtFilterChip(label, state.days == days, { vm.load(orgId, days, force = true) })
                                }
                            }
                        }
                    }
                    val ingresos = executive?.revenue
                    if (executive != null && ingresos != null) item {
                        EbtCifraPrincipal(
                            label = "Ingresos",
                            value = formatMoneyCorto(ingresos),
                            modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                            detalle = rangeLabel,
                            datos = listOfNotNull(
                                executive.ordersCount?.let { "Órdenes" to formatInt(it) },
                                executive.ticketsSold?.let { "Boletos" to formatInt(it) },
                                executive.occupancyRate?.let { "Ocupación" to formatPercent(it) },
                            ),
                        )
                    }
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader(if (ingresos != null) "Detalle" else "Resumen", rangeLabel)
                            Spacer(Modifier.height(EbtDimens.Gap))
                            when {
                                executive != null && executive.hasNumbers() -> KpiGrid(executiveKpis(executive).filter { ingresos == null || it.label !in EN_LA_CIFRA })
                                executiveError != null -> {
                                    PlatformCardFailure(executiveError, "el resumen ejecutivo", { vm.refresh() })
                                    if (needsClient(executiveError)) {
                                        Spacer(Modifier.height(EbtDimens.GapSmall))
                                        Text(
                                            "Elige un cliente arriba para calcularlo.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = EbtColors.Faint,
                                        )
                                    }
                                }
                                else -> PlatformCardEmpty("Todavía no hay ventas en este periodo.")
                            }
                        }
                    }
                    if (pace.isNotEmpty()) {
                        item { PaceTotalsCard(pace) }
                    }
                    item(ancho = true) {
                        EbtSectionHeader(
                            "Ritmo de venta por evento",
                            "Mes en curso",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    when {
                        pace.isNotEmpty() -> {
                            items(pace, key = { it.eventId }) { row ->
                                PaceRow(row, onClick = { onOpenEvent(row.eventId) })
                            }
                        }
                        paceError != null -> {
                            item {
                                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                                    PlatformCardFailure(paceError, "el ritmo de venta", { vm.refresh() })
                                }
                            }
                        }
                        else -> item(ancho = true) {
                            EbtEmpty("Sin eventos que medir", "El cliente no tiene eventos con inventario en el periodo.")
                        }
                    }
                }
            }
        }
    }
}

/** Ya van en la cifra principal: el detalle no los repite. */
private val EN_LA_CIFRA = setOf("Ingresos", "Órdenes", "Boletos vendidos", "Ocupación")

@Composable
private fun PaceTotalsCard(pace: List<SalesPaceRow>) {
    val sold = pace.sumOf { it.sold ?: 0 }
    val capacity = pace.sumOf { it.capacity ?: 0 }
    val revenue = pace.sumOf { it.grossRevenue ?: 0.0 }
    val atRisk = pace.count { it.riskLevel == "at_risk" || it.riskLevel == "critical" }
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        EbtSectionHeader("En total", "Todos los eventos de la lista")
        Spacer(Modifier.height(EbtDimens.Gap))
        KpiGrid(
            listOf(
                Kpi("Eventos", formatInt(pace.size)),
                Kpi("Boletos vendidos", formatInt(sold), if (capacity > 0) "de ${formatInt(capacity)} de aforo" else null),
                Kpi("Ingresos brutos", formatMoneyCorto(revenue)),
                Kpi(
                    "En riesgo",
                    formatInt(atRisk),
                    if (atRisk > 0) "Van por debajo del ritmo" else "Ninguno por debajo",
                    if (atRisk > 0) EbtTone.Warning else EbtTone.Success,
                ),
            ),
        )
    }
}

@Composable
private fun PaceRow(row: SalesPaceRow, onClick: () -> Unit) {
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter), onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(row.title, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(
                    listOfNotNull(
                        formatEventDate(row.startsAt),
                        row.daysUntilEvent?.let { if (it >= 0) "faltan $it días" else "ya ocurrió" },
                    ).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted,
                )
            }
            Spacer(Modifier.width(EbtDimens.GapSmall))
            EbtChip(riskLabel(row.riskLevel), riskTone(row.riskLevel))
        }
        Spacer(Modifier.height(EbtDimens.GapSmall))
        EbtBarra(
            nombre = formatMoneyCorto(row.grossRevenue),
            valor = formatPercent(row.occupancyPercent?.div(100.0)),
            ratio = (row.occupancyPercent ?: 0.0) / 100.0,
            detalle = "${formatInt(row.sold)} de ${formatInt(row.capacity)} boletos",
        )
    }
}
