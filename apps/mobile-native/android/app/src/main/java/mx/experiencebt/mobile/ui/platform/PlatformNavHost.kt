package mx.experiencebt.mobile.ui.platform

import mx.experiencebt.mobile.ui.components.EbtIconos
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtBottomBar
import mx.experiencebt.mobile.ui.components.EbtCuenta
import mx.experiencebt.mobile.ui.components.LocalBarra
import mx.experiencebt.mobile.ui.components.LocalCuenta
import mx.experiencebt.mobile.ui.components.lugaresDeBarra
import mx.experiencebt.mobile.ui.components.EbtNavStyle
import mx.experiencebt.mobile.ui.components.EbtTab
import mx.experiencebt.mobile.ui.components.ebtComposable
import mx.experiencebt.mobile.ui.team.CreateMemberScreen
import mx.experiencebt.mobile.ui.team.MemberDetailScreen
import mx.experiencebt.mobile.ui.team.RoleEditorScreen
import mx.experiencebt.mobile.ui.team.RolesScreen
import mx.experiencebt.mobile.ui.team.TeamScreen
import mx.experiencebt.mobile.ui.components.ConMenu
import mx.experiencebt.mobile.ui.components.EbtMenuGrupo
import mx.experiencebt.mobile.ui.components.EbtMenuItem
import mx.experiencebt.mobile.ui.components.EbtMenuLateral
import mx.experiencebt.mobile.ui.components.LocalAncho
import mx.experiencebt.mobile.catalog.ModuleCatalog

/**
 * Consola de plataforma: lo que ve quien opera ExperienceBT entera y no un
 * cliente. En telefono, los modulos que caben van en la barra de abajo y «Más»
 * lleva solo los demas; en tableta van todos en el menu lateral. NavHost propio, para que entrar a un detalle no saque de la consola.
 *
 * Detalle que condiciona todo: salvo la lista de clientes, cada endpoint de esta
 * consola calcula por cliente. Por eso el cliente activo (`PlatformScope`) es
 * transversal: se elige una vez y lo respetan Inicio, Ordenes, Liquidaciones,
 * Reportes y Auditoria.
 */
object PlatformRoutes {
    const val Home = "home"
    const val Events = "events"
    const val Clients = "clients"
    const val ClientDetail = "client/{orgId}"
    const val Orders = "orders"
    const val OrderDetail = "order/{orderId}"
    const val Modulos = "modulos"
    const val Account = "account"
    const val Venues = "venues"
    const val VenueDetail = "venue/{venueId}?nombre={nombre}"
    const val Accounting = "accounting"
    const val Payouts = "payouts"
    const val Reports = "reports"
    const val Audit = "audit"
    const val Team = "team"
    const val Member = "team/member/{userId}"
    const val MemberNew = "team/member-new"
    const val Roles = "team/roles"
    const val Role = "team/role/{roleId}"
    const val RoleNew = "team/role-new"

    /** Fuera de «client/{orgId}», que si no se la queda. */
    const val ClientNew = "client-new"
    const val EventNew = "event-new?org={org}"

    fun eventNew(orgId: String?) = "event-new?org=${Uri.encode(orgId.orEmpty())}"
    fun client(orgId: String) = "client/${Uri.encode(orgId)}"
    fun order(orderId: String) = "order/${Uri.encode(orderId)}"
    fun venue(id: String, nombre: String) = "venue/${Uri.encode(id)}?nombre=${Uri.encode(nombre)}"
    fun member(userId: String) = "team/member/${Uri.encode(userId)}"
    fun role(roleId: String) = "team/role/${Uri.encode(roleId)}"
}

