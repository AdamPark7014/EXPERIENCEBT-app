package mx.experiencebt.mobile.ui.event

import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.Spacer
import androidx.compose.ui.Alignment
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.components.EbtBarra
import mx.experiencebt.mobile.ui.components.EbtLeyenda
import mx.experiencebt.mobile.ui.components.EbtAnillo
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.ui.components.EbtPortada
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
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt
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
                            "No pudimos cargar la información de este evento.",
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
                    EbtPortada(
                        url = event.image,
                        titulo = JsonMaps.str(eventMap, "title").ifBlank { event.title },
                        linea = listOfNotNull(
                            formatEventDate(JsonMaps.str(eventMap, "startsAt").ifBlank { event.startsAt }),
                            JsonMaps.str(JsonMaps.map(eventMap, "venue"), "name")
                                .ifBlank { event.venue?.name.orEmpty() }
                                .takeIf { it.isNotBlank() },
                        ).joinToString(" · "),
                        modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                        estado = eventStatusLabel(status),
                        tono = statusTone(status),
                    )
                }

                item(key = "venta") {
                    EbtCifraPrincipal(
                        label = "Venta del evento",
                        value = formatMoneyCorto(revenue, currency),
                        modifier = Modifier.padding(horizontal = EbtDimens.Gutter),
                        detalle = "Órdenes completadas en todos los canales",
                        datos = listOfNotNull(
                            "Órdenes" to formatInt(orders),
                            "Boletos" to formatInt(sold),
                            if (orders > 0) "Por orden" to formatMoneyCorto(Math.round(revenue / orders).toDouble(), currency) else null,
                        ),
                    )
                }

                item(key = "inventario") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Aforo", capacity?.let { "${formatInt(it)} lugares en total" })
                        Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            EbtAnillo((occupancy ?: 0.0) / 100.0, occupancy?.let { formatPercent(it / 100.0) } ?: "—")
                            Column(Modifier.weight(1f).padding(start = 20.dp)) {
                                EbtLeyenda("Vendidos", formatInt(sold), EbtColors.Grafica)
                                EbtLeyenda("Apartados", formatInt(held), EbtColors.Warning)
                                EbtLeyenda("Disponibles", formatInt(available), EbtColors.BorderStrong)
                            }
                        }
                    }
                }

                item(key = "canales") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Venta por canal", if (channels.isEmpty()) "Todavía no hay ventas" else "Dónde compró la gente")
                        channels.sortedByDescending { channelRevenue(it) }.forEach { row ->
                            EbtBarra(
                                nombre = channelLabel(JsonMaps.str(row, "channel")),
                                valor = formatMoneyCorto(channelRevenue(row), currency),
                                ratio = if (revenue > 0) channelRevenue(row) / revenue else 0.0,
                                detalle = listOfNotNull(
                                    "${formatInt(channelOrders(row))} órdenes",
                                    if (revenue > 0) formatPercent(channelRevenue(row) / revenue) + " de la venta" else null,
                                ).joinToString(" · "),
                            )
                        }
                    }
                }

                val live = ui.live
                val entries = live?.entriesToday
                val exits = live?.exitsToday
                if (entries != null || exits != null) {
                    item(key = "puerta") {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("En la puerta hoy")
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            KpiGrid(
                                listOfNotNull(
                                    entries?.let { Kpi("Entradas", formatInt(it)) },
                                    exits?.let { Kpi("Salidas", formatInt(it)) },
                                ),
                            )
                        }
                    }
                }

                val execKpis = executiveKpis(ui.executive, currency)
                if (execKpis.isNotEmpty()) {
                    item(key = "exec") {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Este mes")
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            KpiGrid(execKpis)
                        }
                    }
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
        m.revenue?.let { Kpi("Ingresos", formatMoneyCorto(it, currency)) },
        m.netRevenue?.let { Kpi("Ingresos netos", formatMoneyCorto(it, currency)) },
        m.avgTicket?.let { Kpi("Boleto promedio", formatMoneyCorto(it, currency)) },
        m.refunds?.let { Kpi("Reembolsos", formatMoneyCorto(it, currency), tone = EbtTone.Warning) },
    )
}
