package mx.experiencebt.mobile.ui.access

import mx.experiencebt.mobile.ui.components.EbtIconos
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.EbtVerPublicoIcono
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.core.offline.SyncStatusBus
import mx.experiencebt.mobile.core.scan.ScanQueueSync
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtBottomBar
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.components.EbtTab
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.components.LocalAncho
import mx.experiencebt.mobile.ui.components.ebtComposable
import mx.experiencebt.mobile.ui.theme.EbtColors

private const val AFORO_REFRESH_MS = 30_000L
private const val REENVIO_MS = 20_000L

/** Rutas de las cuatro pestanas de la puerta. */
object AccessRoutes {
    const val Scan = "access/scan"
    const val Activity = "access/activity"
    const val Aforo = "access/aforo"
    const val Settings = "access/settings"
}

/**
 * Control de acceso: la app de puerta.
 *
 * Abre en la camara a pantalla completa; Actividad, Aforo y Ajustes comparten su estado (una sola instancia de
 * `AccessViewModel` en el host). De la red solo se avisa cuando algo quedo por enviar.
 */
@Composable
fun AccessNavHost(eventId: String, onExit: () -> Unit, onLogout: () -> Unit) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val scope = rememberCoroutineScope()
    val boot by auth.bootstrap.collectAsState()
    val event = boot?.events?.firstOrNull { it.id == eventId }

    val status by SyncStatusBus.status.collectAsState()
    val pending by OfflineQueue.pendingCount.collectAsState()

    var confirmLogout by remember { mutableStateOf(false) }
    var bootLoading by remember { mutableStateOf(false) }
    var bootError by remember { mutableStateOf<String?>(null) }

    val vm: AccessViewModel = viewModel()
    LaunchedEffect(event?.id) {
        val card = event ?: return@LaunchedEffect
        vm.bind(card.id, card.station.orEmpty())
    }

    val nav = rememberNavController()
    val backStackEntry by nav.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: AccessRoutes.Scan

    val tabs = remember {
        listOf(
            EbtTab(AccessRoutes.Scan, "Escanear", EbtIconos.Escanear),
            EbtTab(AccessRoutes.Activity, "Actividad", EbtIconos.Historial),
            EbtTab(AccessRoutes.Aforo, "Aforo", EbtIconos.Lugar),
            EbtTab(AccessRoutes.Settings, "Ajustes", EbtIconos.Ajustes),
        )
    }

    val isPlatformOperator = boot?.isPlatformOperator == true
    val canScan = isPlatformOperator || event?.can("ticket:scan") == true
    val canReadReports = isPlatformOperator || event?.can("analytics:read") == true

    // Un solo lector del aforo para la camara y su pestana.
    val aforo: AforoViewModel = viewModel()
    LaunchedEffect(event?.id, canReadReports) {
        val card = event ?: return@LaunchedEffect
        if (!canReadReports) return@LaunchedEffect
        aforo.bind(card.id, card.organization.id)
        while (true) {
            delay(AFORO_REFRESH_MS)
            aforo.load(silent = true)
        }
    }
    // Lo guardado no espera a que cambie la red: con señal a medias se reintenta solo.
    LaunchedEffect(pending > 0) {
        while (pending > 0) {
            delay(REENVIO_MS)
            ScanQueueSync.requestSync()
        }
    }

    val grande = LocalAncho.current.grande
    val enCamara = currentRoute == AccessRoutes.Scan
    val pleno = enCamara && !grande && event != null && canScan

    EbtModuleScaffold(
        pleno = pleno,
        title = tabs.firstOrNull { it.route == currentRoute }?.label ?: "Control de acceso",
        onBack = { if (currentRoute != AccessRoutes.Scan) goToTab(nav, AccessRoutes.Scan) else onExit() },
        actions = {
            if (grande || currentRoute == AccessRoutes.Settings || event == null || !canScan) {
                EbtVerPublicoIcono()
                IconButton(onClick = { confirmLogout = true }) {
                    Icon(Icons.Outlined.Logout, contentDescription = "Cerrar sesión", tint = EbtColors.Muted)
                }
            }
        },
        topExtra = {
            if (status.pideAtencion()) {
                val (texto, tono) = syncBarText(status)
                EbtSyncBar(text = texto, tone = tono, onClick = { ScanQueueSync.requestSync() })
            }
        },
        pestanas = {
            if (event != null && canScan) {
                EbtBottomBar(
                    tabs = tabs,
                    isSelected = { route -> route == currentRoute },
                    onSelect = { route -> goToTab(nav, route) },
                )
            }
        },
    ) { padding ->
        when {
            boot == null && bootLoading -> EbtScreen(Modifier.padding(padding)) { EbtLoading("Cargando el evento…") }
            boot == null -> EbtScreen(Modifier.padding(padding)) {
                val message = bootError
                if (message != null) {
                    EbtError(message, onRetry = {
                        scope.launch {
                            bootLoading = true
                            bootError = null
                            runCatching { auth.loadBootstrap() }
                                .onFailure { bootError = it.toUserMessage("No se pudieron cargar tus eventos.") }
                            bootLoading = false
                        }
                    })
                } else {
                    EbtEmpty(
                        "Sin datos del evento",
                        "Todavía no se descargaron tus eventos en este dispositivo.",
                        "Cargar",
                        {
                            scope.launch {
                                bootLoading = true
                                runCatching { auth.loadBootstrap() }
                                    .onFailure { bootError = it.toUserMessage("No se pudieron cargar tus eventos.") }
                                bootLoading = false
                            }
                        },
                    )
                }
            }
            event == null -> EbtScreen(Modifier.padding(padding)) {
                EbtEmpty(
                    "Evento no disponible",
                    "Este evento ya no está entre los que puedes operar. Pide que te asignen de nuevo o vuelve al inicio.",
                    "Volver",
                    onExit,
                )
            }
            !canScan -> EbtScreen(Modifier.padding(padding)) {
                EbtForbidden("el control de acceso de este evento")
            }
            else -> NavHost(
                navController = nav,
                startDestination = AccessRoutes.Scan,
                // La camara va de orilla a orilla y se aparta sola de las barras del sistema.
                modifier = if (pleno) Modifier else Modifier.padding(padding),
            ) {
                ebtComposable(AccessRoutes.Scan) {
                    ScanScreen(
                        vm = vm,
                        aforo = aforo,
                        onBack = onExit,
                        onOpenActivity = { goToTab(nav, AccessRoutes.Activity) },
                    )
                }
                ebtComposable(AccessRoutes.Activity) {
                    AccessActivityScreen(vm = vm)
                }
                ebtComposable(AccessRoutes.Aforo) {
                    AccessAforoScreen(vm = aforo, canReadReports = canReadReports)
                }
                ebtComposable(AccessRoutes.Settings) {
                    AccessSettingsScreen(vm = vm)
                }
            }
        }
    }

    if (confirmLogout) {
        AlertDialog(
            onDismissRequest = { confirmLogout = false },
            title = { Text("Cerrar sesión", color = EbtColors.Paper) },
            text = {
                Text(
                    if (pending > 0) {
                        "Quedan $pending escaneos guardados sin enviar. Si cierras sesión ahora no se podrán reenviar hasta que alguien vuelva a entrar en este dispositivo."
                    } else {
                        "Se cerrará la sesión en este dispositivo. El historial del turno se pierde."
                    },
                    color = EbtColors.Muted,
                )
            },
            confirmButton = {
                EbtTextButton("Cerrar sesión", onClick = {
                    confirmLogout = false
                    onLogout()
                })
            },
            dismissButton = { EbtTextButton("Seguir en la puerta", onClick = { confirmLogout = false }) },
            containerColor = EbtColors.Surface,
            titleContentColor = EbtColors.Paper,
            textContentColor = EbtColors.Muted,
        )
    }
}

private fun goToTab(nav: NavHostController, route: String) {
    nav.navigate(route) {
        popUpTo(AccessRoutes.Scan) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}
