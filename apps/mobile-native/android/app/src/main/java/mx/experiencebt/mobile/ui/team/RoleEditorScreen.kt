package mx.experiencebt.mobile.ui.team

import android.app.Application
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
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
import mx.experiencebt.mobile.core.model.PermissionCatalog
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.core.team.PolicyDraft
import mx.experiencebt.mobile.core.team.TeamRepository
import mx.experiencebt.mobile.core.team.TeamScope
import mx.experiencebt.mobile.ui.components.EbtDangerButton
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.components.columna

data class RoleEditorUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val notFound: Boolean = false,
    val catalog: PermissionCatalog? = null,
    val roleId: String? = null,
    val isNew: Boolean = true,
    val name: String = "",
    val description: String = "",
    val permissions: Set<String> = emptySet(),
    val usersCount: Int = 0,
    val canWrite: Boolean = false,
    val organizationId: String? = null,
    val organizationName: String? = null,
    val saving: Boolean = false,
    val deleting: Boolean = false,
    val actionError: String? = null,
    val nameError: String? = null,
    val permissionsError: String? = null,
    val askingDelete: Boolean = false,
)

class RoleEditorViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = TeamRepository.get()
    private val auth = AuthRepository.get(app)

    private val _state = MutableStateFlow(RoleEditorUiState())
    val state: StateFlow<RoleEditorUiState> = _state

    private var startedKey: String? = null

    fun start(roleId: String?) {
        val key = roleId.orEmpty()
        if (startedKey == key) return
        startedKey = key
        val boot = auth.bootstrap.value
        val organizationId = TeamScope.resolveOrganizationId(boot, null)
        _state.update {
            it.copy(
                roleId = roleId,
                isNew = roleId == null,
                canWrite = TeamScope.canManage(boot),
                organizationId = organizationId,
                organizationName = TeamScope.organizationName(boot, organizationId),
            )
        }
        load()
    }

    fun load() {
        _state.update { it.copy(loading = true, error = null, forbidden = false, offline = false, notFound = false) }
        viewModelScope.launch {
            try {
                val catalog = repo.catalog()
                val roleId = _state.value.roleId
                if (roleId == null) {
                    _state.update { it.copy(loading = false, catalog = catalog) }
                    return@launch
                }
                val role = repo.roles(_state.value.organizationId).firstOrNull { it.id == roleId }
                if (role == null) {
                    _state.update { it.copy(loading = false, catalog = catalog, notFound = true) }
                    return@launch
                }
                _state.update {
                    it.copy(
                        loading = false,
                        catalog = catalog,
                        name = role.name,
                        description = role.description.orEmpty(),
                        permissions = role.permissions.toSet(),
                        usersCount = role.usersCount,
                    )
                }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        loading = false,
                        forbidden = e.isForbidden(),
                        offline = e.isOffline(),
                        error = e.toUserMessage("No se pudo cargar el rol."),
                    )
                }
            }
        }
    }

    fun onName(value: String) = _state.update { it.copy(name = value, nameError = null, actionError = null) }
    fun onDescription(value: String) = _state.update { it.copy(description = value, actionError = null) }

    fun togglePermission(key: String) = _state.update {
        val permissions = if (key in it.permissions) it.permissions - key else it.permissions + key
        it.copy(permissions = permissions, permissionsError = null, actionError = null)
    }

    fun askDelete() = _state.update { it.copy(askingDelete = true, actionError = null) }
    fun dismissDelete() {
        if (_state.value.deleting) return
        _state.update { it.copy(askingDelete = false) }
    }

    fun save(onSaved: () -> Unit) {
        val s = _state.value
        if (s.saving || s.deleting) return
        val name = s.name.trim()
        if (name.length < 2) {
            _state.update { it.copy(nameError = "El nombre tiene al menos 2 caracteres.") }
            return
        }
        if (name.length > 80) {
            _state.update { it.copy(nameError = "Máximo 80 caracteres.") }
            return
        }
        if (s.description.trim().length > 300) {
            _state.update { it.copy(actionError = "La descripción no puede pasar de 300 caracteres.") }
            return
        }
        if (s.permissions.isEmpty()) {
            _state.update { it.copy(permissionsError = "Elige al menos un permiso: un rol vacío no sirve de nada.") }
            return
        }
        _state.update { it.copy(saving = true, actionError = null) }
        viewModelScope.launch {
            try {
                val permissions = s.permissions.sorted()
                val roleId = s.roleId
                if (roleId == null) {
                    repo.createRole(name, s.description, permissions, s.organizationId)
                } else {
                    repo.updateRole(roleId, name, s.description, permissions, s.organizationId)
                }
                _state.update { it.copy(saving = false) }
                onSaved()
            } catch (e: Exception) {
                _state.update { it.copy(saving = false, actionError = e.toUserMessage("No se pudo guardar el rol.")) }
            }
        }
    }

    fun delete(onDeleted: () -> Unit) {
        val s = _state.value
        val roleId = s.roleId ?: return
        if (s.deleting || s.saving) return
        _state.update { it.copy(deleting = true, actionError = null) }
        viewModelScope.launch {
            try {
                repo.deleteRole(roleId, s.organizationId)
                _state.update { it.copy(deleting = false, askingDelete = false) }
                onDeleted()
            } catch (e: Exception) {
                _state.update { it.copy(deleting = false, actionError = e.toUserMessage("No se pudo borrar el rol.")) }
            }
        }
    }
}

