package mx.experiencebt.mobile.ui.event

import androidx.compose.ui.Alignment
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.components.EbtBarra
import mx.experiencebt.mobile.ui.components.EbtLeyenda
import mx.experiencebt.mobile.ui.components.EbtAnillo
import android.app.Application
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.ChannelHealth
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.EventHub
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.components.EbtTablero

/**
 * Canales de venta del evento.
 *
 * El reparto real por canal sale del hub (`channels`, agrupado por canal con su
 * importe y numero de ordenes) y del inventario del evento. `channels/{id}/health`
 * se pide tambien: si responde, sus filas se suman; si no, la pantalla se queda
 * con los datos del hub en vez de fallar.
 */

data class ChannelsUiState(
    val load: LoadState = LoadState(),
    val hub: EventHub? = null,
    val health: List<ChannelHealth> = emptyList(),
    val healthForbidden: Boolean = false,
    val working: Boolean = false,
    val actionError: String? = null,
)

class EventChannelsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(ChannelsUiState())
    val state: StateFlow<ChannelsUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventId: String) {
        if (bound == eventId) return
        bound = eventId
        load(eventId, initial = true)
    }

    fun refresh(eventId: String) = load(eventId, initial = false)

    private fun load(eventId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                val hub = repo.hub(eventId)
                var health: List<ChannelHealth> = emptyList()
                var denied = false
                try {
                    health = repo.channelHealth(eventId)
                } catch (e: Exception) {
                    denied = e.isForbidden()
                }
                _state.update {
                    it.copy(load = LoadState.Idle, hub = hub, health = health, healthForbidden = denied)
                }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
            }
        }
    }

    fun allocate(eventId: String, totalTickets: Int, onDone: () -> Unit) {
        _state.update { it.copy(working = true, actionError = null) }
        viewModelScope.launch {
            try {
                repo.allocate(eventId, totalTickets)
                _state.update { it.copy(working = false) }
                onDone()
                load(eventId, initial = false)
            } catch (e: Exception) {
                _state.update { it.copy(working = false, actionError = e.toUserMessage()) }
            }
        }
    }

    fun clearActionError() = _state.update { it.copy(actionError = null) }
}

