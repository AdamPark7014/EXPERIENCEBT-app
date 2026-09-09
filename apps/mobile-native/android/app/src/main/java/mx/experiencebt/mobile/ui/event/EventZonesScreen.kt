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
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatInt

/**
 * Zonas de acceso del recinto y aforo en vivo.
 *
 * Las zonas cuelgan del RECINTO, no del evento: `venues/{venueId}/access-zones`.
 * Listarlas exige `ticket:scan` y crearlas o editarlas `access:manage`, asi que
 * un administrador que no escanea vera 403 al listar y la pantalla lo dice.
 */

data class ZonesUiState(
    val load: LoadState = LoadState(),
    val venueId: String? = null,
    val zones: List<Map<String, Any?>> = emptyList(),
    val entriesToday: Int? = null,
    val exitsToday: Int? = null,
    val working: Boolean = false,
    val actionError: String? = null,
)

class EventZonesViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(ZonesUiState())
    val state: StateFlow<ZonesUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(eventId: String, organizationId: String, venueId: String?, wantsLive: Boolean) {
        if (bound == eventId) return
        bound = eventId
        load(eventId, organizationId, venueId, wantsLive, initial = true)
    }

    fun refresh(eventId: String, organizationId: String, venueId: String?, wantsLive: Boolean) =
        load(eventId, organizationId, venueId, wantsLive, initial = false)

    private fun load(
        eventId: String,
        organizationId: String,
        venueId: String?,
        wantsLive: Boolean,
        initial: Boolean,
    ) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial)) }
        viewModelScope.launch {
            try {
                // El recinto viene del bootstrap cuando esta; si no, del hub.
                val resolvedVenue = venueId?.takeIf { it.isNotBlank() } ?: run {
                    val hubEvent = repo.hub(eventId).event.orEmpty()
                    JsonMaps.str(hubEvent, "venueId")
                        .ifBlank { JsonMaps.str(JsonMaps.map(hubEvent, "venue"), "id") }
                }
                if (resolvedVenue.isBlank()) {
                    _state.update {
                        it.copy(load = LoadState(loading = false, error = "Este evento no tiene recinto asociado."))
                    }
                    return@launch
                }
                val zones = repo.zones(resolvedVenue)
                var entries: Int? = null
                var exits: Int? = null
                if (wantsLive) {
                    try {
                        val live = repo.accessLive(organizationId, eventId)
                        entries = live.entriesToday
                        exits = live.exitsToday
                    } catch (e: Exception) {
                        entries = null
                        exits = null
                    }
                }
                _state.update {
                    it.copy(
                        load = LoadState.Idle,
                        venueId = resolvedVenue,
                        zones = zones,
                        entriesToday = entries,
                        exitsToday = exits,
                    )
                }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState()) }
            }
        }
    }

    fun createZone(name: String, capacity: Int?, eventId: String, organizationId: String, wantsLive: Boolean, onDone: () -> Unit) {
        val venue = _state.value.venueId ?: return
        _state.update { it.copy(working = true, actionError = null) }
        viewModelScope.launch {
            try {
                repo.createZone(venue, name, capacity)
                _state.update { it.copy(working = false) }
                onDone()
                load(eventId, organizationId, venue, wantsLive, initial = false)
            } catch (e: Exception) {
                _state.update { it.copy(working = false, actionError = e.toUserMessage()) }
            }
        }
    }

    fun updateZone(zoneId: String, name: String?, capacity: Int?, eventId: String, organizationId: String, wantsLive: Boolean, onDone: () -> Unit) {
        val venue = _state.value.venueId ?: return
        _state.update { it.copy(working = true, actionError = null) }
        viewModelScope.launch {
            try {
                repo.updateZone(venue, zoneId, name, capacity)
                _state.update { it.copy(working = false) }
                onDone()
                load(eventId, organizationId, venue, wantsLive, initial = false)
            } catch (e: Exception) {
                _state.update { it.copy(working = false, actionError = e.toUserMessage()) }
            }
        }
    }

    fun clearActionError() = _state.update { it.copy(actionError = null) }
}

