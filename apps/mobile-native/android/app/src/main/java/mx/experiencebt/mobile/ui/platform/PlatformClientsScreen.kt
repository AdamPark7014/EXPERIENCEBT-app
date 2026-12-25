package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.ui.util.paisLabel
import mx.experiencebt.mobile.R
import android.app.Application
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatDay
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.statusTone
import mx.experiencebt.mobile.ui.components.EbtTablero

data class PlatformClientsUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val clients: List<PlatformClient> = emptyList(),
    val error: Throwable? = null,
)

/**
 * `admin/platform/clients` es el unico endpoint de esta consola que no pide
 * cliente: devuelve todas las organizaciones con tema propio. De aqui salen los
 * nombres del selector que usan las demas pantallas.
 */
class PlatformClientsViewModel(app: Application) : AndroidViewModel(app) {

    private val repo = PlatformRepository()
    private val _state = MutableStateFlow(PlatformClientsUiState())
    val state: StateFlow<PlatformClientsUiState> = _state
    private var started = false

    fun load(force: Boolean = false) {
        if (started && !force) return
        started = true
        _state.update { it.copy(loading = it.clients.isEmpty(), refreshing = it.clients.isNotEmpty(), error = null) }
        viewModelScope.launch {
            val result = attempt { repo.clients() }
            val clients = result.getOrNull()
            if (clients != null) PlatformScope.merge(clients.map { ScopeOrg(it.id, it.name) })
            _state.value = PlatformClientsUiState(
                loading = false,
                refreshing = false,
                clients = clients ?: _state.value.clients,
                error = result.exceptionOrNull(),
            )
        }
    }
}

