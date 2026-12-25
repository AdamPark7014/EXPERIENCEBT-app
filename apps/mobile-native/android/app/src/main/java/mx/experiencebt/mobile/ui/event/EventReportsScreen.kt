package mx.experiencebt.mobile.ui.event

import android.app.Application
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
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
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSelectedButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.components.EbtTablero

/**
 * Reportes del evento.
 *
 * `metrics/events/sales-pace` devuelve una fila por evento de la organizacion:
 * la de este evento trae ritmo real contra ritmo esperado, ocupacion e ingreso
 * bruto. `metrics/timeseries` SI acepta `eventId`, asi que la tabla por dia es
 * del evento y no de la organizacion.
 */

data class MetricOption(val key: String, val label: String)

private val Metrics = listOf(
    MetricOption("revenue", "Ingresos"),
    MetricOption("orders", "Órdenes"),
    MetricOption("tickets", "Boletos"),
    MetricOption("refunds", "Reembolsos"),
    MetricOption("checkins", "Accesos"),
)

data class ReportsUiState(
    val load: LoadState = LoadState(),
    val pace: Map<String, Any?>? = null,
    val paceMissing: Boolean = false,
    val metric: String = "revenue",
    val series: TimeSeriesResult? = null,
    val seriesLoading: Boolean = false,
    val seriesError: String? = null,
)

class EventReportsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(ReportsUiState())
    val state: StateFlow<ReportsUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventId: String, organizationId: String) {
        if (bound == eventId) return
        bound = eventId
        load(eventId, organizationId, initial = true)
    }

    fun refresh(eventId: String, organizationId: String) = load(eventId, organizationId, initial = false)

    /** Tocar la metrica ya seleccionada recarga su serie: nunca es un boton muerto. */
    fun selectMetric(eventId: String, organizationId: String, metric: String) {
        _state.update { it.copy(metric = metric) }
        loadSeries(eventId, organizationId, metric)
    }

    private fun load(eventId: String, organizationId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                val rows = repo.salesPace(organizationId)
                val mine = rows.firstOrNull { JsonMaps.str(it, "eventId") == eventId }
                _state.update {
                    it.copy(load = LoadState.Idle, pace = mine, paceMissing = mine == null)
                }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
                return@launch
            }
            loadSeries(eventId, organizationId, _state.value.metric)
        }
    }

    private fun loadSeries(eventId: String, organizationId: String, metric: String) {
        _state.update { it.copy(seriesLoading = true, seriesError = null) }
        viewModelScope.launch {
            try {
                val result = repo.timeseries(organizationId, eventId, metric)
                _state.update { it.copy(seriesLoading = false, series = result) }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        seriesLoading = false,
                        series = null,
                        seriesError = if (e.isForbidden()) {
                            "Tu cuenta no puede leer las series de este evento."
                        } else {
                            e.toUserMessage()
                        },
                    )
                }
            }
        }
    }
}

