package mx.experiencebt.mobile.ui.event

import android.app.Application
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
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
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSegmentos
import mx.experiencebt.mobile.ui.platform.ListaAuditoria
import mx.experiencebt.mobile.ui.platform.parseAudit
import mx.experiencebt.mobile.ui.theme.EbtDimens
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

    val visible = remember(ui.rows, onlyThisEvent) {
        parseAudit(ui.rows).filter { !onlyThisEvent || it.entityId == event.id }
    }

    ConsoleStateHost(
        state = ui.load,
        hasContent = ui.rows.isNotEmpty(),
        what = "la auditoría de esta organización",
        onRetry = { vm.refresh(orgId) },
        modifier = Modifier.padding(padding),
    ) {
        EbtScreen(isRefreshing = ui.load.refreshing, onRefresh = { vm.refresh(orgId) }) {
            ListaAuditoria(
                visible, !ui.endReached, Modifier.padding(padding),
                cargando = ui.loadingMore, error = ui.moreError,
                vacio = if (onlyThisEvent) "En las ${formatInt(ui.rows.size)} acciones más recientes no hay ninguna de este evento." else "Aquí verás quién hizo cada cambio y cuándo.",
                onMas = { vm.loadMore(orgId) },
            ) {
                EbtSegmentos(
                    listOf("evento" to "Este evento", "todas" to "Todas"),
                    if (onlyThisEvent) "evento" else "todas",
                    { onlyThisEvent = it == "evento" },
                    Modifier.padding(horizontal = EbtDimens.Gutter).padding(bottom = EbtDimens.Gap),
                )
            }
        }
    }
}
