package mx.experiencebt.mobile.ui.event

import android.app.Application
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
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoney
import mx.experiencebt.mobile.ui.util.formatPercent
import mx.experiencebt.mobile.ui.util.statusLabel
import mx.experiencebt.mobile.ui.util.statusTone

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
            LazyColumn(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            ) {
                item(key = "inventario") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                        EbtSectionHeader("Inventario del evento", "Base sobre la que se reparte")
                        DataRow("Capacidad total", formatInt(capacity))
                        DataRow("Vendidos", formatInt(JsonMaps.int(inventory, "sold")))
                        DataRow("Apartados", formatInt(JsonMaps.int(inventory, "held")))
                        DataRow("Disponibles", formatInt(JsonMaps.int(inventory, "available")))
                        val occ = JsonMaps.num(inventory, "occupancyPercent")
                        if (occ != null) DataRow("Ocupación", formatPercent(occ / 100.0))
                    }
                }

                item(key = "canales-header") {
                    EbtSectionHeader(
                        "Venta por canal",
                        formatMoney(totalRevenue, currency) + " en total",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }

                if (channels.isEmpty()) {
                    item(key = "canales-vacio") {
                        EbtEmpty(
                            "Ningún canal ha vendido",
                            "Cuando entren órdenes completadas aparecerá aquí el reparto por canal.",
                        )
                    }
                } else {
                    items(channels) { row ->
                        val revenue = channelRevenue(row)
                        val share = if (totalRevenue > 0) revenue / totalRevenue else null
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader(
                                channelLabel(JsonMaps.str(row, "channel")),
                                "${formatInt(channelOrders(row))} órdenes completadas",
                                trailing = { EbtChip(formatMoney(revenue, currency), EbtTone.Brand) },
                            )
                            if (share != null) DataRow("Participación", formatPercent(share))
                        }
                    }
                }

                if (ui.health.isNotEmpty()) {
                    item(key = "salud-header") {
                        EbtSectionHeader(
                            "Salud de canales",
                            "Reportada por la API",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                    items(ui.health) { h ->
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader(
                                h.name ?: channelLabel(h.channel),
                                null,
                                trailing = {
                                    EbtChip(statusLabel(h.status), statusTone(h.status))
                                },
                            )
                            if (h.allocated != null) DataRow("Asignados", formatInt(h.allocated))
                            if (h.sold != null) DataRow("Vendidos", formatInt(h.sold))
                            if (h.remaining != null) DataRow("Restantes", formatInt(h.remaining))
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
                            "Reasignar inventario exige el permiso event:write.",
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
