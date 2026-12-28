package mx.experiencebt.mobile.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.EquipoPuente
import mx.experiencebt.mobile.access.Landing
import mx.experiencebt.mobile.access.SurfaceResolver
import mx.experiencebt.mobile.core.net.SessionEvents
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.nav.DeepLink
import mx.experiencebt.mobile.nav.PendingDeepLink
import mx.experiencebt.mobile.ui.access.AccessNavHost
import mx.experiencebt.mobile.ui.auth.LoginScreen
import mx.experiencebt.mobile.ui.components.EbtNavStyle
import mx.experiencebt.mobile.ui.components.ebtComposable
import mx.experiencebt.mobile.ui.event.EventConsoleNavHost
import mx.experiencebt.mobile.ui.hub.HubScreen
import mx.experiencebt.mobile.ui.platform.PlatformNavHost
import mx.experiencebt.mobile.ui.pos.PosNavHost
import mx.experiencebt.mobile.ui.theme.EbtColors

/**
 * Grafo raiz. Un login, y desde ahi cuatro superficies:
 *
 *   login → hub ─┬─ platform                 (operador de plataforma)
 *                ├─ event/{id}[?module=…]    (consola del evento)
 *                ├─ access/{id}              (control de acceso)
 *                └─ pos/{id}                 (taquilla)
 *
 * Cada superficie es un NavHost anidado con su propio backstack. Salir de una
 * superficie hace `popUpTo` inclusive: "atras" desde el hub nunca vuelve a
 * meterte en el evento.
 */
object Routes {
    const val Login = "login"
    const val Hub = "hub"
    const val Platform = "platform"
    const val Event = "event/{eventId}?module={module}"
    const val Access = "access/{eventId}?directo={directo}"
    const val Pos = "pos/{eventId}?directo={directo}"

    fun event(eventId: String, module: String? = null) =
        if (module.isNullOrBlank()) "event/$eventId" else "event/$eventId?module=$module"
    /** `directo`: quien toco «Escanear» o «Vender» va a eso; quien entra por su perfil, a su Inicio. */
    fun access(eventId: String, directo: Boolean = false) = "access/$eventId?directo=$directo"
    fun pos(eventId: String, directo: Boolean = false) = "pos/$eventId?directo=$directo"
}

private val ArgumentosDirecto = listOf(
    navArgument("eventId") { type = NavType.StringType },
    navArgument("directo") { type = NavType.BoolType; defaultValue = false },
)

