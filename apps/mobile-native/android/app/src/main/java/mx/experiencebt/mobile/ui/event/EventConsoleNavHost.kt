package mx.experiencebt.mobile.ui.event

import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtPortada
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.catalog.ModuleCatalog
import mx.experiencebt.mobile.catalog.ModuleGroup
import mx.experiencebt.mobile.core.model.BootstrapResponse
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtEyebrow
import mx.experiencebt.mobile.ui.components.EbtNavStyle
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.ebtComposable
import mx.experiencebt.mobile.ui.team.CreateMemberScreen
import mx.experiencebt.mobile.ui.team.MemberDetailScreen
import mx.experiencebt.mobile.ui.team.RoleEditorScreen
import mx.experiencebt.mobile.ui.team.RolesScreen
import mx.experiencebt.mobile.ui.team.TeamScreen
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatEventDate
import mx.experiencebt.mobile.ui.util.eventStatusLabel
import mx.experiencebt.mobile.ui.util.statusTone
import mx.experiencebt.mobile.ui.web.PublicPageScreen
import mx.experiencebt.mobile.ui.components.ConMenu
import mx.experiencebt.mobile.ui.components.EbtMenuGrupo
import mx.experiencebt.mobile.ui.components.EbtMenuItem
import mx.experiencebt.mobile.ui.components.EbtMenuLateral
import mx.experiencebt.mobile.ui.components.LocalAncho
import androidx.navigation.compose.currentBackStackEntryAsState

/**
 * Espacio de trabajo de UN evento.
 *
 * Un `NavHost` anidado con su propio backstack: la lista de modulos es la raiz
 * y cada modulo una ruta. El chrome (`ConsolePage`) lleva siempre el nombre del
 * evento como contexto y el boton de inicio, para que desde cualquier
 * profundidad se salga de una vez a la lista de eventos.
 *
 * Que modulos existen NO lo decide esta pantalla: lo decide
 * `ModuleCatalog.eventModules`, que filtra por los permisos efectivos del
 * usuario DENTRO de este evento (`EventCard.permissions`).
 */

private object Nav {
    const val Modules = "modules"
    const val OrderDetail = "orders/detail/{orderId}"
    const val ZReportDetail = "boxoffices/detail/{sessionId}"
    const val TeamMember = "team/member/{userId}"
    const val TeamCreate = "team/create"
    const val RoleEditor = "roles/editor?roleId={roleId}"

    fun orderDetail(orderId: String) = "orders/detail/$orderId"
    fun zReportDetail(sessionId: String) = "boxoffices/detail/$sessionId"
    fun teamMember(userId: String) = "team/member/$userId"
    fun roleEditor(roleId: String?) =
        if (roleId.isNullOrBlank()) "roles/editor" else "roles/editor?roleId=$roleId"
}

/** Modulos que abren otra superficie en vez de una ruta de esta consola. */
private val JumpOutModules = setOf("scan", "pos")