@Composable
fun PlatformClientsScreen(
    onOpenClient: (String) -> Unit,
    onNewClient: () -> Unit,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val vm: PlatformClientsViewModel = viewModel()
    val state by vm.state.collectAsState()
    var query by rememberSaveable { mutableStateOf("") }

    // Un cliente recien dado de alta tiene que salir en la lista al volver.
    val conocidos by PlatformScope.orgs.collectAsState()
    LaunchedEffect(conocidos) { vm.load(force = state.clients.isNotEmpty() && conocidos.any { o -> state.clients.none { it.id == o.id } }) }

    val eventsByOrg = remember(boot) { boot?.events.orEmpty().groupingBy { it.organization.id }.eachCount() }
    val needle = query.trim().lowercase()
    val filtered = state.clients.filter {
        needle.isEmpty() || it.name.lowercase().contains(needle) || it.slug.lowercase().contains(needle) ||
            it.email?.lowercase()?.contains(needle) == true
    }
    val failure = state.error

    EbtModuleScaffold(
        title = "Clientes",
        context = if (state.clients.isEmpty()) null else "Quienes venden con ExperienceBT",
        showBack = true,
        onBack = onBack,
        actions = { EbtNuevo("Nuevo cliente", onNewClient) },
    ) { padding ->
        when {
            state.loading && state.clients.isEmpty() -> EbtLoading("Cargando clientes…", Modifier.padding(padding))
            state.clients.isEmpty() && failure != null ->
                PlatformFailure(failure, "los clientes de la plataforma", { vm.load(force = true) }, Modifier.padding(padding))
            state.clients.isEmpty() ->
                EbtEmpty("Sin clientes", "La plataforma todavía no tiene organizaciones dadas de alta.", "Reintentar", { vm.load(force = true) }, Modifier.padding(padding))
            else -> EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.load(force = true) }) {
                LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(bottom = 32.dp)) {
                    item {
                        Column(Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall)) {
                            EbtTextField(
                                value = query,
                                onValueChange = { query = it },
                                label = "Buscar cliente",
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                    if (failure != null) {
                        item {
                            EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall)) {
                                PlatformCardFailure(failure, "la lista de clientes", { vm.load(force = true) })
                            }
                        }
                    }
                    item {
                        EbtEyebrow(
                            if (filtered.size == 1) "1 cliente" else "${filtered.size} clientes",
                            Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall),
                        )
                    }
                    if (filtered.isEmpty()) {
                        item { EbtEmpty("Sin resultados", "Ningún cliente coincide con “$query”.", "Limpiar", { query = "" }) }
                    } else {
                        items(filtered, key = { it.id }) { client ->
                            val count = eventsByOrg[client.id] ?: 0
                            EbtRow(
                                title = client.name,
                                subtitle = client.storefront ?: client.email,
                                meta = if (count == 1) "1 evento" else "$count eventos",
                                art = R.drawable.mod_clientes,
                                trailing = if (client.verified == true) ({ EbtChip("Verificado", EbtTone.Success) }) else null,
                                onClick = { onOpenClient(client.id) },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun PlatformClientDetailScreen(
    organizationId: String,
    onOpenEvent: (String) -> Unit,
    onNewEvent: () -> Unit,
    onOpenOrders: () -> Unit,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val vm: PlatformClientsViewModel = viewModel()
    val state by vm.state.collectAsState()
    val activeScope by PlatformScope.selected.collectAsState()

    LaunchedEffect(Unit) { vm.load() }

    val client = state.clients.firstOrNull { it.id == organizationId }
    val events = boot?.events.orEmpty().filter { it.organization.id == organizationId }
    val fallbackName = events.firstOrNull()?.organization?.name
    val failure = state.error

    EbtModuleScaffold(
        title = client?.name ?: fallbackName ?: "Cliente",
        context = "Cliente de la plataforma",
        showBack = true,
        onBack = onBack,
    ) { padding ->
        when {
            client == null && state.loading -> EbtLoading("Cargando el cliente…", Modifier.padding(padding))
            client == null && failure != null -> PlatformFailure(failure, "este cliente", { vm.load(force = true) }, Modifier.padding(padding))
            client == null -> EbtEmpty(
                "Cliente no encontrado",
                "No está en la lista de organizaciones de la plataforma.",
                "Reintentar",
                { vm.load(force = true) },
                Modifier.padding(padding),
            )
            else -> EbtScreen(isRefreshing = state.refreshing, onRefresh = { vm.load(force = true) }) {
                EbtTablero(Modifier.padding(padding), contentPadding = PaddingValues(top = EbtDimens.Gutter, bottom = 32.dp), espacio = EbtDimens.Gap) {
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader(
                                client.name,
                                trailing = { if (client.verified == true) EbtChip("Verificado", EbtTone.Success) },
                            )
                            Spacer(Modifier.height(EbtDimens.Gap))
                            PlatformField("Correo", client.email)
                            PlatformField("País", paisLabel(client.country))
                            PlatformField("Alta", formatDay(client.createdAt))
                            PlatformField("Eventos visibles", if (events.size == 1) "1 evento" else "${events.size} eventos")
                            Spacer(Modifier.height(EbtDimens.Gap))
                            if (activeScope == client.id) {
                                EbtSecondaryButton("Ver órdenes de este cliente", onOpenOrders, Modifier.fillMaxWidth())
                            } else {
                                EbtPrimaryButton(
                                    "Trabajar con este cliente",
                                    {
                                        PlatformScope.select(client.id)
                                        onOpenOrders()
                                    },
                                    Modifier.fillMaxWidth(),
                                )
                            }
                            if (activeScope == client.id) {
                                Spacer(Modifier.height(EbtDimens.GapSmall))
                                Text(
                                    "Es el cliente activo: Inicio, Órdenes, Liquidaciones, Reportes y Auditoría ya usan sus datos.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = EbtColors.Faint,
                                )
                            }
                        }
                    }
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Dominios", "Las direcciones de este cliente")
                            Spacer(Modifier.height(EbtDimens.GapSmall))
                            val hosts = client.hostList
                            if (hosts.isEmpty()) {
                                PlatformCardEmpty("Este cliente todavía no tiene direcciones web.")
                            } else {
                                hosts.forEach { (label, host) ->
                                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                                        Text(label, style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint, modifier = Modifier.width(112.dp))
                                        Text(host, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f))
                                    }
                                }
                            }
                        }
                    }
                    item(ancho = true) {
                        EbtSectionHeader(
                            "Eventos",
                            if (events.isEmpty()) "Sin eventos visibles" else "${events.size} en tu vista",
                            Modifier.padding(horizontal = EbtDimens.Gutter),
                            trailing = { EbtNuevo("Nuevo evento", onNewEvent) },
                        )
                    }
                    if (events.isEmpty()) {
                        item(ancho = true) { EbtEmpty("Sin eventos", "Este cliente todavía no tiene eventos.") }
                    } else {
                        items(events, key = { it.id }, ancho = true) { ev ->
                            EbtRow(
                                title = ev.title,
                                foto = ev.image.orEmpty(),
                                subtitle = listOfNotNull(formatEventDate(ev.startsAt), ev.venue?.name).joinToString(" · "),
                                trailing = { EbtChip(eventStatusLabel(ev.status), statusTone(ev.status)) },
                                onClick = { onOpenEvent(ev.id) },
                            )
                        }
                    }
                }
            }
        }
    }
}
