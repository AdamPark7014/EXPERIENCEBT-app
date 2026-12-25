package mx.experiencebt.mobile.ui.team

import android.app.Application
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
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
import mx.experiencebt.mobile.ui.components.EbtRowDivider
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.MemberEvent
import mx.experiencebt.mobile.core.model.PermissionCatalog
import mx.experiencebt.mobile.core.model.TeamMember
import mx.experiencebt.mobile.core.model.UpdateScopeRequest
import mx.experiencebt.mobile.core.model.UpsertAssignmentRequest
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.core.team.CustomRole
import mx.experiencebt.mobile.core.team.PolicyDraft
import mx.experiencebt.mobile.core.team.TeamRepository
import mx.experiencebt.mobile.core.team.TeamScope
import mx.experiencebt.mobile.core.team.baseOriginOf
import mx.experiencebt.mobile.core.team.labelOf
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.components.EbtTablero

/** Lo que hay abierto encima del detalle. Vive en el estado para sobrevivir giros. */
sealed interface MemberDialog {
    object None : MemberDialog
    data class Scope(val enable: Boolean) : MemberDialog
    data class Policy(val draft: PolicyDraft) : MemberDialog
    object PickEvent : MemberDialog
    data class Assignment(
        val eventId: String,
        val title: String,
        val station: String,
        val draft: PolicyDraft,
        val isNew: Boolean,
    ) : MemberDialog
    data class RemoveEvent(val eventId: String, val title: String) : MemberDialog
}

data class MemberDetailUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val member: TeamMember? = null,
    val catalog: PermissionCatalog? = null,
    val roles: List<CustomRole> = emptyList(),
    val orgEvents: List<EventCard> = emptyList(),
    val canWrite: Boolean = false,
    val organizationId: String? = null,
    val organizationName: String? = null,
    val focusedEventId: String? = null,
    val saving: Boolean = false,
    val actionError: String? = null,
    val dialog: MemberDialog = MemberDialog.None,
) {
    /** Eventos de la organizacion que el miembro todavia no tiene. */
    val assignableEvents: List<EventCard>
        get() {
            val taken = member?.events.orEmpty().map { it.eventId }.toSet()
            return orgEvents.filter { it.id !in taken }
        }

    /** Los asignados, con el evento desde el que entramos primero. */
    val memberEvents: List<MemberEvent>
        get() = member?.events.orEmpty().sortedByDescending { it.eventId == focusedEventId }
}

class MemberDetailViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = TeamRepository.get()
    private val auth = AuthRepository.get(app)

    private val _state = MutableStateFlow(MemberDetailUiState())
    val state: StateFlow<MemberDetailUiState> = _state

    private var startedKey: String? = null
    private var userId: String = ""
    private var eventId: String? = null

    fun start(userId: String, eventId: String?) {
        val key = "$userId|${eventId.orEmpty()}"
        if (startedKey == key) return
        startedKey = key
        this.userId = userId
        this.eventId = eventId
        val boot = auth.bootstrap.value
        val organizationId = TeamScope.resolveOrganizationId(boot, eventId)
        _state.update {
            it.copy(
                canWrite = TeamScope.canManage(boot),
                organizationId = organizationId,
                organizationName = TeamScope.organizationName(boot, organizationId),
                orgEvents = TeamScope.eventsOf(boot, organizationId),
                focusedEventId = eventId,
            )
        }
        load(refreshing = false)
    }

    fun refresh() = load(refreshing = true)

    fun load(refreshing: Boolean) {
        val organizationId = _state.value.organizationId
        _state.update {
            it.copy(
                loading = !refreshing && it.member == null,
                refreshing = refreshing,
                error = null,
                forbidden = false,
                offline = false,
            )
        }
        viewModelScope.launch {
            try {
                val catalog = repo.catalog()
                val member = repo.member(organizationId, null, userId)
                val roles = runCatching { repo.roles(organizationId) }.getOrDefault(emptyList())
                _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        catalog = catalog,
                        member = member,
                        roles = roles,
                        error = if (member == null) "Este usuario ya no está en el equipo de la organización." else null,
                    )
                }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        forbidden = e.isForbidden(),
                        offline = e.isOffline(),
                        error = e.toUserMessage("No se pudo cargar el usuario."),
                    )
                }
            }
        }
    }

    // ------------------------------------------------------------------ dialogos

    fun dismissDialog() {
        if (_state.value.saving) return
        _state.update { it.copy(dialog = MemberDialog.None, actionError = null) }
    }

    fun askScope(enable: Boolean) =
        _state.update { it.copy(dialog = MemberDialog.Scope(enable), actionError = null) }

    fun openPolicyEditor() {
        val member = _state.value.member ?: return
        _state.update {
            it.copy(dialog = MemberDialog.Policy(PolicyDraft.from(member.policy)), actionError = null)
        }
    }

    fun setPolicyDraft(draft: PolicyDraft) = _state.update { s ->
        val dialog = s.dialog
        if (dialog is MemberDialog.Policy) s.copy(dialog = dialog.copy(draft = draft)) else s
    }

    fun openEventPicker() = _state.update { it.copy(dialog = MemberDialog.PickEvent, actionError = null) }

    fun openNewAssignment(event: EventCard) = _state.update {
        it.copy(
            dialog = MemberDialog.Assignment(event.id, event.title, "", PolicyDraft.Empty, isNew = true),
            actionError = null,
        )
    }

    fun openAssignment(assignment: MemberEvent) = _state.update {
        it.copy(
            dialog = MemberDialog.Assignment(
                eventId = assignment.eventId,
                title = assignment.title ?: assignment.eventId,
                station = assignment.station.orEmpty(),
                draft = PolicyDraft.from(assignment.grants, assignment.revokes),
                isNew = false,
            ),
            actionError = null,
        )
    }

    fun setAssignmentStation(station: String) = _state.update { s ->
        val dialog = s.dialog
        if (dialog is MemberDialog.Assignment) s.copy(dialog = dialog.copy(station = station)) else s
    }

    fun setAssignmentDraft(draft: PolicyDraft) = _state.update { s ->
        val dialog = s.dialog
        if (dialog is MemberDialog.Assignment) s.copy(dialog = dialog.copy(draft = draft)) else s
    }

    fun askRemoveEvent(assignment: MemberEvent) = _state.update {
        it.copy(
            dialog = MemberDialog.RemoveEvent(assignment.eventId, assignment.title ?: assignment.eventId),
            actionError = null,
        )
    }

    // ------------------------------------------------------------------ acciones

    fun confirmScope() {
        val dialog = _state.value.dialog as? MemberDialog.Scope ?: return
        mutate(
            block = {
                repo.updateScope(
                    userId,
                    UpdateScopeRequest(eventScoped = dialog.enable, organizationId = _state.value.organizationId),
                )
            },
        )
    }

    fun savePolicy() {
        val dialog = _state.value.dialog as? MemberDialog.Policy ?: return
        mutate(
            block = {
                repo.updateScope(
                    userId,
                    UpdateScopeRequest(policy = dialog.draft.toPolicy(), organizationId = _state.value.organizationId),
                )
            },
        )
    }

    fun saveAssignment() {
        val dialog = _state.value.dialog as? MemberDialog.Assignment ?: return
        mutate(
            block = {
                repo.upsertAssignment(
                    userId,
                    dialog.eventId,
                    UpsertAssignmentRequest(
                        station = dialog.station.trim().takeIf { it.isNotEmpty() },
                        grants = dialog.draft.grants.sorted(),
                        revokes = dialog.draft.revokes.sorted(),
                        organizationId = _state.value.organizationId,
                    ),
                )
            },
        )
    }

    fun confirmRemoveEvent() {
        val dialog = _state.value.dialog as? MemberDialog.RemoveEvent ?: return
        mutate(block = { repo.removeAssignment(userId, dialog.eventId, _state.value.organizationId) })
    }

    /** Toda accion de escritura: mismo guardado, mismo error del servidor tal cual. */
    private fun mutate(block: suspend () -> TeamMember) {
        if (_state.value.saving) return
        _state.update { it.copy(saving = true, actionError = null) }
        viewModelScope.launch {
            try {
                val updated = block()
                _state.update {
                    it.copy(saving = false, member = updated, dialog = MemberDialog.None, actionError = null)
                }
            } catch (e: Exception) {
                _state.update { it.copy(saving = false, actionError = e.toUserMessage("No se pudo guardar el cambio.")) }
            }
        }
    }
}

/**
 * Ficha de un usuario: de donde sale cada permiso que tiene, a que eventos
 * llega y con que estacion. Todo lo que se edita aqui lo vuelve a resolver la
 * API; la pantalla solo ensena el resultado antes de mandarlo.
 */
