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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Business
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
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatEventDate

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
fun PlatformAuditScreen(onBack: () -> Unit, onHome: () -> Unit) {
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
        context = clientName ?: "Elige un cliente",
        showBack = true,
        onBack = onBack,
        onHome = onHome,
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
                LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(bottom = 32.dp)) {
                    item {
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        EbtEyebrow(
                            "${state.entries.size} registros cargados",
                            Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                        )
                    }
                    items(state.entries, key = { it.id }) { entry ->
                        EbtRow(
                            title = auditActionLabel(entry.action),
                            subtitle = listOfNotNull(mx.experiencebt.mobile.ui.util.auditEntityLabel(entry.entityType), entry.entityId).joinToString(" · "),
                            meta = listOfNotNull(formatEventDate(entry.createdAt), entry.userId?.let { "por $it" }, entry.ipAddress)
                                .joinToString(" · "),
                        )
                    }
                    val more = state.moreError
                    if (more != null) {
                        item {
                            Text(
                                more,
                                style = MaterialTheme.typography.bodySmall,
                                color = EbtColors.Danger,
                                modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                            )
                        }
                    }
                    if (state.hasMore) {
                        item {
                            Spacer(Modifier.height(EbtDimens.Gap))
                            EbtPrimaryButton(
                                text = if (state.loadingMore) "Cargando…" else "Cargar más",
                                onClick = { vm.loadMore() },
                                modifier = Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter),
                                enabled = !state.loadingMore,
                                loading = state.loadingMore,
                            )
                        }
                    } else {
                        item {
                            Text(
                                "No hay más registros.",
                                style = MaterialTheme.typography.bodySmall,
                                color = EbtColors.Faint,
                                modifier = Modifier.padding(EbtDimens.Gutter),
                            )
                        }
                    }
                }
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
                    "El historial se guarda por organización, no hay una vista global.",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                )
            }
        }
        items(orgs, key = { it.id }) { org ->
            EbtRow(
                title = org.name,
                icon = Icons.Outlined.Business,
                onClick = { PlatformScope.select(org.id) },
            )
        }
    }
}

/** Las acciones llegan en mayusculas con guiones bajos; asi se leen mejor. */
internal fun auditActionLabel(action: String): String = when (action.uppercase()) {
    "ORDER_REFUND_REQUESTED" -> "Reembolso solicitado"
    "ORDER_CANCELLED" -> "Orden cancelada"
    "PLATFORM_CLIENT_UPDATED" -> "Cliente actualizado"
    "PLATFORM_CLIENT_CREATED" -> "Cliente creado"
    else -> mx.experiencebt.mobile.ui.util.auditActionLabel(action)
}