@Composable
fun App() {
    val context = LocalContext.current
    val repo = remember(context) { AuthRepository.get(context) }
    val nav = rememberNavController()
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val boot by repo.bootstrap.collectAsState()
    /** Se abrio desde una liga o un aviso: manda sobre el aterrizaje por perfil. */
    val conLiga = remember { PendingDeepLink.pending.value != null }
    val start = remember { if (repo.isLoggedIn()) Routes.Hub else Routes.Login }

    fun goLogin() {
        // Dentro de la app de boletos no hay otro acceso: se cierra la sesion de ella.
        EquipoPuente.salir?.let { it(); return }
        repo.dropSession()
        nav.navigate(Routes.Login) { popUpTo(0) { inclusive = true }; launchSingleTop = true }
    }

    fun salir() {
        if (EquipoPuente.prestado) goLogin() else scope.launch { repo.logout(); goLogin() }
    }

    fun goHub() {
        nav.navigate(Routes.Hub) { popUpTo(Routes.Hub) { inclusive = true }; launchSingleTop = true }
    }

    fun applyDeepLink(): Boolean {
        val link = PendingDeepLink.consume() ?: return false
        val route = when (link) {
            DeepLink.Platform -> Routes.Platform
            DeepLink.EventsHub -> Routes.Hub
            is DeepLink.Event -> Routes.event(link.eventId, link.module)
            is DeepLink.Access -> Routes.access(link.eventId, directo = true)
            is DeepLink.Pos -> Routes.pos(link.eventId, directo = true)
        }
        nav.navigate(route) { launchSingleTop = true }
        return true
    }

    /** Tras login o al abrir con sesion: aterrizaje por perfil. */
    fun landAfterAuth() {
        val b = repo.bootstrap.value
        if (applyDeepLink()) return
        val target = when (val l = b?.let(SurfaceResolver::landing)) {
            Landing.Platform -> Routes.Platform
            is Landing.Access -> Routes.access(l.eventId)
            is Landing.Pos -> Routes.pos(l.eventId)
            is Landing.Event -> Routes.event(l.eventId)
            else -> Routes.Hub
        }
        nav.navigate(target) { popUpTo(Routes.Login) { inclusive = true }; launchSingleTop = true }
    }

    // Renueva por adelantado y refresca permisos al volver a primer plano.
    LifecycleResumeEffect(Unit) {
        if (repo.isLoggedIn()) scope.launch { repo.maybeRefresh(); repo.refreshBootstrapQuietly() }
        onPauseOrDispose { }
    }

    // Deep link con la app ya abierta.
    val pendingLink by PendingDeepLink.pending.collectAsState()
    LaunchedEffect(pendingLink) { if (pendingLink != null && repo.isLoggedIn()) applyDeepLink() }

    SessionExpiredHost(onExpired = ::goLogin) {
        NavHost(navController = nav, startDestination = start, modifier = Modifier.fillMaxSize()) {
            ebtComposable(Routes.Login, EbtNavStyle.Modal) {
                LoginScreen(onLoggedIn = ::landAfterAuth)
            }
            ebtComposable(Routes.Hub) {
                HubScreen(
                    onOpenPlatform = { nav.navigate(Routes.Platform) { launchSingleTop = true } },
                    onOpenEvent = { id -> nav.navigate(Routes.event(id)) { launchSingleTop = true } },
                    onOpenAccess = { id -> nav.navigate(Routes.access(id, directo = true)) { launchSingleTop = true } },
                    onOpenPos = { id -> nav.navigate(Routes.pos(id, directo = true)) { launchSingleTop = true } },
                    onLogout = ::salir,
                )
            }
            ebtComposable(Routes.Platform, EbtNavStyle.Push) {
                PlatformNavHost(
                    onOpenEvent = { id -> nav.navigate(Routes.event(id)) { launchSingleTop = true } },
                    onExit = ::goHub,
                    onLogout = ::salir,
                )
            }
            ebtComposable(
                Routes.Event, EbtNavStyle.Push,
                arguments = listOf(
                    navArgument("eventId") { type = NavType.StringType },
                    navArgument("module") { type = NavType.StringType; nullable = true; defaultValue = null },
                ),
            ) { entry ->
                val eventId = entry.arguments?.getString("eventId").orEmpty()
                val module = entry.arguments?.getString("module")
                EventConsoleNavHost(
                    eventId = eventId,
                    initialModule = module,
                    onOpenAccess = { nav.navigate(Routes.access(eventId, directo = true)) { launchSingleTop = true } },
                    onOpenPos = { nav.navigate(Routes.pos(eventId, directo = true)) { launchSingleTop = true } },
                    onExit = { nav.popBackStack(Routes.Hub, inclusive = false).let { if (!it) goHub() } },
                )
            }
            ebtComposable(Routes.Access, EbtNavStyle.Push, arguments = ArgumentosDirecto) { entry ->
                val eventId = entry.arguments?.getString("eventId").orEmpty()
                AccessNavHost(eventId = eventId, directo = entry.arguments?.getBoolean("directo") == true, onExit = { if (!nav.popBackStack()) goHub() }, onLogout = ::salir)
            }
            ebtComposable(Routes.Pos, EbtNavStyle.Push, arguments = ArgumentosDirecto) { entry ->
                val eventId = entry.arguments?.getString("eventId").orEmpty()
                PosNavHost(eventId = eventId, directo = entry.arguments?.getBoolean("directo") == true, onExit = { if (!nav.popBackStack()) goHub() }, onLogout = ::salir)
            }
        }
    }

    // Al abrir con sesion guardada: si el perfil aterriza directo (taquilla /
    // acceso de un solo evento), no lo hacemos pasar por el hub.
    LaunchedEffect(start) {
        if (start == Routes.Hub && boot != null && !conLiga) {
            when (val l = SurfaceResolver.landing(boot!!)) {
                Landing.Platform -> nav.navigate(Routes.Platform) { launchSingleTop = true }
                is Landing.Access -> nav.navigate(Routes.access(l.eventId)) { launchSingleTop = true }
                is Landing.Pos -> nav.navigate(Routes.pos(l.eventId)) { launchSingleTop = true }
                is Landing.Event -> nav.navigate(Routes.event(l.eventId)) { launchSingleTop = true }
                else -> Unit
            }
        }
    }
}

@Composable
private fun SessionExpiredHost(onExpired: () -> Unit, content: @Composable () -> Unit) {
    var show by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { SessionEvents.expired.collect { show = true } }
    if (show) {
        AlertDialog(
            onDismissRequest = { show = false; onExpired() },
            title = { Text("Sesión expirada") },
            text = { Text("Tu sesión ya no es válida. Inicia sesión de nuevo para continuar.") },
            confirmButton = { TextButton(onClick = { show = false; onExpired() }) { Text("Iniciar sesión", color = EbtColors.Silver) } },
            containerColor = EbtColors.Surface, titleContentColor = EbtColors.Paper, textContentColor = EbtColors.Muted,
        )
    }
    Box(Modifier.fillMaxSize()) { content() }
}