@Composable
fun EventChannelsScreen(event: EventCard, padding: PaddingValues) {
    val vm: EventChannelsViewModel = viewModel()
    val ui by vm.state.collectAsState()
    var showAllocate by remember { mutableStateOf(false) }
    val canWrite = event.can("event:write")

    LaunchedEffect(event.id) { vm.bind(event.id) }

    val inventory = ui.hub?.inventory.orEmpty()
    val capacity = JsonMaps.int(inventory, "total")

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.hub != null,
        what = "los canales de este evento",
        onRetry = { vm.refresh(event.id) },
        modifier = Modifier.padding(padding),
    ) {
        val channels = ui.hub?.channels.orEmpty()
        val currency = JsonMaps.str(ui.hub?.event.orEmpty(), "currency").ifBlank { "MXN" }
        val totalRevenue = channels.sumOf { channelRevenue(it) }

        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(event.id) }) {
            EbtTablero(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                espacio = EbtDimens.Gap,
            ) {
                item(key = "inventario") {
                    val occ = JsonMaps.num(inventory, "occupancyPercent")
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Boletos del evento", "${formatInt(capacity)} para repartir entre los canales")
                        Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            EbtAnillo((occ ?: 0.0) / 100.0, occ?.let { formatPercent(it / 100.0) } ?: "—")
                            Column(Modifier.weight(1f).padding(start = 20.dp)) {
                                EbtLeyenda("Vendidos", formatInt(JsonMaps.int(inventory, "sold")), EbtColors.Grafica)
                                EbtLeyenda("Apartados", formatInt(JsonMaps.int(inventory, "held")), EbtColors.Warning)
                                EbtLeyenda("Disponibles", formatInt(JsonMaps.int(inventory, "available")), EbtColors.BorderStrong)
                            }
                        }
                    }
                }

                item(key = "canales") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Venta por canal", if (channels.isEmpty()) "Todavía no hay ventas" else formatMoneyCorto(totalRevenue, currency) + " en total")
                        channels.sortedByDescending { channelRevenue(it) }.forEach { row ->
                            val revenue = channelRevenue(row)
                            EbtBarra(
                                nombre = channelLabel(JsonMaps.str(row, "channel")),
                                valor = formatMoneyCorto(revenue, currency),
                                ratio = if (totalRevenue > 0) revenue / totalRevenue else 0.0,
                                detalle = "${formatInt(channelOrders(row))} órdenes",
                            )
                        }
                    }
                }

                if (ui.health.isNotEmpty()) {
                    item(key = "salud") {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Boletos por canal", "Cuánto lleva vendido cada uno de lo que tiene asignado")
                            ui.health.forEach { h ->
                                val asignados = h.allocated ?: 0
                                val vendidos = h.sold ?: 0
                                val ratio = if (asignados > 0) vendidos.toDouble() / asignados else 0.0
                                EbtBarra(
                                    nombre = channelLabel(h.name ?: h.channel),
                                    valor = formatPercent(ratio),
                                    ratio = ratio,
                                    detalle = "${formatInt(h.sold)} de ${formatInt(h.allocated)}" + (h.remaining?.let { ", quedan ${formatInt(it)}" } ?: ""),
                                )
                            }
                        }
                    }
                } else if (ui.healthForbidden) {
                    item(key = "salud-403") {
                        ConsoleNote(
                            "El detalle de salud por canal necesita permisos que tu cuenta no tiene en este evento.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                            EbtTone.Warning,
                        )
                    }
                }

                item(key = "acciones") {
                    if (canWrite) {
                        EbtPrimaryButton(
                            "Reasignar inventario",
                            { showAllocate = true },
                            Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth(),
                            enabled = !ui.working,
                        )
                    } else {
                        ConsoleNote(
                            "Tu cuenta solo puede consultar los canales.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }

                item(key = "nota") {
                    ConsoleNote(
                        "La reasignación reparte el total que indiques entre los canales según los porcentajes ya configurados para este evento. Esos porcentajes se editan en la consola web.",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
            }
        }
    }

    if (showAllocate && canWrite) {
        AllocateDialog(
            suggested = capacity,
            working = ui.working,
            error = ui.actionError,
            onDismiss = { showAllocate = false; vm.clearActionError() },
            onConfirm = { total -> vm.allocate(event.id, total) { showAllocate = false } },
        )
    }
}

@Composable
private fun AllocateDialog(
    suggested: Int?,
    working: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onConfirm: (Int) -> Unit,
) {
    var text by remember { mutableStateOf(suggested?.toString().orEmpty()) }
    var confirming by remember { mutableStateOf(false) }
    val parsed = text.trim().toIntOrNull()
    val valid = parsed != null && parsed >= 0

    if (confirming && parsed != null) {
        ConsoleDialog(
            title = "Confirmar reasignación",
            confirmLabel = "Sí, reasignar",
            working = working,
            onConfirm = { onConfirm(parsed) },
            onDismiss = { if (!working) confirming = false },
        ) {
            Text(
                "Se repartirán ${formatInt(parsed)} boletos entre los canales configurados. El reparto anterior se sobrescribe.",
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
        title = "Reasignar inventario",
        confirmLabel = "Continuar",
        confirmEnabled = valid,
        working = working,
        onConfirm = { confirming = true },
        onDismiss = onDismiss,
    ) {
        EbtTextField(
            value = text,
            onValueChange = { new -> text = new.filter { it.isDigit() }.take(7) },
            label = "Boletos a repartir",
            hint = if (suggested != null) "Capacidad del evento: ${formatInt(suggested)}" else "Número entero",
            error = if (text.isNotBlank() && !valid) "Escribe un número entero" else null,
            keyboardType = KeyboardType.Number,
        )
        if (error != null) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
        }
    }
}