@Composable
fun PlatformNavHost(onOpenEvent: (String) -> Unit, onExit: () -> Unit, onLogout: () -> Unit) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val currentRoute = entry?.destination?.route

    // El bootstrap ya trae las organizaciones de todos los eventos visibles: con
    // eso el selector de cliente funciona antes de que responda la red.
    LaunchedEffect(boot) {
        PlatformScope.bind(boot?.user?.id)
        PlatformScope.seed(boot?.events.orEmpty())
    }

    val grande = LocalAncho.current.grande
    val ancho = LocalConfiguration.current.screenWidthDp
    val tabs = remember(ancho) {
        // Lo de diario en la barra; todo, con buscador y favoritos, en «Módulos».
        listOf(PlatformRoutes.Home, PlatformRoutes.Events, PlatformRoutes.Orders, PlatformRoutes.Clients).take(lugaresDeBarra(ancho) - 1)
            .mapNotNull(ModuleCatalog::platformModule).map { EbtTab(it.key, it.label, it.icon) } + EbtTab(PlatformRoutes.Modulos, "Módulos", EbtIconos.Modulos)
    }
    // Inicio y Módulos ensenan las mismas cifras: se piden una vez.
    val cifras: PlatformHomeViewModel = viewModel()

    fun goTab(route: String) {
        nav.navigate(route) {
            popUpTo(PlatformRoutes.Home) { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }

    fun back() {
        if (!nav.popBackStack()) onExit()
    }

    val bottomBar: @Composable () -> Unit = {
        EbtBottomBar(tabs = tabs, isSelected = { it == currentRoute }, onSelect = ::goTab)
    }
    val cuenta = EbtCuenta(boot?.user?.displayName.orEmpty()) { nav.navigate(PlatformRoutes.Account) { launchSingleTop = true } }

    /** Un modulo de primer nivel: con la barra de abajo si le toco lugar, y siempre con la cuenta arriba. */
    fun NavGraphBuilder.modulo(route: String, content: @Composable () -> Unit) {
        val fijo = tabs.any { it.route == route }
        ebtComposable(route, if (fijo || grande) EbtNavStyle.Tab else EbtNavStyle.Push) {
            CompositionLocalProvider(LocalBarra provides bottomBar.takeIf { fijo }, LocalCuenta provides cuenta) { content() }
        }
    }
    fun abrirModulo(route: String) = if (tabs.any { it.route == route }) goTab(route) else nav.navigate(route) { launchSingleTop = true }

    fun abrir(route: String) = nav.navigate(route) { launchSingleTop = true }
    /** Un alta terminada no se deja atras: «volver» no debe regresar al formulario ya enviado. */
    fun relevar(route: String) {
        nav.popBackStack()
        if (nav.currentDestination?.route == PlatformRoutes.ClientDetail) nav.popBackStack()
        abrir(route)
    }

    // Tableta: el mismo menu lateral que el panel web, con todos los modulos a la vista.
    val menu = remember {
        ModuleCatalog.platformGroups.map { g -> EbtMenuGrupo(g.label, g.modules.map { EbtMenuItem(it.key, it.label, it.icon) }) }
    }
    val lugar = when {
        currentRoute == null -> null
        currentRoute.startsWith("client/") || currentRoute == PlatformRoutes.ClientNew -> PlatformRoutes.Clients
        currentRoute.startsWith("event-new") -> PlatformRoutes.Events
        currentRoute.startsWith("order/") -> PlatformRoutes.Orders
        currentRoute.startsWith("venue/") -> PlatformRoutes.Venues
        currentRoute.startsWith("team/") -> PlatformRoutes.Team
        else -> currentRoute
    }

    /** Tocar un lugar del menu abre siempre su primera pantalla, no el detalle que se dejo a medias. */
    fun irDesdeMenu(route: String) {
        if (nav.popBackStack(route, inclusive = false)) return
        nav.navigate(route) {
            popUpTo(PlatformRoutes.Home)
            launchSingleTop = true
        }
    }

    ConMenu(
        enMenu = currentRoute == lugar,
        menu = {
            EbtMenuLateral(
                grupos = menu,
                activo = lugar,
                onSelect = ::irDesdeMenu,
                subtitulo = "Administración",
                onSalir = onExit,
                salirLabel = "Mis eventos",
                pie = listOf(EbtMenuItem(PlatformRoutes.Account, "Tu cuenta", EbtIconos.Cuenta)),
            )
        },
    ) {
        NavHost(navController = nav, startDestination = PlatformRoutes.Home) {

            modulo(PlatformRoutes.Home) {
                PlatformHomeScreen(
                    vm = cifras,
                    onOpenEvent = onOpenEvent,
                    onOpenOrder = { abrir(PlatformRoutes.order(it)) },
                    onOpenClients = { abrirModulo(PlatformRoutes.Clients) },
                    onOpenModule = ::abrirModulo,
                    onNewEvent = { abrir(PlatformRoutes.eventNew(PlatformScope.selected.value)) },
                    onExit = onExit,
                )
            }

            modulo(PlatformRoutes.Events) {
                PlatformEventsScreen(
                    onOpenEvent = onOpenEvent,
                    onNewEvent = { abrir(PlatformRoutes.eventNew(PlatformScope.selected.value)) },
                    onBack = ::back,
                )
            }

            modulo(PlatformRoutes.Clients) {
                PlatformClientsScreen(
                    onOpenClient = { orgId -> nav.navigate(PlatformRoutes.client(orgId)) { launchSingleTop = true } },
                    onNewClient = { abrir(PlatformRoutes.ClientNew) },
                    onBack = ::back,
                )
            }

            ebtComposable(PlatformRoutes.ClientNew, EbtNavStyle.Push) {
                PlatformNewClientScreen(
                    onNewEvent = { orgId -> relevar(PlatformRoutes.eventNew(orgId)) },
                    onOpenClient = { orgId -> relevar(PlatformRoutes.client(orgId)) },
                    onBack = ::back,
                )
            }

            ebtComposable(
                PlatformRoutes.EventNew,
                EbtNavStyle.Push,
                arguments = listOf(navArgument("org") { type = NavType.StringType; defaultValue = "" }),
            ) { backStackEntry ->
                PlatformNewEventScreen(
                    organizationId = backStackEntry.arguments?.getString("org")?.ifBlank { null },
                    onOpenEvent = { id -> back(); onOpenEvent(id) },
                    onOpenClient = { orgId -> relevar(PlatformRoutes.client(orgId)) },
                    onBack = ::back,
                )
            }

            ebtComposable(
                PlatformRoutes.ClientDetail,
                EbtNavStyle.Push,
                arguments = listOf(navArgument("orgId") { type = NavType.StringType }),
            ) { backStackEntry ->
                val orgId = backStackEntry.arguments?.getString("orgId").orEmpty()
                PlatformClientDetailScreen(
                    organizationId = orgId,
                    onOpenEvent = onOpenEvent,
                    onNewEvent = { abrir(PlatformRoutes.eventNew(orgId)) },
                    onOpenOrders = { abrirModulo(PlatformRoutes.Orders) },
                    onBack = ::back,
                )
            }

            modulo(PlatformRoutes.Orders) {
                PlatformOrdersScreen(
                    onOpenOrder = { orderId -> nav.navigate(PlatformRoutes.order(orderId)) { launchSingleTop = true } },
                    onBack = ::back,
                )
            }

            ebtComposable(
                PlatformRoutes.OrderDetail,
                EbtNavStyle.Push,
                arguments = listOf(navArgument("orderId") { type = NavType.StringType }),
            ) { backStackEntry ->
                val orderId = backStackEntry.arguments?.getString("orderId").orEmpty()
                PlatformOrderDetailScreen(orderId = orderId, onBack = ::back)
            }

            modulo(PlatformRoutes.Modulos) {
                PlatformModulosScreen(
                    vm = cifras,
                    onOpen = ::abrirModulo,
                    onOpenEvent = onOpenEvent,
                    onOpenClient = { orgId -> abrir(PlatformRoutes.client(orgId)) },
                    onNewEvent = { abrir(PlatformRoutes.eventNew(PlatformScope.selected.value)) },
                )
            }

            ebtComposable(PlatformRoutes.Account, if (grande) EbtNavStyle.Tab else EbtNavStyle.Push) {
                PlatformAccountScreen(
                    onBack = ::back,
                    onLogout = {
                        PlatformScope.reset()
                        onLogout()
                    },
                )
            }

            modulo(PlatformRoutes.Venues) {
                PlatformVenuesScreen(
                    onOpenVenue = { v -> nav.navigate(PlatformRoutes.venue(v.id, v.name)) { launchSingleTop = true } },
                    onBack = ::back,
                )
            }

            ebtComposable(
                PlatformRoutes.VenueDetail,
                EbtNavStyle.Push,
                arguments = listOf(
                    navArgument("venueId") { type = NavType.StringType },
                    navArgument("nombre") { type = NavType.StringType; defaultValue = "" },
                ),
            ) { backStackEntry ->
                PlatformVenueDetailScreen(
                    venueId = backStackEntry.arguments?.getString("venueId").orEmpty(),
                    nombre = backStackEntry.arguments?.getString("nombre").orEmpty(),
                    onBack = ::back,
                )
            }

            modulo(PlatformRoutes.Accounting) {
                PlatformAccountingScreen(onBack = ::back)
            }

            modulo(PlatformRoutes.Payouts) {
                PlatformPayoutsScreen(onBack = ::back)
            }

            modulo(PlatformRoutes.Reports) {
                PlatformReportsScreen(onOpenEvent = onOpenEvent, onBack = ::back)
            }

            modulo(PlatformRoutes.Audit) {
                PlatformAuditScreen(onBack = ::back)
            }

            // Operadores de plataforma: las pantallas de equipo con alcance de toda
            // la organizacion (`eventId = null`).
            modulo(PlatformRoutes.Team) {
                TeamScreen(
                    eventId = null,
                    onBack = ::back,
                    onOpenMember = { userId -> nav.navigate(PlatformRoutes.member(userId)) { launchSingleTop = true } },
                    onCreate = { nav.navigate(PlatformRoutes.MemberNew) { launchSingleTop = true } },
                    onOpenRoles = { nav.navigate(PlatformRoutes.Roles) { launchSingleTop = true } },
                )
            }

            ebtComposable(
                PlatformRoutes.Member,
                EbtNavStyle.Push,
                arguments = listOf(navArgument("userId") { type = NavType.StringType }),
            ) { backStackEntry ->
                val userId = backStackEntry.arguments?.getString("userId").orEmpty()
                MemberDetailScreen(userId = userId, eventId = null, onBack = ::back)
            }

            ebtComposable(PlatformRoutes.MemberNew, EbtNavStyle.Modal) {
                CreateMemberScreen(eventId = null, onBack = ::back, onCreated = ::back)
            }

            ebtComposable(PlatformRoutes.Roles, EbtNavStyle.Push) {
                RolesScreen(
                    onBack = ::back,
                    onEdit = { roleId ->
                        val route = if (roleId == null) PlatformRoutes.RoleNew else PlatformRoutes.role(roleId)
                        nav.navigate(route) { launchSingleTop = true }
                    },
                )
            }

            ebtComposable(
                PlatformRoutes.Role,
                EbtNavStyle.Push,
                arguments = listOf(navArgument("roleId") { type = NavType.StringType }),
            ) { backStackEntry ->
                val roleId = backStackEntry.arguments?.getString("roleId").orEmpty()
                RoleEditorScreen(roleId = roleId, onBack = ::back)
            }

            ebtComposable(PlatformRoutes.RoleNew, EbtNavStyle.Modal) {
                RoleEditorScreen(roleId = null, onBack = ::back)
            }
        }
    }
}
