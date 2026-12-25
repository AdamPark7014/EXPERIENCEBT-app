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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.CreateTeamMemberRequest
import mx.experiencebt.mobile.core.model.EventAssignmentInput
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.model.PermissionCatalog
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.core.team.CustomRole
import mx.experiencebt.mobile.core.team.PolicyDraft
import mx.experiencebt.mobile.core.team.TeamRepository
import mx.experiencebt.mobile.core.team.TeamScope
import mx.experiencebt.mobile.core.team.baseOf
import mx.experiencebt.mobile.core.team.labelOf
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import java.security.SecureRandom
import mx.experiencebt.mobile.ui.components.columna

private const val FIELD_FIRST = "firstName"
private const val FIELD_LAST = "lastName"
private const val FIELD_EMAIL = "email"
private const val FIELD_PASSWORD = "password"
private const val FIELD_ROLE = "role"
private const val FIELD_EVENTS = "events"

data class CreateMemberUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
    val catalog: PermissionCatalog? = null,
    val roles: List<CustomRole> = emptyList(),
    val orgEvents: List<EventCard> = emptyList(),
    val organizationId: String? = null,
    val organizationName: String? = null,
    val canWrite: Boolean = false,
    val firstName: String = "",
    val lastName: String = "",
    val email: String = "",
    val password: String = "",
    val showPassword: Boolean = false,
    val role: String? = null,
    val eventScoped: Boolean = false,
    val selectedEvents: Set<String> = emptySet(),
    val stations: Map<String, String> = emptyMap(),
    val draft: PolicyDraft = PolicyDraft.Empty,
    val submitting: Boolean = false,
    val submitError: String? = null,
    val fieldErrors: Map<String, String> = emptyMap(),
) {
    val base: Set<String>
        get() = role?.let { catalog?.baseOf(it) } ?: emptySet()
}

class CreateMemberViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = TeamRepository.get()
    private val auth = AuthRepository.get(app)
    private val random = SecureRandom()

    private val _state = MutableStateFlow(CreateMemberUiState())
    val state: StateFlow<CreateMemberUiState> = _state

    private var startedKey: String? = null

    fun start(eventId: String?) {
        val key = eventId.orEmpty()
        if (startedKey == key) return
        startedKey = key
        val boot = auth.bootstrap.value
        val organizationId = TeamScope.resolveOrganizationId(boot, eventId)
        val events = TeamScope.eventsOf(boot, organizationId)
        val preselected = events.firstOrNull { it.id == eventId }?.id
        _state.update {
            it.copy(
                canWrite = TeamScope.canManage(boot),
                organizationId = organizationId,
                organizationName = TeamScope.organizationName(boot, organizationId),
                orgEvents = events,
                selectedEvents = setOfNotNull(preselected),
                eventScoped = preselected != null,
            )
        }
        load()
    }

    fun load() {
        _state.update { it.copy(loading = true, error = null, forbidden = false, offline = false) }
        viewModelScope.launch {
            try {
                val catalog = repo.catalog()
                val roles = runCatching { repo.roles(_state.value.organizationId) }.getOrDefault(emptyList())
                _state.update {
                    it.copy(
                        loading = false,
                        catalog = catalog,
                        roles = roles,
                        role = it.role ?: catalog.roles.firstOrNull()?.role,
                    )
                }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        loading = false,
                        forbidden = e.isForbidden(),
                        offline = e.isOffline(),
                        error = e.toUserMessage("No se pudo cargar el catálogo de permisos."),
                    )
                }
            }
        }
    }

    fun onFirstName(v: String) = edit { it.copy(firstName = v) }
    fun onLastName(v: String) = edit { it.copy(lastName = v) }
    fun onEmail(v: String) = edit { it.copy(email = v) }
    fun onPassword(v: String) = edit { it.copy(password = v) }
    fun toggleShowPassword() = _state.update { it.copy(showPassword = !it.showPassword) }

    fun generatePassword() {
        val alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789@#%+="
        val generated = buildString { repeat(14) { append(alphabet[random.nextInt(alphabet.length)]) } }
        edit { it.copy(password = generated, showPassword = true) }
    }

    /** Cambiar de rol cambia la base: la politica afinada se reinicia a proposito. */
    fun onRole(role: String) = edit { it.copy(role = role, draft = PolicyDraft.Empty) }

    fun onEventScoped(value: Boolean) = edit { it.copy(eventScoped = value) }

    fun toggleEvent(eventId: String) = edit { s ->
        val selected = if (eventId in s.selectedEvents) s.selectedEvents - eventId else s.selectedEvents + eventId
        s.copy(selectedEvents = selected, stations = if (eventId in selected) s.stations else s.stations - eventId)
    }

    fun onStation(eventId: String, station: String) = edit { it.copy(stations = it.stations + (eventId to station)) }

    fun togglePermission(key: String) = edit { it.copy(draft = it.draft.toggle(key, it.base)) }

    fun applyRolePreset(role: CustomRole) = edit { it.copy(draft = it.draft.matching(role.permissions, it.base)) }

    private fun edit(transform: (CreateMemberUiState) -> CreateMemberUiState) =
        _state.update { transform(it).copy(submitError = null) }

    fun submit(onCreated: () -> Unit) {
        val s = _state.value
        if (s.submitting) return
        val errors = validate(s)
        if (errors.isNotEmpty()) {
            _state.update { it.copy(fieldErrors = errors, submitError = "Revisa los datos marcados.") }
            return
        }
        _state.update { it.copy(submitting = true, submitError = null, fieldErrors = emptyMap()) }
        viewModelScope.launch {
            try {
                repo.create(
                    CreateTeamMemberRequest(
                        email = s.email.trim().lowercase(),
                        password = s.password,
                        firstName = s.firstName.trim(),
                        lastName = s.lastName.trim(),
                        role = s.role.orEmpty(),
                        eventScoped = s.eventScoped,
                        policy = if (s.draft.isEmpty()) null else s.draft.toPolicy(),
                        events = s.selectedEvents.takeIf { it.isNotEmpty() }?.map { id ->
                            EventAssignmentInput(
                                eventId = id,
                                station = s.stations[id]?.trim()?.takeIf { st -> st.isNotEmpty() },
                            )
                        },
                        organizationId = s.organizationId,
                    ),
                )
                _state.update { it.copy(submitting = false) }
                onCreated()
            } catch (e: Exception) {
                _state.update {
                    it.copy(submitting = false, submitError = e.toUserMessage("No se pudo crear el usuario."))
                }
            }
        }
    }

    private fun validate(s: CreateMemberUiState): Map<String, String> {
        val errors = LinkedHashMap<String, String>()
        if (s.firstName.trim().isEmpty()) errors[FIELD_FIRST] = "Escribe el nombre."
        else if (s.firstName.trim().length > 100) errors[FIELD_FIRST] = "Máximo 100 caracteres."
        if (s.lastName.trim().isEmpty()) errors[FIELD_LAST] = "Escribe el apellido."
        else if (s.lastName.trim().length > 100) errors[FIELD_LAST] = "Máximo 100 caracteres."
        val email = s.email.trim()
        if (!email.contains('@') || !email.substringAfterLast('@').contains('.') || email.length > 255) {
            errors[FIELD_EMAIL] = "Escribe un correo válido."
        }
        if (s.password.length < 8) errors[FIELD_PASSWORD] = "Mínimo 8 caracteres."
        else if (s.password.length > 128) errors[FIELD_PASSWORD] = "Máximo 128 caracteres."
        if (s.role.isNullOrBlank()) errors[FIELD_ROLE] = "Elige un rol."
        if (s.eventScoped && s.selectedEvents.isEmpty()) {
            errors[FIELD_EVENTS] = "Un usuario limitado necesita al menos un evento; si no, no vería nada."
        }
        if (s.stations.any { it.value.trim().length > 120 }) {
            errors[FIELD_EVENTS] = "El nombre de una estación no puede pasar de 120 caracteres."
        }
        return errors
    }
}

