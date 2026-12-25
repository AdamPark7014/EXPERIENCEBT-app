package mx.experiencebt.mobile.ui.platform

import android.net.Uri
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Business
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.Receipt
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtBottomBar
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
import androidx.compose.material.icons.outlined.AccountCircle

/**
 * Consola de plataforma: lo que ve quien opera ExperienceBT entera y no un
 * cliente. Cinco pestanas —Inicio, Eventos, Clientes, Ordenes y Mas— sobre un
 * NavHost propio, para que entrar a un detalle no saque de la consola.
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
    const val More = "more"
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

    val tabs = listOf(
        EbtTab(PlatformRoutes.Home, "Inicio", Icons.Outlined.Dashboard, R.drawable.mod_inicio),
        EbtTab(PlatformRoutes.Events, "Eventos", Icons.Outlined.Event, R.drawable.mod_eventos),
        EbtTab(PlatformRoutes.Clients, "Clientes", Icons.Outlined.Business, R.drawable.mod_clientes),
        EbtTab(PlatformRoutes.Orders, "Órdenes", Icons.Outlined.Receipt, R.drawable.mod_ventas),
        EbtTab(PlatformRoutes.More, "Más", Icons.Outlined.MoreHoriz),
    )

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

    val grande = LocalAncho.current.grande
    val bottomBar: @Composable () -> Unit = {
        if (!grande) EbtBottomBar(tabs = tabs, isSelected = { it == currentRoute }, onSelect = ::goTab)
    }

    // Tableta: el mismo menu lateral que el panel web, con todos los modulos a la vista.
    val menu = remember {
        ModuleCatalog.platformGroups.map { g -> EbtMenuGrupo(g.label, g.modules.map { EbtMenuItem(it.key, it.label, it.icon) }) }
    }
    val lugar = when {
        currentRoute == null -> null
        currentRoute.startsWith("client/") -> PlatformRoutes.Clients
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
                pie = listOf(EbtMenuItem(PlatformRoutes.More, "Tu cuenta", icon = Icons.Outlined.AccountCircle)),
            )
        },
    ) {
        NavHost(navController = nav, startDestination = PlatformRoutes.Home) {

            ebtComposable(PlatformRoutes.Home) {
                PlatformHomeScreen(
                    onOpenEvent = onOpenEvent,
                    onOpenOrder = { orderId -> nav.navigate(PlatformRoutes.order(orderId)) { launchSingleTop = true } },
                    onOpenClients = { goTab(PlatformRoutes.Clients) },
                    onExit = onExit,
                    bottomBar = bottomBar,
                )
            }

            ebtComposable(PlatformRoutes.Events) {
                PlatformEventsScreen(
                    onOpenEvent = onOpenEvent,
                    onBack = ::back,
                    bottomBar = bottomBar,
                )
            }

            ebtComposable(PlatformRoutes.Clients) {
                PlatformClientsScreen(
                    onOpenClient = { orgId -> nav.navigate(PlatformRoutes.client(orgId)) { launchSingleTop = true } },
                    onBack = ::back,
                    bottomBar = bottomBar,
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
                    onOpenOrders = { goTab(PlatformRoutes.Orders) },
                    onBack = ::back,
                )
            }

            ebtComposable(PlatformRoutes.Orders) {
                PlatformOrdersScreen(
                    onOpenOrder = { orderId -> nav.navigate(PlatformRoutes.order(orderId)) { launchSingleTop = true } },
                    onBack = ::back,
                    bottomBar = bottomBar,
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

            ebtComposable(PlatformRoutes.More) {
                PlatformMoreScreen(
                    onOpenVenues = { nav.navigate(PlatformRoutes.Venues) { launchSingleTop = true } },
                    onOpenAccounting = { nav.navigate(PlatformRoutes.Accounting) { launchSingleTop = true } },
                    onOpenPayouts = { nav.navigate(PlatformRoutes.Payouts) { launchSingleTop = true } },
                    onOpenReports = { nav.navigate(PlatformRoutes.Reports) { launchSingleTop = true } },
                    onOpenAudit = { nav.navigate(PlatformRoutes.Audit) { launchSingleTop = true } },
                    onOpenTeam = { nav.navigate(PlatformRoutes.Team) { launchSingleTop = true } },
                    onBack = ::back,
                    onLogout = {
                        PlatformScope.reset()
                        onLogout()
                    },
                    bottomBar = bottomBar,
                )
            }

            ebtComposable(PlatformRoutes.Venues, EbtNavStyle.Push) {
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

            ebtComposable(PlatformRoutes.Accounting, EbtNavStyle.Push) {
                PlatformAccountingScreen(onBack = ::back)
            }

            ebtComposable(PlatformRoutes.Payouts, EbtNavStyle.Push) {
                PlatformPayoutsScreen(onBack = ::back)
            }

            ebtComposable(PlatformRoutes.Reports, EbtNavStyle.Push) {
                PlatformReportsScreen(onOpenEvent = onOpenEvent, onBack = ::back)
            }

            ebtComposable(PlatformRoutes.Audit, EbtNavStyle.Push) {
                PlatformAuditScreen(onBack = ::back)
            }

            // Operadores de plataforma: las pantallas de equipo con alcance de toda
            // la organizacion (`eventId = null`).
            ebtComposable(PlatformRoutes.Team, EbtNavStyle.Push) {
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
