package mx.experiencebt.mobile.ui.event

import mx.experiencebt.mobile.ui.components.LocalEnMenu
import mx.experiencebt.mobile.ui.components.LocalAncho
import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import mx.experiencebt.mobile.core.model.AccessLive
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.EventHub
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.statusTone
import mx.experiencebt.mobile.ui.components.EbtTablero

/**
 * Resumen del evento.
 *
 * El nucleo son los datos de `events/manage/{id}/hub`, que SI vienen por evento:
 * inventario y ventas agrupadas por canal. `metrics/access/live` se pide aparte
 * y su bloque desaparece si responde 403 —un PROMOTER sin `analytics:read` no
 * puede verlo y eso no es motivo para romper la pantalla—. Lo mismo con
 * `metrics/executive`, que ademas es de toda la organizacion.
 */

data class OverviewUiState(
    val load: LoadState = LoadState(),
    val hub: EventHub? = null,
    val live: AccessLive? = null,
    val executive: ExecutiveMetrics? = null,
)

class EventOverviewViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(OverviewUiState())
    val state: StateFlow<OverviewUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventId: String, organizationId: String) {
        if (bound == eventId) return
        bound = eventId
        load(eventId, organizationId, initial = true)
    }

    fun refresh(eventId: String, organizationId: String) = load(eventId, organizationId, initial = false)

    private fun load(eventId: String, organizationId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial)) }
        viewModelScope.launch {
            val hub = try {
                repo.hub(eventId)
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
                return@launch
            }
            // Los dos bloques opcionales se piden despues y por separado: que
            // falten no invalida el resumen.
            val live = try { repo.accessLive(organizationId, eventId) } catch (e: Exception) { null }
            val executive = try { repo.executive(organizationId, eventId) } catch (e: Exception) { null }
            _state.update {
                it.copy(load = LoadState.Idle, hub = hub, live = live, executive = executive)
            }
        }
    }
}