@Composable
fun MemberDetailScreen(userId: String, eventId: String?, onBack: () -> Unit) {
    val vm: MemberDetailViewModel = viewModel()
    val st by vm.state.collectAsState()
    val online by NetworkMonitor.isOnline.collectAsState()
    LaunchedEffect(userId, eventId) { vm.start(userId, eventId) }

    val member = st.member
    val catalog = st.catalog
    val editable = st.canWrite && online

    EbtModuleScaffold(
        title = member?.displayName ?: "Usuario",
        context = st.organizationName,
        onBack = onBack,
        topExtra = { if (!online) EbtSyncBar("Sin conexión: solo lectura.", EbtTone.Warning) },
    ) { padding ->
        Box(Modifier.padding(padding)) {
            TeamStateHost(
                loading = st.loading,
                forbidden = st.forbidden,
                offline = st.offline,
                error = st.error,
                isEmpty = member == null || catalog == null,
                loadingMessage = "Cargando el usuario…",
                forbiddenWhat = "la ficha de este usuario",
                emptyTitle = "Usuario no disponible",
                emptyBody = "No aparece en el equipo de esta organización.",
                emptyActionLabel = "Volver",
                onEmptyAction = onBack,
                onRetry = { vm.load(false) },
            ) {
                if (member != null && catalog != null) {
                    EbtScreen(isRefreshing = st.refreshing, onRefresh = vm::refresh) {
                        MemberDetailBody(
                            state = st,
                            member = member,
                            catalog = catalog,
                            editable = editable,
                            onToggleScope = vm::askScope,
                            onEditPolicy = vm::openPolicyEditor,
                            onAssignEvent = vm::openEventPicker,
                            onOpenAssignment = vm::openAssignment,
                            onRemoveAssignment = vm::askRemoveEvent,
                        )
                    }
                }
            }
        }
    }

    MemberDialogs(state = st, vm = vm)
}