@Composable
fun EventConsoleNavHost(
    eventId: String,
    initialModule: String?,
    onOpenAccess: () -> Unit,
    onOpenPos: () -> Unit,
    onExit: () -> Unit,
) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val scope = rememberCoroutineScope()
    val boot by auth.bootstrap.collectAsState()
    var state by remember { mutableStateOf(if (boot == null) LoadState() else LoadState.Idle) }

    fun reload() {
        val hadData = boot != null
        state = LoadState(loading = !hadData, refreshing = hadData)
        scope.launch {
            state = try {
                auth.loadBootstrap()
                LoadState.Idle
            } catch (e: Exception) {
                if (boot != null) LoadState.Idle else e.toLoadState()
            }
        }
    }

    LaunchedEffect(Unit) { if (boot == null) reload() }

    val b: BootstrapResponse? = boot
    val event: EventCard? = b?.events?.firstOrNull { it.id == eventId }

    if (b == null || event == null) {
        ConsolePage(
            title = "Evento",
            context = b?.organization?.name ?: "ExperienceBT",
            onBack = onExit,
        ) { padding ->
            Box(Modifier.padding(padding).fillMaxSize()) {
                ConsoleStateHost(state, hasContent = false, what = "este evento", onRetry = ::reload) {
                    EbtEmpty(
                        "Evento no disponible",
                        "Este evento no está entre los que tu cuenta puede abrir. Si acaban de asignártelo, vuelve a entrar para actualizar tus permisos.",
                        "Volver al inicio",
                        onExit,
                    )
                }
            }
        }
        return
    }

    val groups = remember(event, b.isPlatformOperator) {
        ModuleCatalog.eventModules(event, b.isPlatformOperator)
    }
    val visibleKeys = remember(groups) { groups.flatMap { g -> g.modules.map { it.key } }.toSet() }

    val nav = rememberNavController()
    val grande = LocalAncho.current.grande
    // En tableta los modulos estan en el menu lateral: se entra directo al primero.
    val inicio = groups.asSequence().flatMap { it.modules }.map { it.key }
        .firstOrNull { grande && it !in JumpOutModules } ?: Nav.Modules

    fun goBack() {
        if (!nav.popBackStack()) onExit()
    }

    fun openModule(key: String) {
        when {
            key == "scan" -> onOpenAccess()
            key == "pos" -> onOpenPos()
            visibleKeys.contains(key) -> if (!grande || !nav.popBackStack(key, inclusive = false)) {
                nav.navigate(key) {
                    if (grande) popUpTo(inicio)
                    launchSingleTop = true
                }
            }
        }
    }

    // Un deep link (`experiencebt://evento/{id}/{modulo}`) entra directo al modulo.
    // Se recuerda cuál se aplicó, no solo que hubo uno: con el evento abierto, un
    // enlace a otro módulo también debe abrirlo.
    var appliedInitial by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(initialModule, visibleKeys) {
        val key = initialModule?.trim()?.lowercase().orEmpty()
        if (key == appliedInitial) return@LaunchedEffect
        val yaHabiaUno = appliedInitial != null
        appliedInitial = key
        if (yaHabiaUno) nav.popBackStack(inicio, inclusive = false)
        if (key.isNotEmpty()) openModule(key)
    }

    val menu = remember(groups) {
        groups.map { g -> EbtMenuGrupo(g.label, g.modules.map { EbtMenuItem(it.key, it.label, it.icon) }) }
    }
    val entry by nav.currentBackStackEntryAsState()
    val ruta = entry?.destination?.route
    // "orders/detail/…" sigue siendo Ordenes en el menu.
    val lugar = ruta?.substringBefore('/')

    ConMenu(
        enMenu = ruta == lugar,
        menu = {
            EbtMenuLateral(
                grupos = menu,
                activo = lugar,
                onSelect = ::openModule,
                titulo = event.title,
                subtitulo = event.organization.name,
                onSalir = onExit,
                salirLabel = "Salir del evento",
            )
        },
    ) {
        NavHost(navController = nav, startDestination = inicio, modifier = Modifier.fillMaxSize()) {

            ebtComposable(Nav.Modules) {
                ConsolePage(
                    title = "Evento",
                    context = event.organization.name,
                    onBack = onExit,
                ) { padding ->
                    ModulesScreen(
                        event = event,
                        isPlatformOperator = b.isPlatformOperator,
                        groups = groups,
                        padding = padding,
                        refreshing = state.refreshing,
                        onRefresh = ::reload,
                        onOpenModule = ::openModule,
                        onOpenAccess = onOpenAccess,
                        onOpenPos = onOpenPos,
                    )
                }
            }

            ebtComposable("overview", EbtNavStyle.Push) {
                ModulePage("overview", event, ::goBack) { padding ->
                    EventOverviewScreen(
                        event = event,
                        padding = padding,
                        visibleModules = visibleKeys,
                        onOpenModule = ::openModule,
                    )
                }
            }

            ebtComposable("schedule", EbtNavStyle.Push) {
                ModulePage("schedule", event, ::goBack) { padding ->
                    EventScheduleScreen(event = event, padding = padding)
                }
            }

            ebtComposable("orders", EbtNavStyle.Push) {
                ModulePage("orders", event, ::goBack) { padding ->
                    EventOrdersScreen(
                        event = event,
                        padding = padding,
                        onOpenOrder = { id -> nav.navigate(Nav.orderDetail(id)) { launchSingleTop = true } },
                    )
                }
            }

            ebtComposable(
                Nav.OrderDetail, EbtNavStyle.Push,
                arguments = listOf(navArgument("orderId") { type = NavType.StringType }),
            ) { entry ->
                val orderId = entry.arguments?.getString("orderId").orEmpty()
                ConsolePage(title = "Orden", context = event.title, onBack = ::goBack) { padding ->
                    EventOrderDetailScreen(event = event, orderId = orderId, padding = padding)
                }
            }

            ebtComposable("channels", EbtNavStyle.Push) {
                ModulePage("channels", event, ::goBack) { padding ->
                    EventChannelsScreen(event = event, padding = padding)
                }
            }

            ebtComposable("boxoffices", EbtNavStyle.Push) {
                ModulePage("boxoffices", event, ::goBack) { padding ->
                    EventBoxOfficesScreen(
                        event = event,
                        padding = padding,
                        canSell = b.isPlatformOperator || event.can("order:write"),
                        onOpenPos = onOpenPos,
                        onOpenSession = { id -> nav.navigate(Nav.zReportDetail(id)) { launchSingleTop = true } },
                    )
                }
            }

            ebtComposable(
                Nav.ZReportDetail, EbtNavStyle.Push,
                arguments = listOf(navArgument("sessionId") { type = NavType.StringType }),
            ) { entry ->
                val sessionId = entry.arguments?.getString("sessionId").orEmpty()
                ConsolePage(title = "Corte de turno", context = event.title, onBack = ::goBack) { padding ->
                    EventZReportDetailScreen(sessionId = sessionId, padding = padding)
                }
            }

            ebtComposable("reports", EbtNavStyle.Push) {
                ModulePage("reports", event, ::goBack) { padding ->
                    EventReportsScreen(event = event, padding = padding)
                }
            }

            ebtComposable("zones", EbtNavStyle.Push) {
                ModulePage("zones", event, ::goBack) { padding ->
                    EventZonesScreen(event = event, padding = padding)
                }
            }

            ebtComposable("team", EbtNavStyle.Push) {
                TeamScreen(
                    eventId = event.id,
                    onBack = ::goBack,
                    onOpenMember = { userId -> nav.navigate(Nav.teamMember(userId)) { launchSingleTop = true } },
                    onCreate = { nav.navigate(Nav.TeamCreate) { launchSingleTop = true } },
                    onOpenRoles = { nav.navigate("roles") { launchSingleTop = true } },
                )
            }

            ebtComposable(
                Nav.TeamMember, EbtNavStyle.Push,
                arguments = listOf(navArgument("userId") { type = NavType.StringType }),
            ) { entry ->
                MemberDetailScreen(
                    userId = entry.arguments?.getString("userId").orEmpty(),
                    eventId = event.id,
                    onBack = ::goBack,
                )
            }

            ebtComposable(Nav.TeamCreate, EbtNavStyle.Modal) {
                CreateMemberScreen(eventId = event.id, onBack = ::goBack, onCreated = ::goBack)
            }

            ebtComposable("roles", EbtNavStyle.Push) {
                RolesScreen(
                    onBack = ::goBack,
                    onEdit = { roleId -> nav.navigate(Nav.roleEditor(roleId)) { launchSingleTop = true } },
                )
            }

            ebtComposable(
                Nav.RoleEditor, EbtNavStyle.Modal,
                arguments = listOf(
                    navArgument("roleId") { type = NavType.StringType; nullable = true; defaultValue = null },
                ),
            ) { entry ->
                RoleEditorScreen(roleId = entry.arguments?.getString("roleId"), onBack = ::goBack)
            }

            ebtComposable("audit", EbtNavStyle.Push) {
                ModulePage("audit", event, ::goBack) { padding ->
                    EventAuditScreen(event = event, padding = padding)
                }
            }

            ebtComposable("public", EbtNavStyle.Push) {
                PublicPageScreen(
                    eventTitle = event.title,
                    eventStatus = event.status,
                    publicUrl = event.hosts.publicUrl,
                    onBack = ::goBack,
                )
            }

            ebtComposable("domains", EbtNavStyle.Push) {
                ModulePage("domains", event, ::goBack) { padding ->
                    EventDomainsScreen(
                        event = event,
                        padding = padding,
                        onOpenPublicPage = if (visibleKeys.contains("public")) ({ openModule("public") }) else null,
                    )
                }
            }

            ebtComposable("settings", EbtNavStyle.Push) {
                ModulePage("settings", event, ::goBack) { padding ->
                    EventSettingsScreen(
                        event = event,
                        padding = padding,
                        visibleModules = visibleKeys,
                        onOpenModule = ::openModule,
                    )
                }
            }
        }
    }
}

