package mx.experiencebt.mobile.ui.team

import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.OrgRef
import mx.experiencebt.mobile.core.model.TeamMember
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.core.team.TeamOrgSelection
import mx.experiencebt.mobile.core.team.TeamRepository
import mx.experiencebt.mobile.core.team.TeamScope
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.components.EbtTablero
import mx.experiencebt.mobile.ui.components.columna

data class TeamUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val members: List<TeamMember> = emptyList(),
    val query: String = "",
    val canWrite: Boolean = false,
    val organizations: List<OrgRef> = emptyList(),
    val organizationId: String? = null,
    val organizationName: String? = null,
    val eventTitle: String? = null,
    val scopedToEvent: Boolean = false,
) {
    val filtered: List<TeamMember>
        get() {
            val q = query.trim().lowercase()
            if (q.isEmpty()) return members
            return members.filter { m ->
                m.displayName.lowercase().contains(q) ||
                    m.email.lowercase().contains(q) ||
                    (m.roleLabel ?: m.role).lowercase().contains(q)
            }
        }

    /** Agrupado por rol, respetando el orden en que la API los manda. */
    val grouped: List<Pair<String, List<TeamMember>>>
        get() = filtered.groupBy { it.roleLabel?.takeIf { l -> l.isNotBlank() } ?: it.role }
            .map { (label, list) -> label to list }
}

class TeamViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = TeamRepository.get()
    private val auth = AuthRepository.get(app)

    private val _state = MutableStateFlow(TeamUiState())
    val state: StateFlow<TeamUiState> = _state

    private var startedKey: String? = null
    private var eventId: String? = null

    fun start(eventId: String?) {
        val key = eventId.orEmpty()
        if (startedKey == key) return
        startedKey = key
        this.eventId = eventId
        val boot = auth.bootstrap.value
        val organizations = TeamScope.organizations(boot)
        val organizationId = TeamScope.resolveOrganizationId(boot, eventId)
        TeamOrgSelection.select(organizationId)
        _state.update {
            it.copy(
                canWrite = TeamScope.canManage(boot),
                organizations = organizations,
                organizationId = organizationId,
                organizationName = TeamScope.organizationName(boot, organizationId),
                eventTitle = boot?.events?.firstOrNull { e -> e.id == eventId }?.title,
                scopedToEvent = eventId != null,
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
                members = emptyList(),
            )
        }
        load(refreshing = false)
    }

    fun onQuery(value: String) = _state.update { it.copy(query = value) }

    fun refresh() = load(refreshing = true)

    fun load(refreshing: Boolean) {
        val organizationId = _state.value.organizationId
        if (organizationId == null) {
            _state.update { it.copy(loading = false, refreshing = false) }
            return
        }
        _state.update {
            it.copy(
                loading = !refreshing && it.members.isEmpty(),
                refreshing = refreshing,
                error = null,
                forbidden = false,
                offline = false,
            )
        }
        viewModelScope.launch {
            try {
                val members = repo.list(organizationId, eventId)
                _state.update { it.copy(loading = false, refreshing = false, members = members) }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        forbidden = e.isForbidden(),
                        offline = e.isOffline(),
                        error = e.toUserMessage("No se pudo cargar el equipo."),
                    )
                }
            }
        }
    }
}

/**
 * Roster de la organizacion. Con `eventId` solo aparece quien alcanza ese
 * evento: es la respuesta a "que entren y vean solo lo de su evento" vista
 * desde el otro lado, la de quien administra.
 */
