package mx.experiencebt.mobile.ui.event

import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.Spacer
import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.ui.util.formatCorto
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.ui.components.EbtPunto
import mx.experiencebt.mobile.ui.components.EbtBarrasPorDia
import mx.experiencebt.mobile.ui.components.EbtBarra
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import android.app.Application
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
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
import kotlinx.coroutines.CancellationException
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
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.util.formatInt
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
    /** Null: no se ha podido leer, y entonces no se ensena. */
    val origenes: OrigenesVenta? = null,
)

class EventReportsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(ReportsUiState())
    val state: StateFlow<ReportsUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventId: String, organizationId: String) {
        if (bound == eventId) return
        bound = eventId
        // Lo ultimo que se vio; la red lo pone al dia.
        Memoria.leer<ReportsUiState>("reportes:$eventId")?.let { _state.value = it }
        load(eventId, organizationId, initial = true)
    }

    fun refresh(eventId: String, organizationId: String) = load(eventId, organizationId, initial = false)

    /** Tocar la metrica ya seleccionada recarga su serie: nunca es un boton muerto. */
    fun selectMetric(eventId: String, organizationId: String, metric: String) {
        _state.update { it.copy(metric = metric) }
        loadSeries(eventId, organizationId, metric)
    }

    private fun load(eventId: String, organizationId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial && it.series == null, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                val leidos = repo.origenes(eventId)
                if (leidos.liga.startsWith("https://")) _state.update { it.copy(origenes = leidos) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Es un extra: se queda lo ultimo que se vio, o nada.
            }
        }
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
                Memoria.guardar("reportes:$eventId", _state.value.copy(load = LoadState.Idle))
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
        val isMoney = series?.unit?.lowercase() in setOf("mxn", "currency")

        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.id, orgId) }) {
            EbtTablero(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                espacio = EbtDimens.Gap,
            ) {
                if (ui.paceMissing) {
                    item(key = "pace-vacio", ancho = true) {
                        ConsoleNote(
                            "El ritmo de venta aparece cuando el evento abre su venta.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                } else {
                    val risk = JsonMaps.str(pace, "riskLevel")
                    item(key = "ingreso") {
                        EbtCifraPrincipal(
                            label = "Ingreso bruto",
                            value = formatMoneyCorto(JsonMaps.num(pace, "grossRevenue"), "MXN"),
                            modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                            datos = listOfNotNull(
                                "Boletos" to formatInt(JsonMaps.int(pace, "ticketsSold")),
                                "Ocupación" to (JsonMaps.num(pace, "occupancyPercent")?.let { formatPercent(it / 100.0) } ?: "—"),
                                JsonMaps.int(pace, "daysUntilEvent")?.takeIf { it >= 0 }?.let { "Días para el evento" to formatInt(it) },
                            ),
                        )
                    }
                    // Sin ventas no hay ritmo: el servidor contesta «en ritmo» aunque la venta no haya abierto.
                    if ((JsonMaps.int(pace, "ticketsSold") ?: 0) > 0) item(key = "ritmo") {
                        val real = JsonMaps.num(pace, "actualPace")
                        val esperado = JsonMaps.num(pace, "expectedPace")
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Ritmo de venta", fraseDeRitmo(JsonMaps.num(pace, "paceDelta")), trailing = { EbtChip(riskLabel(risk), riskTone(risk)) })
                            EbtBarra("Vendido", formatPercent(real), real ?: 0.0)
                            EbtBarra("Lo esperado a esta fecha", formatPercent(esperado), esperado ?: 0.0, color = EbtColors.Faint)
                            JsonMaps.int(pace, "remainingCapacity")?.let {
                                Text("Quedan ${formatInt(it)} lugares por vender", style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                            }
                        }
                    }
                }

                item(key = "metrica", ancho = true) {
                    Row(
                        Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = EbtDimens.Gutter),
                        horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                    ) {
                        Metrics.forEach { option ->
                            EbtFilterChip(option.label, option.key == ui.metric, { if (!ui.seriesLoading) vm.selectMetric(event.id, orgId, option.key) })
                        }
                    }
                }

                item(key = "serie", ancho = true) {
                    val valores = series?.points.orEmpty().map { it to (JsonMaps.num(it, "value") ?: 0.0) }
                    val escrito = { v: Double -> if (isMoney) formatMoneyCorto(v, "MXN") else formatInt(v.toInt()) }
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader(
                            "${Metrics.first { it.key == ui.metric }.label} por día",
                            when {
                                ui.seriesLoading -> "Cargando…"
                                ui.seriesError != null -> ui.seriesError
                                valores.isEmpty() -> "Sin movimientos en este periodo."
                                else -> "${escrito(valores.sumOf { it.second })} en ${valores.size} días"
                            },
                        )
                        if (valores.isNotEmpty() && !ui.seriesLoading) {
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            EbtBarrasPorDia(
                                valores.map { (p, v) ->
                                    val dia = JsonMaps.str(p, "bucket")
                                    EbtPunto((formatDay(dia) ?: dia).substringBeforeLast(" 20"), v, escrito(v))
                                },
                                corto = { if (isMoney) "$" + formatCorto(it) else formatCorto(it) },
                            )
                        }
                    }
                }

                val origenes = ui.origenes
                if (origenes != null) {
                    item(key = "origenes", ancho = true) { DeDondeLlegan(event, origenes, Modifier.padding(horizontal = EbtDimens.Gutter)) }
                }

                if (event.can("data:export")) {
                    item(key = "export", ancho = true) { DescargarVentas(event, Modifier.padding(horizontal = EbtDimens.Gutter)) }
                }
            }
        }
    }
}

private fun fraseDeRitmo(delta: Double?): String? = when {
    delta == null -> null
    delta >= 0.005 -> "Vas ${formatPercent(delta)} arriba de lo esperado"
    delta <= -0.005 -> "Vas ${formatPercent(-delta)} abajo de lo esperado"
    else -> "Vas justo como se esperaba"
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
