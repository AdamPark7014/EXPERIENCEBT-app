package mx.experiencebt.mobile.ui.event

import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.formatInt

/**
 * Auditoria de la organizacion.
 *
 * `GET /organization/{orgId}/audit` es por organizacion y pagina por cursor. El
 * filtro "solo este evento" se aplica sobre las filas ya traidas comparando
 * `entityId` con el id del evento: no hay filtro por evento en la API.
 */

private const val AuditPageSize = 50

data class AuditUiState(
    val load: LoadState = LoadState(),
    val rows: List<Map<String, Any?>> = emptyList(),
    val cursor: String? = null,
    val endReached: Boolean = false,
    val loadingMore: Boolean = false,
    val moreError: String? = null,
)

class EventAuditViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = EventConsoleRepository()
    private val _state = MutableStateFlow(AuditUiState())
    val state: StateFlow<AuditUiState> = _state.asStateFlow()
    private var bound: String? = null

    fun bind(organizationId: String) {
        if (bound == organizationId) return
        bound = organizationId
        load(organizationId, initial = true)
    }

    fun refresh(organizationId: String) = load(organizationId, initial = false)

    private fun load(organizationId: String, initial: Boolean) {
        _state.update { it.copy(load = LoadState(loading = initial, refreshing = !initial), moreError = null) }
        viewModelScope.launch {
            try {
                val rows = repo.audit(organizationId, null, AuditPageSize)
                _state.update {
                    it.copy(
                        load = LoadState.Idle,
                        rows = rows,
                        cursor = rows.lastOrNull()?.let { r -> JsonMaps.str(r, "id") }?.takeIf { s -> s.isNotBlank() },
                        endReached = rows.size < AuditPageSize,
                        loadingMore = false,
                    )
                }
            } catch (e: Exception) {
                _state.update { it.copy(load = e.toLoadState(), loadingMore = false) }
            }
        }
    }

    fun loadMore(organizationId: String) {
        val s = _state.value
        if (s.loadingMore || s.endReached || s.cursor == null) return
        _state.update { it.copy(loadingMore = true, moreError = null) }
        viewModelScope.launch {
            try {
                val next = repo.audit(organizationId, s.cursor, AuditPageSize)
                _state.update {
                    it.copy(
                        rows = it.rows + next,
                        cursor = next.lastOrNull()?.let { r -> JsonMaps.str(r, "id") }?.takeIf { c -> c.isNotBlank() },
                        endReached = next.size < AuditPageSize,
                        loadingMore = false,
                    )
                }
            } catch (e: Exception) {
                _state.update { it.copy(loadingMore = false, moreError = e.toUserMessage()) }
            }
        }
    }
}

@Composable
fun EventAuditScreen(event: EventCard, padding: PaddingValues) {
    val vm: EventAuditViewModel = viewModel()
    val ui by vm.state.collectAsState()
    val orgId = event.organization.id
    var onlyThisEvent by remember { mutableStateOf(false) }

    LaunchedEffect(orgId) { vm.bind(orgId) }

    val visible = if (onlyThisEvent) {
        ui.rows.filter { JsonMaps.str(it, "entityId") == event.id }
    } else {
        ui.rows
    }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.rows.isNotEmpty(),
        what = "la auditoría de esta organización",
        onRetry = { vm.refresh(orgId) },
        modifier = Modifier.padding(padding),
    ) {
        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(orgId) }) {
            LazyColumn(
                modifier = Modifier.padding(padding),
                contentPadding = PaddingValues(bottom = 32.dp),
            ) {
                item(key = "filtro") {
                    Row(
                        Modifier.fillMaxWidth().padding(EbtDimens.Gutter),
                        horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                    ) {
                        if (onlyThisEvent) {
                            EbtSecondaryButton("Toda la organización", { onlyThisEvent = false }, Modifier.weight(1f))
                            EbtPrimaryButton("Solo este evento", { onlyThisEvent = true }, Modifier.weight(1f))
                        } else {
                            EbtPrimaryButton("Toda la organización", { onlyThisEvent = false }, Modifier.weight(1f))
                            EbtSecondaryButton("Solo este evento", { onlyThisEvent = true }, Modifier.weight(1f))
                        }
                    }
                }

                item(key = "header") {
                    EbtSectionHeader(
                        if (onlyThisEvent) "Acciones sobre este evento" else "Acciones de ${event.organization.name}",
                        "${formatInt(visible.size)} de ${formatInt(ui.rows.size)} cargadas",
                        Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp),
                    )
                }

                if (visible.isEmpty()) {
                    item(key = "vacio") {
                        EbtEmpty(
                            if (onlyThisEvent) "Sin acciones de este evento" else "Sin acciones registradas",
                            if (onlyThisEvent) {
                                "En las ${formatInt(ui.rows.size)} entradas cargadas no hay ninguna que apunte a este evento. Carga más páginas o quita el filtro."
                            } else {
                                "La auditoría de esta organización está vacía."
                            },
                            if (!ui.endReached) "Cargar más" else null,
                            onAction = if (!ui.endReached) ({ vm.loadMore(orgId) }) else null,
                        )
                    }
                } else {
                    items(visible) { row ->
                        val metadata = JsonMaps.map(row, "metadata")
                        EbtRow(
                            title = auditActionLabel(JsonMaps.str(row, "action")),
                            subtitle = listOf(
                                JsonMaps.str(row, "entityType"),
                                JsonMaps.str(row, "entityId"),
                            ).filter { it.isNotBlank() }.joinToString(" · ").ifBlank { "Sin entidad" },
                            meta = listOfNotNull(
                                formatEventDate(JsonMaps.str(row, "createdAt")),
                                JsonMaps.str(row, "userId").takeIf { it.isNotBlank() }?.let { "Usuario $it" },
                                JsonMaps.str(row, "ipAddress").takeIf { it.isNotBlank() },
                                metadata.keys.take(3).joinToString(", ").takeIf { it.isNotBlank() },
                            ).joinToString(" · "),
                        )
                    }
                }

                if (ui.moreError != null) {
                    item(key = "more-error") {
                        ConsoleNote(
                            ui.moreError.orEmpty(),
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                            EbtTone.Danger,
                        )
                    }
                }

                if (!ui.endReached && ui.rows.isNotEmpty()) {
                    item(key = "mas") {
                        EbtSecondaryButton(
                            if (ui.loadingMore) "Cargando…" else "Cargar más",
                            { vm.loadMore(orgId) },
                            Modifier.padding(EbtDimens.Gutter).fillMaxWidth(),
                            enabled = !ui.loadingMore,
                        )
                    }
                }
            }
        }
    }
}

private fun auditActionLabel(action: String): String {
    if (action.isBlank()) return "Acción"
    return action
        .replace('.', ' ')
        .replace('_', ' ')
        .lowercase()
        .replaceFirstChar { it.uppercase() }
}
