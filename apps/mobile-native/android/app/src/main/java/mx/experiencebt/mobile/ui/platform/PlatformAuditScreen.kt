package mx.experiencebt.mobile.ui.platform

import android.app.Application
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

data class PlatformAuditUiState(
    val loading: Boolean = false,
    val refreshing: Boolean = false,
    val loadingMore: Boolean = false,
    val entries: List<AuditEntry> = emptyList(),
    val hasMore: Boolean = false,
    val error: Throwable? = null,
    val moreError: String? = null,
)

class PlatformAuditViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformAuditUiState())
    val state: StateFlow<PlatformAuditUiState> = _state
    private var organizationId: String? = null

    fun load(organizationId: String, force: Boolean = false) {
        if (this.organizationId == organizationId && !force && _state.value.entries.isNotEmpty()) return
        this.organizationId = organizationId
        _state.update { it.copy(loading = it.entries.isEmpty(), refreshing = it.entries.isNotEmpty(), error = null, moreError = null) }
        viewModelScope.launch {
            val result = attempt { repo.audit(organizationId, cursor = null) }
            val entries = result.getOrNull()
            _state.value = PlatformAuditUiState(
                loading = false,
                refreshing = false,
                entries = entries.orEmpty(),
                hasMore = (entries?.size ?: 0) >= PlatformRepository.AUDIT_PAGE,
                error = result.exceptionOrNull(),
            )
        }
    }

    fun loadMore() {
        val orgId = organizationId ?: return
        val current = _state.value
        if (current.loadingMore || !current.hasMore) return
        val cursor = current.entries.lastOrNull()?.id ?: return
        _state.update { it.copy(loadingMore = true, moreError = null) }
        viewModelScope.launch {
            val result = attempt { repo.audit(orgId, cursor = cursor) }
            val page = result.getOrNull()
            if (page == null) {
                _state.update { it.copy(loadingMore = false, moreError = result.exceptionOrNull()?.toUserMessage()) }
            } else {
                val merged = (current.entries + page).distinctBy { it.id }
                _state.update {
                    it.copy(
                        loadingMore = false,
                        entries = merged,
                        hasMore = page.size >= PlatformRepository.AUDIT_PAGE && page.isNotEmpty(),
                    )
                }
            }
        }
    }

    fun reset() {
        organizationId = null
        _state.value = PlatformAuditUiState()
    }
}

/**
 * Historial de acciones de un cliente. La ruta lleva el id de la organizacion en
 * el path, asi que aqui no hay "todos": primero se elige cliente.
 */
@Composable
fun PlatformAuditScreen(onBack: () -> Unit) {
    val vm: PlatformAuditViewModel = viewModel()
    val state by vm.state.collectAsState()
    val orgs by PlatformScope.orgs.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()

    LaunchedEffect(orgId) {
        val id = orgId
        if (id == null) vm.reset() else vm.load(id)
    }

    val clientName = orgs.firstOrNull { it.id == orgId }?.name
    val failure = state.error

    EbtModuleScaffold(
        title = "Auditoría",
        showBack = true,
        onBack = onBack,
        actions = { PildoraCliente() },
    ) { padding ->
        when {
            orgId == null -> ClientPicker(orgs, Modifier.padding(padding))
            state.loading && state.entries.isEmpty() -> EbtLoading("Cargando la auditoría…", Modifier.padding(padding))
            state.entries.isEmpty() && failure != null ->
                PlatformFailure(failure, "la auditoría de este cliente", { orgId?.let { vm.load(it, force = true) } }, Modifier.padding(padding))
            state.entries.isEmpty() -> EbtEmpty(
                "Sin registros",
                "Este cliente todavía no tiene acciones auditadas.",
                "Recargar",
                { orgId?.let { vm.load(it, force = true) } },
                Modifier.padding(padding),
            )
            else -> EbtScreen(isRefreshing = state.refreshing, onRefresh = { orgId?.let { vm.load(it, force = true) } }) {
                ListaAuditoria(
                    state.entries, state.hasMore, Modifier.padding(padding),
                    cargando = state.loadingMore, error = state.moreError, onMas = vm::loadMore,
                )
            }
        }
    }
}

@Composable
private fun ClientPicker(orgs: List<ScopeOrg>, modifier: Modifier = Modifier) {
    if (orgs.isEmpty()) {
        EbtEmpty(
            "Sin clientes",
            "Todavía no hay organizaciones que auditar. Abre Clientes para cargarlas.",
            modifier = modifier,
        )
        return
    }
    LazyColumn(modifier.fillMaxWidth(), contentPadding = PaddingValues(bottom = 32.dp)) {
        item {
            Column(Modifier.padding(EbtDimens.Gutter)) {
                Text(
                    "Elige el cliente cuya auditoría quieres ver.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = EbtColors.Paper,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    "Cada cliente lleva su propio historial.",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                )
            }
        }
        items(orgs, key = { it.id }) { org ->
            EbtRow(
                title = org.name,
                avatar = org.name,
                onClick = { PlatformScope.select(org.id) },
            )
        }
    }
}