@Composable
fun EventOverviewScreen(
    event: EventCard,
    padding: PaddingValues,
    visibleModules: Set<String>,
    onOpenModule: (String) -> Unit,
) {
    val vm: EventOverviewViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id

    LaunchedEffect(event.id) { vm.bind(event.id, orgId) }

    val enMenu = LocalAncho.current.grande && LocalEnMenu.current

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.hub != null,
        what = "el resumen de este evento",
        onRetry = { vm.refresh(event.id, orgId) },
        modifier = Modifier.padding(padding),
    ) {
        val hub = ui.hub
        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.id, orgId) }) {
            EbtTablero(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                espacio = EbtDimens.Gap,
            ) {
                if (hub == null) {
                    item(key = "sin-datos", ancho = true) {
                        EbtEmpty(
                            "Sin datos del evento",
                            "La API respondió sin información para este evento.",
                            "Reintentar",
                            onAction = { vm.refresh(event.id, orgId) },
                        )
                    }
                    return@EbtTablero
                }

                val eventMap = hub.event.orEmpty()
                val inventory = hub.inventory.orEmpty()
                val channels = hub.channels.orEmpty()
                val currency = JsonMaps.str(eventMap, "currency").ifBlank { "MXN" }

                val revenue = channels.sumOf { channelRevenue(it) }
                val orders = channels.sumOf { channelOrders(it) }
                val capacity = JsonMaps.int(inventory, "total")
                val sold = JsonMaps.int(inventory, "sold")
                val held = JsonMaps.int(inventory, "held")
                val available = JsonMaps.int(inventory, "available")
                val occupancy = JsonMaps.num(inventory, "occupancyPercent")

                item(key = "cabecera") {
                    val status = JsonMaps.str(eventMap, "status").ifBlank { event.status }
                    val subtitle = listOfNotNull(
                        formatEventDate(JsonMaps.str(eventMap, "startsAt").ifBlank { event.startsAt }),
                        JsonMaps.str(JsonMaps.map(eventMap, "venue"), "name")
                            .ifBlank { event.venue?.name.orEmpty() }
                            .takeIf { it.isNotBlank() },
                    ).joinToString(" · ").takeIf { it.isNotBlank() }
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader(
                            title = JsonMaps.str(eventMap, "title").ifBlank { event.title },
                            subtitle = subtitle,
                            trailing = { EbtChip(eventStatusLabel(status), statusTone(status)) },
                        )
                    }
                }

                item(key = "kpis", ancho = true) {
                    KpiGrid(
                        listOf(
                            Kpi("Venta del evento", formatMoney(revenue, currency), "Órdenes completadas"),
                            Kpi("Órdenes", formatInt(orders)),
                            Kpi("Boletos vendidos", formatInt(sold)),
                            Kpi(
                                "Aforo",
                                if (occupancy != null) formatPercent(occupancy / 100.0) else "—",
                                if (capacity != null) "de ${formatInt(capacity)} lugares" else null,
                            ),
                        ),
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }

                item(key = "inventario") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Inventario", "Boletos de este evento")
                        DataRow("Capacidad total", formatInt(capacity))
                        DataRow("Vendidos", formatInt(sold))
                        DataRow("Apartados", formatInt(held))
                        DataRow("Disponibles", formatInt(available))
                    }
                }

                item(key = "canales") {
                    Column(verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                        EbtSectionHeader(
                            "Venta por canal",
                            "Órdenes completadas de este evento",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                        if (channels.isEmpty()) {
                            ConsoleNote(
                                "Todavía no hay órdenes completadas en ningún canal para este evento.",
                                Modifier.padding(horizontal = EbtDimens.Gutter),
                            )
                        } else {
                            EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter), padding = 0.dp) {
                                channels.forEachIndexed { index, row ->
                                    if (index > 0) EbtDivider()
                                    val name = channelLabel(JsonMaps.str(row, "channel"))
                                    EbtRow(
                                        title = name,
                                        subtitle = "${formatInt(channelOrders(row))} órdenes",
                                        trailing = {
                                            EbtChip(formatMoney(channelRevenue(row), currency), EbtTone.Brand)
                                        },
                                    )
                                }
                            }
                        }
                    }
                }

                val live = ui.live
                val entries = live?.entriesToday
                val exits = live?.exitsToday
                if (live != null && (entries != null || exits != null)) {
                    item(key = "puerta-header", ancho = true) {
                        EbtSectionHeader(
                            "Actividad en puerta",
                            "Escaneos de hoy",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    item(key = "puerta", ancho = true) {
                        val latency = live.latency.orEmpty()
                        val avg = JsonMaps.num(latency, "avgMsToday")
                        KpiGrid(
                            listOfNotNull(
                                entries?.let { Kpi("Entradas hoy", formatInt(it), tone = EbtTone.Success) },
                                exits?.let { Kpi("Salidas hoy", formatInt(it)) },
                                avg?.let { Kpi("Latencia media", "${it.toInt()} ms", "Escaneos de hoy") },
                            ),
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }

                val execKpis = executiveKpis(ui.executive, currency)
                if (execKpis.isNotEmpty()) {
                    item(key = "exec-header", ancho = true) {
                        EbtSectionHeader(
                            "Organización",
                            "Periodo en curso de ${event.organization.name}",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    item(key = "exec", ancho = true) { KpiGrid(execKpis, Modifier.padding(horizontal = EbtDimens.Gutter)) }
                }

                val links = listOf("orders" to "Ver órdenes", "reports" to "Ver reportes", "channels" to "Ver canales")
                    .filter { visibleModules.contains(it.first) }
                // En tableta esos modulos ya estan a la vista en el menu lateral.
                if (links.isNotEmpty() && !enMenu) {
                    item(key = "atajos") {
                        Column(
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                            verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                        ) {
                            links.forEach { (key, label) ->
                                EbtSecondaryButton(label, { onOpenModule(key) }, Modifier.fillMaxWidth())
                            }
                        }
                    }
                }
            }
        }
    }
}

// --------------------------------------------------------------- lectura del hub

internal fun channelRevenue(row: Map<String, Any?>): Double =
    JsonMaps.num(JsonMaps.map(row, "_sum"), "totalAmount")
        ?: JsonMaps.num(row, "revenue", "totalAmount")
        ?: 0.0

internal fun channelOrders(row: Map<String, Any?>): Int =
    JsonMaps.int(row, "_count") ?: JsonMaps.int(JsonMaps.map(row, "_count"), "_all") ?: 0

/**
 * Los KPIs ya vienen aplanados por `parseExecutiveMetrics`. Se pinta unicamente
 * lo que traiga valor: cero KPIs inventados.
 */
private fun executiveKpis(m: ExecutiveMetrics?, currency: String): List<Kpi> {
    if (m == null) return emptyList()
    return listOfNotNull(
        m.revenue?.let { Kpi("Ingresos", formatMoney(it, currency)) },
        m.netRevenue?.let { Kpi("Ingresos netos", formatMoney(it, currency)) },
        m.ordersCount?.let { Kpi("Órdenes", formatInt(it)) },
        m.ticketsSold?.let { Kpi("Boletos", formatInt(it)) },
        m.avgTicket?.let { Kpi("Ticket promedio", formatMoney(it, currency)) },
        m.refunds?.let { Kpi("Reembolsos", formatMoney(it, currency), tone = EbtTone.Warning) },
        m.capacity?.let { Kpi("Capacidad", formatInt(it)) },
        m.occupancyRate?.let { Kpi("Ocupación", formatPercent(it)) },
    )
}