/** Chrome de un modulo del catalogo: el titulo sale del propio catalogo. */
@Composable
private fun ModulePage(
    moduleKey: String,
    event: EventCard,
    onBack: () -> Unit,
    content: @Composable (PaddingValues) -> Unit,
) {
    val label = ModuleCatalog.eventModule(moduleKey)?.label ?: event.title
    ConsolePage(title = label, context = event.title, onBack = onBack, content = content)
}

// --------------------------------------------------------------- lista de modulos

@Composable
private fun ModulesScreen(
    event: EventCard,
    isPlatformOperator: Boolean,
    groups: List<ModuleGroup>,
    padding: PaddingValues,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    onOpenModule: (String) -> Unit,
    onOpenAccess: () -> Unit,
    onOpenPos: () -> Unit,
) {
    val canScan = isPlatformOperator || event.can("ticket:scan")
    val canSell = isPlatformOperator || event.can("order:write")

    EbtScreen(isRefreshing = refreshing, onRefresh = onRefresh) {
        LazyColumn(
            modifier = Modifier.padding(padding),
            contentPadding = PaddingValues(bottom = 32.dp),
        ) {
            item(key = "header") {
                Column(Modifier.padding(horizontal = EbtDimens.Gutter).padding(bottom = 6.dp), verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                    EbtPortada(
                        url = event.image,
                        titulo = event.title,
                        linea = listOfNotNull(
                            formatEventDate(event.startsAt),
                            event.venue?.name,
                            event.station?.takeIf { it.isNotBlank() }?.let { "Estación $it" },
                        ).joinToString(" · "),
                        estado = eventStatusLabel(event.status),
                        tono = statusTone(event.status),
                    )
                    if (canScan || canSell) {
                        Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                            if (canSell) EbtPrimaryButton("Vender", onOpenPos, Modifier.weight(1f))
                            if (canScan) EbtSecondaryButton("Escanear", onOpenAccess, Modifier.weight(1f))
                        }
                    }
                }
            }

            if (groups.isEmpty()) {
                item(key = "empty") {
                    EbtEmpty(
                        "Sin módulos disponibles",
                        "Tu cuenta puede ver este evento pero no tiene permisos para ninguno de sus módulos. Pídele acceso a quien lo administra.",
                    )
                }
            }

            groups.forEach { group ->
                item(key = "eyebrow-${group.id}") {
                    EbtEyebrow(
                        group.label,
                        Modifier.padding(start = 20.dp, end = 20.dp, top = 18.dp, bottom = 8.dp),
                    )
                }
                item(key = "grupo-${group.id}") {
                    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter), padding = 0.dp) {
                        group.modules.forEachIndexed { i, module ->
                            if (i > 0) EbtDivider(Modifier.padding(start = 72.dp))
                            EbtRow(
                                title = module.label,
                                subtitle = module.blurb,
                                art = module.icon,
                                onClick = { onOpenModule(module.key) },
                            )
                        }
                    }
                }
            }
        }
    }
}
