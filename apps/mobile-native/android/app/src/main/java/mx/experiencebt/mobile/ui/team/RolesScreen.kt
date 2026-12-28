package mx.experiencebt.mobile.ui.team

import android.app.Application
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import mx.experiencebt.mobile.core.model.OrgRef
import mx.experiencebt.mobile.core.model.PermissionCatalog
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.core.team.CustomRole
import mx.experiencebt.mobile.core.team.TeamOrgSelection
import mx.experiencebt.mobile.core.team.TeamRepository
import mx.experiencebt.mobile.core.team.TeamScope
import mx.experiencebt.mobile.core.team.enPalabras
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.components.columna

data class RolesUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val roles: List<CustomRole> = emptyList(),
    val catalogo: PermissionCatalog? = null,
    val canWrite: Boolean = false,
    val organizations: List<OrgRef> = emptyList(),
    val organizationId: String? = null,
    val organizationName: String? = null,
)

class RolesViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = TeamRepository.get()
    private val auth = AuthRepository.get(app)

    private val _state = MutableStateFlow(RolesUiState())
    val state: StateFlow<RolesUiState> = _state

    private var started = false

    fun start() {
        if (started) return
        started = true
        val boot = auth.bootstrap.value
        val organizationId = TeamScope.resolveOrganizationId(boot, null)
        TeamOrgSelection.select(organizationId)
        _state.update {
            it.copy(
                canWrite = TeamScope.canManage(boot),
                organizations = TeamScope.organizations(boot),
                organizationId = organizationId,
                organizationName = TeamScope.organizationName(boot, organizationId),
            )
        }
        load(refreshing = false)
    }

    fun selectOrganization(id: String) {
        if (id == _state.value.organizationId) return
        TeamOrgSelection.select(id)
        _state.update {
            it.copy(
                organizationId = id,
                organizationName = TeamScope.organizationName(auth.bootstrap.value, id),
                roles = emptyList(),
            )
        }
        load(refreshing = false)
    }

    fun refresh() = load(refreshing = true)

    fun load(refreshing: Boolean) {
        _state.update {
            it.copy(
                loading = !refreshing && it.roles.isEmpty(),
                refreshing = refreshing,
                error = null,
                forbidden = false,
                offline = false,
            )
        }
        viewModelScope.launch {
            try {
                val roles = repo.roles(_state.value.organizationId)
                // Sin el catalogo la lista sirve igual: solo cuenta los permisos en vez de nombrarlos.
                val catalogo = runCatching { repo.catalog() }.getOrNull()
                _state.update { it.copy(loading = false, refreshing = false, roles = roles, catalogo = catalogo ?: it.catalogo) }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        forbidden = e.isForbidden(),
                        offline = e.isOffline(),
                        error = e.toUserMessage("No se pudieron cargar los roles."),
                    )
                }
            }
        }
    }
}

/** Roles personalizados: conjuntos de permisos reutilizables de la organizacion. */
@Composable
fun RolesScreen(onBack: () -> Unit, onEdit: (String?) -> Unit) {
    val vm: RolesViewModel = viewModel()
    val st by vm.state.collectAsState()
    val online by NetworkMonitor.isOnline.collectAsState()
    LaunchedEffect(Unit) { vm.start() }

    EbtModuleScaffold(
        title = "Roles",
        onBack = onBack,
        actions = { PildoraOrganizacion(st.organizations, st.organizationId, vm::selectOrganization) },
        topExtra = {
            Column {
                if (!online) EbtSyncBar("Sin conexión: solo lectura.", EbtTone.Warning)
            }
        },
        bottomBar = {
            if (st.canWrite) {
                Box(Modifier.navigationBarsPadding().columna().padding(EbtDimens.Gutter)) {
                    EbtPrimaryButton(
                        text = "Nuevo rol",
                        onClick = { onEdit(null) },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = online && st.organizationId != null,
                    )
                }
            }
        },
    ) { padding ->
        Box(Modifier.padding(padding)) {
            TeamStateHost(
                loading = st.loading,
                forbidden = st.forbidden,
                offline = st.offline,
                error = st.error,
                isEmpty = st.roles.isEmpty(),
                loadingMessage = "Cargando los roles…",
                forbiddenWhat = "los roles de esta organización",
                emptyTitle = "Sin roles personalizados",
                emptyBody = "Un rol junta los permisos que repites: “cajero de barra”, “supervisor de puerta”. Después se los pones a quien quieras.",
                emptyActionLabel = if (st.canWrite && online) "Nuevo rol" else null,
                onEmptyAction = if (st.canWrite && online) ({ onEdit(null) }) else null,
                onRetry = { vm.load(false) },
            ) {
                EbtScreen(isRefreshing = st.refreshing, onRefresh = vm::refresh) {
                    LazyColumn(contentPadding = PaddingValues(bottom = 24.dp)) {
                        item {
                            EbtEyebrow(
                                if (st.roles.size == 1) "1 rol" else "${st.roles.size} roles",
                                Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp),
                            )
                        }
                        items(st.roles, key = { it.id }) { role ->
                            EbtRow(
                                title = role.name,
                                subtitle = role.description,
                                meta = st.catalogo.enPalabras(role.permissions),
                                avatar = role.name,
                                onClick = { onEdit(role.id) },
                                trailing = {
                                    EbtChip(
                                        when (role.usersCount) {
                                            0 -> "Sin usuarios"
                                            1 -> "1 usuario"
                                            else -> "${role.usersCount} usuarios"
                                        },
                                        if (role.usersCount == 0) EbtTone.Neutral else EbtTone.Info,
                                    )
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}
