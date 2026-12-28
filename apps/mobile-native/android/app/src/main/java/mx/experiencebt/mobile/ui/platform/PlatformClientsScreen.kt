package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.core.session.Memoria
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.modulos.colorDe
import mx.experiencebt.mobile.ui.hub.porCercania
import mx.experiencebt.mobile.ui.components.EbtPortada
import mx.experiencebt.mobile.ui.components.EbtIconos
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtCifraPrincipal
import mx.experiencebt.mobile.core.model.ExecutiveMetrics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.runtime.produceState
import androidx.compose.material3.Icon
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.Icons
import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import mx.experiencebt.mobile.ui.util.paisLabel
import android.app.Application
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import mx.experiencebt.mobile.ui.util.eventTone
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
        if (_state.value.clients.isEmpty()) Memoria.leer<List<PlatformClient>>("clientes")?.let { v -> _state.update { it.copy(clients = v) } }
        _state.update { it.copy(loading = it.clients.isEmpty(), refreshing = force && it.clients.isNotEmpty(), error = null) }
        viewModelScope.launch {
            val result = attempt { repo.clients() }
            val clients = result.getOrNull()
            if (clients != null) Memoria.guardar("clientes", clients)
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
                                avatar = client.name,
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
    val events = remember(boot) { porCercania(boot?.events.orEmpty().filter { it.organization.id == organizationId }) }
    // Lo que sigue de este cliente: su foto y su color visten la ficha.
    val hito = remember(events) { proximosHitos(events, organizationId).firstOrNull() }
    val muestra = hito?.evento ?: events.firstOrNull()
    // Sin cifras la ficha se sigue leyendo: un fallo aqui no estorba.
    val mes by produceState<ExecutiveMetrics?>(null, organizationId, state.refreshing) {
        if (!state.refreshing) attempt { PlatformRepository().executive(organizationId) }.getOrNull()?.let { value = it }
    }
    val clipboard = LocalClipboardManager.current
    val fallbackName = events.firstOrNull()?.organization?.name
    val failure = state.error

    EbtModuleScaffold(
        title = if (client == null) fallbackName ?: "Cliente" else "Cliente",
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
                EbtTablero(Modifier.padding(padding), contentPadding = PaddingValues(top = EbtDimens.GapSmall, bottom = 32.dp), espacio = EbtDimens.Gap) {
                    item(ancho = true) {
                        Column(Modifier.padding(horizontal = EbtDimens.Gutter), verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                            EbtPortada(
                                url = muestra?.image, titulo = client.name, linea = hito?.enUnaLinea,
                                estado = if (client.verified == true) "Verificado" else null, tono = EbtTone.Success,
                            )
                            mes?.let { m ->
                                EbtCifraPrincipal(
                                    label = "Vendido este mes", value = formatMoneyCorto(m.revenue ?: 0.0), oscura = true, fondo = muestra?.let { colorDe(it) },
                                    datos = listOf(
                                        "Boletos" to formatInt(m.ticketsSold ?: 0),
                                        "Órdenes" to formatInt(m.ordersCount ?: 0),
                                        (if (events.size == 1) "Evento" else "Eventos") to formatInt(events.size),
                                    ),
                                )
                            }
                            if (activeScope == client.id) {
                                EbtSecondaryButton("Ver sus órdenes", onOpenOrders, Modifier.fillMaxWidth())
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
                        }
                    }
                    item(ancho = true) {
                        EbtSectionHeader(
                            when (events.size) { 0 -> "Eventos"; 1 -> "1 evento"; else -> "${events.size} eventos" },
                            null,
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
                                subtitle = listOfNotNull(formatEventDate(ev.startsAt, ev.timezone), ev.venue?.name).joinToString(" · "),
                                trailing = { EbtChip(eventStatusLabel(ev), eventTone(ev)) },
                                onClick = { onOpenEvent(ev.id) },
                            )
                        }
                    }
                    val hosts = client.hostList
                    if (hosts.isNotEmpty()) item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Direcciones", "Toca una para copiarla")
                            hosts.forEachIndexed { i, (nombre, host) ->
                                if (i > 0) EbtDivider(Modifier.padding(start = 40.dp))
                                EbtRow(
                                    title = nombre,
                                    subtitle = host,
                                    icon = ICONOS_HOST[nombre] ?: EbtIconos.Pagina,
                                    trailing = { Icon(Icons.Outlined.ContentCopy, contentDescription = "Copiar", tint = EbtColors.Muted) },
                                    onClick = {
                                        clipboard.setText(AnnotatedString(host))
                                        Toast.makeText(context, "$nombre: dirección copiada", Toast.LENGTH_SHORT).show()
                                    },
                                )
                            }
                        }
                    }
                    item {
                        EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                            EbtSectionHeader("Datos")
                            PlatformField("Correo", client.email)
                            PlatformField("País", paisLabel(client.country))
                            PlatformField("Alta", formatDay(client.createdAt))
                        }
                    }
                }
            }
        }
    }
}

private val ICONOS_HOST = mapOf(
    "Tienda" to EbtIconos.Vender, "Taquilla" to EbtIconos.Taquilla, "Panel" to EbtIconos.Reportes,
    "Administración" to EbtIconos.Ajustes, "Acceso" to EbtIconos.Escanear,
)
