package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.statusTone

/**
 * Todos los eventos de la plataforma, filtrados en el dispositivo.
 *
 * El bootstrap ya trae la lista completa que esta cuenta puede ver, asi que
 * buscar aqui no pega a la red: funciona sin conexion y responde al instante.
 */
@Composable
fun PlatformEventsScreen(
    onOpenEvent: (String) -> Unit,
    onBack: () -> Unit,
    bottomBar: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val orgs by PlatformScope.orgs.collectAsState()
    val orgId by PlatformScope.selected.collectAsState()

    var query by rememberSaveable { mutableStateOf("") }
    var status by rememberSaveable { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Throwable?>(null) }

    fun reload() {
        loading = true
        error = null
        scope.launch {
            val result = attempt { auth.loadBootstrap() }
            error = result.exceptionOrNull()
            loading = false
        }
    }

    LaunchedEffect(Unit) { if (boot == null) reload() }

    val events = boot?.events.orEmpty()
    val statuses = remember(events) { events.map { it.status }.distinct().sorted() }
    val filtered = remember(events, query, status, orgId) { filterEvents(events, query, status, orgId) }

    EbtModuleScaffold(
        title = "Eventos",
        context = "${events.size} en la plataforma",
        showBack = true,
        onBack = onBack,
        bottomBar = bottomBar,
    ) { padding ->
        val failure = error
        when {
            boot == null && loading -> EbtLoading("Cargando eventos…", Modifier.padding(padding))
            boot == null && failure != null -> PlatformFailure(failure, "los eventos", ::reload, Modifier.padding(padding))
            boot == null -> EbtEmpty("Sin datos", "No se pudo cargar la lista de eventos.", "Reintentar", ::reload, Modifier.padding(padding))
            else -> EbtScreen(isRefreshing = loading, onRefresh = ::reload) {
                LazyColumn(Modifier.padding(padding), contentPadding = PaddingValues(bottom = 32.dp)) {
                    item {
                        Column(Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall)) {
                            EbtTextField(
                                value = query,
                                onValueChange = { query = it },
                                label = "Buscar por evento, recinto o cliente",
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                    if (statuses.isNotEmpty()) {
                        item {
                            Column(Modifier.fillMaxWidth()) {
                                EbtEyebrow("Estado", Modifier.padding(horizontal = EbtDimens.Gutter))
                                Spacer(Modifier.height(6.dp))
                                Row(
                                    Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState())
                                        .padding(horizontal = EbtDimens.Gutter),
                                    horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    EbtChip(
                                        "Todos",
                                        if (status == null) EbtTone.Brand else EbtTone.Neutral,
                                        Modifier.clickable { status = null },
                                    )
                                    statuses.forEach { s ->
                                        EbtChip(
                                            eventStatusLabel(s),
                                            if (status == s) EbtTone.Brand else statusTone(s),
                                            Modifier.clickable { status = if (status == s) null else s },
                                        )
                                    }
                                }
                            }
                        }
                    }
                    if (orgs.isNotEmpty()) {
                        item {
                            Spacer(Modifier.height(EbtDimens.Gap))
                            PlatformScopeBar(orgs, orgId, { PlatformScope.select(it) })
                        }
                    }
                    item {
                        EbtEyebrow(
                            "Resultados · ${filtered.size}",
                            Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap),
                        )
                    }
                    if (filtered.isEmpty()) {
                        item {
                            if (events.isEmpty()) {
                                EbtEmpty("Sin eventos", "Todavía no hay eventos en la plataforma.")
                            } else {
                                EbtEmpty(
                                    "Sin resultados",
                                    "Ningún evento coincide con lo que buscas.",
                                    "Quitar filtros",
                                    {
                                        query = ""
                                        status = null
                                        PlatformScope.select(null)
                                    },
                                )
                            }
                        }
                    } else {
                        items(filtered, key = { it.id }) { ev ->
                            EbtRow(
                                title = ev.title,
                                subtitle = listOfNotNull(formatEventDate(ev.startsAt), ev.venue?.name).joinToString(" · "),
                                meta = ev.organization.name,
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

internal fun filterEvents(events: List<EventCard>, query: String, status: String?, organizationId: String?): List<EventCard> {
    val needle = query.trim().lowercase()
    return events.filter { ev ->
        val matchesText = needle.isEmpty() ||
            ev.title.lowercase().contains(needle) ||
            ev.organization.name.lowercase().contains(needle) ||
            ev.venue?.name?.lowercase()?.contains(needle) == true ||
            ev.venue?.city?.lowercase()?.contains(needle) == true ||
            ev.slug.lowercase().contains(needle)
        val matchesStatus = status == null || ev.status == status
        val matchesOrg = organizationId == null || ev.organization.id == organizationId
        matchesText && matchesStatus && matchesOrg
    }
}