/**
 * Alta y edicion de un rol personalizado. El borrado lo decide el servidor: si
 * el rol lo usa alguien, responde con su propio motivo y aqui se ensena tal cual.
 */
@Composable
fun RoleEditorScreen(roleId: String?, onBack: () -> Unit) {
    val vm: RoleEditorViewModel = viewModel()
    val st by vm.state.collectAsState()
    val online by NetworkMonitor.isOnline.collectAsState()
    LaunchedEffect(roleId) { vm.start(roleId) }

    val catalog = st.catalog
    val editable = st.canWrite && online && !st.saving && !st.deleting

    EbtModuleScaffold(
        title = if (st.isNew) "Nuevo rol" else st.name.ifBlank { "Rol" },
        context = st.organizationName,
        onBack = onBack,
        topExtra = { if (!online) EbtSyncBar("Sin conexión: solo lectura.", EbtTone.Warning) },
        bottomBar = {
            if (catalog != null && st.canWrite && !st.notFound) {
                Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(EbtDimens.Gutter)) {
                    if (!st.actionError.isNullOrBlank()) {
                        Text(
                            st.actionError.orEmpty(),
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Danger,
                            modifier = Modifier.fillMaxWidth().padding(bottom = EbtDimens.GapSmall),
                        )
                    }
                    EbtPrimaryButton(
                        text = if (st.isNew) "Crear rol" else "Guardar cambios",
                        onClick = { vm.save(onBack) },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = online && !st.saving && !st.deleting,
                        loading = st.saving,
                    )
                }
            }
        },
    ) { padding ->
        Box(Modifier.padding(padding)) {
            TeamStateHost(
                loading = st.loading,
                forbidden = st.forbidden || (!st.canWrite && !st.loading),
                offline = st.offline,
                error = st.error,
                isEmpty = catalog == null || st.notFound,
                loadingMessage = "Cargando el rol…",
                forbiddenWhat = "los roles de esta organización",
                emptyTitle = if (st.notFound) "El rol ya no existe" else "Sin catálogo de permisos",
                emptyBody = if (st.notFound) {
                    "Alguien lo borró mientras lo abrías."
                } else {
                    "No se pudo leer qué permisos existen."
                },
                emptyActionLabel = if (st.notFound) "Volver" else "Reintentar",
                onEmptyAction = if (st.notFound) onBack else vm::load,
                onRetry = vm::load,
            ) {
                if (catalog != null) {
                    EbtScreen {
                        LazyColumn(Modifier.columna(), contentPadding = PaddingValues(top = 8.dp, bottom = 32.dp)) {
                            item {
                                SectionCard(
                                    title = "Identidad",
                                    subtitle = "Cómo lo verá quien asigne permisos.",
                                ) {
                                    EbtTextField(
                                        value = st.name,
                                        onValueChange = vm::onName,
                                        label = "Nombre del rol",
                                        enabled = editable,
                                        error = st.nameError,
                                        hint = "Cajero de barra, Supervisor de puerta…",
                                    )
                                    Spacer(Modifier.height(EbtDimens.GapSmall))
                                    EbtTextField(
                                        value = st.description,
                                        onValueChange = vm::onDescription,
                                        label = "Descripción (opcional)",
                                        enabled = editable,
                                        singleLine = false,
                                        imeAction = ImeAction.Done,
                                        hint = "Máximo 300 caracteres.",
                                    )
                                }
                            }

                            item {
                                SectionCard(
                                    title = "Permisos del rol",
                                    subtitle = "Es la base que tendrá quien lo lleve puesto.",
                                ) {
                                    val error = st.permissionsError
                                    if (error != null) {
                                        Text(
                                            error,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = EbtColors.Danger,
                                            modifier = Modifier.padding(bottom = EbtDimens.GapSmall),
                                        )
                                    }
                                    PermissionStateList(
                                        catalog = catalog,
                                        base = emptySet(),
                                        draft = PolicyDraft(grants = st.permissions),
                                        editable = editable,
                                        showOrigin = false,
                                        onToggle = vm::togglePermission,
                                    )
                                }
                            }

                            if (!st.isNew) {
                                item {
                                    SectionCard(
                                        title = "Uso",
                                        subtitle = when (st.usersCount) {
                                            0 -> "Nadie lo lleva puesto."
                                            1 -> "Lo lleva 1 usuario."
                                            else -> "Lo llevan ${st.usersCount} usuarios."
                                        },
                                    ) {
                                        if (st.usersCount == 0) {
                                            EbtDangerButton(
                                                "Eliminar rol",
                                                vm::askDelete,
                                                Modifier.fillMaxWidth(),
                                                enabled = editable,
                                            )
                                        } else {
                                            Text(
                                                "Para borrarlo, primero cambia de rol a quien lo tenga: el servidor no deja dejar cuentas sin alcance.",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = EbtColors.Muted,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (st.askingDelete) {
        TeamConfirm(
            title = "Eliminar el rol",
            message = "«${st.name}» dejará de existir. Esta acción no se puede deshacer.",
            confirmLabel = "Eliminar",
            busy = st.deleting,
            danger = true,
            onConfirm = { vm.delete(onBack) },
            onDismiss = vm::dismissDelete,
            error = st.actionError,
        )
    }
}