/**
 * Alta de una cuenta con su alcance completo en una sola pantalla: rol, si queda
 * limitada a eventos, cuales, con que estacion y que permisos se le anaden o
 * quitan. Es literalmente "elegir que puede y que no puede hacer".
 */
@Composable
fun CreateMemberScreen(eventId: String?, onBack: () -> Unit, onCreated: () -> Unit) {
    val vm: CreateMemberViewModel = viewModel()
    val st by vm.state.collectAsState()
    val online by NetworkMonitor.isOnline.collectAsState()
    LaunchedEffect(eventId) { vm.start(eventId) }

    val catalog = st.catalog

    EbtModuleScaffold(
        title = "Nuevo usuario",
        context = st.organizationName,
        onBack = onBack,
        topExtra = { if (!online) EbtSyncBar("Sin conexión: no se puede crear la cuenta.", EbtTone.Warning) },
        bottomBar = {
            if (catalog != null && st.canWrite) {
                Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(EbtDimens.Gutter)) {
                    if (!st.submitError.isNullOrBlank()) {
                        Text(
                            st.submitError.orEmpty(),
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Danger,
                            modifier = Modifier.fillMaxWidth().padding(bottom = EbtDimens.GapSmall),
                        )
                    }
                    EbtPrimaryButton(
                        text = "Crear usuario",
                        onClick = { vm.submit(onCreated) },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = online && !st.submitting,
                        loading = st.submitting,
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
                isEmpty = catalog == null,
                loadingMessage = "Cargando el catálogo de permisos…",
                forbiddenWhat = "el alta de usuarios",
                emptyTitle = "Sin catálogo de permisos",
                emptyBody = "No se pudo leer qué permisos existen, así que no se puede crear una cuenta con criterio.",
                emptyActionLabel = "Reintentar",
                onEmptyAction = vm::load,
                onRetry = vm::load,
            ) {
                if (catalog != null) {
                    EbtScreen {
                        CreateMemberForm(st, catalog, vm)
                    }
                }
            }
        }
    }
}

@Composable
private fun CreateMemberForm(
    st: CreateMemberUiState,
    catalog: PermissionCatalog,
    vm: CreateMemberViewModel,
) {
    val enabled = !st.submitting
    LazyColumn(Modifier.columna(), contentPadding = PaddingValues(top = 8.dp, bottom = 32.dp)) {
        item {
            SectionCard(title = "Datos de la cuenta", subtitle = "Con esto entra a la app.") {
                EbtTextField(
                    value = st.firstName,
                    onValueChange = vm::onFirstName,
                    label = "Nombre",
                    enabled = enabled,
                    error = st.fieldErrors[FIELD_FIRST],
                )
                Spacer(Modifier.height(EbtDimens.GapSmall))
                EbtTextField(
                    value = st.lastName,
                    onValueChange = vm::onLastName,
                    label = "Apellido",
                    enabled = enabled,
                    error = st.fieldErrors[FIELD_LAST],
                )
                Spacer(Modifier.height(EbtDimens.GapSmall))
                EbtTextField(
                    value = st.email,
                    onValueChange = vm::onEmail,
                    label = "Correo",
                    enabled = enabled,
                    error = st.fieldErrors[FIELD_EMAIL],
                    keyboardType = KeyboardType.Email,
                )
                Spacer(Modifier.height(EbtDimens.GapSmall))
                EbtTextField(
                    value = st.password,
                    onValueChange = vm::onPassword,
                    label = "Contraseña",
                    enabled = enabled,
                    error = st.fieldErrors[FIELD_PASSWORD],
                    hint = "Mínimo 8 caracteres. Compártesela por un canal seguro.",
                    password = !st.showPassword,
                    imeAction = ImeAction.Done,
                    trailing = {
                        IconButton(onClick = vm::toggleShowPassword) {
                            Icon(
                                if (st.showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                contentDescription = if (st.showPassword) "Ocultar contraseña" else "Mostrar contraseña",
                                tint = EbtColors.Muted,
                            )
                        }
                    },
                )
                EbtTextButton("Generar una contraseña", vm::generatePassword)
            }
        }

        item {
            SectionCard(
                title = "Rol",
                subtitle = "Fija la base de permisos y hasta dónde puede llegar.",
            ) {
                catalog.roles.forEach { role ->
                    RadioRow(
                        title = role.label,
                        subtitle = "${role.basePermissions.size} permisos de base",
                        selected = st.role == role.role,
                        onClick = { vm.onRole(role.role) },
                    )
                }
                val error = st.fieldErrors[FIELD_ROLE]
                if (error != null) {
                    Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
                }
                if (st.base.isNotEmpty()) {
                    Spacer(Modifier.height(EbtDimens.GapSmall))
                    EbtEyebrow("Trae de base")
                    Spacer(Modifier.height(4.dp))
                    Text(
                        st.base.map { catalog.labelOf(it) }.sorted().joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                }
            }
        }

        item {
            SectionCard(
                title = "Eventos",
                subtitle = "A qué entra y con qué estación.",
            ) {
                SwitchRow(
                    title = "Limitar a eventos",
                    subtitle = "Activado, solo verá los que marques abajo.",
                    checked = st.eventScoped,
                    enabled = enabled,
                    onCheckedChange = vm::onEventScoped,
                )
                val error = st.fieldErrors[FIELD_EVENTS]
                if (error != null) {
                    Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger)
                }
                Spacer(Modifier.height(EbtDimens.GapSmall))
                if (st.orgEvents.isEmpty()) {
                    Text(
                        "La organización todavía no tiene eventos que asignar.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                } else {
                    st.orgEvents.forEach { event ->
                        val checked = event.id in st.selectedEvents
                        CheckRow(
                            title = event.title,
                            subtitle = formatEventDate(event.startsAt),
                            checked = checked,
                            enabled = enabled,
                            onCheckedChange = { vm.toggleEvent(event.id) },
                        )
                        if (checked) {
                            EbtTextField(
                                value = st.stations[event.id].orEmpty(),
                                onValueChange = { vm.onStation(event.id, it) },
                                label = "Estación en ${event.title}",
                                modifier = Modifier.fillMaxWidth().padding(start = 40.dp, bottom = EbtDimens.GapSmall),
                                enabled = enabled,
                                hint = "Opcional: Puerta 3, Taquilla 1…",
                                imeAction = ImeAction.Done,
                            )
                        }
                    }
                }
            }
        }

        item {
            SectionCard(
                title = "Permisos",
                subtitle = "Sobre la base del rol: enciende para conceder, apaga para retirar.",
            ) {
                if (st.roles.isNotEmpty()) {
                    EbtEyebrow("Igualar a un rol personalizado")
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Copia los permisos de ese rol a esta cuenta; luego puedes afinar uno a uno.",
                        style = MaterialTheme.typography.bodySmall,
                        color = EbtColors.Muted,
                    )
                    Spacer(Modifier.height(6.dp))
                    st.roles.forEach { role ->
                        RadioRow(
                            title = role.name,
                            subtitle = role.description
                                ?: if (role.permissions.size == 1) "1 permiso" else "${role.permissions.size} permisos",
                            selected = st.draft.effective(st.base) == role.permissions.toSet(),
                            onClick = { vm.applyRolePreset(role) },
                        )
                    }
                    Spacer(Modifier.height(EbtDimens.Gap))
                }
                PermissionStateList(
                    catalog = catalog,
                    base = st.base,
                    draft = st.draft,
                    editable = enabled && st.role != null,
                    onToggle = vm::togglePermission,
                )
            }
        }
    }
}