@Composable
fun EventReportsScreen(event: EventCard, padding: PaddingValues) {
    val vm: EventReportsViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id

    LaunchedEffect(event.id) { vm.bind(event.id, orgId) }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.pace != null || ui.series != null,
        what = "los reportes de este evento",
        onRetry = { vm.refresh(event.id, orgId) },
        modifier = Modifier.padding(padding),
    ) {
        val pace = ui.pace.orEmpty()
        val series = ui.series
        val isMoney = series?.unit.equals("mxn", ignoreCase = true)

        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.id, orgId) }) {
            EbtTablero(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                espacio = EbtDimens.Gap,
            ) {
                if (ui.paceMissing) {
                    item(key = "pace-vacio", ancho = true) {
                        ConsoleNote(
                            "El ritmo de venta no incluye este evento todavía: la API lo calcula sobre los eventos con venta abierta en el periodo actual.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                } else {
                    item(key = "pace-kpis", ancho = true) {
                        val risk = JsonMaps.str(pace, "riskLevel")
                        KpiGrid(
                            listOf(
                                Kpi("Boletos vendidos", formatInt(JsonMaps.int(pace, "ticketsSold"))),
                                Kpi(
                                    "Ocupación",
                                    JsonMaps.num(pace, "occupancyPercent")?.let { formatPercent(it / 100.0) } ?: "—",
                                    JsonMaps.int(pace, "remainingCapacity")?.let { "Quedan ${formatInt(it)}" },
                                ),
                                Kpi("Ingreso bruto", formatMoney(JsonMaps.num(pace, "grossRevenue"), "MXN")),
                                Kpi(
                                    "Ritmo",
                                    riskLabel(risk),
                                    JsonMaps.int(pace, "daysUntilEvent")?.let { "Faltan $it días" },
                                    riskTone(risk),
                                ),
                            ),
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    item(key = "pace-detalle") {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Ritmo de venta", "Real contra curva esperada")
                            DataRow("Ritmo real", JsonMaps.num(pace, "actualPace")?.let { formatPercent(it) } ?: "—")
                            DataRow("Ritmo esperado", JsonMaps.num(pace, "expectedPace")?.let { formatPercent(it) } ?: "—")
                            val delta = JsonMaps.num(pace, "paceDelta")
                            DataRow(
                                "Diferencia",
                                delta?.let { (if (it >= 0) "+" else "") + formatPercent(it) } ?: "—",
                            )
                            DataRow("Capacidad", formatInt(JsonMaps.int(pace, "totalCapacity")))
                        }
                    }
                }

                item(key = "metrica", ancho = true) {
                    Row(
                        Modifier
                            .padding(horizontal = EbtDimens.Gutter)
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                    ) {
                        Metrics.forEach { option ->
                            if (option.key == ui.metric) {
                                EbtSelectedButton(
                                    option.label,
                                    { vm.selectMetric(event.id, orgId, option.key) },
                                    enabled = !ui.seriesLoading,
                                )
                            } else {
                                EbtSecondaryButton(
                                    option.label,
                                    { vm.selectMetric(event.id, orgId, option.key) },
                                )
                            }
                        }
                    }
                }

                item(key = "serie-header", ancho = true) {
                    EbtSectionHeader(
                        series?.label ?: "Serie diaria",
                        when {
                            ui.seriesLoading -> "Cargando…"
                            series == null -> null
                            series.points.isEmpty() -> "Sin movimientos en el periodo"
                            else -> "${series.points.size} días · total ${
                                if (isMoney) formatMoney(series.points.sumOf { JsonMaps.num(it, "value") ?: 0.0 }, "MXN")
                                else formatInt(series.points.sumOf { (JsonMaps.num(it, "value") ?: 0.0).toInt() })
                            }"
                        },
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }

                if (ui.seriesError != null) {
                    item(key = "serie-error", ancho = true) {
                        ConsoleNote(
                            ui.seriesError.orEmpty(),
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                            EbtTone.Danger,
                        )
                    }
                } else if (series != null && series.points.isEmpty()) {
                    item(key = "serie-vacia", ancho = true) {
                        ConsoleNote(
                            "No hubo movimientos de esta métrica en el periodo que calcula la API.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                } else if (series != null) {
                    item(key = "serie") {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            Row(Modifier.fillMaxWidth()) {
                                Text(
                                    "Día",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = EbtColors.Muted,
                                    modifier = Modifier.weight(1f),
                                )
                                Text(
                                    if (isMoney) "Importe" else "Cantidad",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = EbtColors.Muted,
                                )
                            }
                            EbtDivider(Modifier.padding(vertical = 6.dp))
                            series.points.forEach { point ->
                                val value = JsonMaps.num(point, "value") ?: 0.0
                                DataRow(
                                    formatDay(JsonMaps.str(point, "bucket")) ?: JsonMaps.str(point, "bucket"),
                                    if (isMoney) formatMoney(value, "MXN") else formatInt(value.toInt()),
                                )
                            }
                        }
                    }
                }

                item(key = "export") {
                    ConsoleNote(
                        if (event.can("data:export")) {
                            "Tu cuenta puede exportar datos, pero la API móvil no expone un endpoint de exportación: el CSV se descarga desde la consola web."
                        } else {
                            "La exportación a CSV exige el permiso data:export, que tu cuenta no tiene en este evento."
                        },
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
            }
        }
    }
}

private fun riskLabel(risk: String): String = when (risk.lowercase()) {
    "on_track" -> "En ritmo"
    "watch" -> "Vigilar"
    "at_risk" -> "En riesgo"
    "critical" -> "Crítico"
    "" -> "—"
    else -> risk.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
}

private fun riskTone(risk: String): EbtTone = when (risk.lowercase()) {
    "on_track" -> EbtTone.Success
    "watch" -> EbtTone.Info
    "at_risk" -> EbtTone.Warning
    "critical" -> EbtTone.Danger
    else -> EbtTone.Neutral
}