@Composable
fun EventZonesScreen(event: EventCard, padding: PaddingValues) {
    val vm: EventZonesViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id
    val canManage = event.can("access:manage")
    val wantsLive = event.can("analytics:read")

    var creating by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<Map<String, Any?>?>(null) }

    LaunchedEffect(event.id) { vm.bind(event.id, orgId, event.venue?.id, wantsLive) }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.zones.isNotEmpty(),
        what = "las zonas de acceso de este recinto",
        onRetry = { vm.refresh(event.id, orgId, event.venue?.id, wantsLive) },
        modifier = Modifier.padding(padding),
    ) {
        EbtScreen(
            isRefreshing = ui.load.refreshing,
            onRefresh = { vm.refresh(event.id, orgId, event.venue?.id, wantsLive) },
        ) {
            LazyColumn(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
            ) {
                if (ui.entriesToday != null || ui.exitsToday != null) {
                    item(key = "aforo") {
                        KpiGrid(
                            listOfNotNull(
                                ui.entriesToday?.let { Kpi("Entradas hoy", formatInt(it), tone = EbtTone.Success) },
                                ui.exitsToday?.let { Kpi("Salidas hoy", formatInt(it)) },
                            ),
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }

                item(key = "header") {
                    EbtSectionHeader(
                        "Zonas del recinto",
                        event.venue?.name ?: "Puertas y capacidades",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }

                if (ui.zones.isEmpty()) {
                    item(key = "vacio") {
                        EbtEmpty(
                            "Sin zonas de acceso",
                            if (canManage) {
                                "Este recinto no tiene zonas. Créalas para separar puertas y llevar aforo por área."
                            } else {
                                "Este recinto no tiene zonas de acceso configuradas."
                            },
                            if (canManage) "Crear zona" else null,
                            onAction = if (canManage) ({ creating = true }) else null,
                        )
                    }
                } else {
                    items(ui.zones) { zone ->
                        val capacity = JsonMaps.int(zone, "capacity")
                        val scans = JsonMaps.int(JsonMaps.map(zone, "_count"), "scans")
                        val gates = (zone["gateLabels"] as? List<*>)?.filterIsInstance<String>().orEmpty()
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader(
                                JsonMaps.str(zone, "name").ifBlank { "Zona sin nombre" },
                                JsonMaps.str(zone, "slug").ifBlank { null },
                                trailing = {
                                    EbtChip(
                                        if (capacity != null) "${formatInt(capacity)} lugares" else "Sin cupo fijo",
                                        if (capacity != null) EbtTone.Brand else EbtTone.Neutral,
                                    )
                                },
                            )
                            if (gates.isNotEmpty()) DataRow("Puertas", gates.joinToString(", "))
                            if (scans != null) DataRow("Escaneos registrados", formatInt(scans))
                            if (canManage) {
                                Spacer(Modifier.height(EbtDimens.GapSmall))
                                EbtSecondaryButton(
                                    "Editar capacidad",
                                    { editing = zone },
                                    Modifier.fillMaxWidth(),
                                    enabled = !ui.working,
                                )
                            }
                        }
                    }
                }

                item(key = "acciones") {
                    if (canManage) {
                        EbtPrimaryButton(
                            "Crear zona",
                            { creating = true },
                            Modifier.padding(horizontal = EbtDimens.Gutter).fillMaxWidth(),
                            enabled = !ui.working,
                        )
                    } else {
                        ConsoleNote(
                            "Crear o editar zonas exige el permiso access:manage.",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                        )
                    }
                }

                item(key = "nota") {
                    ConsoleNote(
                        "Las zonas pertenecen al recinto: lo que cambies aquí afecta a todos los eventos que se celebren en él.",
                        Modifier.padding(horizontal = EbtDimens.Gutter),
                    )
                }
            }
        }
    }

    if (creating && canManage) {
        ZoneDialog(
            title = "Crear zona",
            initialName = "",
            initialCapacity = null,
            nameEditable = true,
            working = ui.working,
            error = ui.actionError,
            onDismiss = { creating = false; vm.clearActionError() },
            onConfirm = { name, capacity ->
                vm.createZone(name, capacity, event.id, orgId, wantsLive) { creating = false }
            },
        )
    }

    val zoneToEdit = editing
    if (zoneToEdit != null && canManage) {
        ZoneDialog(
            title = "Editar zona",
            initialName = JsonMaps.str(zoneToEdit, "name"),
            initialCapacity = JsonMaps.int(zoneToEdit, "capacity"),
            nameEditable = true,
            working = ui.working,
            error = ui.actionError,
            onDismiss = { editing = null; vm.clearActionError() },
            onConfirm = { name, capacity ->
                vm.updateZone(
                    JsonMaps.str(zoneToEdit, "id"),
                    name,
                    capacity,
                    event.id,
                    orgId,
                    wantsLive,
                ) { editing = null }
            },
        )
    }
}

@Composable
private fun ZoneDialog(
    title: String,
    initialName: String,
    initialCapacity: Int?,
    nameEditable: Boolean,
    working: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onConfirm: (String, Int?) -> Unit,
) {
    var name by remember(initialName) { mutableStateOf(initialName) }
    var capacityText by remember(initialCapacity) { mutableStateOf(initialCapacity?.toString().orEmpty()) }
    val nameOk = name.trim().length in 1..120
    val capacity = capacityText.trim().toIntOrNull()
    val capacityOk = capacityText.isBlank() || (capacity != null && capacity in 0..500_000)

    ConsoleDialog(
        title = title,
        confirmLabel = "Guardar",
        confirmEnabled = nameOk && capacityOk,
        working = working,
        onConfirm = { onConfirm(name.trim(), capacity) },
        onDismiss = onDismiss,
    ) {
        EbtTextField(
            value = name,
            onValueChange = { if (it.length <= 120) name = it },
            label = "Nombre de la zona",
            enabled = nameEditable && !working,
            error = if (name.isNotEmpty() && !nameOk) "Entre 1 y 120 caracteres" else null,
        )
        Spacer(Modifier.height(EbtDimens.GapSmall))
        EbtTextField(
            value = capacityText,
            onValueChange = { new -> capacityText = new.filter { it.isDigit() }.take(6) },
            label = "Capacidad",
            hint = "Déjalo vacío si la zona no tiene cupo fijo",
            error = if (!capacityOk) "Hasta 500,000" else null,
            keyboardType = KeyboardType.Number,
            enabled = !working,
        )
        if (error != null) {
            Spacer(Modifier.height(EbtDimens.GapSmall))
            Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
        }
    }
}