@Composable
private fun MemberDetailBody(
    state: MemberDetailUiState,
    member: TeamMember,
    catalog: PermissionCatalog,
    editable: Boolean,
    onToggleScope: (Boolean) -> Unit,
    onEditPolicy: () -> Unit,
    onAssignEvent: () -> Unit,
    onOpenAssignment: (MemberEvent) -> Unit,
    onRemoveAssignment: (MemberEvent) -> Unit,
) {
    val base = member.basePermissions.toSet()
    val draft = PolicyDraft.from(member.policy)
    val origin = baseOriginOf(member, catalog, state.roles)
    val assignments = state.memberEvents

    EbtTablero(contentPadding = PaddingValues(top = 8.dp, bottom = 32.dp)) {
        item(ancho = true) { MemberHeader(member) }

        item {
            SectionCard(
                title = "Alcance",
                subtitle = if (member.eventScoped) {
                    "Solo ve los eventos que tiene asignados."
                } else {
                    "Ve todos los eventos de la organización."
                },
            ) {
                SwitchRow(
                    title = "Limitar a eventos",
                    subtitle = "Con esto activado, entra y solo ve lo de sus eventos.",
                    checked = member.eventScoped,
                    enabled = editable && !state.saving,
                    onCheckedChange = onToggleScope,
                )
                if (member.eventScoped && member.events.isEmpty()) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    Text(
                        "Está limitado y no tiene ningún evento: no verá nada hasta que le asignes uno.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Warning,
                    )
                }
            }
        }

        item {
            SectionCard(
                title = "Permisos en la organización",
                subtitle = when {
                    origin.isCustom && origin.roleName != null -> "Base: rol personalizado «${origin.roleName}»"
                    origin.isCustom -> "Base: un rol personalizado de la organización"
                    else -> "Base: ${member.roleLabel ?: member.role}"
                },
            ) {
                PermissionStateList(catalog = catalog, base = base, draft = draft, editable = false)
                if (editable) {
                    Spacer(Modifier.height(EbtDimens.Gap))
                    EbtSecondaryButton(
                        "Editar permisos",
                        onEditPolicy,
                        Modifier.fillMaxWidth(),
                        enabled = !state.saving,
                    )
                }
            }
        }

        item {
            SectionCard(
                title = "Eventos asignados",
                subtitle = if (member.events.isEmpty()) {
                    "Sin eventos propios."
                } else {
                    "${member.events.size} con su estación y sus permisos."
                },
            ) {
                if (member.events.isEmpty()) {
                    Text(
                        "Todavía no tiene ningún evento asignado.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                }
            }
        }

        items(assignments.indices.toList()) { index ->
            val assignment = assignments[index]
            AssignmentRow(
                assignment = assignment,
                catalog = catalog,
                highlighted = assignment.eventId == state.focusedEventId,
                editable = editable && !state.saving,
                onOpen = { onOpenAssignment(assignment) },
                onRemove = { onRemoveAssignment(assignment) },
            )
        }

        if (editable) {
            item {
                Column(Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap)) {
                    EbtSecondaryButton(
                        "Asignar evento",
                        onAssignEvent,
                        Modifier.fillMaxWidth(),
                        enabled = !state.saving && state.assignableEvents.isNotEmpty(),
                    )
                    if (state.assignableEvents.isEmpty()) {
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        Text(
                            "Ya tiene todos los eventos de la organización.",
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Faint,
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MemberHeader(member: TeamMember) {
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 6.dp)) {
        Text(member.displayName, style = MaterialTheme.typography.titleLarge, color = EbtColors.Paper)
        Text(member.email, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
        Spacer(Modifier.height(EbtDimens.Gap))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            EbtChip(member.roleLabel?.takeIf { it.isNotBlank() } ?: member.role, EbtTone.Brand)
            if (member.eventScoped) EbtChip("Limitado a eventos", EbtTone.Warning)
            EbtChip(if (member.active) "Activo" else "Inactivo", if (member.active) EbtTone.Success else EbtTone.Danger)
        }
        Spacer(Modifier.height(EbtDimens.Gap))
        EbtDivider()
        Spacer(Modifier.height(EbtDimens.GapSmall))
        Text(
            listOfNotNull(
                formatDay(member.createdAt)?.let { "Alta: $it" },
                formatDay(member.lastLogin)?.let { "Último acceso: $it" } ?: "Nunca ha entrado",
            ).joinToString(" · "),
            style = MaterialTheme.typography.labelSmall,
            color = EbtColors.Faint,
        )
    }
}

@Composable
private fun AssignmentRow(
    assignment: MemberEvent,
    catalog: PermissionCatalog,
    highlighted: Boolean,
    editable: Boolean,
    onOpen: () -> Unit,
    onRemove: () -> Unit,
) {
    val extras = assignment.grants.size + assignment.revokes.size
    EbtCard(
        modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = 6.dp),
        onClick = if (editable) onOpen else null,
        padding = 0.dp,
    ) {
        EbtRow(
            title = assignment.title ?: assignment.eventId,
            subtitle = listOfNotNull(
                formatEventDate(assignment.startsAt),
                assignment.station?.takeIf { it.isNotBlank() }?.let { "Estación: $it" },
            ).joinToString(" · ").takeIf { it.isNotBlank() },
            meta = when {
                extras == 0 -> "Permisos: los de la organización"
                else -> "Ajustes propios: ${assignment.grants.size} concedidos, ${assignment.revokes.size} retirados"
            },
            onClick = if (editable) onOpen else null,
            trailing = if (editable) {
                {
                    IconButton(onClick = onRemove) {
                        Icon(Icons.Outlined.Delete, contentDescription = "Quitar evento", tint = EbtColors.Danger)
                    }
                }
            } else {
                null
            },
        )
        if (highlighted) {
            EbtEyebrow(
                "Evento desde el que entraste",
                Modifier.padding(start = EbtDimens.Gutter, end = EbtDimens.Gutter, bottom = 10.dp),
            )
        }
        if (extras > 0) {
            Text(
                (assignment.grants.map { "+ ${catalog.labelOf(it)}" } + assignment.revokes.map { "− ${catalog.labelOf(it)}" })
                    .joinToString(" · "),
                style = MaterialTheme.typography.labelSmall,
                color = EbtColors.Faint,
                modifier = Modifier.padding(start = EbtDimens.Gutter, end = EbtDimens.Gutter, bottom = 12.dp),
            )
        }
    }
}

// ---------------------------------------------------------------------- dialogos

@Composable
private fun MemberDialogs(state: MemberDetailUiState, vm: MemberDetailViewModel) {
    val member = state.member ?: return
    val catalog = state.catalog ?: return

    when (val dialog = state.dialog) {
        MemberDialog.None -> Unit

        is MemberDialog.Scope -> TeamConfirm(
            title = if (dialog.enable) "Limitar a sus eventos" else "Quitar la limitación",
            message = if (dialog.enable) {
                "${member.displayName} dejará de ver la organización entera y solo entrará a los eventos que tenga asignados."
            } else {
                "${member.displayName} pasará a ver todos los eventos de la organización."
            },
            confirmLabel = if (dialog.enable) "Limitar" else "Quitar límite",
            busy = state.saving,
            danger = dialog.enable,
            onConfirm = vm::confirmScope,
            onDismiss = vm::dismissDialog,
            error = state.actionError,
        )

        is MemberDialog.Policy -> {
            val base = member.basePermissions.toSet()
            TeamSheet(
                title = "Permisos de ${member.displayName}",
                subtitle = "Enciende lo que quieras concederle y apaga lo que quieras retirarle.",
                onDismiss = vm::dismissDialog,
                confirmLabel = "Guardar",
                onConfirm = vm::savePolicy,
                busy = state.saving,
                error = state.actionError,
            ) {
                RolePresetPicker(
                    roles = state.roles,
                    onApply = { role -> vm.setPolicyDraft(dialog.draft.matching(role.permissions, base)) },
                )
                Spacer(Modifier.height(EbtDimens.Gap))
                PermissionStateList(
                    catalog = catalog,
                    base = base,
                    draft = dialog.draft,
                    editable = !state.saving,
                    onToggle = { key -> vm.setPolicyDraft(dialog.draft.toggle(key, base)) },
                )
            }
        }

        MemberDialog.PickEvent -> {
            val options = state.assignableEvents
            TeamSheet(
                title = "Asignar evento",
                subtitle = "Elige a qué evento entra.",
                onDismiss = vm::dismissDialog,
                error = state.actionError,
            ) {
                if (options.isEmpty()) {
                    EbtEmpty("Sin eventos por asignar", "Ya tiene todos los eventos de la organización.")
                } else {
                    options.forEach { event ->
                        EbtRow(
                            title = event.title,
                            subtitle = formatEventDate(event.startsAt),
                            onClick = { vm.openNewAssignment(event) },
                        )
                        EbtRowDivider()
                    }
                }
            }
        }

        is MemberDialog.Assignment -> {
            val base = member.permissions.toSet()
            TeamSheet(
                title = dialog.title,
                subtitle = if (dialog.isNew) "Estación y permisos dentro de este evento." else "Ajusta su estación y sus permisos aquí.",
                onDismiss = vm::dismissDialog,
                confirmLabel = if (dialog.isNew) "Asignar" else "Guardar",
                onConfirm = vm::saveAssignment,
                busy = state.saving,
                error = state.actionError,
            ) {
                EbtTextField(
                    value = dialog.station,
                    onValueChange = vm::setAssignmentStation,
                    label = "Estación (opcional)",
                    hint = "Puerta 3, Taquilla 1, Barra… Máximo 120 caracteres.",
                    enabled = !state.saving,
                    imeAction = ImeAction.Done,
                )
                Spacer(Modifier.height(EbtDimens.Gap))
                EbtEyebrow("Permisos dentro de este evento")
                Spacer(Modifier.height(EbtDimens.GapSmall))
                Text(
                    "Parten de lo que ya tiene en la organización. Lo que cambies aquí solo aplica a este evento.",
                    style = MaterialTheme.typography.bodySmall,
                    color = EbtColors.Muted,
                )
                Spacer(Modifier.height(EbtDimens.Gap))
                PermissionStateList(
                    catalog = catalog,
                    base = base,
                    draft = dialog.draft,
                    editable = !state.saving,
                    onToggle = { key -> vm.setAssignmentDraft(dialog.draft.toggle(key, base)) },
                )
            }
        }

        is MemberDialog.RemoveEvent -> TeamConfirm(
            title = "Quitar el evento",
            message = "${member.displayName} dejará de alcanzar «${dialog.title}» y perderá la estación que tenía ahí.",
            confirmLabel = "Quitar",
            busy = state.saving,
            danger = true,
            onConfirm = vm::confirmRemoveEvent,
            onDismiss = vm::dismissDialog,
            error = state.actionError,
        )
    }
}

/** Atajo honesto: deja los permisos igualitos a los de un rol ya definido. */
@Composable
private fun RolePresetPicker(roles: List<CustomRole>, onApply: (CustomRole) -> Unit) {
    if (roles.isEmpty()) return
    Column(Modifier.fillMaxWidth()) {
        EbtEyebrow("Igualar a un rol personalizado")
        Spacer(Modifier.height(4.dp))
        Text(
            "Copia los permisos de ese rol a esta cuenta; luego puedes afinar uno a uno.",
            style = MaterialTheme.typography.bodySmall,
            color = EbtColors.Muted,
        )
        Spacer(Modifier.height(6.dp))
        roles.forEach { role ->
            EbtRow(
                title = role.name,
                subtitle = role.description,
                meta = if (role.permissions.size == 1) "1 permiso" else "${role.permissions.size} permisos",
                onClick = { onApply(role) },
            )
        }
        Spacer(Modifier.height(EbtDimens.GapSmall))
        EbtDivider()
    }
}