@Composable
fun TeamScreen(
    eventId: String?,
    onBack: () -> Unit,
    onOpenMember: (String) -> Unit,
    onCreate: () -> Unit,
    onOpenRoles: () -> Unit,
) {
    val vm: TeamViewModel = viewModel()
    val st by vm.state.collectAsState()
    val online by NetworkMonitor.isOnline.collectAsState()
    LaunchedEffect(eventId) { vm.start(eventId) }

    EbtModuleScaffold(
        title = "Usuarios y permisos",
        context = st.eventTitle ?: st.organizationName,
        onBack = onBack,
        actions = {
            IconButton(onClick = onOpenRoles) {
                Icon(Icons.Outlined.Badge, contentDescription = "Roles personalizados", tint = EbtColors.Muted)
            }
        },
        topExtra = {
            Column {
                if (!online) EbtSyncBar("Sin conexión: solo lectura.", EbtTone.Warning)
                OrgSelectorBar(st.organizations, st.organizationId, vm::selectOrganization)
            }
        },
        bottomBar = {
            if (st.canWrite) {
                Box(Modifier.navigationBarsPadding().columna().padding(EbtDimens.Gutter)) {
                    EbtPrimaryButton(
                        text = "Nuevo usuario",
                        onClick = onCreate,
                        modifier = Modifier.fillMaxWidth(),
                        enabled = online && st.organizationId != null,
                    )
                }
            }
        },
    ) { padding ->
        Box(Modifier.padding(padding)) {
            if (st.organizationId == null && !st.loading) {
                TeamStateHost(
                    loading = false,
                    forbidden = false,
                    offline = false,
                    error = null,
                    isEmpty = true,
                    loadingMessage = "",
                    forbiddenWhat = "el equipo",
                    emptyTitle = "Sin organización",
                    emptyBody = "Tu cuenta no tiene una organización asignada y no hay eventos desde los que deducirla. Entra desde la consola de un evento.",
                    onRetry = { vm.load(false) },
                )
            } else {
                TeamStateHost(
                    loading = st.loading,
                    forbidden = st.forbidden,
                    offline = st.offline,
                    error = st.error,
                    isEmpty = st.members.isEmpty(),
                    loadingMessage = "Cargando el equipo…",
                    forbiddenWhat = "el equipo de esta organización",
                    emptyTitle = if (st.scopedToEvent) "Nadie asignado a este evento" else "Todavía no hay equipo",
                    emptyBody = if (st.scopedToEvent) {
                        "Ningún usuario de la organización alcanza este evento. Crea uno y limítalo a él."
                    } else {
                        "Crea la primera cuenta y elige exactamente qué puede hacer."
                    },
                    emptyActionLabel = if (st.canWrite && online) "Nuevo usuario" else null,
                    onEmptyAction = if (st.canWrite && online) onCreate else null,
                    onRetry = { vm.load(false) },
                ) {
                    EbtScreen(isRefreshing = st.refreshing, onRefresh = vm::refresh) {
                        EbtTablero(contentPadding = PaddingValues(bottom = 24.dp), desdeTableta = true) {
                            item(ancho = true) {
                                EbtTextField(
                                    value = st.query,
                                    onValueChange = vm::onQuery,
                                    label = "Buscar por nombre o correo",
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = 8.dp),
                                    imeAction = ImeAction.Done,
                                    leading = { Icon(Icons.Outlined.Search, contentDescription = null, tint = EbtColors.Faint) },
                                )
                            }
                            if (st.filtered.isEmpty()) {
                                item(ancho = true) {
                                    EbtEyebrow(
                                        "Sin coincidencias para “${st.query.trim()}”",
                                        Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 16.dp),
                                    )
                                }
                            }
                            st.grouped.forEach { (roleLabel, list) ->
                                item(key = "group-$roleLabel", ancho = true) {
                                    EbtEyebrow(
                                        if (list.size == 1) roleLabel else "$roleLabel (${list.size})",
                                        Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 8.dp),
                                    )
                                }
                                items(list, key = { it.id }) { member ->
                                    MemberCard(member, onOpen = { onOpenMember(member.id) })
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MemberCard(member: TeamMember, onOpen: () -> Unit) {
    EbtCard(
        modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 6.dp),
        onClick = onOpen,
        padding = 0.dp,
    ) {
        EbtRow(
            title = member.displayName,
            subtitle = member.email,
            meta = formatDay(member.lastLogin)?.let { "Último acceso: $it" } ?: "Nunca ha entrado",
            onClick = onOpen,
        )
        FlowRow(
            modifier = Modifier.fillMaxWidth().padding(start = EbtDimens.Gutter, end = EbtDimens.Gutter, bottom = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            EbtChip(member.roleLabel?.takeIf { it.isNotBlank() } ?: member.role, EbtTone.Brand)
            if (member.eventScoped) EbtChip("Limitado a eventos", EbtTone.Warning)
            if (member.events.isNotEmpty()) {
                EbtChip(if (member.events.size == 1) "1 evento" else "${member.events.size} eventos", EbtTone.Info)
            }
            if (!member.active) EbtChip("Inactivo", EbtTone.Danger)
        }
    }
}
